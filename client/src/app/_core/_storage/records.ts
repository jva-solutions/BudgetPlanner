import { Budget, BudgetItem, BudgetMode, Payment, SavingsGoal, takesDueMonth, toIsoDate } from '../_calc/budget';
import { DEFAULT_LOAN_INPUTS, LoanInputs } from '../_calc/amortization';
import { DeductionAmount, DEFAULT_SALARY_INPUTS, SalaryInputs } from '../_calc/salary';
import { FILING_STATUS_LABELS, normalizeStateCode, TaxYearData } from '../_calc/taxData';
import { Frequency, PAY_FREQUENCIES, PERIODS_PER_YEAR } from '../_calc/frequencies';

export interface SavedSalary {
    id: string;
    name: string;
    inputs: SalaryInputs;
    createdAt: string;
    updatedAt: string;
}

export interface SavedLoan {
    id: string;
    name: string;
    inputs: LoanInputs;
    createdAt: string;
    updatedAt: string;
}

/**
 * Version of the export file and of the record shapes inside it. 2 added the budget's mode,
 * money set aside and payments, and bills' due month and paying early.
 */
export const SCHEMA_VERSION = 2;

export interface ExportFile {
    app: 'budget-planner';
    schemaVersion: number;
    exportedAt: string;
    salaries: SavedSalary[];
    budgets: Budget[];
    loans: SavedLoan[];
}

export function newId(): string {
    return crypto.randomUUID();
}

const isObject = (v: unknown): v is Record<string, any> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = '') => typeof v === 'string' ? v : fallback;
const num = (v: unknown, fallback = 0) => typeof v === 'number' && Number.isFinite(v) ? v : fallback;
const now = () => new Date().toISOString();
const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * Earlier versions kept the payday on each budget. Gives a salary without a payday the one
 * from its first budget that has one. `budgets` are raw records, so the old field can be read.
 */
export function movePaydaysToSalaries(salaries: SavedSalary[], budgets: unknown[]): SavedSalary[] {
    return salaries.map(s => {
        if (s.inputs.nextPayday) {
            return s;
        }
        const old = budgets.find(b => isObject(b) && b['salaryId'] === s.id && ISO_DATE.test(str(b['nextPayday'])));
        return old ? { ...s, inputs: { ...s.inputs, nextPayday: (old as any).nextPayday } } : s;
    });
}

/** Fills missing fields with defaults so older or hand-edited files still load. */
function mergeDefaults<T extends object>(defaults: T, value: unknown): T {
    if (!isObject(value)) {
        return structuredClone(defaults);
    }
    const out: any = structuredClone(defaults);
    for (const key of Object.keys(defaults) as (keyof T)[]) {
        const d = (defaults as any)[key];
        const v = value[key as string];
        if (isObject(d)) {
            out[key] = mergeDefaults(d, v);
        } else if (v !== undefined && typeof v === typeof d) {
            out[key] = v;
        }
    }
    return out;
}

/** `value` if it is one of `allowed`, else `fallback`. `mergeDefaults` only checks the type, not the option. */
const oneOf = <T>(value: T, allowed: readonly T[], fallback: T): T => allowed.includes(value) ? value : fallback;

const DEDUCTION_MODES: DeductionAmount['mode'][] = ['percent', 'amount'];

function cleanDeduction(amount: DeductionAmount, fallback: DeductionAmount): DeductionAmount {
    return { ...amount, mode: oneOf(amount.mode, DEDUCTION_MODES, fallback.mode) };
}

export function cleanSalary(value: unknown, tax: TaxYearData): SavedSalary | null {
    if (!isObject(value)) {
        return null;
    }
    const d = DEFAULT_SALARY_INPUTS;
    const inputs = mergeDefaults(d, value['inputs']);
    inputs.payType = oneOf(inputs.payType, ['salary', 'hourly'], d.payType);
    inputs.payFrequency = oneOf(inputs.payFrequency, PAY_FREQUENCIES, d.payFrequency);
    inputs.filingStatus = oneOf(inputs.filingStatus, Object.keys(FILING_STATUS_LABELS) as SalaryInputs['filingStatus'][], d.filingStatus);
    for (const key of ['medical', 'dentalVision', 'retirement', 'roth', 'other'] as const) {
        inputs[key] = cleanDeduction(inputs[key], d[key]);
    }
    inputs.state = normalizeStateCode(inputs.state, tax) ?? DEFAULT_SALARY_INPUTS.state;
    inputs.nextPayday = ISO_DATE.test(inputs.nextPayday) ? inputs.nextPayday : '';
    return {
        id: str(value['id']) || newId(),
        name: str(value['name'], 'Salary'),
        inputs,
        createdAt: str(value['createdAt']) || now(),
        updatedAt: str(value['updatedAt']) || now(),
    };
}

export function cleanLoan(value: unknown): SavedLoan | null {
    if (!isObject(value)) {
        return null;
    }
    const inputs = mergeDefaults(DEFAULT_LOAN_INPUTS, value['inputs']);
    inputs.termUnit = oneOf(inputs.termUnit, ['years', 'months'], DEFAULT_LOAN_INPUTS.termUnit);
    inputs.downPayment = cleanDeduction(inputs.downPayment, DEFAULT_LOAN_INPUTS.downPayment);
    return {
        id: str(value['id']) || newId(),
        name: str(value['name'], 'Loan'),
        inputs,
        createdAt: str(value['createdAt']) || now(),
        updatedAt: str(value['updatedAt']) || now(),
    };
}

