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
