import { normalizeStateCode, stateStatus } from './taxData';
import { progressiveTax } from './progressiveTax';
import { TAX_2026 } from './testData';

const CODES = ['AL', 'AK', 'AZ', 'AR', 'CA', 'CO', 'CT', 'DE', 'DC', 'FL', 'GA', 'HI', 'ID', 'IL', 'IN', 'IA', 'KS', 'KY', 'LA', 'ME',
    'MD', 'MA', 'MI', 'MN', 'MS', 'MO', 'MT', 'NE', 'NV', 'NH', 'NJ', 'NM', 'NY', 'NC', 'ND', 'OH', 'OK', 'OR', 'PA', 'PR', 'RI', 'SC',
    'SD', 'TN', 'TX', 'UT', 'VT', 'VA', 'WA', 'WV', 'WI', 'WY'];

describe('2026 tax data check', () => {
    it('covers all 50 states, DC and Puerto Rico', () => {
        expect(Object.keys(TAX_2026.jurisdictions).sort()).toEqual([...CODES].sort());
    });

    it('has the IRS 2026 federal figures', () => {
        expect(TAX_2026.federal.standardDeduction).toEqual({ single: 16100, marriedJoint: 32200, headOfHousehold: 24150 });
        // Rev. Proc. 2025-32 publishes the tax at the start of the top bracket; replay it.
        expect(progressiveTax(640600, TAX_2026.federal.brackets.single, 'F').tax).toBeCloseTo(192979.25, 2);
        expect(progressiveTax(768700, TAX_2026.federal.brackets.marriedJoint, 'F').tax).toBeCloseTo(206583.5, 2);
        expect(progressiveTax(640600, TAX_2026.federal.brackets.headOfHousehold, 'F').tax).toBeCloseTo(191171, 2);
        expect(TAX_2026.fica.socialSecurityWageBase).toBe(184500);
    });

    for (const [code, j] of Object.entries(TAX_2026.jurisdictions)) {
        it(`${code} is well formed`, () => {
            expect(j.code).toBe(code);
            expect(j.source).toMatch(/^https:\/\//);
            expect(j.verified).toMatch(/^\d{4}-\d{2}-\d{2}$/);
            for (const status of ['single', 'married'] as const) {
                const list = j.brackets[status];
                if (j.type === 'none') {
                    expect(list).toEqual([]);
                    continue;
                }
                expect(list.length).toBeGreaterThan(0);
                if (j.type === 'flat') {
                    expect(list.length).toBe(1);
                }
                for (let i = 0; i < list.length; i++) {
                    expect(list[i].rate).toBeGreaterThanOrEqual(0);
                    expect(list[i].rate).toBeLessThan(code === 'PR' ? 35 : 15);
                    expect(list[i].over).toBeGreaterThanOrEqual(0);
                    if (i > 0) {
                        expect(list[i].over).toBeGreaterThan(list[i - 1].over);
                        expect(list[i].rate).toBeGreaterThanOrEqual(list[i - 1].rate);
                    }
                }
                expect(j.standardDeduction[status]).toBeGreaterThanOrEqual(0);
                expect(j.personalExemption[status]).toBeGreaterThanOrEqual(0);
            }
        });
    }

    it('marks only Puerto Rico as outside federal income tax', () => {
        const outside = Object.values(TAX_2026.jurisdictions).filter(j => !j.federalIncomeTax).map(j => j.code);
        expect(outside).toEqual(['PR']);
    });

    it('maps legacy names and full names to codes', () => {
        expect(normalizeStateCode('PuertoRico', TAX_2026)).toBe('PR');
        expect(normalizeStateCode('Florida', TAX_2026)).toBe('FL');
        expect(normalizeStateCode('new york', TAX_2026)).toBe('NY');
        expect(normalizeStateCode('ny', TAX_2026)).toBe('NY');
        expect(normalizeStateCode('Atlantis', TAX_2026)).toBeNull();
        expect(stateStatus('headOfHousehold')).toBe('single');
    });
});
