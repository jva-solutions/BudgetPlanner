import { Frequency, PayFrequency, PERIODS_PER_YEAR } from './frequencies';

export const DEFAULT_CATEGORIES = [
    'Housing', 'Utilities', 'Food', 'Transportation', 'Insurance', 'Health',
    'Debt', 'Subscriptions', 'Personal', 'Kids', 'Pets', 'Giving', 'Savings', 'Other',
];

export interface BudgetItem {
    id: string;
    name: string;
    /** Amount each time it is paid, at `frequency`. */
    amount: number;
    frequency: Frequency;
    category: string;
    /** Day of the month the bill is due (1-31), if known. */
    dueDay: number | null;
    /**
     * Instead of a due day: which paycheck of the month pays the bill. 1-4 for the first to
     * fourth, -1 for the last. Only one of `dueDay` and `paycheck` is set.
     */
    paycheck: number | null;
    /**
     * For bills paid every 3 months, twice a year or yearly: the month (1-12) of the first payment
     * in the year. With no `dueDay` or `paycheck`, the bill is due "sometime that month".
     * Missing on items saved before it existed.
     */
    dueMonth?: number | null;
    /** Pay it this many paychecks (0-2) before the one that would normally cover it. */
    payEarly?: number;
    included: boolean;
}

/**
 * How paychecks cover the budget. `split`: the same share of the monthly budget from every
 * paycheck (half when paid twice a month, a quarter weekly), so a 3rd or 5th paycheck in a month
 * is free. `dueDate`: each paycheck pays what is due before the next one.
 */
export type BudgetMode = 'split' | 'dueDate';

/** A bill marked as paid. Upcoming bills are worked out from the schedule; only payments are saved. */
export interface Payment {
    id: string;
    itemId: string;
    /** The month of the bill it pays, 'yyyy-mm'. */
    occurrence: string;
    /** ISO date (yyyy-mm-dd). */
    paidOn: string;
    amount: number;
}

export interface SavingsGoal {
    id: string;
    name: string;
    target: number;
    saved: number;
    /** ISO date (yyyy-mm-dd). */
    targetDate: string;
    included: boolean;
}

export interface Budget {
    id: string;
    salaryId: string;
    name: string;
    items: BudgetItem[];
    goals: SavingsGoal[];
    customCategories: string[];
    /** Missing on budgets saved before there was a choice; those plan by due date. */
    mode?: BudgetMode;
    /** Money already set aside for bills, the start of the running balance. */
    setAside?: number | null;
    /** Mark bills paid and list the ones that are not. Off, saved payments are kept but not used. */
    trackPayments?: boolean;
    payments?: Payment[];
    /** Items the user asked not to get "even it out" suggestions for. */
    hiddenSuggestions?: string[];
    createdAt: string;
    updatedAt: string;
}

export interface GoalPlan {
    goal: SavingsGoal;
    remaining: number;
    paychecksLeft: number;
    perPaycheck: number;
    monthly: number;
    /** True when the target date has passed and money is still missing. */
    overdue: boolean;
}

export interface CategoryTotal {
    category: string;
    monthly: number;
    perPaycheck: number;
    share: number;
}

export interface BudgetSummary {
    payFrequency: PayFrequency;
    mode: BudgetMode;
    periodsPerYear: number;
    /**
     * Paychecks the budget is spread over in a year: all of them by due date, 12 × the usual
     * number per month when split (the extra paychecks set nothing aside).
     */
    checksPerYear: number;
    netYearly: number;
    netPerPaycheck: number;
    itemsYearly: number;
    goalsYearly: number;
    totalYearly: number;
    totalMonthly: number;
    totalPerPaycheck: number;
    leftYearly: number;
    leftMonthly: number;
    leftPerPaycheck: number;
    /** Percent of take-home pay that is spoken for. */
    percentOfNet: number;
    excludedCount: number;
    excludedMonthly: number;
    categories: CategoryTotal[];
    goals: GoalPlan[];
}

