import legacy from './fixtures/legacy-salary.json';
import { calculateSalary, DEFAULT_SALARY_INPUTS, grossYearlyPay, SalaryInputs } from './salary';
import { legacy2025, TAX_2026 } from './testData';
import { PayFrequency } from './frequencies';

const LEGACY_STATE: Record<string, string> = { Florida: 'FL', Texas: 'TX', PuertoRico: 'PR' };

function inputs(overrides: Partial<SalaryInputs>): SalaryInputs {
    return { ...DEFAULT_SALARY_INPUTS, ...overrides };
}

describe('calculateSalary against the retired API', () => {
    const data = legacy2025();
    for (const c of legacy as any[]) {
        const i = c.input;
        it(`${i.state} ${i.grossYearlyPay} ${i.payFrequency} medical ${i.medicalPercent}% 401k ${i.retirementPercent}%`, () => {
            const r = calculateSalary(inputs({
                annualSalary: i.grossYearlyPay,
                payFrequency: i.payFrequency as PayFrequency,
                state: LEGACY_STATE[i.state],
                medical: { mode: 'percent', value: i.medicalPercent },
                retirement: { mode: 'percent', value: i.retirementPercent },
            }), data);
            const o = c.output;
            expect(r.federalIncomeTax).toBeCloseTo(o.federalIncomeTax, 2);
            expect(r.stateIncomeTax).toBeCloseTo(o.stateIncomeTax, 2);
            // The API charged Social Security and Medicare on medical premiums; Section 125 premiums are exempt.
            const medical = i.grossYearlyPay * i.medicalPercent / 100;
            const ssOverstatement = Math.min(i.grossYearlyPay, 176100) * 0.062 - Math.min(i.grossYearlyPay - medical, 176100) * 0.062;
            const medicareOverstatement = medical * 0.0145
                + Math.max(0, i.grossYearlyPay - 200000) * 0.009 - Math.max(0, i.grossYearlyPay - medical - 200000) * 0.009;
            expect(r.socialSecurity).toBeCloseTo(o.socialSecurityTax - ssOverstatement, 2);
            expect(r.medicare).toBeCloseTo(o.medicareTax - medicareOverstatement, 2);
            expect(r.netYearly).toBeCloseTo(o.netYearlyPay + ssOverstatement + medicareOverstatement, 2);
            expect(r.netPerPaycheck).toBeCloseTo(r.netYearly / r.periodsPerYear, 6);
        });
    }
});

