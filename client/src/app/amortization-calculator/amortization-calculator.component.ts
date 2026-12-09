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
import { MatMenuModule } from '@angular/material/menu';
import { MatExpansionModule } from '@angular/material/expansion';
import { MatDialog } from '@angular/material/dialog';
import { MatSnackBar } from '@angular/material/snack-bar';
import { AppDataService } from '../_core/_services/appData.service';
import { calculateLoan, DEFAULT_LOAN_INPUTS, LoanInputs, LoanResult } from '../_core/_calc/amortization';
import { BudgetItem, summarizeBudget, toIsoDate } from '../_core/_calc/budget';
import { newId, SavedLoan } from '../_core/_storage/records';
import { ConfirmDialogComponent, ConfirmDialogData } from '../_shared/dialogs/confirm-dialog/confirm-dialog.component';
import { EditDescriptionDialogComponent, EditDescriptionDialogData } from '../_shared/dialogs/edit-description-dialog/edit-description-dialog.component';
import { downloadCsv, slug } from '../_shared/download';

function firstOfNextMonth(): string {
    const d = new Date();
    return toIsoDate(new Date(d.getFullYear(), d.getMonth() + 1, 1));
}

@Component({
    selector: 'app-amortization-calculator',
    imports: [DateFieldComponent, FormField, RouterLink, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatCardModule,
        MatMenuModule, MatExpansionModule, CurrencyPipe, DatePipe, DecimalPipe],
    templateUrl: './amortization-calculator.component.html',
})
export class AmortizationCalculatorComponent {
    private dialog = inject(MatDialog);
    private snackBar = inject(MatSnackBar);
    data = inject(AppDataService);

    model = signal<LoanInputs>({ ...structuredClone(DEFAULT_LOAN_INPUTS), startDate: firstOfNextMonth() });
    loanForm = form(this.model, path => {
        min(path.price, 0);
        min(path.loanAmount, 0);
        min(path.downPayment.value, 0);
        min(path.apr, 0);
        max(path.apr, 100);
        min(path.term, 0);
        max(path.term, 600);
        min(path.extraMonthly, 0);
        min(path.propertyTaxYearly, 0);
        min(path.insuranceYearly, 0);
        min(path.pmiRate, 0);
        max(path.pmiRate, 5);
        min(path.hoaMonthly, 0);
    });

    loadedId = signal<string | null>(null);
    loaded = computed(() => this.data.loans().find(l => l.id === this.loadedId()) ?? null);
    isDirty = computed(() => {
        const saved = this.loaded();
        return !!saved && JSON.stringify(saved.inputs) !== JSON.stringify(this.model());
    });
    usesPrice = computed(() => this.model().price > 0);

    result = computed<LoanResult | null>(() => {
        const r = calculateLoan(this.model());
        return r.principal > 0 && r.months > 0 ? r : null;
    });
    hasExtras = computed(() => {
        const m = this.model();
        return m.propertyTaxYearly > 0 || m.insuranceYearly > 0 || m.pmiRate > 0 || m.hoaMonthly > 0;
    });

    /** Budgets to compare against, labelled with their salary. */
    budgetOptions = computed(() => this.data.budgets().map(b => ({
        id: b.id,
        label: `${b.name} · ${this.data.salaries().find(s => s.id === b.salaryId)?.name ?? ''}`,
    })));
    compareBudgetId = signal<string | null>(null);
    comparison = computed(() => {
        const budget = this.data.budgets().find(b => b.id === this.compareBudgetId());
        const r = this.result();
        if (!budget || !r) {
            return null;
        }
        const salary = this.data.salaries().find(s => s.id === budget.salaryId);
        const salaryResult = salary ? this.data.salaryResults().get(salary.id) : undefined;
        if (!salary || !salaryResult) {
            return null;
        }
        const summary = summarizeBudget(budget, salaryResult.netYearly, salary.inputs.payFrequency);
        const payment = r.totalMonthly;
        const perPaycheck = payment * 12 / summary.periodsPerYear;
        return {
            budget,
            summary,
            payment,
            perPaycheck,
            leftMonthlyAfter: summary.leftMonthly - payment,
            leftPerPaycheckAfter: summary.leftPerPaycheck - perPaycheck,
            shareOfNet: summary.netYearly > 0 ? payment * 12 / summary.netYearly * 100 : 0,
            alreadyAdded: budget.items.some(i => i.id === this.loadedId()),
        };
    });

    resetForm() {
        this.model.set({ ...structuredClone(DEFAULT_LOAN_INPUTS), startDate: firstOfNextMonth() });
        this.loadedId.set(null);
    }

    load(saved: SavedLoan) {
        this.model.set(structuredClone(saved.inputs));
        this.loadedId.set(saved.id);
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }

    async saveNew() {
        const name = await this.askName('Save loan', this.usesPrice() ? 'Home loan' : 'Car loan');
        if (name === undefined) {
            return;
        }
        const record = await this.data.addLoan(name, this.model());
        this.loadedId.set(record.id);
        this.snackBar.open(`Saved "${record.name}"`, undefined, { duration: 2500 });
    }

    async updateLoaded() {
        const id = this.loadedId();
        if (id) {
            await this.data.updateLoan(id, { inputs: this.model() });
            this.snackBar.open('Saved changes', undefined, { duration: 2500 });
        }
    }

    async rename(saved: SavedLoan) {
        const name = await this.askName('Rename loan', saved.name);
        if (name !== undefined) {
            await this.data.updateLoan(saved.id, { name });
        }
    }

    remove(saved: SavedLoan) {
        const data: ConfirmDialogData = { title: `Delete "${saved.name}"?`, message: 'This cannot be undone.', confirmLabel: 'Delete' };
        this.dialog.open(ConfirmDialogComponent, { data, width: '400px' }).afterClosed().subscribe(async ok => {
            if (ok) {
                await this.data.deleteLoan(saved.id);
                if (this.loadedId() === saved.id) {
                    this.loadedId.set(null);
                }
            }
        });
    }

    /** Adds the full monthly payment to the chosen budget as a monthly bill due on the payment day. */
    async addToBudget() {
        const c = this.comparison();
        const r = this.result();
        if (!c || !r) {
            return;
        }
        const name = this.loaded()?.name ?? (this.usesPrice() ? 'Home loan payment' : 'Loan payment');
        const item: BudgetItem = {
            id: this.loadedId() ?? newId(),
            name,
            amount: r.totalMonthly,
            frequency: 'Monthly',
            category: this.usesPrice() && this.hasExtras() ? 'Housing' : 'Debt',
            dueDay: Number(this.model().startDate.slice(8, 10)) || null,
            paycheck: null,
            included: true,
        };
        await this.data.upsertItem(c.budget.id, item);
        this.snackBar.open(`${c.alreadyAdded ? 'Updated' : 'Added'} "${name}" in ${c.budget.name}`, undefined, { duration: 3000 });
    }

    exportCsv() {
        const r = this.result();
        if (!r) {
            return;
        }
        const rows: (string | number)[][] = [['#', 'Date', 'Interest', 'Principal', 'Extra', 'PMI', 'Balance']];
        r.payments.forEach(p => rows.push([p.number, p.date, p.interest, p.principal, p.extra, p.pmi, p.balance]));
        downloadCsv(`${slug(this.loaded()?.name ?? 'loan')}-schedule.csv`, rows);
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