export function itemYearly(item: Pick<BudgetItem, 'amount' | 'frequency'>): number {
    return Math.max(0, item.amount || 0) * PERIODS_PER_YEAR[item.frequency];
}

export function itemMonthly(item: Pick<BudgetItem, 'amount' | 'frequency'>): number {
    return itemYearly(item) / 12;
}

export function parseIsoDate(iso: string): Date {
    const [y, m, d] = iso.split('-').map(Number);
    return new Date(y, (m || 1) - 1, d || 1);
}

export function toIsoDate(date: Date): string {
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Whole paychecks between `today` and `targetDate`, at least 1 so a plan always exists. */
export function paychecksUntil(targetDate: Date, today: Date, payFrequency: PayFrequency): number {
    const days = (targetDate.getTime() - today.getTime()) / 86_400_000;
    if (days <= 0) {
        return 1;
    }
    return Math.max(1, Math.round(days / 365.25 * PERIODS_PER_YEAR[payFrequency]));
}

export function planGoal(goal: SavingsGoal, today: Date, payFrequency: PayFrequency): GoalPlan {
    const remaining = Math.max(0, goal.target - goal.saved);
    const target = parseIsoDate(goal.targetDate);
    const paychecksLeft = paychecksUntil(target, today, payFrequency);
    const perPaycheck = remaining / paychecksLeft;
    // Compared with the start of today, so a goal due today is not already late.
    const startOfToday = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    return {
        goal,
        remaining,
        paychecksLeft,
        perPaycheck,
        monthly: perPaycheck * PERIODS_PER_YEAR[payFrequency] / 12,
        overdue: target.getTime() < startOfToday.getTime() && remaining > 0,
    };
}

/** Paychecks in a usual month: 4 weekly, 2 every two weeks or twice a month, else 1. */
export function paychecksPerMonth(payFrequency: PayFrequency): number {
    return payFrequency === 'Weekly' ? 4 : payFrequency === 'BiWeekly' || payFrequency === 'SemiMonthly' ? 2 : 1;
}

/** Paid once a month or less, both modes come out the same, so those budgets always plan by due date. */
export function budgetMode(budget: Pick<Budget, 'mode'>, payFrequency: PayFrequency): BudgetMode {
    return paychecksPerMonth(payFrequency) > 1 && budget.mode === 'split' ? 'split' : 'dueDate';
}

export function modeLabel(mode: BudgetMode, payFrequency: PayFrequency): string {
    if (mode === 'dueDate') {
        return 'By due date';
    }
    return payFrequency === 'Weekly' ? 'A quarter each paycheck' : 'Half each paycheck';
}

export function summarizeBudget(budget: Pick<Budget, 'items' | 'goals' | 'mode'>, netYearly: number, payFrequency: PayFrequency, today = new Date()): BudgetSummary {
    const periods = PERIODS_PER_YEAR[payFrequency];
    const mode = budgetMode(budget, payFrequency);
    const checksPerYear = mode === 'split' ? paychecksPerMonth(payFrequency) * 12 : periods;
    const included = budget.items.filter(i => i.included);
    const excluded = budget.items.filter(i => !i.included);
    const itemsYearly = included.reduce((sum, i) => sum + itemYearly(i), 0);
    const goals = budget.goals.filter(g => g.included).map(g => planGoal(g, today, payFrequency));
    const goalsYearly = goals.reduce((sum, g) => sum + g.perPaycheck * periods, 0);
    const totalYearly = itemsYearly + goalsYearly;
    const leftYearly = netYearly - totalYearly;

    const byCategory = new Map<string, number>();
    for (const item of included) {
        byCategory.set(item.category, (byCategory.get(item.category) ?? 0) + itemYearly(item));
    }
    if (goalsYearly > 0) {
        byCategory.set('Savings goals', (byCategory.get('Savings goals') ?? 0) + goalsYearly);
    }
    const categories = [...byCategory.entries()]
        .map(([category, yearly]) => ({
            category,
            monthly: yearly / 12,
            perPaycheck: yearly / checksPerYear,
            share: totalYearly > 0 ? yearly / totalYearly * 100 : 0,
        }))
        .sort((a, b) => b.monthly - a.monthly);

    return {
        payFrequency,
        mode,
        periodsPerYear: periods,
        checksPerYear,
        netYearly,
        netPerPaycheck: netYearly / periods,
        itemsYearly,
        goalsYearly,
        totalYearly,
        totalMonthly: totalYearly / 12,
        totalPerPaycheck: totalYearly / checksPerYear,
        leftYearly,
        leftMonthly: leftYearly / 12,
        leftPerPaycheck: netYearly / periods - totalYearly / checksPerYear,
        percentOfNet: netYearly > 0 ? totalYearly / netYearly * 100 : 0,
        excludedCount: excluded.length,
        excludedMonthly: excluded.reduce((sum, i) => sum + itemMonthly(i), 0),
        categories,
        goals,
    };
}

function lastDayOfMonth(year: number, month: number): number {
    return new Date(year, month + 1, 0).getDate();
}

function addDays(date: Date, days: number): Date {
    return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

function daysBetween(a: Date, b: Date): number {
    return Math.round((Date.UTC(b.getFullYear(), b.getMonth(), b.getDate()) - Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())) / 86_400_000);
}

const isLastDay = (d: Date) => d.getDate() === lastDayOfMonth(d.getFullYear(), d.getMonth());

/**
 * The two days of the month someone paid twice a month gets paid, worked out from one known
 * payday. `null` second day means "the last day of the month".
 *   15th or a month's last day -> 15th and last day (the most common schedule)
 *   1st -> 1st and 15th
 *   any other day up to the 15th (say the 5th) -> that day and 15 days later (the 20th)
 *   a later day (say the 20th) -> 15 days earlier and that day
 */
export function semiMonthlyDays(anchor: Date | null): [number, number | null] {
    if (!anchor) {
        return [15, null];
    }
    const day = anchor.getDate();
    if (day === 15 || isLastDay(anchor)) {
        return [15, null];
    }
    if (day === 1) {
        return [1, 15];
    }
    return day < 15 ? [day, day + 15] : [day - 15, day];
}

/**
 * Every payday between `from` and `until` (inclusive), given any one known payday `anchor`, which
 * can be before, inside or after the range. Weekly and every-two-weeks count days from the anchor;
 * twice a month uses `semiMonthlyDays`; monthly keeps the anchor's day (or the last day when the
 * anchor is a month end or the month is shorter); yearly keeps the date.
 */
export function paydaysBetween(anchor: Date, payFrequency: PayFrequency, from: Date, until: Date): Date[] {
    const result: Date[] = [];
    if (until.getTime() < from.getTime()) {
        return result;
    }
    if (payFrequency === 'Weekly' || payFrequency === 'BiWeekly') {
        const step = payFrequency === 'Weekly' ? 7 : 14;
        const k = Math.ceil(daysBetween(anchor, from) / step);
        for (let d = addDays(anchor, k * step); d.getTime() <= until.getTime(); d = addDays(d, step)) {
            result.push(d);
        }
        return result;
    }

    const [first, second] = semiMonthlyDays(anchor);
    const day = anchor.getDate();
    const monthEnd = isLastDay(anchor);
    const push = (d: Date) => { if (d.getTime() >= from.getTime() && d.getTime() <= until.getTime()) result.push(d); };
    for (let y = from.getFullYear(), m = from.getMonth(); new Date(y, m, 1).getTime() <= until.getTime(); m++) {
        if (m > 11) { m = 0; y++; }
        const last = lastDayOfMonth(y, m);
        if (payFrequency === 'SemiMonthly') {
            push(new Date(y, m, Math.min(first, last)));
            push(new Date(y, m, second === null ? last : Math.min(second, last)));
        } else if (payFrequency === 'Monthly') {
            push(new Date(y, m, monthEnd ? last : Math.min(day, last)));
        } else if (m === anchor.getMonth()) {
            push(new Date(y, m, Math.min(day, last)));
        }
    }
    return result;
}

/** Paydays from `firstPayday` until `until` (inclusive). */
export function paydays(firstPayday: Date, payFrequency: PayFrequency, until: Date): Date[] {
    return paydaysBetween(firstPayday, payFrequency, firstPayday, until);
}

/**
 * The next payday on or after `today`, from a payday the user entered. A date already in the past
 * rolls forward by the pay schedule, so it never needs updating.
 */
export function nextPayday(anchor: Date, payFrequency: PayFrequency, today = new Date()): Date {
    const start = new Date(today.getFullYear(), today.getMonth(), today.getDate());
    if (anchor.getTime() >= start.getTime()) {
        return anchor;
    }
    const until = new Date(start.getFullYear() + 1, start.getMonth(), start.getDate());
    return paydaysBetween(anchor, payFrequency, start, until)[0] ?? anchor;
}

/** "1st paycheck", "Last paycheck" — the label for an item's `paycheck` value. */
export function paycheckLabel(paycheck: number): string {
    return paycheck === -1 ? 'Last paycheck' : `${ordinal(paycheck)} paycheck`;
}

export function ordinal(n: number): string {
    const suffix = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th';
    return `${n}${suffix}`;
}

const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

/** How many months apart the payments of a bill are; undefined for spending with no due date. */
const MONTHS_APART: Partial<Record<Frequency, number>> = { Monthly: 1, Quarterly: 3, SemiAnnually: 6, Annually: 12 };

/** Bills that can be given a due month (monthly ones are due every month). */
export function takesDueMonth(frequency: Frequency): boolean {
    return frequency === 'Quarterly' || frequency === 'SemiAnnually' || frequency === 'Annually';
}

/**
 * Whether a bill is due in `month` (1-12): every month for monthly bills, every 3, 6 or 12 months
 * from `dueMonth` for the others. Weekly spending and bills without a due month have no schedule.
 */
export function dueInMonth(item: Pick<BudgetItem, 'frequency' | 'dueMonth'>, month: number): boolean {
    const step = MONTHS_APART[item.frequency];
    if (step === 1) {
        return true;
    }
    if (!step || !item.dueMonth) {
        return false;
    }
    return ((month - item.dueMonth) % step + step) % step === 0;
}

/** The months (1-12) a bill is due in, earliest first. */
export function dueMonths(item: Pick<BudgetItem, 'frequency' | 'dueMonth'>): number[] {
    return Array.from({ length: 12 }, (_, i) => i + 1).filter(m => dueInMonth(item, m));
}

/** "Due 1st", "2nd paycheck", "March · due 15th", "Sometime in March", or '' when there is no schedule. */
export function scheduleLabel(item: BudgetItem): string {
    const when = item.dueDay ? `due ${ordinal(item.dueDay)}` : item.paycheck ? paycheckLabel(item.paycheck) : '';
    let label: string;
    if (item.frequency === 'Monthly') {
        label = when ? when[0].toUpperCase() + when.slice(1) : '';
    } else if (takesDueMonth(item.frequency) && item.dueMonth) {
        const months = dueMonths(item);
        const names = months.length === 1 ? MONTH_NAMES[months[0] - 1] : months.map(m => MONTH_NAMES[m - 1].slice(0, 3)).join(', ');
        label = when ? `${names} · ${when}` : `Sometime in ${names}`;
    } else {
        return '';
    }
    const early = item.payEarly ?? 0;
    return early ? `${label} · ${early} paycheck${early > 1 ? 's' : ''} early` : label;
}

/**
 * `due`: a set due day. `paycheck`: paid from a set paycheck of the month. `window`: due sometime
 * in a month, planned on that month's first paycheck. `split`: a monthly bill with no date, shared
 * by that month's paychecks. `spread`: weekly or other spending with no due date, the same from
 * every paycheck. `goals`: savings goals.
 */
export type PlanLineKind = 'due' | 'paycheck' | 'window' | 'split' | 'spread' | 'goals';

export interface PlanLine {
    /** null for the savings goals line. */
    item: BudgetItem | null;
    name: string;
    kind: PlanLineKind;
    amount: number;
    /**
     * When it has to be paid: the due day, the paycheck for a "2nd paycheck" bill, or the last day
     * of the month for a bill due sometime that month. null for split and spread lines.
     */
    dueDate: Date | null;
    /** The month of the bill ('yyyy-mm') for bills that can be marked paid, else null. */
    occurrence: string | null;
    payment: Payment | null;
    /** Marked paid after its due date. */
    late: boolean;
    /** Moved to an earlier paycheck by the item's `payEarly`. */
    early: boolean;
    /** For a bill due sometime in a month: the paydays left in that month it could come from. */
    options: Date[];
}

export interface PlannedPaycheck {
    payday: Date;
    lines: PlanLine[];
    /** What this paycheck pays that is not marked paid. */
    due: number;
    /** What to set aside from this paycheck: `due` by due date, the monthly share when split. */
    setAside: number;
    /** Take-home pay minus `setAside`. */
    left: number;
    /** A 3rd every-two-weeks or 5th weekly paycheck in its month. Split budgets set nothing aside from it. */
    extra: boolean;
}

export interface UnpaidBill extends PlanLine {
    /** The due date has passed. Otherwise it is due before the next payday. */
    overdue: boolean;
}

export interface CashEvent {
    date: Date;
    name: string;
    /** Positive for money set aside, negative for a bill paid. */
    amount: number;
    /** Balance after it, starting from the money already set aside. */
    balance: number;
}

/** The money set aside for bills, followed through every paycheck and bill. */
export interface CashCheck {
    /** Money already set aside, from the budget; 0 when not entered. */
    start: number;
    entered: boolean;
    /** The least that has to be set aside now so the balance never goes below zero. */
    cushion: number;
    /** How much the money already set aside is short of `cushion`. */
    shortBy: number;
    /** Lowest balance, starting from `start`. */
    lowest: number;
    /** When the balance is lowest and the bill that takes it there; null when it never dips. */
    lowestOn: Date | null;
    lowestWhat: string;
    events: CashEvent[];
}

/** Paying a bill one paycheck early to even out two paychecks. */
export interface EvenOut {
    item: BudgetItem;
    amount: number;
    dueDate: Date | null;
    from: Date;
    to: Date;
    before: [number, number];
    after: [number, number];
}

export interface BudgetPlan {
    mode: BudgetMode;
    /** Every paycheck from the first payday, `months` months ahead. */
    paychecks: PlannedPaycheck[];
    /** Bills due this month before the first payday and not marked paid. */
    unpaid: UnpaidBill[];
    cash: CashCheck;
    /** By due date only: bills to pay a paycheck early when one paycheck carries much more than the one before. */
    evenOut: EvenOut[];
    /** Set aside from each paycheck when split. */
    splitPerPaycheck: number;
}

export interface PlanOptions {
    firstPayday: Date;
    payFrequency: PayFrequency;
    netYearly: number;
    today?: Date;
    /** How far ahead to plan and check the balance. */
    months?: number;
}

/** A paycheck counts as lopsided when it carries more than this share of it and the one before. */
const LOPSIDED = 0.65;
/** "Even it out" looks at this many months of paychecks, the part shown first. */
const EVEN_OUT_MONTHS = 2;

const monthKey = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`;

/**
 * Works out what each paycheck pays and sets aside, from the first payday `months` ahead.
 *
 * A bill with a due day goes on the last payday on or before it; "2nd paycheck" bills on that
 * paycheck of the month (the last one in a month with fewer); bills due sometime in a month on
 * its first paycheck; monthly bills with no date are shared by the month's paychecks; other
 * spending is the same from every paycheck. `payEarly` moves a bill to an earlier paycheck.
 *
 * By due date, each paycheck sets aside what it pays. Split, each usual paycheck sets aside the
 * same share of the monthly total and an extra paycheck sets aside nothing; the running balance
 * then shows whether money is there when each bill is due, and how much has to be set aside now.
 */
export function planBudget(budget: Pick<Budget, 'items' | 'goals' | 'mode' | 'setAside' | 'payments' | 'hiddenSuggestions'>, o: PlanOptions): BudgetPlan {
    const now = o.today ?? new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const first = o.firstPayday;
    const months = o.months ?? 12;
    const mode = budgetMode(budget, o.payFrequency);
    const periods = PERIODS_PER_YEAR[o.payFrequency];
    const perMonth = paychecksPerMonth(o.payFrequency);
    const netPerPaycheck = o.netYearly / periods;
    const until = new Date(first.getFullYear(), first.getMonth() + months, first.getDate() - 1);
    const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
    const t = (d: Date) => d.getTime();

    // Every payday from the start of this month to the end of the last month planned: "2nd
    // paycheck", the last paycheck of a month and extra paychecks need whole months.
    const allDays = paydaysBetween(first, o.payFrequency, new Date(Math.min(t(monthStart), t(first))), new Date(until.getFullYear(), until.getMonth() + 1, 0));
    const inMonth = new Map<string, Date[]>();
    for (const d of allDays) {
        const key = monthKey(d.getFullYear(), d.getMonth());
        inMonth.set(key, [...inMonth.get(key) ?? [], d]);
    }
    const paychecks: PlannedPaycheck[] = allDays.filter(d => t(d) >= t(first) && t(d) <= t(until)).map(payday => ({
        payday,
        lines: [],
        due: 0,
        setAside: 0,
        left: 0,
        extra: inMonth.get(monthKey(payday.getFullYear(), payday.getMonth()))!.findIndex(d => t(d) === t(payday)) >= perMonth,
    }));
    const indexOf = (payday: Date) => paychecks.findIndex(p => t(p.payday) === t(payday));

    const payments = new Map((budget.payments ?? []).map(p => [`${p.itemId}|${p.occurrence}`, p]));
    const unpaid: UnpaidBill[] = [];
    const line = (item: BudgetItem | null, kind: PlanLineKind, amount: number, dueDate: Date | null = null, occurrence: string | null = null): PlanLine => {
        const payment = item && occurrence ? payments.get(`${item.id}|${occurrence}`) ?? null : null;
        return {
            item, name: item?.name ?? 'Savings goals', kind, amount, dueDate, occurrence, payment,
            late: !!payment && !!dueDate && payment.paidOn > toIsoDate(dueDate), early: false, options: [],
        };
    };
    /** Puts a dated bill on paycheck `index`, or `payEarly` paychecks before it (never before the first). */
    const place = (l: PlanLine, index: number) => {
        const early = Math.min(2, Math.max(0, l.item?.payEarly ?? 0));
        const target = Math.max(0, index - early);
        l.early = target < index;
        paychecks[target].lines.push(l);
    };
    /** A bill whose paycheck is already past: listed as unpaid unless it was marked paid. */
    const missed = (l: PlanLine) => {
        if (!l.payment && l.dueDate && t(l.dueDate) >= t(monthStart)) {
            unpaid.push({ ...l, overdue: t(l.dueDate) < t(today) });
        }
    };

    const items = budget.items.filter(i => i.included);
    for (let y = monthStart.getFullYear(), m = monthStart.getMonth(); new Date(y, m, 1) <= until; m++) {
        if (m > 11) { m = 0; y++; }
        const key = monthKey(y, m);
        const days = inMonth.get(key) ?? [];
        const ahead = days.filter(d => t(d) >= t(first) && t(d) <= t(until));
        for (const item of items) {
            if (!MONTHS_APART[item.frequency] || !dueInMonth(item, m + 1)) {
                continue;
            }
            if (item.dueDay) {
                const dueDate = new Date(y, m, Math.min(item.dueDay, lastDayOfMonth(y, m)));
                if (t(dueDate) > t(until)) {
                    continue;
                }
                const l = line(item, 'due', item.amount, dueDate, key);
                let index = paychecks.length - 1;
                while (index >= 0 && t(paychecks[index].payday) > t(dueDate)) {
                    index--;
                }
                index >= 0 ? place(l, index) : missed(l);
            } else if (item.paycheck) {
                const payday = item.paycheck === -1 ? days.at(-1) : days[Math.min(item.paycheck, days.length) - 1];
                if (!payday || t(payday) > t(until)) {
                    continue;
                }
                const l = line(item, 'paycheck', item.amount, payday, key);
                t(payday) >= t(first) ? place(l, indexOf(payday)) : missed(l);
            } else if (item.frequency === 'Monthly') {
                for (const payday of ahead) {
                    paychecks[indexOf(payday)].lines.push(line(item, 'split', item.amount / days.length));
                }
            } else if (ahead.length) {
                const l = line(item, 'window', item.amount, new Date(y, m, lastDayOfMonth(y, m)), key);
                l.options = ahead;
                place(l, indexOf(ahead[0]));
            } else if (!days.some(d => t(d) > t(until))) {
                // No paycheck left this month to pay it from (past the plan's end is planned later).
                missed(line(item, 'window', item.amount, new Date(y, m, lastDayOfMonth(y, m)), key));
            }
        }
    }

    // Spending with no due date (and bills missing their due month) comes out of every paycheck.
    const spread = items.filter(i => !MONTHS_APART[i.frequency] || (takesDueMonth(i.frequency) && !i.dueMonth));
    const summary = summarizeBudget(budget, o.netYearly, o.payFrequency, today);
    const goalsPerPaycheck = summary.goalsYearly / periods;
    const splitPerPaycheck = summary.totalMonthly / perMonth;
    for (const p of paychecks) {
        for (const item of spread) {
            p.lines.push(line(item, 'spread', itemYearly(item) / periods));
        }
        if (goalsPerPaycheck > 0) {
            p.lines.push(line(null, 'goals', goalsPerPaycheck));
        }
        const order = (l: PlanLine) => l.dueDate ? t(l.dueDate) : Number.MAX_SAFE_INTEGER;
        p.lines.sort((a, b) => order(a) - order(b) || a.name.localeCompare(b.name));
        p.due = p.lines.filter(l => !l.payment).reduce((sum, l) => sum + l.amount, 0);
        p.setAside = mode === 'split' ? (p.extra ? 0 : splitPerPaycheck) : p.due;
        p.left = netPerPaycheck - p.setAside;
    }
    unpaid.sort((a, b) => t(a.dueDate!) - t(b.dueDate!) || a.name.localeCompare(b.name));

    return {
        mode,
        paychecks,
        unpaid,
        cash: checkCash(paychecks, unpaid, budget.setAside, today),
        evenOut: mode === 'dueDate' ? evenOut(paychecks, first, netPerPaycheck, new Set(budget.hiddenSuggestions ?? [])) : [],
        splitPerPaycheck,
    };
}

/**
 * Follows the money set aside: each paycheck adds its `setAside`, and each bill not marked paid
 * comes out on its due date (bills due before the first payday today, everything else on its
 * paycheck's payday). On the same day, money goes in before bills come out. Overdue bills are
 * left out: most were paid and just not marked, and they are listed to be marked either way.
 */
function checkCash(paychecks: PlannedPaycheck[], unpaid: UnpaidBill[], setAside: number | null | undefined, today: Date): CashCheck {
    const flows: { date: Date; name: string; amount: number }[] = [];
    for (const l of unpaid.filter(u => !u.overdue)) {
        flows.push({ date: today, name: l.name, amount: -l.amount });
    }
    for (const p of paychecks) {
        flows.push({ date: p.payday, name: 'Set aside from paycheck', amount: p.setAside });
        for (const l of p.lines.filter(l => !l.payment)) {
            flows.push({ date: l.kind === 'due' ? l.dueDate! : p.payday, name: l.name, amount: -l.amount });
        }
    }
    flows.sort((a, b) => a.date.getTime() - b.date.getTime() || b.amount - a.amount);

    const start = Math.max(0, setAside ?? 0);
    let balance = 0;
    let lowest = 0;
    let lowestAt = -1;
    const events: CashEvent[] = flows.map((f, i) => {
        balance += f.amount;
        if (balance < lowest - 0.005) {
            lowest = balance;
            lowestAt = i;
        }
        return { ...f, balance: start + balance };
    });
    const cushion = lowest < 0 ? -lowest : 0;
    return {
        start,
        entered: setAside !== null && setAside !== undefined,
        cushion,
        shortBy: Math.max(0, cushion - start),
        lowest: start + lowest,
        lowestOn: lowestAt >= 0 ? flows[lowestAt].date : null,
        lowestWhat: lowestAt >= 0 ? flows[lowestAt].name : '',
        events,
    };
}

/**
 * When a paycheck carries more than `LOPSIDED` of it and the one before (or more than take-home
 * pay), suggests the bill that, paid from the earlier paycheck instead, brings the two closest.
 * Paying early is always safe, so only later-to-earlier moves are suggested. Bills in `hidden`
 * are never suggested.
 */
function evenOut(paychecks: PlannedPaycheck[], first: Date, netPerPaycheck: number, hidden: Set<string>): EvenOut[] {
    const end = new Date(first.getFullYear(), first.getMonth() + EVEN_OUT_MONTHS, first.getDate() - 1).getTime();
    const shown = paychecks.filter(p => p.payday.getTime() <= end);
    const result: EvenOut[] = [];
    for (let i = 0; i + 1 < shown.length && result.length < 3; i++) {
        const a = shown[i].due;
        const b = shown[i + 1].due;
        if (b <= 0 || (b <= LOPSIDED * (a + b) && b <= netPerPaycheck)) {
            continue;
        }
        let best: PlanLine | null = null;
        for (const l of shown[i + 1].lines) {
            const movable = l.item && !hidden.has(l.item.id) && !l.payment && !l.early && (l.kind === 'due' || l.kind === 'paycheck' || l.kind === 'window');
            if (movable && !result.some(r => r.item.id === l.item!.id)
                && Math.abs(a + l.amount - (b - l.amount)) < Math.abs(a - b)
                && (!best || Math.abs(a + l.amount - (b - l.amount)) < Math.abs(a + best.amount - (b - best.amount)))) {
                best = l;
            }
        }
        if (best) {
            result.push({
                item: best.item!, amount: best.amount, dueDate: best.dueDate, from: shown[i + 1].payday, to: shown[i].payday,
                before: [a, b], after: [a + best.amount, b - best.amount],
            });
        }
    }
    return result;
}

/**
 * Months in the next `months` months that have an extra paycheck (3 every-two-weeks or 5 weekly).
 * The first month counts its paydays before `firstPayday` too, so its extra paycheck is not missed.
 */
export function extraPaycheckMonths(firstPayday: Date, payFrequency: PayFrequency, months = 12): { month: Date; paychecks: number }[] {
    if (payFrequency !== 'Weekly' && payFrequency !== 'BiWeekly') {
        return [];
    }
    const normal = payFrequency === 'Weekly' ? 4 : 2;
    const monthStart = new Date(firstPayday.getFullYear(), firstPayday.getMonth(), 1);
    const until = new Date(firstPayday.getFullYear(), firstPayday.getMonth() + months, 0);
    const counts = new Map<string, { month: Date; paychecks: number }>();
    for (const d of paydaysBetween(firstPayday, payFrequency, monthStart, until)) {
        const key = `${d.getFullYear()}-${d.getMonth()}`;
        const entry = counts.get(key) ?? { month: new Date(d.getFullYear(), d.getMonth(), 1), paychecks: 0 };
        entry.paychecks++;
        counts.set(key, entry);
    }
    return [...counts.values()].filter(c => c.paychecks > normal);
}
