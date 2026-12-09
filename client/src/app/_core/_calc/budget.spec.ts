import { BudgetItem, extraPaycheckMonths, itemMonthly, paydays, planGoal, planPaychecks, summarizeBudget, toIsoDate } from './budget';

const item = (o: Partial<BudgetItem>): BudgetItem => ({
    id: Math.random().toString(), name: 'x', amount: 0, frequency: 'Monthly', category: 'Other', dueDay: null, included: true, ...o,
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
});
