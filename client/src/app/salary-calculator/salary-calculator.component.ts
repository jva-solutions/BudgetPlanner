import { Component, computed, inject, signal } from '@angular/core';
import { DateFieldComponent } from '../_shared/date-field/date-field.component';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { form, FormField, max, min } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCardModule } from '@angular/material/card';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatMenuModule } from '@angular/material/menu';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { ConfirmDialogComponent, ConfirmDialogData } from '../_shared/dialogs/confirm-dialog/confirm-dialog.component';
import { EditDescriptionDialogComponent, EditDescriptionDialogData } from '../_shared/dialogs/edit-description-dialog/edit-description-dialog.component';
import { AppDataService } from '../_core/_services/appData.service';
import { TaxDataService } from '../_core/_services/taxData.service';
import { calculateSalary, DEFAULT_SALARY_INPUTS, SalaryInputs, SalaryResult } from '../_core/_calc/salary';
import { FILING_STATUS_LABELS, FilingStatus } from '../_core/_calc/taxData';
import { FREQUENCY_LABELS, PAY_FREQUENCIES } from '../_core/_calc/frequencies';
import { SavedSalary } from '../_core/_storage/records';
import { nextPayday, ordinal, parseIsoDate, paydays, semiMonthlyDays } from '../_core/_calc/budget';
import { downloadCsv, slug } from '../_shared/download';

type DeductionKey = 'medical' | 'dentalVision' | 'retirement' | 'roth' | 'other';

interface ChartSegment {
    label: string;
    value: number;
    percent: number;
    className: string;
}

@Component({
    selector: 'app-salary-calculator',
    imports: [DateFieldComponent, FormField, RouterLink, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, MatSelectModule,
        MatCardModule, MatSlideToggleModule, MatMenuModule, MatCheckboxModule, MatExpansionModule, CurrencyPipe, DatePipe, DecimalPipe],
    templateUrl: './salary-calculator.component.html',
})
export class SalaryCalculatorComponent {
    private dialog = inject(MatDialog);
    private snackBar = inject(MatSnackBar);
    data = inject(AppDataService);
    tax = inject(TaxDataService);

    payFrequencies = PAY_FREQUENCIES.map(value => ({ value, label: FREQUENCY_LABELS[value] }));
    filingStatuses = Object.entries(FILING_STATUS_LABELS).map(([value, label]) => ({ value: value as FilingStatus, label }));
    jurisdictions = this.tax.jurisdictions();
    deductionRows: { key: DeductionKey; label: string }[] = [
        { key: 'medical', label: 'Medical' },
        { key: 'dentalVision', label: 'Dental & vision' },
        { key: 'retirement', label: '401(k) / 403(b)' },
        { key: 'roth', label: 'Roth 401(k)' },
        { key: 'other', label: 'Other' },
    ];

    model = signal<SalaryInputs>(structuredClone(DEFAULT_SALARY_INPUTS));
    salaryForm = form(this.model, path => {
        min(path.annualSalary, 0);
        min(path.hourlyRate, 0);
        min(path.hoursPerWeek, 0);
        max(path.hoursPerWeek, 168);
        min(path.overtimeHoursPerWeek, 0);
        max(path.overtimeHoursPerWeek, 168);
        min(path.overtimeMultiplier, 1);
        for (const key of ['medical', 'dentalVision', 'retirement', 'roth', 'other'] as const) {
            min(path[key].value, 0);
        }
    });

    /** The saved entry currently loaded into the form, if any. */
    loadedId = signal<string | null>(null);
    loaded = computed(() => this.data.salaries().find(s => s.id === this.loadedId()) ?? null);
    compareIds = signal<string[]>([]);

    result = computed<SalaryResult | null>(() => {
        const inputs = this.model();
        try {
            return calculateSalary(inputs, this.tax.get());
        } catch {
            return null;
        }
    });
    /** The next few paydays from the date entered, so the user can check the schedule is right. */
    upcomingPaydays = computed(() => {
        const { nextPayday: anchor, payFrequency } = this.model();
        if (!/^\d{4}-\d{2}-\d{2}$/.test(anchor)) {
            return [];
        }
        const first = nextPayday(parseIsoDate(anchor), payFrequency);
        const until = new Date(first.getFullYear() + 1, first.getMonth(), first.getDate());
        return paydays(first, payFrequency, until).slice(0, 4);
    });
    /** "the 15th and the last day", for twice-a-month pay. */
    semiMonthlyText = computed(() => {
        const anchor = this.model().nextPayday;
        const [a, b] = semiMonthlyDays(anchor ? parseIsoDate(anchor) : null);
        return `the ${ordinal(a)} and ${b === null ? 'the last day' : 'the ' + ordinal(b)}`;
    });
    hasPay = computed(() => (this.result()?.grossYearly ?? 0) > 0);
    frequencyLabel = computed(() => FREQUENCY_LABELS[this.model().payFrequency]);
    isDirty = computed(() => {
        const saved = this.loaded();
        return !!saved && JSON.stringify(saved.inputs) !== JSON.stringify(this.model());
    });

