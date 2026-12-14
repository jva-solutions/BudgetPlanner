import { Budget, BudgetItem, budgetMode, dueMonths, extraPaycheckMonths, itemMonthly, nextPayday, paydays, paydaysBetween, planBudget, planGoal, scheduleLabel, semiMonthlyDays, summarizeBudget, toIsoDate } from './budget';

const item = (o: Partial<BudgetItem>): BudgetItem => ({
    id: Math.random().toString(), name: 'x', amount: 0, frequency: 'Monthly', category: 'Other', dueDay: null, paycheck: null, included: true, ...o,
});

describe('budget summary', () => {
    it('converts every frequency through yearly totals', () => {
        expect(itemMonthly({ amount: 100, frequency: 'Weekly' })).toBeCloseTo(5200 / 12, 6);
        expect(itemMonthly({ amount: 600, frequency: 'SemiAnnually' })).toBe(100);
        expect(itemMonthly({ amount: 1200, frequency: 'Annually' })).toBe(100);
    });

    it('totals included items per paycheck and reports what is left', () => {
        const s = summarizeBudget({
            items: [
                item({ amount: 1300, category: 'Housing' }),
                item({ amount: 50, frequency: 'Weekly', category: 'Food' }),
                item({ amount: 999, included: false }),
            ],
            goals: [],
        }, 52000, 'BiWeekly');
        expect(s.itemsYearly).toBe(1300 * 12 + 50 * 52);
        expect(s.netPerPaycheck).toBe(2000);
        expect(s.totalPerPaycheck).toBeCloseTo((15600 + 2600) / 26, 6);
        expect(s.leftPerPaycheck).toBeCloseTo(2000 - 700, 6);
        expect(s.excludedCount).toBe(1);
        expect(s.excludedMonthly).toBe(999);
        expect(s.categories[0].category).toBe('Housing');
        expect(s.percentOfNet).toBeCloseTo(35, 6);
    });

    it('spreads a savings goal over the paychecks left', () => {
        const plan = planGoal({ id: 'g', name: 'Trip', target: 2600, saved: 0, targetDate: '2028-01-01', included: true },
            new Date(2027, 0, 1), 'BiWeekly');
        expect(plan.paychecksLeft).toBe(26);
        expect(plan.perPaycheck).toBe(100);
        expect(plan.overdue).toBe(false);
        const late = planGoal({ id: 'g', name: 'Late', target: 500, saved: 100, targetDate: '2026-01-01', included: true },
            new Date(2027, 0, 1), 'Monthly');
        expect(late.overdue).toBe(true);
        expect(late.perPaycheck).toBe(400);
    });

    it('does not call a goal due today overdue', () => {
        const plan = planGoal({ id: 'g', name: 'Today', target: 100, saved: 0, targetDate: '2027-03-10', included: true },
            new Date(2027, 2, 10, 18, 30), 'BiWeekly');
        expect(plan.overdue).toBe(false);
    });
});

