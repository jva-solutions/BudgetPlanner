import { BudgetItem, extraPaycheckMonths, itemMonthly, nextPayday, paydays, paydaysBetween, planGoal, planPaychecks, semiMonthlyDays, summarizeBudget, toIsoDate } from './budget';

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

    it('assigns each bill to the last paycheck on or before its due date', () => {
        const rent = item({ name: 'Rent', amount: 1200, dueDay: 1 });
        const phone = item({ name: 'Phone', amount: 60, dueDay: 20 });
        const { paychecks, uncovered } = planPaychecks([rent, phone], new Date(2027, 0, 8), 'BiWeekly', 1);
        // Paydays: Jan 8, Jan 22, Feb 5. Phone due Jan 20 -> Jan 8. Rent due Feb 1 -> Jan 22.
        expect(paychecks.map(p => toIsoDate(p.payday))).toEqual(['2027-01-08', '2027-01-22', '2027-02-05']);
        expect(paychecks[0].bills.map(b => b.item.name)).toEqual(['Phone']);
        expect(paychecks[1].bills.map(b => b.item.name)).toEqual(['Rent']);
        expect(paychecks[1].billsTotal).toBe(1200);
        expect(uncovered.map(b => b.item.name)).toEqual(['Rent']);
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

    it('puts items on the paycheck of the month they are paid from', () => {
        const rent = item({ name: 'Rent', amount: 1200, paycheck: 1 });
        const car = item({ name: 'Car', amount: 300, paycheck: 2 });
        const extra = item({ name: 'Savings', amount: 100, paycheck: -1 });
        const later = item({ name: 'Gym', amount: 40, paycheck: 3 });
        // Every two weeks from Jan 8, 2027: Jan 8, 22 | Feb 5, 19 | Mar 5, 19 (window ends Mar 7).
        const { paychecks, uncovered } = planPaychecks([rent, car, extra, later], new Date(2027, 0, 8), 'BiWeekly', 2);
        const names = (iso: string) => paychecks.find(p => toIsoDate(p.payday) === iso)!.bills.map(b => b.item.name);
        expect(paychecks.map(p => toIsoDate(p.payday))).toEqual(['2027-01-08', '2027-01-22', '2027-02-05', '2027-02-19', '2027-03-05']);
        expect(names('2027-01-08')).toEqual(['Rent']);
        // Only two paychecks in January, so "3rd" falls back to the last one.
        expect(names('2027-01-22')).toEqual(['Car', 'Gym', 'Savings']);
        expect(names('2027-02-05')).toEqual(['Rent']);
        expect(names('2027-03-05')).toEqual(['Rent']);
        expect(uncovered).toEqual([]);
    });

    it('skips paycheck items whose paycheck this month already went out', () => {
        const rent = item({ name: 'Rent', amount: 1200, paycheck: 1 });
        // First payday Jan 22: the 1st January paycheck (Jan 8) is in the past.
        const { paychecks } = planPaychecks([rent], new Date(2027, 0, 22), 'BiWeekly', 1);
        expect(paychecks.map(p => [toIsoDate(p.payday), p.bills.map(b => b.item.name)])).toEqual([
            ['2027-01-22', []], ['2027-02-05', ['Rent']], ['2027-02-19', []],
        ]);
    });
});
