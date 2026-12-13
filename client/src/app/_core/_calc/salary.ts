import { PayFrequency, PERIODS_PER_YEAR } from './frequencies';
import { progressiveTax, BracketRow } from './progressiveTax';
import { FilingStatus, Jurisdiction, stateStatus, TaxYearData } from './taxData';

/** A deduction typed either as a percent of gross pay or as dollars per paycheck. */
export interface DeductionAmount {
    mode: 'percent' | 'amount';
    value: number;
}

export interface SalaryInputs {
    payType: 'salary' | 'hourly';
    annualSalary: number;
    hourlyRate: number;
    /** Average regular hours per week. */
    hoursPerWeek: number;
    /** Average overtime hours per week. */
    overtimeHoursPerWeek: number;
    overtimeMultiplier: number;
    payFrequency: PayFrequency;
    filingStatus: FilingStatus;
    /** Postal code, e.g. "NY" or "PR". */
    state: string;
    /** Puerto Rico only: income from US (mainland) sources is subject to federal income tax. */
    usSourceIncome: boolean;
    /** Pre-tax, Section 125: lowers income tax and Social Security/Medicare wages. */
    medical: DeductionAmount;
    /** Pre-tax, Section 125. */
    dentalVision: DeductionAmount;
    /** Pre-tax 401(k)/403(b): lowers income tax but not Social Security/Medicare wages. */
    retirement: DeductionAmount;
    /** After-tax Roth 401(k). */
    roth: DeductionAmount;
    /** Any other after-tax deduction. */
    other: DeductionAmount;
    otherLabel: string;
    /**
     * A payday (yyyy-mm-dd), or '' if not given. Plans which paycheck pays each bill in every
     * budget built on this salary. A past date is rolled forward by the pay schedule.
     */
    nextPayday: string;
}

export const DEFAULT_SALARY_INPUTS: SalaryInputs = {
    payType: 'salary',
    annualSalary: 0,
    hourlyRate: 0,
    hoursPerWeek: 40,
    overtimeHoursPerWeek: 0,
    overtimeMultiplier: 1.5,
    payFrequency: 'BiWeekly',
    filingStatus: 'single',
    state: 'FL',
    usSourceIncome: false,
    medical: { mode: 'amount', value: 0 },
    dentalVision: { mode: 'amount', value: 0 },
    retirement: { mode: 'percent', value: 0 },
    roth: { mode: 'percent', value: 0 },
    other: { mode: 'amount', value: 0 },
    otherLabel: '',
    nextPayday: '',
};

export interface SalaryLine {
    key: string;
    label: string;
    yearly: number;
    perPaycheck: number;
    kind: 'gross' | 'pretax' | 'tax' | 'posttax' | 'net';
}

export interface SalaryResult {
    taxYear: number;
    payFrequency: PayFrequency;
    periodsPerYear: number;
    jurisdiction: Jurisdiction;
    grossYearly: number;
    regularYearly: number;
    overtimeYearly: number;
    medical: number;
    dentalVision: number;
    retirement: number;
    roth: number;
    other: number;
    federalTaxableIncome: number;
    stateTaxableIncome: number;
    ficaWages: number;
    federalIncomeTax: number;
    federalApplies: boolean;
    stateIncomeTaxBeforeCredit: number;
    stateCredit: number;
    stateIncomeTax: number;
    socialSecurity: number;
    medicare: number;
    additionalMedicare: number;
    totalTax: number;
    netYearly: number;
    netPerPaycheck: number;
    /** Percent of gross paid in tax (income + FICA). */
    effectiveRate: number;
    /** Percent of the next dollar of pay lost to each tax, and their sum. */
    marginal: { federal: number; state: number; fica: number; total: number };
    federalRows: BracketRow[];
    stateRows: BracketRow[];
    lines: SalaryLine[];
    /** Things the estimate leaves out for this situation. */
    notices: string[];
}

export function grossYearlyPay(inputs: SalaryInputs): { regular: number; overtime: number; total: number } {
    if (inputs.payType === 'salary') {
        const regular = Math.max(0, inputs.annualSalary);
        return { regular, overtime: 0, total: regular };
    }
    const rate = Math.max(0, inputs.hourlyRate);
    const regular = rate * Math.max(0, inputs.hoursPerWeek) * 52;
    const overtime = rate * Math.max(0, inputs.overtimeMultiplier) * Math.max(0, inputs.overtimeHoursPerWeek) * 52;
    return { regular, overtime, total: regular + overtime };
}

/** Yearly dollars for a deduction, never more than gross pay. */
export function deductionYearly(amount: DeductionAmount, grossYearly: number, periodsPerYear: number): number {
    const value = Math.max(0, amount.value || 0);
    const yearly = amount.mode === 'percent' ? grossYearly * value / 100 : value * periodsPerYear;
    return Math.min(yearly, grossYearly);
}

