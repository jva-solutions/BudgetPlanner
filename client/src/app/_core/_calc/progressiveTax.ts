import { Bracket } from './taxData';

export interface BracketRow {
    jurisdiction: string;
    /** Lower edge of the bracket. */
    from: number;
    /** Upper edge, or null for the top bracket. */
    to: number | null;
    /** Percent. */
    rate: number;
    amountInBracket: number;
    tax: number;
}

export interface ProgressiveTaxResult {
    tax: number;
    /** Percent rate on the next dollar of taxable income. */
    marginalRate: number;
    rows: BracketRow[];
}

/**
 * Tax on `taxableIncome` under marginal brackets. Income below the first bracket's `over` is
 * untaxed, which is how tables that start above $0 (Delaware, Ohio...) are meant to be read.
 * Only brackets that hold some income are returned as rows.
 */
export function progressiveTax(taxableIncome: number, brackets: Bracket[], jurisdiction: string): ProgressiveTaxResult {
    const income = Math.max(0, taxableIncome);
    const sorted = [...brackets].sort((a, b) => a.over - b.over);
    const rows: BracketRow[] = [];
    let tax = 0;
    let marginalRate = 0;

    sorted.forEach((bracket, index) => {
        const next = sorted[index + 1];
        const to = next ? next.over : null;
        if (bracket.over <= income) {
            marginalRate = bracket.rate;
        }
        if (income <= bracket.over) {
            return;
        }
        const amountInBracket = Math.min(income, to ?? Infinity) - bracket.over;
        const bracketTax = amountInBracket * bracket.rate / 100;
        tax += bracketTax;
        rows.push({ jurisdiction, from: bracket.over, to, rate: bracket.rate, amountInBracket, tax: bracketTax });
    });

    return { tax, marginalRate, rows };
}
