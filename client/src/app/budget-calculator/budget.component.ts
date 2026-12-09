import { Component, computed, effect, inject, signal } from '@angular/core';
import { DateFieldComponent } from '../_shared/date-field/date-field.component';
import { CurrencyPipe, DatePipe, DecimalPipe } from '@angular/common';
import { ActivatedRoute, RouterLink } from '@angular/router';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatCardModule } from '@angular/material/card';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog } from '@angular/material/dialog';
import { AppDataService } from '../_core/_services/appData.service';
import { Budget, BudgetItem, DEFAULT_CATEGORIES, extraPaycheckMonths, itemMonthly, itemYearly, nextPayday, ordinal, parseIsoDate, paycheckLabel, planPaychecks, SavingsGoal, summarizeBudget, toIsoDate } from '../_core/_calc/budget';
import { FREQUENCY_LABELS, PERIODS_PER_YEAR } from '../_core/_calc/frequencies';
import { newId } from '../_core/_storage/records';
import { ConfirmDialogComponent, ConfirmDialogData } from '../_shared/dialogs/confirm-dialog/confirm-dialog.component';
import { EditDescriptionDialogComponent, EditDescriptionDialogData } from '../_shared/dialogs/edit-description-dialog/edit-description-dialog.component';
import { BudgetItemDialogComponent, BudgetItemDialogData } from '../_shared/dialogs/budget-item-dialog/budget-item-dialog.component';
import { GoalDialogComponent, GoalDialogData } from '../_shared/dialogs/goal-dialog/goal-dialog.component';
import { downloadCsv, slug } from '../_shared/download';

@Component({
    selector: 'app-budget',
    imports: [DateFieldComponent, RouterLink, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatCardModule,
        MatSlideToggleModule, MatMenuModule, CurrencyPipe, DatePipe, DecimalPipe],
    templateUrl: './budget.component.html',
})
export class BudgetComponent {
    private dialog = inject(MatDialog);
    private route = inject(ActivatedRoute);
    data = inject(AppDataService);

    frequencyLabels = FREQUENCY_LABELS;
    salaryId = signal<string | null>(null);
    budgetId = signal<string | null>(null);

    salary = computed(() => this.data.salaries().find(s => s.id === this.salaryId()) ?? null);
    salaryResult = computed(() => this.salaryId() ? this.data.salaryResults().get(this.salaryId()!) ?? null : null);
    budgets = computed(() => this.data.budgets().filter(b => b.salaryId === this.salaryId()));
    budget = computed(() => this.budgets().find(b => b.id === this.budgetId()) ?? null);
    payFrequency = computed(() => this.salary()?.inputs.payFrequency ?? 'BiWeekly');
    periods = computed(() => PERIODS_PER_YEAR[this.payFrequency()]);
    payLabel = computed(() => FREQUENCY_LABELS[this.payFrequency()].toLowerCase());

    summary = computed(() => {
        const b = this.budget();
        const r = this.salaryResult();
        return b && r ? summarizeBudget(b, r.netYearly, this.payFrequency()) : null;
    });
    categories = computed(() => {
        const custom = this.budget()?.customCategories ?? [];
        const used = this.budget()?.items.map(i => i.category) ?? [];
        return [...new Set([...DEFAULT_CATEGORIES, ...custom, ...used])];
    });
    sortedItems = computed(() => [...(this.budget()?.items ?? [])].sort((a, b) =>
        a.category.localeCompare(b.category) || itemMonthly(b) - itemMonthly(a)));

    /** The salary's next payday, rolled forward past today. */
    nextPayday = computed(() => {
        const anchor = this.salary()?.inputs.nextPayday;
        return anchor ? nextPayday(parseIsoDate(anchor), this.payFrequency()) : null;
    });
    nextPaydayIso = computed(() => this.nextPayday() ? toIsoDate(this.nextPayday()!) : '');