describe('paycheck planning', () => {
    it('lists paydays for each frequency', () => {
        const until = new Date(2027, 1, 28);
        expect(paydays(new Date(2027, 0, 1), 'BiWeekly', until).map(toIsoDate))
            .toEqual(['2027-01-01', '2027-01-15', '2027-01-29', '2027-02-12', '2027-02-26']);
        expect(paydays(new Date(2027, 0, 15), 'SemiMonthly', until).map(toIsoDate))
            .toEqual(['2027-01-15', '2027-01-31', '2027-02-15', '2027-02-28']);
        expect(paydays(new Date(2027, 0, 31), 'Monthly', new Date(2027, 2, 31)).map(toIsoDate))
            .toEqual(['2027-01-31', '2027-02-28', '2027-03-31']);
    });

    it('finds months with a third paycheck', () => {
        const months = extraPaycheckMonths(new Date(2027, 0, 1), 'BiWeekly', 12);
        expect(months.map(m => toIsoDate(m.month))).toEqual(['2027-01-01', '2027-07-01', '2027-12-01']);
        expect(extraPaycheckMonths(new Date(2027, 0, 1), 'Monthly')).toEqual([]);
    });

    it('counts paydays earlier in the first month when finding extra paychecks', () => {
        // Paid Jan 1, 15 and 29; the next payday is the 15th, but January still has three.
        const months = extraPaycheckMonths(new Date(2027, 0, 15), 'BiWeekly', 12);
        expect(months.map(m => `${toIsoDate(m.month)} ${m.paychecks}`)).toEqual(['2027-01-01 3', '2027-07-01 3', '2027-12-01 3']);
    });

    it('works out twice-a-month paydays from the date entered', () => {
        expect(semiMonthlyDays(null)).toEqual([15, null]);
        expect(semiMonthlyDays(new Date(2027, 0, 15))).toEqual([15, null]);
        expect(semiMonthlyDays(new Date(2027, 0, 31))).toEqual([15, null]);
        expect(semiMonthlyDays(new Date(2027, 1, 28))).toEqual([15, null]);
        expect(semiMonthlyDays(new Date(2027, 0, 1))).toEqual([1, 15]);
        expect(semiMonthlyDays(new Date(2027, 0, 5))).toEqual([5, 20]);
        expect(semiMonthlyDays(new Date(2027, 0, 20))).toEqual([5, 20]);
        expect(paydays(new Date(2027, 0, 1), 'SemiMonthly', new Date(2027, 1, 28)).map(toIsoDate))
            .toEqual(['2027-01-01', '2027-01-15', '2027-02-01', '2027-02-15']);
        expect(paydays(new Date(2027, 0, 14), 'SemiMonthly', new Date(2027, 1, 28)).map(toIsoDate))
            .toEqual(['2027-01-14', '2027-01-29', '2027-02-14', '2027-02-28']);
    });

    it('finds paydays in any range from one known payday, before or after it', () => {
        const anchor = new Date(2027, 0, 8);
        expect(paydaysBetween(anchor, 'BiWeekly', new Date(2026, 11, 1), new Date(2026, 11, 31)).map(toIsoDate))
            .toEqual(['2026-12-11', '2026-12-25']);
        expect(paydaysBetween(anchor, 'Weekly', new Date(2027, 1, 1), new Date(2027, 1, 10)).map(toIsoDate))
            .toEqual(['2027-02-05']);
        expect(paydaysBetween(new Date(2027, 0, 31), 'Monthly', new Date(2027, 3, 1), new Date(2027, 4, 31)).map(toIsoDate))
            .toEqual(['2027-04-30', '2027-05-31']);
    });

    it('rolls a past payday forward to the next one', () => {
        const today = new Date(2027, 2, 10);
        expect(toIsoDate(nextPayday(new Date(2027, 0, 8), 'BiWeekly', today))).toBe('2027-03-19');
        expect(toIsoDate(nextPayday(new Date(2027, 0, 15), 'SemiMonthly', today))).toBe('2027-03-15');
        expect(toIsoDate(nextPayday(new Date(2027, 0, 31), 'Monthly', today))).toBe('2027-03-31');
        expect(toIsoDate(nextPayday(new Date(2027, 2, 10), 'Weekly', today))).toBe('2027-03-10');
        // A future date is kept: it is the next payday.
        expect(toIsoDate(nextPayday(new Date(2027, 3, 2), 'BiWeekly', today))).toBe('2027-04-02');
    });
});

type PlanBudget = Pick<Budget, 'items' | 'goals' | 'mode' | 'setAside' | 'payments' | 'hiddenSuggestions'>;
const budget = (items: BudgetItem[], o: Partial<PlanBudget> = {}): PlanBudget => ({ items, goals: [], ...o });
// Every two weeks from Fri Jan 8, 2027 (today): Jan 8, 22 | Feb 5, 19 | Mar 5, 19 | Apr 2, 16, 30 ...
const JAN_8 = new Date(2027, 0, 8);
const plan = (b: PlanBudget, months = 2, o: { today?: Date; netYearly?: number } = {}) =>
    planBudget(b, { firstPayday: JAN_8, payFrequency: 'BiWeekly', netYearly: o.netYearly ?? 52000, today: o.today ?? JAN_8, months });
const lines = (p: ReturnType<typeof plan>, iso: string) => p.paychecks.find(c => toIsoDate(c.payday) === iso)!.lines.map(l => l.name);

