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
    /** Day of the month a monthly bill is due (1-31), if known. */
    dueDay: number | null;
    /**
     * Instead of a due day: which paycheck of the month pays a monthly item. 1-4 for the first to
     * fourth, -1 for the last. Only one of `dueDay` and `paycheck` is set.
     */
    paycheck: number | null;
    included: boolean;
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
    periodsPerYear: number;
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

export function summarizeBudget(budget: Pick<Budget, 'items' | 'goals'>, netYearly: number, payFrequency: PayFrequency, today = new Date()): BudgetSummary {
    const periods = PERIODS_PER_YEAR[payFrequency];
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
            perPaycheck: yearly / periods,
            share: totalYearly > 0 ? yearly / totalYearly * 100 : 0,
        }))
        .sort((a, b) => b.monthly - a.monthly);

    return {
        payFrequency,
        periodsPerYear: periods,
        netYearly,
        netPerPaycheck: netYearly / periods,
        itemsYearly,
        goalsYearly,
        totalYearly,
        totalMonthly: totalYearly / 12,
        totalPerPaycheck: totalYearly / periods,
        leftYearly,
        leftMonthly: leftYearly / 12,
        leftPerPaycheck: leftYearly / periods,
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

export interface BillCoverage {
    item: BudgetItem;
    /** The due date, or for an item paid from a set paycheck, that paycheck's date. */
    dueDate: Date;
    /** The latest payday on or before the due date, or null if the bill is due before the first payday. */
    paycheck: Date | null;
}

export interface PaycheckPlan {
    payday: Date;
    bills: BillCoverage[];
    billsTotal: number;
}

/**
 * For each monthly bill with a due day, find the paycheck that has to cover it: the last payday on
 * or before the due date. Items set to a paycheck of the month ("2nd paycheck") go on that
 * paycheck; in a month with fewer paychecks they go on the last one. Looks `months` months ahead
 * from the first payday.
 */
export function planPaychecks(items: BudgetItem[], firstPayday: Date, payFrequency: PayFrequency, months = 2): { paychecks: PaycheckPlan[]; uncovered: BillCoverage[] } {
    const until = new Date(firstPayday.getFullYear(), firstPayday.getMonth() + months, firstPayday.getDate() - 1);
    const days = paydays(firstPayday, payFrequency, until);
    const paychecks: PaycheckPlan[] = days.map(payday => ({ payday, bills: [], billsTotal: 0 }));
    const uncovered: BillCoverage[] = [];

    const bills = items.filter(i => i.included && i.frequency === 'Monthly' && i.dueDay);
    const byPaycheck = items.filter(i => i.included && i.frequency === 'Monthly' && !i.dueDay && i.paycheck);
    for (let offset = 0; offset <= months; offset++) {
        const y = firstPayday.getFullYear();
        const m = firstPayday.getMonth() + offset;
        for (const item of bills) {
            const monthStart = new Date(y, m, 1);
            const dueDate = new Date(monthStart.getFullYear(), monthStart.getMonth(), Math.min(item.dueDay!, lastDayOfMonth(monthStart.getFullYear(), monthStart.getMonth())));
            if (dueDate.getTime() < firstPayday.getTime() || dueDate.getTime() > until.getTime()) {
                if (offset === 0 && dueDate.getTime() < firstPayday.getTime() && dueDate.getMonth() === firstPayday.getMonth()) {
                    uncovered.push({ item, dueDate, paycheck: null });
                }
                continue;
            }
            const plan = [...paychecks].reverse().find(p => p.payday.getTime() <= dueDate.getTime());
            if (plan) {
                plan.bills.push({ item, dueDate, paycheck: plan.payday });
                plan.billsTotal += item.amount;
            }
        }

        // Counting "1st, 2nd... paycheck" needs every payday of the month, including ones before
        // the first payday. Those already went out, so items set to them are skipped, not uncovered.
        const monthStart = new Date(y, m, 1);
        const inMonth = paydaysBetween(firstPayday, payFrequency, monthStart, new Date(monthStart.getFullYear(), monthStart.getMonth() + 1, 0));
        for (const item of byPaycheck) {
            const payday = item.paycheck === -1 ? inMonth.at(-1) : inMonth[Math.min(item.paycheck!, inMonth.length) - 1];
            const plan = payday && paychecks.find(p => p.payday.getTime() === payday.getTime());
            if (plan) {
                plan.bills.push({ item, dueDate: plan.payday, paycheck: plan.payday });
                plan.billsTotal += item.amount;
            }
        }
    }
    paychecks.forEach(p => p.bills.sort((a, b) => a.dueDate.getTime() - b.dueDate.getTime() || a.item.name.localeCompare(b.item.name)));
    return { paychecks, uncovered };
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
