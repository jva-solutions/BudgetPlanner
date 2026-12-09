import { Budget, BudgetItem, SavingsGoal } from '../_calc/budget';
import { DEFAULT_LOAN_INPUTS, LoanInputs } from '../_calc/amortization';
import { DEFAULT_SALARY_INPUTS, SalaryInputs } from '../_calc/salary';
import { normalizeStateCode, TaxYearData } from '../_calc/taxData';
import { Frequency, PERIODS_PER_YEAR } from '../_calc/frequencies';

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

/** Version of the export file and of the record shapes inside it. */
export const SCHEMA_VERSION = 1;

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

export function cleanSalary(value: unknown, tax: TaxYearData): SavedSalary | null {
    if (!isObject(value)) {
        return null;
    }
    const inputs = mergeDefaults(DEFAULT_SALARY_INPUTS, value['inputs']);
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
    return {
        id: str(value['id']) || newId(),
        name: str(value['name'], 'Loan'),
        inputs: mergeDefaults(DEFAULT_LOAN_INPUTS, value['inputs']),
        createdAt: str(value['createdAt']) || now(),
        updatedAt: str(value['updatedAt']) || now(),
    };
}

function cleanItem(value: unknown): BudgetItem | null {
    if (!isObject(value)) {
        return null;
    }
    const frequency = str(value['frequency'], 'Monthly') as Frequency;
    const dueDay = num(value['dueDay'], 0);
    const paycheck = num(value['paycheck'], 0);
    return {
        id: str(value['id']) || newId(),
        name: str(value['name'], 'Item'),
        amount: Math.max(0, num(value['amount'])),
        frequency: frequency in PERIODS_PER_YEAR ? frequency : 'Monthly',
        category: str(value['category'], 'Other') || 'Other',
        dueDay: dueDay >= 1 && dueDay <= 31 ? Math.round(dueDay) : null,
        paycheck: !(dueDay >= 1 && dueDay <= 31) && [1, 2, 3, 4, -1].includes(paycheck) ? paycheck : null,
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
        targetDate: str(value['targetDate']).match(/^\d{4}-\d{2}-\d{2}$/) ? value['targetDate'] : new Date().toISOString().slice(0, 10),
        included: value['included'] !== false,
    };
}

export function cleanBudget(value: unknown): Budget | null {
    if (!isObject(value) || !str(value['salaryId'])) {
        return null;
    }
    const list = <T>(v: unknown, clean: (x: unknown) => T | null) => Array.isArray(v) ? v.map(clean).filter((x): x is T => x !== null) : [];
    return {
        id: str(value['id']) || newId(),
        salaryId: value['salaryId'],
        name: str(value['name'], 'Budget'),
        items: list(value['items'], cleanItem),
        goals: list(value['goals'], cleanGoal),
        customCategories: Array.isArray(value['customCategories']) ? value['customCategories'].filter((c: unknown) => typeof c === 'string') : [],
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
