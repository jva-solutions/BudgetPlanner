import { round2 } from './frequencies';
import { toIsoDate } from './budget';

export interface LoanInputs {
    /** Purchase price. When 0, `loanAmount` is used directly. */
    price: number;
    downPayment: { mode: 'percent' | 'amount'; value: number };
    /** Used when there is no price. */
    loanAmount: number;
    /** Annual percentage rate, percent. */
    apr: number;
    term: number;
    termUnit: 'years' | 'months';
    /** ISO date of the first payment. */
    startDate: string;
    extraMonthly: number;
    /** Mortgage costs paid with the loan payment (escrow). */
    propertyTaxYearly: number;
    insuranceYearly: number;
    /** Private mortgage insurance, percent of the original loan per year; stops at 78% loan-to-value. */
    pmiRate: number;
    hoaMonthly: number;
}

export const DEFAULT_LOAN_INPUTS: LoanInputs = {
    price: 0,
    downPayment: { mode: 'percent', value: 0 },
    loanAmount: 0,
    apr: 0,
    term: 5,
    termUnit: 'years',
    startDate: '',
    extraMonthly: 0,
    propertyTaxYearly: 0,
    insuranceYearly: 0,
    pmiRate: 0,
    hoaMonthly: 0,
};

export interface Payment {
    number: number;
    /** ISO date. */
    date: string;
    interest: number;
    principal: number;
    extra: number;
    pmi: number;
    /** Balance after this payment. */
    balance: number;
}

export interface YearGroup {
    year: number;
    interest: number;
    principal: number;
    endBalance: number;
    payments: Payment[];
}

export interface LoanResult {
    principal: number;
    downPayment: number;
    months: number;
    /** Scheduled principal and interest, before any extra payment. */
    monthlyPrincipalAndInterest: number;
    monthlyPropertyTax: number;
    monthlyInsurance: number;
    /** PMI in the first month (0 if none). */
    monthlyPmi: number;
    monthlyHoa: number;
    /** Everything due in the first month, including the extra payment. */
    totalMonthly: number;
    totalInterest: number;
    totalPmi: number;
    totalPaid: number;
    payoffDate: string;
    payments: Payment[];
    years: YearGroup[];
    /** What paying no extra would cost, for comparison. */
    withoutExtra: { months: number; totalInterest: number; payoffDate: string };
}

export function loanPrincipal(inputs: LoanInputs): { principal: number; downPayment: number } {
    if (inputs.price > 0) {
        const raw = inputs.downPayment.mode === 'percent'
            ? inputs.price * Math.max(0, inputs.downPayment.value) / 100
            : Math.max(0, inputs.downPayment.value);
        const downPayment = Math.min(raw, inputs.price);
        return { principal: inputs.price - downPayment, downPayment };
    }
    return { principal: Math.max(0, inputs.loanAmount), downPayment: 0 };
}

export function termInMonths(inputs: Pick<LoanInputs, 'term' | 'termUnit'>): number {
    return Math.max(0, Math.round(inputs.termUnit === 'years' ? inputs.term * 12 : inputs.term));
}

/** Fixed monthly principal-and-interest payment, rounded to cents. A 0% loan splits evenly. */
export function monthlyPayment(principal: number, apr: number, months: number): number {
    if (principal <= 0 || months <= 0) {
        return 0;
    }
    const r = apr / 100 / 12;
    if (r === 0) {
        return round2(principal / months);
    }
    const growth = Math.pow(1 + r, months);
    return round2(principal * r * growth / (growth - 1));
}

