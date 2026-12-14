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
import { MatButtonToggleModule } from '@angular/material/button-toggle';
import { MatDialog } from '@angular/material/dialog';
import { AppDataService } from '../_core/_services/appData.service';
import { BudgetItem, BudgetMode, DEFAULT_CATEGORIES, EvenOut, extraPaycheckMonths, itemMonthly, itemYearly, modeLabel, nextPayday, parseIsoDate, paycheckLabel, paychecksPerMonth, planBudget, PlanLine, PlannedPaycheck, SavingsGoal, scheduleLabel, summarizeBudget, toIsoDate } from '../_core/_calc/budget';
import { FREQUENCY_LABELS, PERIODS_PER_YEAR } from '../_core/_calc/frequencies';
import { newId } from '../_core/_storage/records';
import { ConfirmDialogComponent, ConfirmDialogData } from '../_shared/dialogs/confirm-dialog/confirm-dialog.component';
import { EditDescriptionDialogComponent, EditDescriptionDialogData } from '../_shared/dialogs/edit-description-dialog/edit-description-dialog.component';
import { BudgetItemDialogComponent, BudgetItemDialogData } from '../_shared/dialogs/budget-item-dialog/budget-item-dialog.component';
import { GoalDialogComponent, GoalDialogData } from '../_shared/dialogs/goal-dialog/goal-dialog.component';
import { NewBudgetDialogComponent, NewBudgetDialogData, NewBudgetDialogResult } from '../_shared/dialogs/new-budget-dialog/new-budget-dialog.component';
import { PaymentDialogComponent, PaymentDialogData, PaymentDialogResult } from '../_shared/dialogs/payment-dialog/payment-dialog.component';
import { downloadCsv, downloadFile, slug } from '../_shared/download';
import { planCalendar } from '../_shared/calendar';

/** How far ahead the plan looks: a year, so yearly bills and every extra paycheck are in it. */
const PLAN_MONTHS = 12;
/** Paychecks shown before "Show the whole year". */
const SHOWN_MONTHS = 2;

/** A paycheck as shown: its bills one by one, and everyday spending and goals as one line. */
interface PaycheckView extends PlannedPaycheck {
    bills: PlanLine[];
    everyday: number;
    everydayNames: string;
}

