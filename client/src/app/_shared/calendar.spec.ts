import { BudgetItem, planBudget } from '../_core/_calc/budget';
import { planCalendar } from './calendar';

const item = (o: Partial<BudgetItem>): BudgetItem => ({
    id: 'x', name: 'x', amount: 0, frequency: 'Monthly', category: 'Other', dueDay: null, paycheck: null, included: true, ...o,
});

describe('planCalendar', () => {
    const jan8 = new Date(2027, 0, 8);
    const plan = (mode: 'split' | 'dueDate') => planBudget(
        { items: [item({ id: 'rent', name: 'Rent, home', amount: 1200, dueDay: 25 }), item({ id: 'reg', name: 'Registration', amount: 120, frequency: 'Annually', dueMonth: 1 })], goals: [], mode },
        { firstPayday: jan8, payFrequency: 'BiWeekly', netYearly: 52000, today: jan8, months: 1 });

    it('adds paydays and bills with reminders', () => {
        const ics = planCalendar(plan('dueDate'), 'Home', new Date(Date.UTC(2027, 0, 8, 12)));
        expect(ics.startsWith('BEGIN:VCALENDAR\r\n')).toBe(true);
        expect(ics.endsWith('END:VCALENDAR\r\n')).toBe(true);
        expect(ics).toContain('DTSTAMP:20270108T120000Z');
        expect(ics).toContain('DTSTART;VALUE=DATE:20270108\r\nDTEND;VALUE=DATE:20270109');
        // Jan 8 pays the registration (due sometime in January), Jan 22 the rent (due the 25th).
        expect(ics).toContain('SUMMARY:Payday: set aside $120.00');
        expect(ics).toContain('SUMMARY:Payday: set aside $1\\,200.00');
        // Commas in names are escaped.
        expect(ics).toContain('SUMMARY:Rent\\, home due ($1\\,200.00)');
        expect(ics).toContain('UID:bill-rent-2027-01@budget-planner');
        expect(ics).toContain('SUMMARY:Registration is due this month ($120.00)');
        expect(ics).toContain('TRIGGER:-PT15H');
        expect(ics.split('\r\n').every(l => l.length <= 75)).toBe(true);
    });

    it('says when an extra paycheck sets nothing aside', () => {
        const months = planBudget({ items: [item({ id: 'rent', name: 'Rent', amount: 1000, dueDay: 25 })], goals: [], mode: 'split' },
            { firstPayday: jan8, payFrequency: 'BiWeekly', netYearly: 52000, today: jan8, months: 4 });
        expect(planCalendar(months, 'Home')).toContain('SUMMARY:Payday: extra paycheck\\, nothing to set aside');
    });

    it('folds long lines', () => {
        const long = planBudget({ items: [item({ id: 'a', name: 'A very long bill name '.repeat(5), amount: 5, dueDay: 20 })], goals: [] },
            { firstPayday: jan8, payFrequency: 'BiWeekly', netYearly: 52000, today: jan8, months: 1 });
        const ics = planCalendar(long, 'Home');
        expect(ics).toMatch(/\r\n [^\r\n]/);
        expect(ics.split('\r\n').every(l => l.length <= 75)).toBe(true);
    });
});
