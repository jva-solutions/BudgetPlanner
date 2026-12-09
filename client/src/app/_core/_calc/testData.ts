import tax2026 from '../../../../public/tax/2026.json';
import { TaxYearData } from './taxData';

export const TAX_2026 = tax2026 as unknown as TaxYearData;

/** The 2025 figures the retired API used, so its saved outputs can be replayed as tests. */
export function legacy2025(): TaxYearData {
    const fedSingle = [
        { rate: 10, over: 0 }, { rate: 12, over: 11925 }, { rate: 22, over: 48475 }, { rate: 24, over: 103350 },
        { rate: 32, over: 197300 }, { rate: 35, over: 250525 }, { rate: 37, over: 626350 },
    ];
    const none = (code: string, name: string) => ({
        code, name, type: 'none' as const, federalIncomeTax: true,
        brackets: { single: [], married: [] }, standardDeduction: { single: 0, married: 0 },
        personalExemption: { single: 0, married: 0 }, notes: [], source: '', verified: '',
    });
    const pr = [{ rate: 0, over: 0 }, { rate: 7, over: 9000 }, { rate: 14, over: 25000 }, { rate: 25, over: 41500 }, { rate: 33, over: 61500 }];
    return {
        year: 2025, verified: '', notes: [],
        federal: {
            brackets: { single: fedSingle, marriedJoint: fedSingle, headOfHousehold: fedSingle },
            standardDeduction: { single: 15000, marriedJoint: 15000, headOfHousehold: 15000 },
            source: '', verified: '',
        },
        fica: {
            socialSecurityRate: 6.2, socialSecurityWageBase: 176100, medicareRate: 1.45, additionalMedicareRate: 0.9,
            additionalMedicareThreshold: { single: 200000, marriedJoint: 200000, headOfHousehold: 200000 },
            source: '', verified: '',
        },
        jurisdictions: {
            FL: none('FL', 'Florida'),
            TX: none('TX', 'Texas'),
            PR: { ...none('PR', 'Puerto Rico'), type: 'progressive', federalIncomeTax: false, brackets: { single: pr, married: pr } },
        },
    };
}