describe('bill schedules', () => {
    it('works out the months a bill is due in from its first due month', () => {
        expect(dueMonths({ frequency: 'Quarterly', dueMonth: 2 })).toEqual([2, 5, 8, 11]);
        expect(dueMonths({ frequency: 'SemiAnnually', dueMonth: 9 })).toEqual([3, 9]);
        expect(dueMonths({ frequency: 'Annually', dueMonth: 3 })).toEqual([3]);
        expect(dueMonths({ frequency: 'Monthly' })).toHaveLength(12);
        expect(dueMonths({ frequency: 'Annually', dueMonth: null })).toEqual([]);
        expect(dueMonths({ frequency: 'Weekly', dueMonth: 3 })).toEqual([]);
    });

    it('describes when a bill is paid', () => {
        expect(scheduleLabel(item({ dueDay: 1 }))).toBe('Due 1st');
        expect(scheduleLabel(item({ paycheck: -1 }))).toBe('Last paycheck');
        expect(scheduleLabel(item({}))).toBe('');
        expect(scheduleLabel(item({ frequency: 'Annually', dueMonth: 3 }))).toBe('Sometime in March');
        expect(scheduleLabel(item({ frequency: 'Annually', dueMonth: 3, dueDay: 15 }))).toBe('March · due 15th');
        expect(scheduleLabel(item({ frequency: 'Quarterly', dueMonth: 1, paycheck: 2 }))).toBe('Jan, Apr, Jul, Oct · 2nd paycheck');
        expect(scheduleLabel(item({ dueDay: 30, payEarly: 1 }))).toBe('Due 30th · 1 paycheck early');
        expect(scheduleLabel(item({ frequency: 'Weekly' }))).toBe('');
    });

    it('only lets budgets paid more than once a month split', () => {
        expect(budgetMode({ mode: 'split' }, 'BiWeekly')).toBe('split');
        expect(budgetMode({ mode: 'split' }, 'Monthly')).toBe('dueDate');
        expect(budgetMode({}, 'Weekly')).toBe('dueDate');
    });
});