function cleanItem(value: unknown): BudgetItem | null {
    if (!isObject(value)) {
        return null;
    }
    const raw = str(value['frequency'], 'Monthly') as Frequency;
    const frequency = Object.hasOwn(PERIODS_PER_YEAR, raw) ? raw : 'Monthly';
    const dueDay = num(value['dueDay'], 0);
    const paycheck = num(value['paycheck'], 0);
    const dueMonth = Math.round(num(value['dueMonth'], 0));
    return {
        id: str(value['id']) || newId(),
        name: str(value['name'], 'Item'),
        amount: Math.max(0, num(value['amount'])),
        frequency,
        category: str(value['category'], 'Other') || 'Other',
        dueDay: dueDay >= 1 && dueDay <= 31 ? Math.round(dueDay) : null,
        paycheck: !(dueDay >= 1 && dueDay <= 31) && [1, 2, 3, 4, -1].includes(paycheck) ? paycheck : null,
        dueMonth: takesDueMonth(frequency) && dueMonth >= 1 && dueMonth <= 12 ? dueMonth : null,
        payEarly: Math.min(2, Math.max(0, Math.round(num(value['payEarly'], 0)))),
        included: value['included'] !== false,
    };
}

function cleanGoal(value: unknown): SavingsGoal | null {
    if (!isObject(value)) {
        return null;
    }
    return {
        id: str(value['id']) || newId(),
        name: str(value['name'], 'Goal'),
        target: Math.max(0, num(value['target'])),
        saved: Math.max(0, num(value['saved'])),
        targetDate: str(value['targetDate']).match(/^\d{4}-\d{2}-\d{2}$/) ? value['targetDate'] : toIsoDate(new Date()),
        included: value['included'] !== false,
    };
}

function cleanPayment(value: unknown): Payment | null {
    if (!isObject(value) || !str(value['itemId']) || !/^\d{4}-\d{2}$/.test(str(value['occurrence'])) || !ISO_DATE.test(str(value['paidOn']))) {
        return null;
    }
    return {
        id: str(value['id']) || newId(),
        itemId: value['itemId'],
        occurrence: value['occurrence'],
        paidOn: value['paidOn'],
        amount: Math.max(0, num(value['amount'])),
    };
}

export function cleanBudget(value: unknown): Budget | null {
    if (!isObject(value) || !str(value['salaryId'])) {
        return null;
    }
    const list = <T>(v: unknown, clean: (x: unknown) => T | null) => Array.isArray(v) ? v.map(clean).filter((x): x is T => x !== null) : [];
    const items = list(value['items'], cleanItem);
    const setAside = num(value['setAside'], -1);
    return {
        id: str(value['id']) || newId(),
        salaryId: value['salaryId'],
        name: str(value['name'], 'Budget'),
        items,
        goals: list(value['goals'], cleanGoal),
        customCategories: Array.isArray(value['customCategories']) ? value['customCategories'].filter((c: unknown) => typeof c === 'string') : [],
        mode: oneOf<BudgetMode>(value['mode'], ['split', 'dueDate'], 'dueDate'),
        setAside: setAside >= 0 ? setAside : null,
        trackPayments: value['trackPayments'] === true,
        // Payments for deleted items are dropped.
        payments: list(value['payments'], cleanPayment).filter(p => items.some(i => i.id === p.itemId)),
        hiddenSuggestions: Array.isArray(value['hiddenSuggestions'])
            ? value['hiddenSuggestions'].filter((id: unknown) => typeof id === 'string' && items.some(i => i.id === id))
            : [],
        createdAt: str(value['createdAt']) || now(),
        updatedAt: str(value['updatedAt']) || now(),
    };
}

/** Reads an export file. Throws with a readable message if it is not one of ours. */
export function parseExport(text: string, tax: TaxYearData): ExportFile {
    let raw: unknown;
    try {
        raw = JSON.parse(text);
    } catch {
        throw new Error('This file is not valid JSON.');
    }
    if (!isObject(raw) || raw['app'] !== 'budget-planner') {
        throw new Error('This file is not a Budget Planner export.');
    }
    if (num(raw['schemaVersion']) > SCHEMA_VERSION) {
        throw new Error('This file was made by a newer version of the app. Update the app and try again.');
    }
    const arr = (v: unknown) => Array.isArray(v) ? v : [];
    const salaries = movePaydaysToSalaries(
        arr(raw['salaries']).map(s => cleanSalary(s, tax)).filter((s): s is SavedSalary => s !== null),
        arr(raw['budgets']));
    const salaryIds = new Set(salaries.map(s => s.id));
    return {
        app: 'budget-planner',
        schemaVersion: SCHEMA_VERSION,
        exportedAt: str(raw['exportedAt']),
        salaries,
        budgets: arr(raw['budgets']).map(cleanBudget).filter((b): b is Budget => b !== null && salaryIds.has(b.salaryId)),
        loans: arr(raw['loans']).map(cleanLoan).filter((l): l is SavedLoan => l !== null),
    };
}