    paycheckPlan = computed(() => {
        const b = this.budget();
        const r = this.salaryResult();
        const first = this.nextPayday();
        if (!b || !first || !r) {
            return null;
        }
        const plan = planPaychecks(b.items, first, this.payFrequency(), 2);
        return {
            ...plan,
            netPerPaycheck: r.netPerPaycheck,
            extraMonths: extraPaycheckMonths(first, this.payFrequency(), 12),
        };
    });
    hasDueDays = computed(() => this.budget()?.items.some(i => i.included && i.frequency === 'Monthly' && (i.dueDay || i.paycheck)) ?? false);

    constructor() {
        // Pick a salary: the one in the link, else the most recently used.
        effect(() => {
            const salaries = this.data.salaries();
            const wanted = this.route.snapshot.queryParamMap.get('salary');
            const current = this.salaryId();
            if (current && salaries.some(s => s.id === current)) {
                return;
            }
            this.salaryId.set(salaries.find(s => s.id === wanted)?.id ?? salaries[0]?.id ?? null);
        });
        // Keep a valid budget selected for that salary.
        effect(() => {
            const list = this.budgets();
            const current = this.budgetId();
            if (!current || !list.some(b => b.id === current)) {
                this.budgetId.set(list[0]?.id ?? null);
            }
        });
    }

    perPaycheck(item: BudgetItem): number {
        return itemYearly(item) / this.periods();
    }

    monthly(item: BudgetItem): number {
        return itemMonthly(item);
    }

    selectSalary(id: string) {
        this.salaryId.set(id);
        this.budgetId.set(null);
    }

    async newBudget(copy = false) {
        const salaryId = this.salaryId();
        if (!salaryId) {
            return;
        }
        const source = copy ? this.budget() ?? undefined : undefined;
        const name = await this.askName(copy ? 'Copy budget' : 'New budget', source ? `${source.name} (copy)` : this.budgets().length ? `Budget ${this.budgets().length + 1}` : 'My budget');
        if (name === undefined) {
            return;
        }
        const budget = await this.data.addBudget(salaryId, name, source);
        this.budgetId.set(budget.id);
    }

    async renameBudget() {
        const b = this.budget();
        if (!b) {
            return;
        }
        const name = await this.askName('Rename budget', b.name);
        if (name !== undefined) {
            await this.data.updateBudget(b.id, x => { x.name = name; });
        }
    }

    deleteBudget() {
        const b = this.budget();
        if (!b) {
            return;
        }
        this.confirm(`Delete "${b.name}"?`, `Its ${b.items.length} items and ${b.goals.length} goals will be deleted. This cannot be undone.`)
            .then(ok => { if (ok) { this.data.deleteBudget(b.id); } });
    }

    /** The payday is saved on the salary, so every budget built on it shares it. */
    setPayday(value: string) {
        const s = this.salary();
        if (s) {
            this.data.updateSalary(s.id, { inputs: { ...s.inputs, nextPayday: /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : '' } });
        }
    }

    /** "Due 1st", "2nd paycheck", or '' when not set. */
    whenPaid(item: BudgetItem): string {
        if (item.frequency !== 'Monthly') {
            return '';
        }
        return item.dueDay ? `Due ${ordinal(item.dueDay)}` : item.paycheck ? paycheckLabel(item.paycheck) : '';
    }

    todayIso(): string {
        return toIsoDate(new Date());
    }

    editItem(item?: BudgetItem) {
        const b = this.budget();
        if (!b) {
            return;
        }
        const data: BudgetItemDialogData = {
            item: item ?? { id: newId(), name: '', amount: 0, frequency: 'Monthly', category: 'Housing', dueDay: null, paycheck: null, included: true },
            categories: this.categories(),
            isNew: !item,
        };
        this.dialog.open(BudgetItemDialogComponent, { data, width: '440px' }).afterClosed().subscribe(async (saved?: BudgetItem) => {
            if (!saved) {
                return;
            }
            await this.data.updateBudget(b.id, x => {
                const index = x.items.findIndex(i => i.id === saved.id);
                if (index >= 0) {
                    x.items[index] = saved;
                } else {
                    x.items.push(saved);
                }
                if (!DEFAULT_CATEGORIES.includes(saved.category) && !x.customCategories.includes(saved.category)) {
                    x.customCategories.push(saved.category);
                }
            });
        });
    }

