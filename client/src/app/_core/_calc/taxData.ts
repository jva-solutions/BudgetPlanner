export type FilingStatus = 'single' | 'marriedJoint' | 'headOfHousehold';
export type StateFilingStatus = 'single' | 'married';

export const FILING_STATUS_LABELS: Record<FilingStatus, string> = {
    single: 'Single',
    marriedJoint: 'Married filing jointly',
    headOfHousehold: 'Head of household',
};

/** One marginal bracket: `rate` (percent) applies to income above `over` up to the next bracket. */
export interface Bracket {
    rate: number;
    over: number;
}

export interface Jurisdiction {
    code: string;
    name: string;
    type: 'none' | 'flat' | 'progressive';
    /** False only for Puerto Rico, where local-source income is not subject to federal income tax. */
    federalIncomeTax: boolean;
    brackets: Record<StateFilingStatus, Bracket[]>;
    standardDeduction: Record<StateFilingStatus, number>;
    personalExemption: Record<StateFilingStatus, number>;
    /** A flat credit taken off the tax (some states use this instead of an exemption). */
    personalCredit?: Record<StateFilingStatus, number>;
    /** True where 401(k)/403(b) contributions do not reduce state taxable income (Pennsylvania). */
    taxesRetirementContributions?: boolean;
    notes: string[];
    source: string;
    verified: string;
}

export interface TaxYearData {
    year: number;
    verified: string;
    notes: string[];
    federal: {
        brackets: Record<FilingStatus, Bracket[]>;
        standardDeduction: Record<FilingStatus, number>;
        source: string;
        verified: string;
    };
    fica: {
        socialSecurityRate: number;
        socialSecurityWageBase: number;
        medicareRate: number;
        additionalMedicareRate: number;
        additionalMedicareThreshold: Record<FilingStatus, number>;
        source: string;
        verified: string;
    };
    jurisdictions: Record<string, Jurisdiction>;
}

/** States publish single and married-joint tables; head of household uses the single table. */
export function stateStatus(status: FilingStatus): StateFilingStatus {
    return status === 'marriedJoint' ? 'married' : 'single';
}

/** Names used by older saved data and the retired API, mapped to postal codes. */
const LEGACY_NAMES: Record<string, string> = {
    PuertoRico: 'PR',
    Florida: 'FL',
    Texas: 'TX',
};

/** Accepts a postal code, a legacy key like "PuertoRico" or a full name like "New York". */
export function normalizeStateCode(value: string, data: TaxYearData): string | null {
    const trimmed = value.trim();
    if (data.jurisdictions[trimmed.toUpperCase()]) {
        return trimmed.toUpperCase();
    }
    if (LEGACY_NAMES[trimmed]) {
        return LEGACY_NAMES[trimmed];
    }
    const lower = trimmed.toLowerCase().replace(/\s+/g, '');
    const match = Object.values(data.jurisdictions).find(j => j.name.toLowerCase().replace(/\s+/g, '') === lower);
    return match?.code ?? null;
}