describe('budget plan by due date', () => {
    it('puts each bill on the last paycheck on or before its due date', () => {
        const rent = item({ name: 'Rent', amount: 1200, dueDay: 1 });
        const phone = item({ name: 'Phone', amount: 60, dueDay: 20 });
        const p = plan(budget([rent, phone]), 1);
        // Phone due Jan 20 -> Jan 8. Rent due Feb 1 -> Jan 22. January's rent (Jan 1) was due before the first payday.
        expect(p.paychecks.map(c => toIsoDate(c.payday))).toEqual(['2027-01-08', '2027-01-22', '2027-02-05']);
        expect(lines(p, '2027-01-08')).toEqual(['Phone']);
        expect(lines(p, '2027-01-22')).toEqual(['Rent']);
        expect(p.paychecks[1].due).toBe(1200);
        expect(p.paychecks[1].setAside).toBe(1200);
        expect(p.paychecks[1].left).toBe(800);
        expect(p.unpaid.map(b => [b.name, toIsoDate(b.dueDate!), b.overdue])).toEqual([['Rent', '2027-01-01', true]]);
        // Overdue: most likely paid and not marked, so the running balance leaves it out.
        expect(p.cash.cushion).toBe(0);
    });

    it('pays bills due before the first payday from money already set aside', () => {
        const rent = item({ name: 'Rent', amount: 1200, dueDay: 5 });
        // Today Jan 2, first payday Jan 8: rent on the 5th is due before it, not overdue.
        const p = plan(budget([rent]), 1, { today: new Date(2027, 0, 2) });
        expect(p.unpaid.map(b => [b.name, b.overdue])).toEqual([['Rent', false]]);
        expect(p.cash.cushion).toBe(1200);
    });

    it('puts items on the paycheck of the month they are paid from', () => {
        const rent = item({ name: 'Rent', amount: 1200, paycheck: 1 });
        const car = item({ name: 'Car', amount: 300, paycheck: 2 });
        const extra = item({ name: 'Savings', amount: 100, paycheck: -1 });
        const later = item({ name: 'Gym', amount: 40, paycheck: 3 });
        const p = plan(budget([rent, car, extra, later]));
        expect(p.paychecks.map(c => toIsoDate(c.payday))).toEqual(['2027-01-08', '2027-01-22', '2027-02-05', '2027-02-19', '2027-03-05']);
        expect(lines(p, '2027-01-08')).toEqual(['Rent']);
        // Only two paychecks in January, so "3rd" falls back to the last one.
        expect(lines(p, '2027-01-22')).toEqual(['Car', 'Gym', 'Savings']);
        expect(lines(p, '2027-02-05')).toEqual(['Rent']);
        expect(lines(p, '2027-03-05')).toEqual(['Rent']);
        expect(p.unpaid).toEqual([]);
    });

    it('lists a bill whose paycheck this month already went out as unpaid', () => {
        const rent = item({ name: 'Rent', amount: 1200, paycheck: 1 });
        const p = planBudget(budget([rent]), { firstPayday: new Date(2027, 0, 22), payFrequency: 'BiWeekly', netYearly: 52000, today: new Date(2027, 0, 20), months: 1 });
        expect(p.paychecks.map(c => [toIsoDate(c.payday), c.lines.map(l => l.name)])).toEqual([
            ['2027-01-22', []], ['2027-02-05', ['Rent']], ['2027-02-19', []],
        ]);
        expect(p.unpaid.map(b => [b.name, toIsoDate(b.dueDate!), b.overdue])).toEqual([['Rent', '2027-01-08', true]]);
    });

    it('plans a bill due sometime in a month on that month\'s first paycheck', () => {
        const registration = item({ name: 'Registration', amount: 120, frequency: 'Annually', dueMonth: 3 });
        const p = plan(budget([registration]), 3);
        const line = p.paychecks.flatMap(c => c.lines).find(l => l.name === 'Registration')!;
        expect(lines(p, '2027-03-05')).toEqual(['Registration']);
        expect(line.kind).toBe('window');
        expect(toIsoDate(line.dueDate!)).toBe('2027-03-31');
        expect(line.options.map(toIsoDate)).toEqual(['2027-03-05', '2027-03-19']);
        expect(line.occurrence).toBe('2027-03');
    });

    it('puts a quarterly bill with a due day in each of its months', () => {
        const insurance = item({ name: 'Insurance', amount: 300, frequency: 'Quarterly', dueMonth: 2, dueDay: 15 });
        const p = plan(budget([insurance]), 6);
        const placed = p.paychecks.filter(c => c.lines.length).map(c => toIsoDate(c.payday));
        // Due Feb 15 and May 15 -> paid from Feb 5 and May 14.
        expect(placed).toEqual(['2027-02-05', '2027-05-14']);
    });

    it('shares a monthly bill with no date between the month\'s paychecks', () => {
        const groceries = item({ name: 'Groceries', amount: 600 });
        const p = plan(budget([groceries]), 4);
        const amount = (iso: string) => p.paychecks.find(c => toIsoDate(c.payday) === iso)!.lines[0].amount;
        expect(amount('2027-01-08')).toBe(300);
        // April has three paychecks.
        expect(amount('2027-04-02')).toBe(200);
        expect(amount('2027-04-30')).toBe(200);
    });

    it('takes weekly spending and savings goals from every paycheck', () => {
        const gas = item({ name: 'Gas', amount: 50, frequency: 'Weekly' });
        const insurance = item({ name: 'No month', amount: 260, frequency: 'Annually' });
        const p = plan(budget([gas, insurance], { goals: [{ id: 'g', name: 'Trip', target: 2600, saved: 0, targetDate: '2028-01-08', included: true }] }), 1);
        expect(p.paychecks[0].lines.map(l => [l.name, l.kind, l.amount])).toEqual([
            ['Gas', 'spread', 100], ['No month', 'spread', 10], ['Savings goals', 'goals', 100],
        ]);
    });

    it('moves a bill to an earlier paycheck with payEarly', () => {
        const car = item({ name: 'Car', amount: 300, dueDay: 30, payEarly: 1 });
        const p = plan(budget([car]), 1);
        expect(lines(p, '2027-01-08')).toEqual(['Car']);
        expect(p.paychecks[0].lines[0].early).toBe(true);
    });

    it('keeps payments and leaves paid bills out of what a paycheck sets aside', () => {
        const rent = item({ id: 'rent', name: 'Rent', amount: 1200, dueDay: 1 });
        const phone = item({ id: 'phone', name: 'Phone', amount: 100, dueDay: 20 });
        const p = plan(budget([rent, phone], {
            payments: [
                { id: 'a', itemId: 'rent', occurrence: '2027-01', paidOn: '2027-01-01', amount: 1200 },
                { id: 'b', itemId: 'phone', occurrence: '2027-01', paidOn: '2027-01-21', amount: 95 },
            ],
        }), 1);
        expect(p.unpaid).toEqual([]);
        const phoneLine = p.paychecks[0].lines[0];
        expect(phoneLine.payment?.amount).toBe(95);
        expect(phoneLine.late).toBe(true);
        expect(p.paychecks[0].due).toBe(0);
        expect(p.cash.cushion).toBe(0);
    });

    it('suggests paying a bill early when one paycheck carries most of the bills', () => {
        const phone = item({ name: 'Phone', amount: 100, dueDay: 20 });
        const rent = item({ name: 'Rent', amount: 1200, dueDay: 1 });
        const car = item({ name: 'Car', amount: 300, dueDay: 30 });
        const p = plan(budget([phone, rent, car]));
        // Jan 8 pays Phone ($100); Jan 22 pays Rent (Feb 1) and Car ($1,500). Moving Car evens them most.
        const first = p.evenOut[0];
        expect(first.item.name).toBe('Car');
        expect([toIsoDate(first.from), toIsoDate(first.to)]).toEqual(['2027-01-22', '2027-01-08']);
        expect(first.before).toEqual([100, 1500]);
        expect(first.after).toEqual([400, 1200]);
    });

    it('never suggests a bill the user hid', () => {
        const phone = item({ id: 'phone', name: 'Phone', amount: 100, dueDay: 20 });
        const rent = item({ id: 'rent', name: 'Rent', amount: 1200, dueDay: 1 });
        const car = item({ id: 'car', name: 'Car', amount: 300, dueDay: 30 });
        const p = plan(budget([phone, rent, car], { hiddenSuggestions: ['car'] }));
        expect(p.evenOut.map(e => e.item.name)).not.toContain('Car');
        // The next best bill for the same two paychecks is suggested instead.
        expect(p.evenOut[0].item.name).toBe('Rent');
    });

    it('does not suggest anything when the paychecks are close', () => {
        const p = plan(budget([item({ name: 'A', amount: 500, dueDay: 10 }), item({ name: 'B', amount: 500, dueDay: 25 })]));
        expect(p.evenOut).toEqual([]);
    });
});