    toggleItem(item: BudgetItem, included: boolean) {
        const b = this.budget();
        if (b) {
            this.data.upsertItem(b.id, { ...item, included });
        }
    }

    deleteItem(item: BudgetItem) {
        const b = this.budget();
        if (b) {
            this.confirm(`Delete "${item.name}"?`, 'This cannot be undone.').then(ok => { if (ok) { this.data.deleteItem(b.id, item.id); } });
        }
    }

    editGoal(goal?: SavingsGoal) {
        const b = this.budget();
        if (!b) {
            return;
        }
        const nextYear = new Date();
        nextYear.setFullYear(nextYear.getFullYear() + 1);
        const data: GoalDialogData = {
            goal: goal ?? { id: newId(), name: '', target: 1000, saved: 0, targetDate: toIsoDate(nextYear), included: true },
            isNew: !goal,
        };
        this.dialog.open(GoalDialogComponent, { data, width: '440px' }).afterClosed().subscribe((saved?: SavingsGoal) => {
            if (saved) {
                this.data.upsertGoal(b.id, saved);
            }
        });
    }

    toggleGoal(goal: SavingsGoal, included: boolean) {
        const b = this.budget();
        if (b) {
            this.data.upsertGoal(b.id, { ...goal, included });
        }
    }

    deleteGoal(goal: SavingsGoal) {
        const b = this.budget();
        if (b) {
            this.confirm(`Delete "${goal.name}"?`, 'This cannot be undone.').then(ok => { if (ok) { this.data.deleteGoal(b.id, goal.id); } });
        }
    }

    removeCategory(category: string) {
        const b = this.budget();
        if (b) {
            this.data.updateBudget(b.id, x => { x.customCategories = x.customCategories.filter(c => c !== category); });
        }
    }

    exportCsv() {
        const b = this.budget();
        const s = this.summary();
        if (!b || !s) {
            return;
        }
        const rows: (string | number | null)[][] = [['Item', 'Category', 'Amount', 'How often', 'Monthly', `Per paycheck (${this.payLabel()})`, 'When paid', 'Included']];
        for (const i of this.sortedItems()) {
            rows.push([i.name, i.category, i.amount, FREQUENCY_LABELS[i.frequency], this.monthly(i), this.perPaycheck(i), this.whenPaid(i), i.included ? 'Yes' : 'No']);
        }
        rows.push([], ['Goal', 'Target', 'Saved', 'Target date', 'Monthly', 'Per paycheck']);
        for (const g of s.goals) {
            rows.push([g.goal.name, g.goal.target, g.goal.saved, g.goal.targetDate, g.monthly, g.perPaycheck]);
        }
        rows.push([], ['Take-home per paycheck', s.netPerPaycheck], ['Set aside per paycheck', s.totalPerPaycheck], ['Left per paycheck', s.leftPerPaycheck]);
        downloadCsv(`${slug(b.name)}.csv`, rows);
    }

    print() {
        window.print();
    }

    private askName(title: string, value: string): Promise<string | undefined> {
        const data: EditDescriptionDialogData = { title, label: 'Name', value };
        return new Promise(resolve => this.dialog.open(EditDescriptionDialogComponent, { data, width: '400px' })
            .afterClosed().subscribe(name => resolve(name === undefined ? undefined : (name || value))));
    }

    private confirm(title: string, message: string): Promise<boolean> {
        const data: ConfirmDialogData = { title, message, confirmLabel: 'Delete' };
        return new Promise(resolve => this.dialog.open(ConfirmDialogComponent, { data, width: '400px' })
            .afterClosed().subscribe(ok => resolve(!!ok)));
    }
}