export function calculateSalary(inputs: SalaryInputs, data: TaxYearData): SalaryResult {
    const jurisdiction = data.jurisdictions[inputs.state];
    if (!jurisdiction) {
        throw new Error(`Unknown state or territory: ${inputs.state}`);
    }
    const periods = PERIODS_PER_YEAR[inputs.payFrequency];
    const status = inputs.filingStatus;
    const sStatus = stateStatus(status);
    const gross = grossYearlyPay(inputs);
    const grossYearly = gross.total;

    // Deductions are taken in this order, each capped at what is left, so they can never exceed pay.
    let remaining = grossYearly;
    const take = (amount: DeductionAmount) => {
        const value = Math.min(deductionYearly(amount, grossYearly, periods), remaining);
        remaining -= value;
        return value;
    };
    const medical = take(inputs.medical);
    const dentalVision = take(inputs.dentalVision);
    const retirement = take(inputs.retirement);
    const section125 = medical + dentalVision;

    // Federal income tax
    const federalApplies = jurisdiction.federalIncomeTax || inputs.usSourceIncome;
    const federalTaxableIncome = Math.max(0, grossYearly - section125 - retirement - data.federal.standardDeduction[status]);
    const federal = progressiveTax(federalTaxableIncome, data.federal.brackets[status], 'Federal');
    const federalIncomeTax = federalApplies ? federal.tax : 0;

    // State income tax
    const stateRetirement = jurisdiction.taxesRetirementContributions ? 0 : retirement;
    const stateTaxableIncome = jurisdiction.type === 'none' ? 0 : Math.max(0,
        grossYearly - section125 - stateRetirement
        - (jurisdiction.standardDeduction[sStatus] || 0)
        - (jurisdiction.personalExemption[sStatus] || 0));
    const state = jurisdiction.type === 'none'
        ? { tax: 0, marginalRate: 0, rows: [] }
        : progressiveTax(stateTaxableIncome, jurisdiction.brackets[sStatus], jurisdiction.name);
    const stateCredit = Math.min(state.tax, jurisdiction.personalCredit?.[sStatus] ?? 0);
    const stateIncomeTax = state.tax - stateCredit;

    // Social Security and Medicare: Section 125 premiums are exempt, 401(k) contributions are not.
    const ficaWages = Math.max(0, grossYearly - section125);
    const fica = data.fica;
    const socialSecurity = Math.min(ficaWages, fica.socialSecurityWageBase) * fica.socialSecurityRate / 100;
    const medicareBase = ficaWages * fica.medicareRate / 100;
    const threshold = fica.additionalMedicareThreshold[status];
    const additionalMedicare = Math.max(0, ficaWages - threshold) * fica.additionalMedicareRate / 100;
    const medicare = medicareBase + additionalMedicare;

    // After-tax deductions come out of what is left after tax, so take-home never goes below 0.
    const totalTax = federalIncomeTax + stateIncomeTax + socialSecurity + medicare;
    remaining = Math.max(0, remaining - totalTax);
    const roth = take(inputs.roth);
    const other = take(inputs.other);

    const netYearly = grossYearly - section125 - retirement - roth - other - totalTax;

    const ficaMarginal = (ficaWages < fica.socialSecurityWageBase ? fica.socialSecurityRate : 0)
        + fica.medicareRate + (ficaWages >= threshold ? fica.additionalMedicareRate : 0);
    const marginal = {
        federal: federalApplies ? federal.marginalRate : 0,
        state: jurisdiction.type === 'none' ? 0 : state.marginalRate,
        fica: ficaMarginal,
        total: 0,
    };
    marginal.total = marginal.federal + marginal.state + marginal.fica;

    const line = (key: string, label: string, yearly: number, kind: SalaryLine['kind']): SalaryLine =>
        ({ key, label, yearly, perPaycheck: yearly / periods, kind });
    const lines: SalaryLine[] = [
        line('gross', 'Gross pay', grossYearly, 'gross'),
        line('medical', 'Medical', medical, 'pretax'),
        line('dentalVision', 'Dental & vision', dentalVision, 'pretax'),
        line('retirement', '401(k) / 403(b)', retirement, 'pretax'),
        line('federal', 'Federal income tax', federalIncomeTax, 'tax'),
        line('state', `${jurisdiction.name} income tax`, stateIncomeTax, 'tax'),
        line('socialSecurity', 'Social Security', socialSecurity, 'tax'),
        line('medicare', 'Medicare', medicare, 'tax'),
        line('roth', 'Roth 401(k)', roth, 'posttax'),
        line('other', inputs.otherLabel.trim() || 'Other', other, 'posttax'),
        line('net', 'Take-home pay', netYearly, 'net'),
    ].filter(l => l.kind === 'gross' || l.kind === 'net' || l.kind === 'tax' || l.yearly > 0);

    const notices = [...jurisdiction.notes];
    if (status === 'headOfHousehold' && jurisdiction.type !== 'none') {
        notices.push('State tax uses the single-filer table for head of household.');
    }
    if (inputs.state === 'PR' && inputs.usSourceIncome) {
        notices.push('Federal income tax is shown in full; the Puerto Rico credit for tax paid to the US is not calculated.');
    }

    return {
        taxYear: data.year,
        payFrequency: inputs.payFrequency,
        periodsPerYear: periods,
        jurisdiction,
        grossYearly,
        regularYearly: gross.regular,
        overtimeYearly: gross.overtime,
        medical, dentalVision, retirement, roth, other,
        federalTaxableIncome,
        stateTaxableIncome,
        ficaWages,
        federalIncomeTax,
        federalApplies,
        stateIncomeTaxBeforeCredit: state.tax,
        stateCredit,
        stateIncomeTax,
        socialSecurity,
        medicare,
        additionalMedicare,
        totalTax,
        netYearly,
        netPerPaycheck: netYearly / periods,
        effectiveRate: grossYearly > 0 ? totalTax / grossYearly * 100 : 0,
        marginal,
        federalRows: federalApplies ? federal.rows : [],
        stateRows: state.rows,
        lines,
        notices,
    };
}