    chart = computed<ChartSegment[]>(() => {
        const r = this.result();
        if (!r || r.grossYearly <= 0) {
            return [];
        }
        const parts = [
            { label: 'Take-home', value: Math.max(0, r.netYearly), className: 'seg-net' },
            { label: 'Federal tax', value: r.federalIncomeTax, className: 'seg-federal' },
            { label: 'State tax', value: r.stateIncomeTax, className: 'seg-state' },
            { label: 'Social Security & Medicare', value: r.socialSecurity + r.medicare, className: 'seg-fica' },
            { label: 'Pre-tax deductions', value: r.medical + r.dentalVision + r.retirement, className: 'seg-pretax' },
            { label: 'After-tax deductions', value: r.roth + r.other, className: 'seg-posttax' },
        ];
        return parts.filter(p => p.value > 0).map(p => ({ ...p, percent: p.value / r.grossYearly * 100 }));
    });

    chartLabel = computed(() => 'Paycheck split: ' + this.chart().map(s => `${s.label} ${Math.round(s.percent)}%`).join(', '));

    compared = computed(() => {
        const results = this.data.salaryResults();
        return this.compareIds()
            .map(id => ({ saved: this.data.salaries().find(s => s.id === id), result: results.get(id) }))
            .filter((x): x is { saved: SavedSalary; result: SalaryResult } => !!x.saved && !!x.result);
    });

    compareRows = computed(() => {
        const [a, b] = this.compared();
        if (!a || !b) {
            return [];
        }
        const row = (label: string, pick: (r: SalaryResult) => number, perCheck = false) => {
            const av = perCheck ? pick(a.result) / a.result.periodsPerYear : pick(a.result);
            const bv = perCheck ? pick(b.result) / b.result.periodsPerYear : pick(b.result);
            return { label, a: av, b: bv, diff: bv - av };
        };
        return [
            row('Gross pay (year)', r => r.grossYearly),
            row('Total tax (year)', r => r.totalTax),
            row('Deductions (year)', r => r.medical + r.dentalVision + r.retirement + r.roth + r.other),
            row('Take-home (year)', r => r.netYearly),
            row('Take-home (per paycheck)', r => r.netYearly, true),
            row('Take-home (per month)', r => r.netYearly / 12),
        ];
    });

    isPercent(key: DeductionKey): boolean {
        return this.model()[key].mode === 'percent';
    }

    resetForm() {
        this.model.set(structuredClone(DEFAULT_SALARY_INPUTS));
        this.loadedId.set(null);
    }

    load(saved: SavedSalary) {
        this.model.set(structuredClone(saved.inputs));
        this.loadedId.set(saved.id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    saveNew() {
        const r = this.result();
        const suggested = r ? `${r.jurisdiction.name} · ${Math.round(r.grossYearly).toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })}` : 'My salary';
        this.askName('Save salary', suggested).then(async name => {
            if (name === undefined) {
                return;
            }
            const record = await this.data.addSalary(name, this.model());
            this.loadedId.set(record.id);
            this.snackBar.open(`Saved "${record.name}"`, undefined, { duration: 2500 });
        });
    }

    async updateLoaded() {
        const id = this.loadedId();
        if (!id) {
            return;
        }
        await this.data.updateSalary(id, { inputs: this.model() });
        this.snackBar.open('Saved changes', undefined, { duration: 2500 });
    }

    rename(saved: SavedSalary) {
        this.askName('Rename salary', saved.name).then(name => {
            if (name !== undefined) {
                this.data.updateSalary(saved.id, { name });
            }
        });
    }

    async duplicate(saved: SavedSalary) {
        const copy = await this.data.duplicateSalary(saved.id);
        if (copy) {
            this.load(copy);
        }
    }

    remove(saved: SavedSalary) {
        const budgets = this.data.budgetsFor(saved.id).length;
        const data: ConfirmDialogData = {
            title: `Delete "${saved.name}"?`,
            message: 'This cannot be undone.' + (budgets ? ` It also deletes ${budgets} budget${budgets === 1 ? '' : 's'} built on it.` : ''),
            confirmLabel: 'Delete',
        };
        this.dialog.open(ConfirmDialogComponent, { data, width: '400px' }).afterClosed().subscribe(async ok => {
            if (!ok) {
                return;
            }
            await this.data.deleteSalary(saved.id);
            this.compareIds.update(ids => ids.filter(id => id !== saved.id));
            if (this.loadedId() === saved.id) {
                this.loadedId.set(null);
            }
        });
    }

    toggleCompare(id: string, checked: boolean) {
        this.compareIds.update(ids => {
            const without = ids.filter(x => x !== id);
            return checked ? [...without, id].slice(-2) : without;
        });
    }

    exportCsv() {
        const r = this.result();
        if (!r) {
            return;
        }
        const rows: (string | number)[][] = [['Item', 'Per paycheck', 'Per year']];
        r.lines.forEach(l => rows.push([l.label, l.perPaycheck, l.yearly]));
        rows.push([], ['Pay frequency', this.frequencyLabel()], ['Effective tax rate %', r.effectiveRate], ['Marginal tax rate %', r.marginal.total], ['Tax year', r.taxYear]);
        downloadCsv(`${slug(this.loaded()?.name ?? 'salary')}.csv`, rows);
    }

    print() {
        window.print();
    }

    private askName(title: string, value: string): Promise<string | undefined> {
        const data: EditDescriptionDialogData = { title, label: 'Name', value };
        return new Promise(resolve => this.dialog.open(EditDescriptionDialogComponent, { data, width: '400px' })
            .afterClosed().subscribe(name => resolve(name === undefined ? undefined : (name || value))));
    }
}