describe('calculateSalary (2026)', () => {
    it('single $60,000 in Florida, worked by hand', () => {
        const r = calculateSalary(inputs({ annualSalary: 60000, state: 'FL' }), TAX_2026);
        // 60,000 - 16,100 = 43,900 taxable: 1,240 + 12% x 31,500 = 5,020
        expect(r.federalTaxableIncome).toBe(43900);
        expect(r.federalIncomeTax).toBeCloseTo(5020, 2);
        expect(r.stateIncomeTax).toBe(0);
        expect(r.socialSecurity).toBeCloseTo(3720, 2);
        expect(r.medicare).toBeCloseTo(870, 2);
        expect(r.netYearly).toBeCloseTo(60000 - 5020 - 3720 - 870, 2);
        expect(r.marginal).toEqual({ federal: 12, state: 0, fica: 7.65, total: 19.65 });
    });

    it('applies state standard deduction and exemption (Virginia)', () => {
        const r = calculateSalary(inputs({ annualSalary: 50000, state: 'VA' }), TAX_2026);
        expect(r.stateTaxableIncome).toBe(50000 - 8750 - 930);
        // 2% x 3,000 + 3% x 2,000 + 5% x 12,000 + 5.75% x (40,320 - 17,000)
        expect(r.stateIncomeTax).toBeCloseTo(60 + 60 + 600 + 0.0575 * 23320, 2);
    });

    it('applies a personal credit and never goes below zero (California)', () => {
        const r = calculateSalary(inputs({ annualSalary: 5000, state: 'CA' }), TAX_2026);
        expect(r.stateIncomeTax).toBe(0);
        const high = calculateSalary(inputs({ annualSalary: 80000, state: 'CA' }), TAX_2026);
        expect(high.stateIncomeTax).toBeCloseTo(high.stateIncomeTaxBeforeCredit - 153, 6);
    });

    it('medical lowers FICA wages but 401(k) does not', () => {
        const r = calculateSalary(inputs({
            annualSalary: 70000, state: 'TX',
            medical: { mode: 'amount', value: 100 }, retirement: { mode: 'percent', value: 10 },
        }), TAX_2026);
        expect(r.medical).toBe(2600);
        expect(r.retirement).toBe(7000);
        expect(r.ficaWages).toBe(67400);
        expect(r.federalTaxableIncome).toBe(70000 - 2600 - 7000 - 16100);
    });

    it('Pennsylvania taxes 401(k) contributions', () => {
        const r = calculateSalary(inputs({ annualSalary: 50000, state: 'PA', retirement: { mode: 'percent', value: 10 } }), TAX_2026);
        expect(r.stateTaxableIncome).toBe(50000);
        expect(r.stateIncomeTax).toBeCloseTo(1535, 2);
    });

    it('caps Social Security at the wage base and adds Additional Medicare', () => {
        const r = calculateSalary(inputs({ annualSalary: 300000, state: 'FL' }), TAX_2026);
        expect(r.socialSecurity).toBeCloseTo(184500 * 0.062, 2);
        expect(r.additionalMedicare).toBeCloseTo(100000 * 0.009, 2);
        expect(r.marginal.fica).toBeCloseTo(2.35, 6);
        const mfj = calculateSalary(inputs({ annualSalary: 300000, state: 'FL', filingStatus: 'marriedJoint' }), TAX_2026);
        expect(mfj.additionalMedicare).toBeCloseTo(50000 * 0.009, 2);
    });

    it('Puerto Rico skips federal income tax unless income is US-source', () => {
        const local = calculateSalary(inputs({ annualSalary: 40000, state: 'PR' }), TAX_2026);
        expect(local.federalIncomeTax).toBe(0);
        expect(local.federalRows).toEqual([]);
        // 40,000 - 3,500 exemption = 36,500: 7% x 16,000 + 14% x 11,500
        expect(local.stateIncomeTax).toBeCloseTo(1120 + 1610, 2);
        expect(local.socialSecurity).toBeGreaterThan(0);
        const us = calculateSalary(inputs({ annualSalary: 40000, state: 'PR', usSourceIncome: true }), TAX_2026);
        expect(us.federalIncomeTax).toBeGreaterThan(0);
        expect(us.notices.some(n => n.includes('credit'))).toBe(true);
    });

    it('computes hourly pay with averaged overtime', () => {
        const g = grossYearlyPay(inputs({ payType: 'hourly', hourlyRate: 20, hoursPerWeek: 40, overtimeHoursPerWeek: 5, overtimeMultiplier: 1.5 }));
        expect(g.regular).toBe(41600);
        expect(g.overtime).toBe(7800);
        expect(g.total).toBe(49400);
    });

    it('never lets deductions exceed pay', () => {
        const r = calculateSalary(inputs({
            annualSalary: 10000, state: 'FL',
            medical: { mode: 'percent', value: 80 }, retirement: { mode: 'percent', value: 80 }, roth: { mode: 'percent', value: 50 },
        }), TAX_2026);
        expect(r.medical + r.retirement + r.roth).toBeLessThanOrEqual(10000);
        expect(r.retirement).toBe(2000);
    });

    it('takes after-tax deductions only from what is left after tax', () => {
        const r = calculateSalary(inputs({ annualSalary: 50000, state: 'FL', roth: { mode: 'percent', value: 100 }, other: { mode: 'amount', value: 500 } }), TAX_2026);
        expect(r.roth).toBeCloseTo(50000 - r.totalTax, 6);
        expect(r.other).toBe(0);
        expect(r.netYearly).toBeCloseTo(0, 6);
    });

    it('handles zero pay', () => {
        const r = calculateSalary(inputs({ annualSalary: 0, state: 'NY' }), TAX_2026);
        expect(r.netYearly).toBe(0);
        expect(r.effectiveRate).toBe(0);
    });

    it('runs for every jurisdiction and filing status', () => {
        for (const code of Object.keys(TAX_2026.jurisdictions)) {
            for (const filingStatus of ['single', 'marriedJoint', 'headOfHousehold'] as const) {
                const r = calculateSalary(inputs({ annualSalary: 85000, state: code, filingStatus }), TAX_2026);
                expect(Number.isFinite(r.netYearly)).toBe(true);
                expect(r.netYearly).toBeGreaterThan(0);
                expect(r.netYearly).toBeLessThan(85000);
            }
        }
    });

    it('rejects an unknown state', () => {
        expect(() => calculateSalary(inputs({ state: 'ZZ' }), TAX_2026)).toThrow();
    });
});