function addMonths(iso: string, count: number): string {
    const [y, m, d] = iso.split('-').map(Number);
    const target = new Date(y, m - 1 + count, 1);
    const last = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate();
    target.setDate(Math.min(d, last));
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${target.getFullYear()}-${pad(target.getMonth() + 1)}-${pad(target.getDate())}`;
}

/**
 * Month-by-month schedule. Interest is rounded to cents each month; the final payment takes
 * whatever principal is left, so the balance always ends at exactly 0.
 */
export function buildSchedule(principal: number, apr: number, months: number, startDate: string, extraMonthly = 0,
    pmi?: { monthly: number; stopBalance: number }): Payment[] {
    const payment = monthlyPayment(principal, apr, months);
    const r = apr / 100 / 12;
    const payments: Payment[] = [];
    let balance = round2(principal);
    // A safety cap: a payment that does not cover interest would otherwise never end.
    const maxPayments = Math.max(months, 1) * 2 + 12;

    for (let n = 1; balance > 0 && n <= maxPayments; n++) {
        const interest = round2(balance * r);
        let scheduled = Math.max(0, payment - interest);
        let extra = Math.max(0, extraMonthly);
        if (scheduled >= balance || n === months) {
            scheduled = balance;
            extra = 0;
        } else if (scheduled + extra > balance) {
            extra = round2(balance - scheduled);
        }
        const pmiDue = pmi && balance > pmi.stopBalance ? pmi.monthly : 0;
        balance = round2(balance - scheduled - extra);
        payments.push({ number: n, date: addMonths(startDate, n - 1), interest, principal: round2(scheduled), extra, pmi: pmiDue, balance });
    }
    return payments;
}

export function groupByYear(payments: Payment[]): YearGroup[] {
    const groups = new Map<number, YearGroup>();
    for (const p of payments) {
        const year = Number(p.date.slice(0, 4));
        const group = groups.get(year) ?? { year, interest: 0, principal: 0, endBalance: 0, payments: [] };
        group.interest = round2(group.interest + p.interest);
        group.principal = round2(group.principal + p.principal + p.extra);
        group.endBalance = p.balance;
        group.payments.push(p);
        groups.set(year, group);
    }
    return [...groups.values()];
}

export function calculateLoan(inputs: LoanInputs): LoanResult {
    const { principal, downPayment } = loanPrincipal(inputs);
    const months = termInMonths(inputs);
    const start = inputs.startDate || toIsoDate(new Date());
    const payment = monthlyPayment(principal, inputs.apr, months);
    const monthlyPmiAmount = inputs.price > 0 && inputs.pmiRate > 0 ? round2(principal * inputs.pmiRate / 100 / 12) : 0;
    const pmi = monthlyPmiAmount > 0 ? { monthly: monthlyPmiAmount, stopBalance: inputs.price * 0.78 } : undefined;

    const payments = buildSchedule(principal, inputs.apr, months, start, inputs.extraMonthly, pmi);
    const base = inputs.extraMonthly > 0 ? buildSchedule(principal, inputs.apr, months, start) : payments;
    const sum = (list: Payment[], pick: (p: Payment) => number) => round2(list.reduce((s, p) => s + pick(p), 0));

    const monthlyPropertyTax = round2(Math.max(0, inputs.propertyTaxYearly) / 12);
    const monthlyInsurance = round2(Math.max(0, inputs.insuranceYearly) / 12);
    const monthlyHoa = Math.max(0, inputs.hoaMonthly);
    const totalInterest = sum(payments, p => p.interest);
    const totalPmi = sum(payments, p => p.pmi);
    const firstPmi = payments[0]?.pmi ?? 0;
    const escrowMonths = payments.length;

    return {
        principal,
        downPayment,
        months,
        monthlyPrincipalAndInterest: payment,
        monthlyPropertyTax,
        monthlyInsurance,
        monthlyPmi: firstPmi,
        monthlyHoa,
        totalMonthly: round2(payment + Math.max(0, inputs.extraMonthly) + monthlyPropertyTax + monthlyInsurance + firstPmi + monthlyHoa),
        totalInterest,
        totalPmi,
        totalPaid: round2(principal + totalInterest + totalPmi + (monthlyPropertyTax + monthlyInsurance + monthlyHoa) * escrowMonths),
        payoffDate: payments.at(-1)?.date ?? start,
        payments,
        years: groupByYear(payments),
        withoutExtra: { months: base.length, totalInterest: sum(base, p => p.interest), payoffDate: base.at(-1)?.date ?? start },
    };
}