@Component({
    selector: 'app-budget',
    imports: [DateFieldComponent, RouterLink, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatCardModule,
        MatSlideToggleModule, MatMenuModule, MatButtonToggleModule, CurrencyPipe, DatePipe, DecimalPipe],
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
    /** Paid more than once a month: the budget can be split or planned by due date. */
    canSplit = computed(() => paychecksPerMonth(this.payFrequency()) > 1);
    splitLabel = computed(() => modeLabel('split', this.payFrequency()));
    showYear = signal(false);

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

    /** Whether this budget marks bills paid. Off, saved payments are kept but left out of the plan. */
    tracking = computed(() => this.budget()?.trackPayments ?? false);

    paycheckPlan = computed(() => {
        const b = this.budget();
        const r = this.salaryResult();
        const first = this.nextPayday();
        if (!b || !first || !r) {
            return null;
        }
        const plan = planBudget({ ...b, payments: this.tracking() ? b.payments : [] }, { firstPayday: first, payFrequency: this.payFrequency(), netYearly: r.netYearly, months: PLAN_MONTHS });
        const shownUntil = new Date(first.getFullYear(), first.getMonth() + SHOWN_MONTHS, first.getDate() - 1).getTime();
        const view = (p: PlannedPaycheck): PaycheckView => {
            const everyday = p.lines.filter(l => l.kind === 'spread' || l.kind === 'goals');
            return {
                ...p,
                bills: p.lines.filter(l => l.kind !== 'spread' && l.kind !== 'goals'),
                everyday: everyday.reduce((sum, l) => sum + l.amount, 0),
                everydayNames: everyday.map(l => l.name).join(', '),
            };
        };
        return {
            ...plan,
            netPerPaycheck: r.netPerPaycheck,
            shown: plan.paychecks.filter(p => this.showYear() || p.payday.getTime() <= shownUntil).map(view),
            hidden: plan.paychecks.filter(p => p.payday.getTime() > shownUntil).length,
            short: plan.paychecks.filter(p => p.left < -0.005),
            extraMonths: extraPaycheckMonths(first, this.payFrequency(), PLAN_MONTHS),
        };
    });
    /** Without tracking: bills due between today and the next payday, as a reminder (past ones are left out). */
    dueBeforePayday = computed(() => this.paycheckPlan()?.unpaid.filter(b => !b.overdue) ?? []);
    hasSchedules = computed(() => this.budget()?.items.some(i => i.included && scheduleLabel(i)) ?? false);
    /** Ideas for a free paycheck, naming the user's own goals and debts. */
    freeIdeas = computed(() => {
        const b = this.budget();
        const goals = b?.goals.filter(g => g.included).map(g => g.name) ?? [];
        const debts = b?.items.filter(i => i.included && i.category === 'Debt').map(i => i.name) ?? [];
        return [
            goals.length ? `put it toward ${goals.slice(0, 2).join(' or ')}` : 'move it to savings',
            'buy something for yourself',
            debts.length ? `pay ahead on ${debts[0]}` : 'pay ahead on a debt',
        ].join(', ');
    });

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

    /** By due date, spread over every paycheck; split, over the usual ones only. */
    perPaycheck(item: BudgetItem): number {
        return itemYearly(item) / (this.summary()?.checksPerYear ?? this.periods());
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
        if (source) {
            const name = await this.askName('Copy budget', `${source.name} (copy)`);
            if (name !== undefined) {
                this.budgetId.set((await this.data.addBudget(salaryId, name, source)).id);
            }
            return;
        }
        // A new budget asks how paychecks cover it; a copy keeps the original's choice.
        const data: NewBudgetDialogData = { name: this.budgets().length ? `Budget ${this.budgets().length + 1}` : 'My budget', payFrequency: this.payFrequency() };
        const result = await new Promise<NewBudgetDialogResult | undefined>(resolve =>
            this.dialog.open(NewBudgetDialogComponent, { data, width: '460px' }).afterClosed().subscribe(resolve));
        if (result) {
            this.budgetId.set((await this.data.addBudget(salaryId, result.name, undefined, result.mode)).id);
        }
    }

    setTracking(on: boolean) {
        const b = this.budget();
        if (b) {
            this.data.updateBudget(b.id, x => { x.trackPayments = on; });
        }
    }

    setMode(mode: BudgetMode) {
        const b = this.budget();
        if (b) {
            this.data.updateBudget(b.id, x => { x.mode = mode; });
        }
    }

    /** Money already set aside; an empty field clears it. */
    setSetAside(value: string) {
        const b = this.budget();
        const amount = value.trim() === '' ? null : Math.max(0, Number(value));
        if (b && (amount === null || Number.isFinite(amount))) {
            this.data.updateBudget(b.id, x => { x.setAside = amount; });
        }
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

    /** "Due 1st", "2nd paycheck", "Sometime in March", or '' when not set. */
    whenPaid(item: BudgetItem): string {
        return scheduleLabel(item);
    }

    /** "due Feb 1", "2nd paycheck", "due sometime in March: this paycheck or Mar 20", "shared by March's paychecks". */
    lineLabel(line: PlanLine, payday: Date): string {
        const day = (d: Date) => d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
        const month = (d: Date) => d.toLocaleDateString('en-US', { month: 'long' });
        const early = line.early ? ' · set aside early' : '';
        switch (line.kind) {
            case 'due':
                return `due ${day(line.dueDate!)}${early}`;
            case 'paycheck':
                return `${paycheckLabel(line.item!.paycheck!)}${early}`;
            case 'window': {
                const others = line.options.filter(o => o.getTime() !== payday.getTime()).map(day);
                return `possibly this paycheck${others.length ? ` or ${others.join(' or ')}` : ''} (due sometime in ${month(line.dueDate!)})${early}`;
            }
            case 'split':
                return `shared by ${month(payday)}'s paychecks`;
            default:
                return '';
        }
    }

    markPaid(line: PlanLine) {
        const b = this.budget();
        if (!b || !line.item || !line.occurrence) {
            return;
        }
        const due = line.dueDate ? line.dueDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }) : '';
        const data: PaymentDialogData = {
            title: `${line.name}${line.kind === 'window' ? ` · due in ${line.dueDate!.toLocaleDateString('en-US', { month: 'long' })}` : due ? ` · due ${due}` : ''}`,
            amount: line.payment?.amount ?? line.amount,
            paidOn: line.payment?.paidOn ?? this.todayIso(),
            isPaid: !!line.payment,
        };
        const payment = line.payment;
        this.dialog.open(PaymentDialogComponent, { data, width: '400px' }).afterClosed().subscribe((result: PaymentDialogResult) => {
            if (result === 'unpaid' && payment) {
                this.data.deletePayment(b.id, payment.id);
            } else if (result && result !== 'unpaid') {
                this.data.savePayment(b.id, { id: payment?.id ?? newId(), itemId: line.item!.id, occurrence: line.occurrence!, ...result });
            }
        });
    }

    /** Accepts an "even it out" suggestion: the bill is paid one paycheck early from now on. */
    payEarly(s: EvenOut) {
        const b = this.budget();
        if (b) {
            this.data.upsertItem(b.id, { ...s.item, payEarly: (s.item.payEarly ?? 0) + 1 });
        }
    }

    /** "Even it out" won't suggest this bill again (until the hidden suggestions are shown again). */
    hideSuggestion(s: EvenOut) {
        const b = this.budget();
        if (b) {
            this.data.hideSuggestion(b.id, s.item.id);
        }
    }

    /** Hidden suggestions for bills still in the budget; 0 shows nothing. */
    hiddenSuggestions = computed(() => {
        const b = this.budget();
        return b ? (b.hiddenSuggestions ?? []).filter(id => b.items.some(i => i.id === id)).length : 0;
    });

    showHiddenSuggestions() {
        const b = this.budget();
        if (b) {
            this.data.updateBudget(b.id, x => { x.hiddenSuggestions = []; });
        }
    }

    exportCalendar() {
        const b = this.budget();
        const plan = this.paycheckPlan();
        if (b && plan) {
            downloadFile(`${slug(b.name)}-paydays.ics`, planCalendar(plan, b.name), 'text/calendar;charset=utf-8');
        }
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
        rows.push([], ['How paychecks cover it', modeLabel(s.mode, this.payFrequency())], ['Take-home per paycheck', s.netPerPaycheck],
            ['Set aside per paycheck', s.totalPerPaycheck], ['Left per paycheck', s.leftPerPaycheck]);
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
