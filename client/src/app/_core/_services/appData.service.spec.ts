import { TestBed } from '@angular/core/testing';
import { AppDataService } from './appData.service';
import { MemoryBackend, STORAGE_BACKEND } from '../_storage/backend';
import { DEFAULT_SALARY_INPUTS } from '../_calc/salary';
import { DEFAULT_LOAN_INPUTS } from '../_calc/amortization';

describe('AppDataService', () => {
    let backend: MemoryBackend;
    let service: AppDataService;

    beforeEach(async () => {
        backend = new MemoryBackend();
        TestBed.configureTestingModule({ providers: [{ provide: STORAGE_BACKEND, useValue: backend }] });
        service = TestBed.inject(AppDataService);
        await service.ready;
    });

    it('saves, renames, duplicates and recalculates salaries', async () => {
        const s = await service.addSalary('Job', { ...DEFAULT_SALARY_INPUTS, annualSalary: 60000 });
        await service.updateSalary(s.id, { name: 'Main job' });
        const copy = await service.duplicateSalary(s.id);
        expect(service.salaries().map(x => x.name).sort()).toEqual(['Main job', 'Main job (copy)']);
        expect(service.salaryResults().get(copy!.id)!.grossYearly).toBe(60000);
        expect((await backend.getAll('salaries')).length).toBe(2);
    });

    it('deleting a salary deletes its budgets', async () => {
        const s = await service.addSalary('Job', DEFAULT_SALARY_INPUTS);
        const b = await service.addBudget(s.id, 'Home');
        await service.upsertItem(b.id, { id: 'i1', name: 'Rent', amount: 1000, frequency: 'Monthly', category: 'Housing', dueDay: 1, paycheck: null, included: true });
        expect(service.budgets()[0].items.length).toBe(1);
        await service.deleteSalary(s.id);
        expect(service.budgets()).toEqual([]);
        expect(await backend.getAll('budgets')).toEqual([]);
    });

    it('copies a budget with new ids', async () => {
        const s = await service.addSalary('Job', DEFAULT_SALARY_INPUTS);
        const b = await service.addBudget(s.id, 'A');
        await service.upsertItem(b.id, { id: 'i1', name: 'Rent', amount: 1000, frequency: 'Monthly', category: 'Housing', dueDay: 1, paycheck: null, included: true });
        const copy = await service.addBudget(s.id, 'B', service.budgets().find(x => x.id === b.id));
        expect(copy.items[0].name).toBe('Rent');
        expect(copy.items[0].id).not.toBe('i1');
        expect(service.budgetsFor(s.id).length).toBe(2);
    });

    it('exports and imports everything', async () => {
        const s = await service.addSalary('Job', { ...DEFAULT_SALARY_INPUTS, annualSalary: 50000, state: 'NY' });
        await service.addBudget(s.id, 'Home');
        await service.addLoan('Car', { ...DEFAULT_LOAN_INPUTS, loanAmount: 20000 });
        const text = JSON.stringify(service.exportData());

        await service.clearAll();
        expect(service.salaries()).toEqual([]);

        const counts = await service.importData(text, 'replace');
        expect(counts).toEqual({ salaries: 1, budgets: 1, loans: 1 });
        expect(service.salaries()[0].inputs.state).toBe('NY');
        await service.importData(text, 'merge');
        expect(service.salaries().length).toBe(1);
    });

    it('migrates old state names and fills missing fields on import', async () => {
        const file = { app: 'budget-planner', schemaVersion: 1, salaries: [{ id: 'a', name: 'Old', inputs: { annualSalary: 40000, state: 'PuertoRico' } }], budgets: [{ id: 'b', salaryId: 'missing' }] };
        const counts = await service.importData(JSON.stringify(file), 'merge');
        expect(counts.budgets).toBe(0);
        const saved = service.salaries()[0];
        expect(saved.inputs.state).toBe('PR');
        expect(saved.inputs.payFrequency).toBe('BiWeekly');
        expect(saved.inputs.medical).toEqual({ mode: 'amount', value: 0 });
    });

    it('replaces options the app does not know with defaults on import', async () => {
        const file = {
            app: 'budget-planner', schemaVersion: 1,
            salaries: [{ id: 'a', name: 'Odd', inputs: { annualSalary: 50000, filingStatus: 'married', payFrequency: 'Quarterly', payType: 'yearly', retirement: { mode: 'pct', value: 5 } } }],
            budgets: [{ id: 'b', salaryId: 'a', items: [{ id: 'i', name: 'X', amount: 10, frequency: 'toString' }] }],
            loans: [{ id: 'l', name: 'Car', inputs: { loanAmount: 1000, termUnit: 'decades', downPayment: { mode: 'x', value: 0 } } }],
        };
        await service.importData(JSON.stringify(file), 'merge');
        const inputs = service.salaries()[0].inputs;
        expect([inputs.filingStatus, inputs.payFrequency, inputs.payType, inputs.retirement.mode]).toEqual(['single', 'BiWeekly', 'salary', 'percent']);
        expect(service.salaryResults().get('a')).toBeDefined();
        expect(service.budgets()[0].items[0].frequency).toBe('Monthly');
        expect([service.loans()[0].inputs.termUnit, service.loans()[0].inputs.downPayment.mode]).toEqual(['years', 'percent']);
    });

    it('keeps both changes when a second one starts before the first is saved', async () => {
        const s = await service.addSalary('Job', DEFAULT_SALARY_INPUTS);
        const b = await service.addBudget(s.id, 'Home');
        const rent = { id: 'i1', name: 'Rent', amount: 1000, frequency: 'Monthly' as const, category: 'Housing', dueDay: 1, paycheck: null, included: true };
        await service.upsertItem(b.id, rent);
        await service.upsertItem(b.id, { ...rent, id: 'i2', name: 'Phone' });
        await Promise.all([
            service.upsertItem(b.id, { ...rent, included: false }),
            service.upsertItem(b.id, { ...rent, id: 'i2', name: 'Phone', included: false }),
        ]);
        const saved = (await backend.getAll<{ items: { included: boolean }[] }>('budgets'))[0];
        expect(saved.items.map(i => i.included)).toEqual([false, false]);
        expect(service.budgets()[0].items.map(i => i.included)).toEqual([false, false]);
    });

    it('saves payments, one per bill, and deletes them with their item but not when copying', async () => {
        const s = await service.addSalary('Job', DEFAULT_SALARY_INPUTS);
        const b = await service.addBudget(s.id, 'Home', undefined, 'split');
        expect([b.mode, b.trackPayments]).toEqual(['split', false]);
        await service.upsertItem(b.id, { id: 'i1', name: 'Rent', amount: 1000, frequency: 'Monthly', category: 'Housing', dueDay: 1, paycheck: null, included: true });
        await service.savePayment(b.id, { id: 'p1', itemId: 'i1', occurrence: '2027-01', paidOn: '2027-01-01', amount: 1000 });
        await service.savePayment(b.id, { id: 'p2', itemId: 'i1', occurrence: '2027-01', paidOn: '2027-01-02', amount: 990 });
        expect(service.budgets()[0].payments!.map(p => p.id)).toEqual(['p2']);

        const copy = await service.addBudget(s.id, 'Copy', service.budgets().find(x => x.id === b.id));
        expect([copy.mode, copy.payments]).toEqual(['split', []]);

        await service.hideSuggestion(b.id, 'i1');
        await service.hideSuggestion(b.id, 'i1');
        expect(service.budgets().find(x => x.id === b.id)!.hiddenSuggestions).toEqual(['i1']);
        await service.deleteItem(b.id, 'i1');
        const after = service.budgets().find(x => x.id === b.id)!;
        expect([after.payments, after.hiddenSuggestions]).toEqual([[], []]);
    });

    it('reads the budget mode, payments and bill schedules from a backup, dropping what does not fit', async () => {
        const file = {
            app: 'budget-planner', schemaVersion: 2,
            salaries: [{ id: 'a', name: 'Job', inputs: {} }],
            budgets: [{
                id: 'b', salaryId: 'a', mode: 'weird', setAside: 250, trackPayments: true, hiddenSuggestions: ['rent', 'gone', 7],
                items: [
                    { id: 'reg', name: 'Registration', amount: 120, frequency: 'Annually', dueMonth: 3, payEarly: 9 },
                    { id: 'rent', name: 'Rent', amount: 900, frequency: 'Monthly', dueMonth: 3 },
                ],
                payments: [
                    { id: 'p', itemId: 'reg', occurrence: '2027-03', paidOn: '2027-03-05', amount: 118 },
                    { id: 'q', itemId: 'gone', occurrence: '2027-03', paidOn: '2027-03-05', amount: 1 },
                    { id: 'r', itemId: 'reg', occurrence: 'March', paidOn: '2027-03-05', amount: 1 },
                ],
            }],
        };
        await service.importData(JSON.stringify(file), 'merge');
        const b = service.budgets()[0];
        expect([b.mode, b.setAside, b.trackPayments]).toEqual(['dueDate', 250, true]);
        expect(b.items.map(i => [i.dueMonth, i.payEarly])).toEqual([[3, 2], [null, 0]]);
        expect(b.payments!.map(p => p.id)).toEqual(['p']);
        expect(b.hiddenSuggestions).toEqual(['rent']);
    });

    it('rejects files that are not exports', async () => {
        await expect(service.importData('nope', 'merge')).rejects.toThrow('not valid JSON');
        await expect(service.importData('{"app":"other"}', 'merge')).rejects.toThrow('not a Budget Planner export');
        await expect(service.importData('{"app":"budget-planner","schemaVersion":99}', 'merge')).rejects.toThrow('newer version');
    });

    it('moves a payday saved on an old budget to its salary, on load and on import', async () => {
        const oldBudget = { id: 'b1', salaryId: 's1', name: 'Home', items: [{ id: 'i1', name: 'Rent', amount: 900, frequency: 'Monthly', category: 'Housing', dueDay: null, paycheck: 2, included: true }],
            goals: [], customCategories: [], nextPayday: '2027-01-08', createdAt: '', updatedAt: '' };
        const { nextPayday, ...oldInputs } = DEFAULT_SALARY_INPUTS;
        const oldSalary = { id: 's1', name: 'Job', inputs: oldInputs, createdAt: '', updatedAt: '' };

        const stored = new MemoryBackend();
        await stored.put('salaries', oldSalary);
        await stored.put('budgets', oldBudget);
        TestBed.resetTestingModule();
        TestBed.configureTestingModule({ providers: [{ provide: STORAGE_BACKEND, useValue: stored }] });
        const loaded = TestBed.inject(AppDataService);
        await loaded.ready;
        expect(loaded.salaries()[0].inputs.nextPayday).toBe('2027-01-08');

        await service.importData(JSON.stringify({ app: 'budget-planner', schemaVersion: 1, salaries: [oldSalary], budgets: [oldBudget], loans: [] }), 'replace');
        expect(service.salaries()[0].inputs.nextPayday).toBe('2027-01-08');
        expect(service.budgets()[0].items[0].paycheck).toBe(2);
    });
});
