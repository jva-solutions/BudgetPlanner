import { computed, inject, Injectable, signal } from '@angular/core';
import { Budget, BudgetItem, BudgetMode, Payment, SavingsGoal } from '../_calc/budget';
import { LoanInputs } from '../_calc/amortization';
import { calculateSalary, DEFAULT_SALARY_INPUTS, SalaryInputs, SalaryResult } from '../_calc/salary';
import { STORAGE_BACKEND, STORE_NAMES } from '../_storage/backend';
import { ExportFile, movePaydaysToSalaries, newId, parseExport, SavedLoan, SavedSalary, SCHEMA_VERSION } from '../_storage/records';
import { TaxDataService } from './taxData.service';

const byUpdated = <T extends { updatedAt: string }>(list: T[]) => [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
const now = () => new Date().toISOString();

/**
 * Everything the user saves, kept on this device in IndexedDB. Inputs are stored, never results:
 * results are recalculated on load so they always use the current tax tables.
 */
@Injectable({ providedIn: 'root' })
export class AppDataService {
    private backend = inject(STORAGE_BACKEND);
    private tax = inject(TaxDataService);

    readonly salaries = signal<SavedSalary[]>([]);
    readonly budgets = signal<Budget[]>([]);
    readonly loans = signal<SavedLoan[]>([]);
    readonly loaded = signal(false);
    readonly error = signal<string | null>(null);

    readonly ready: Promise<void> = this.load();

    /** Recalculated results for each saved salary, keyed by id. */
    readonly salaryResults = computed(() => {
        const data = this.tax.get();
        const map = new Map<string, SalaryResult>();
        for (const s of this.salaries()) {
            try {
                map.set(s.id, calculateSalary(s.inputs, data));
            } catch {
                // A record with an unknown state is skipped rather than breaking the page.
            }
        }
        return map;
    });

    private async load() {
        try {
            const [salaries, budgets, loans] = await Promise.all([
                this.backend.getAll<SavedSalary>('salaries'),
                this.backend.getAll<Budget>('budgets'),
                this.backend.getAll<SavedLoan>('loans'),
            ]);
            // Fill fields added after a record was saved, and carry over paydays from old budgets.
            const filled = salaries.map(s => ({ ...s, inputs: { ...DEFAULT_SALARY_INPUTS, ...s.inputs } }));
            this.salaries.set(byUpdated(movePaydaysToSalaries(filled, budgets)));
            this.budgets.set(byUpdated(budgets));
            this.loans.set(byUpdated(loans));
        } catch (e) {
            this.error.set('Saved data could not be loaded. Your browser may be blocking storage for this site.');
            console.error(e);
        } finally {
            this.loaded.set(true);
        }
    }

    // Salaries

    async addSalary(name: string, inputs: SalaryInputs): Promise<SavedSalary> {
        const record: SavedSalary = { id: newId(), name: name.trim() || 'Salary', inputs: structuredClone(inputs), createdAt: now(), updatedAt: now() };
        await this.backend.put('salaries', record);
        this.salaries.update(list => [record, ...list]);
        return record;
    }

    async updateSalary(id: string, changes: Partial<Pick<SavedSalary, 'name' | 'inputs'>>): Promise<void> {
        const current = this.salaries().find(s => s.id === id);
        if (!current) {
            return;
        }
        const record: SavedSalary = { ...current, ...structuredClone(changes), updatedAt: now() };
        // The list is updated before the write, so a second change made while this one is still
        // saving starts from it instead of from the old record (which would undo this change).
        this.salaries.update(list => byUpdated(list.map(s => s.id === id ? record : s)));
        await this.backend.put('salaries', record);
    }

    async duplicateSalary(id: string): Promise<SavedSalary | null> {
        const current = this.salaries().find(s => s.id === id);
        return current ? this.addSalary(`${current.name} (copy)`, current.inputs) : null;
    }

    /** Deletes the salary and every budget built on it. */
    async deleteSalary(id: string): Promise<void> {
        for (const budget of this.budgets().filter(b => b.salaryId === id)) {
            await this.backend.delete('budgets', budget.id);
        }
        await this.backend.delete('salaries', id);
        this.budgets.update(list => list.filter(b => b.salaryId !== id));
        this.salaries.update(list => list.filter(s => s.id !== id));
    }

    // Budgets

    budgetsFor(salaryId: string): Budget[] {
        return this.budgets().filter(b => b.salaryId === salaryId);
    }

    /** A copy keeps the mode and money set aside but not the payments, which belong to the original. */
    async addBudget(salaryId: string, name: string, copyFrom?: Budget, mode?: BudgetMode): Promise<Budget> {
        const record: Budget = {
            id: newId(),
            salaryId,
            name: name.trim() || 'Budget',
            items: (copyFrom?.items ?? []).map(i => ({ ...i, id: newId() })),
            goals: (copyFrom?.goals ?? []).map(g => ({ ...g, id: newId() })),
            customCategories: [...(copyFrom?.customCategories ?? [])],
            mode: mode ?? copyFrom?.mode ?? 'dueDate',
            setAside: copyFrom?.setAside ?? null,
            trackPayments: copyFrom?.trackPayments ?? false,
            // Payments and hidden suggestions point at the original's item ids.
            payments: [],
            hiddenSuggestions: [],
            createdAt: now(),
            updatedAt: now(),
        };
        await this.backend.put('budgets', record);
        this.budgets.update(list => [record, ...list]);
        return record;
    }

    async saveBudget(budget: Budget): Promise<void> {
        const record = { ...structuredClone(budget), updatedAt: now() };
        // Updated before the write for the same reason as in `updateSalary`.
        this.budgets.update(list => byUpdated(list.map(b => b.id === record.id ? record : b)));
        await this.backend.put('budgets', record);
    }

    async updateBudget(id: string, change: (budget: Budget) => void): Promise<void> {
        const current = this.budgets().find(b => b.id === id);
        if (!current) {
            return;
        }
        const copy = structuredClone(current);
        change(copy);
        await this.saveBudget(copy);
    }

    upsertItem(budgetId: string, item: BudgetItem): Promise<void> {
        return this.updateBudget(budgetId, b => {
            const index = b.items.findIndex(i => i.id === item.id);
            if (index >= 0) {
                b.items[index] = item;
            } else {
                b.items.push(item);
            }
        });
    }

    /** Deletes the item, its payments and its hidden suggestion. */
    deleteItem(budgetId: string, itemId: string): Promise<void> {
        return this.updateBudget(budgetId, b => {
            b.items = b.items.filter(i => i.id !== itemId);
            b.payments = (b.payments ?? []).filter(p => p.itemId !== itemId);
            b.hiddenSuggestions = (b.hiddenSuggestions ?? []).filter(id => id !== itemId);
        });
    }

    /** Stops "even it out" from suggesting this item, or with `hidden` false, lets it again. */
    hideSuggestion(budgetId: string, itemId: string, hidden = true): Promise<void> {
        return this.updateBudget(budgetId, b => {
            const rest = (b.hiddenSuggestions ?? []).filter(id => id !== itemId);
            b.hiddenSuggestions = hidden ? [...rest, itemId] : rest;
        });
    }

    /** Saves a payment, replacing any other payment for the same bill. */
    savePayment(budgetId: string, payment: Payment): Promise<void> {
        return this.updateBudget(budgetId, b => {
            b.payments = [...(b.payments ?? []).filter(p => p.id !== payment.id && !(p.itemId === payment.itemId && p.occurrence === payment.occurrence)), payment];
        });
    }

    deletePayment(budgetId: string, paymentId: string): Promise<void> {
        return this.updateBudget(budgetId, b => { b.payments = (b.payments ?? []).filter(p => p.id !== paymentId); });
    }

    upsertGoal(budgetId: string, goal: SavingsGoal): Promise<void> {
        return this.updateBudget(budgetId, b => {
            const index = b.goals.findIndex(g => g.id === goal.id);
            if (index >= 0) {
                b.goals[index] = goal;
            } else {
                b.goals.push(goal);
            }
        });
    }

    deleteGoal(budgetId: string, goalId: string): Promise<void> {
        return this.updateBudget(budgetId, b => { b.goals = b.goals.filter(g => g.id !== goalId); });
    }

    async deleteBudget(id: string): Promise<void> {
        await this.backend.delete('budgets', id);
        this.budgets.update(list => list.filter(b => b.id !== id));
    }

    // Loans

    async addLoan(name: string, inputs: LoanInputs): Promise<SavedLoan> {
        const record: SavedLoan = { id: newId(), name: name.trim() || 'Loan', inputs: structuredClone(inputs), createdAt: now(), updatedAt: now() };
        await this.backend.put('loans', record);
        this.loans.update(list => [record, ...list]);
        return record;
    }

    async updateLoan(id: string, changes: Partial<Pick<SavedLoan, 'name' | 'inputs'>>): Promise<void> {
        const current = this.loans().find(l => l.id === id);
        if (!current) {
            return;
        }
        const record: SavedLoan = { ...current, ...structuredClone(changes), updatedAt: now() };
        // Updated before the write for the same reason as in `updateSalary`.
        this.loans.update(list => byUpdated(list.map(l => l.id === id ? record : l)));
        await this.backend.put('loans', record);
    }

    async deleteLoan(id: string): Promise<void> {
        await this.backend.delete('loans', id);
        this.loans.update(list => list.filter(l => l.id !== id));
    }

    // Backup

    exportData(): ExportFile {
        return {
            app: 'budget-planner',
            schemaVersion: SCHEMA_VERSION,
            exportedAt: now(),
            salaries: this.salaries(),
            budgets: this.budgets(),
            loans: this.loans(),
        };
    }

    /**
     * Loads an export file. `replace` wipes current data first; `merge` keeps it and overwrites
     * records with the same id. Returns how many records were read.
     */
    async importData(text: string, mode: 'merge' | 'replace'): Promise<{ salaries: number; budgets: number; loans: number }> {
        const file = parseExport(text, this.tax.get());
        if (mode === 'replace') {
            await this.clearAll();
        }
        for (const s of file.salaries) await this.backend.put('salaries', s);
        for (const b of file.budgets) await this.backend.put('budgets', b);
        for (const l of file.loans) await this.backend.put('loans', l);
        const merge = <T extends { id: string; updatedAt: string }>(current: T[], incoming: T[]) =>
            byUpdated([...current.filter(c => !incoming.some(i => i.id === c.id)), ...incoming]);
        this.salaries.update(list => merge(list, file.salaries));
        this.budgets.update(list => merge(list, file.budgets));
        this.loans.update(list => merge(list, file.loans));
        return { salaries: file.salaries.length, budgets: file.budgets.length, loans: file.loans.length };
    }

    async clearAll(): Promise<void> {
        for (const store of STORE_NAMES) {
            await this.backend.clear(store);
        }
        this.salaries.set([]);
        this.budgets.set([]);
        this.loans.set([]);
    }
}
