/** How often money moves. Pay frequencies are a subset; budget items can use all of them. */
export type Frequency = 'Weekly' | 'BiWeekly' | 'SemiMonthly' | 'Monthly' | 'Quarterly' | 'SemiAnnually' | 'Annually';
export type PayFrequency = 'Weekly' | 'BiWeekly' | 'SemiMonthly' | 'Monthly' | 'Annually';

export const PERIODS_PER_YEAR: Record<Frequency, number> = {
    Weekly: 52,
    BiWeekly: 26,
    SemiMonthly: 24,
    Monthly: 12,
    Quarterly: 4,
    SemiAnnually: 2,
    Annually: 1,
};

export const FREQUENCY_LABELS: Record<Frequency, string> = {
    Weekly: 'Weekly',
    BiWeekly: 'Every two weeks',
    SemiMonthly: 'Twice a month',
    Monthly: 'Monthly',
    Quarterly: 'Every 3 months',
    SemiAnnually: 'Twice a year',
    Annually: 'Yearly',
};

export const PAY_FREQUENCIES: PayFrequency[] = ['Weekly', 'BiWeekly', 'SemiMonthly', 'Monthly', 'Annually'];
export const ITEM_FREQUENCIES: Frequency[] = ['Weekly', 'BiWeekly', 'SemiMonthly', 'Monthly', 'Quarterly', 'SemiAnnually', 'Annually'];

export function toYearly(amount: number, frequency: Frequency): number {
    return amount * PERIODS_PER_YEAR[frequency];
}

export function perPeriod(yearly: number, frequency: Frequency): number {
    return yearly / PERIODS_PER_YEAR[frequency];
}

export function round2(value: number): number {
    return Math.round((value + Number.EPSILON) * 100) / 100;
}
