import legacy from './fixtures/legacy-amortization.json';
import { buildSchedule, calculateLoan, DEFAULT_LOAN_INPUTS, LoanInputs, monthlyPayment } from './amortization';

const loan = (o: Partial<LoanInputs>): LoanInputs => ({ ...DEFAULT_LOAN_INPUTS, startDate: '2027-01-01', ...o });

describe('amortization against the retired API', () => {
    for (const c of legacy as any[]) {
        const i = c.input;
        it(`${i.principalLoan} at ${i.interestRate}% for ${i.loanTerms} months`, () => {
            const payments = buildSchedule(i.principalLoan, i.interestRate, i.loanTerms, '2027-01-01');
            expect(payments.length).toBe(c.payments.length);
            payments.forEach((p, idx) => {
                const old = c.payments[idx];
                expect(p.interest).toBeCloseTo(old.interestPayment, 2);
                expect(Math.abs(p.principal - old.principalPayment)).toBeLessThan(0.02);
                expect(Math.abs(p.balance - old.loanPrincipalAmount)).toBeLessThan(0.02);
            });
            expect(payments.at(-1)!.balance).toBe(0);
        });
    }
});

describe('amortization', () => {
    it('handles 0% APR without NaN', () => {
        expect(monthlyPayment(12000, 0, 12)).toBe(1000);
        const r = calculateLoan(loan({ loanAmount: 12000, apr: 0, term: 12, termUnit: 'months' }));
        expect(r.totalInterest).toBe(0);
        expect(r.payments.length).toBe(12);
        expect(r.payments.every(p => Number.isFinite(p.balance))).toBe(true);
        expect(r.payments.at(-1)!.balance).toBe(0);
    });

    it('matches the standard payment formula', () => {
        // $200,000 at 6% for 30 years = $1,199.10
        expect(monthlyPayment(200000, 6, 360)).toBe(1199.1);
    });

    it('uses price minus down payment', () => {
        const r = calculateLoan(loan({ price: 400000, downPayment: { mode: 'percent', value: 20 }, apr: 6, term: 30 }));
        expect(r.downPayment).toBe(80000);
        expect(r.principal).toBe(320000);
        const amt = calculateLoan(loan({ price: 30000, downPayment: { mode: 'amount', value: 5000 }, apr: 5, term: 5 }));
        expect(amt.principal).toBe(25000);
    });

    it('pays off early with an extra monthly payment', () => {
        const r = calculateLoan(loan({ loanAmount: 25000, apr: 6.5, term: 5, extraMonthly: 200 }));
        expect(r.payments.length).toBeLessThan(60);
        expect(r.withoutExtra.months).toBe(60);
        expect(r.totalInterest).toBeLessThan(r.withoutExtra.totalInterest);
        expect(r.payments.at(-1)!.balance).toBe(0);
        const paid = r.payments.reduce((s, p) => s + p.principal + p.extra, 0);
        expect(paid).toBeCloseTo(25000, 2);
    });

    it('adds escrow and stops PMI at 78% of the price', () => {
        const r = calculateLoan(loan({
            price: 300000, downPayment: { mode: 'percent', value: 10 }, apr: 6, term: 30,
            propertyTaxYearly: 3600, insuranceYearly: 1200, pmiRate: 0.5, hoaMonthly: 50,
        }));
        expect(r.monthlyPropertyTax).toBe(300);
        expect(r.monthlyInsurance).toBe(100);
        expect(r.monthlyPmi).toBe(112.5);
        expect(r.totalMonthly).toBeCloseTo(r.monthlyPrincipalAndInterest + 300 + 100 + 112.5 + 50, 2);
        const lastPmi = r.payments.filter(p => p.pmi > 0).at(-1)!;
        const firstWithout = r.payments[lastPmi.number];
        expect(firstWithout.pmi).toBe(0);
        expect(lastPmi.balance).toBeLessThanOrEqual(234000 + 1000);
    });

    it('groups payments by calendar year', () => {
        const r = calculateLoan(loan({ loanAmount: 10000, apr: 5, term: 24, termUnit: 'months', startDate: '2027-07-15' }));
        expect(r.years.map(y => y.year)).toEqual([2027, 2028, 2029]);
        expect(r.years[0].payments.length).toBe(6);
        expect(r.payments[1].date).toBe('2027-08-15');
        expect(r.years.at(-1)!.endBalance).toBe(0);
    });

    it('returns an empty schedule for a zero loan', () => {
        const r = calculateLoan(loan({ loanAmount: 0, apr: 5, term: 5 }));
        expect(r.payments).toEqual([]);
        expect(r.totalMonthly).toBe(0);
    });
});