describe('budget plan split by paycheck', () => {
    const rent = item({ name: 'Rent', amount: 1200, dueDay: 10 });
    const other = item({ name: 'Other', amount: 600, dueDay: 25 });

    it('sets aside half the monthly budget from each paycheck and nothing from an extra one', () => {
        const p = plan(budget([rent, other], { mode: 'split' }), 4);
        expect(p.mode).toBe('split');
        expect(p.splitPerPaycheck).toBe(900);
        expect(p.paychecks.map(c => [toIsoDate(c.payday), c.setAside, c.extra])).toContainEqual(['2027-04-30', 0, true]);
        expect(p.paychecks[0].setAside).toBe(900);
        expect(p.paychecks[0].left).toBe(1100);
        expect(p.evenOut).toEqual([]);
    });

    it('finds the cushion needed when a bill comes before enough is set aside', () => {
        // Jan 8 +900, Jan 10 rent -1,200 -> 300 short.
        const p = plan(budget([rent, other], { mode: 'split' }), 3);
        expect(p.cash.cushion).toBeCloseTo(300, 6);
        expect(p.cash.entered).toBe(false);
        expect(toIsoDate(p.cash.lowestOn!)).toBe('2027-01-10');
        expect(p.cash.lowestWhat).toBe('Rent');
    });

    it('compares the cushion with the money already set aside', () => {
        const short = plan(budget([rent, other], { mode: 'split', setAside: 100 }), 3).cash;
        expect(short.entered).toBe(true);
        expect(short.shortBy).toBeCloseTo(200, 6);
        expect(short.lowest).toBeCloseTo(-200, 6);
        const enough = plan(budget([rent, other], { mode: 'split', setAside: 500 }), 3).cash;
        expect(enough.shortBy).toBe(0);
        expect(enough.events.at(-1)!.balance).toBeCloseTo(500 + 900, 6);
    });

    it('needs no cushion when bills come after the money is set aside', () => {
        const late = [item({ name: 'Rent', amount: 1200, dueDay: 28 }), item({ name: 'Other', amount: 600, dueDay: 25 })];
        expect(plan(budget(late, { mode: 'split' }), 3).cash.cushion).toBe(0);
    });

    it('spreads the summary over the usual paychecks only', () => {
        const s = summarizeBudget({ items: [item({ amount: 1300 })], goals: [], mode: 'split' }, 52000, 'BiWeekly');
        expect(s.mode).toBe('split');
        expect(s.checksPerYear).toBe(24);
        expect(s.totalPerPaycheck).toBeCloseTo(650, 6);
        expect(s.leftPerPaycheck).toBeCloseTo(2000 - 650, 6);
        expect(s.leftMonthly).toBeCloseTo((52000 - 15600) / 12, 6);
    });
});
