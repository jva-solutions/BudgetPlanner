import { Component, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { CurrencyPipe, DecimalPipe } from '@angular/common';
import { RouterLink } from '@angular/router';
import { form, FormField, min, required } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatCardModule } from '@angular/material/card';
import { MatTabsModule } from '@angular/material/tabs';
import { MatCheckboxModule } from '@angular/material/checkbox';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmDialogComponent, ConfirmDialogData } from '../_shared/dialogs/confirm-dialog/confirm-dialog.component';
import { EditBudgetItemDialogComponent, EditBudgetItemDialogData } from '../_shared/dialogs/edit-budget-item-dialog/edit-budget-item-dialog.component';
import { BudgetService } from '../_core/_services/budget.service';
import { SalaryCalculatorService } from '../_core/_services/salaryCalculator.service';
import { BudgetItem } from '../_core/_models/ApiResponse/budgetItem';
import { BudgetSummary } from '../_core/_models/ApiResponse/budgetSummary';
import { SalaryCalculationSummary } from '../_core/_models/ApiResponse/salaryCalculationSummary';

interface BudgetItemFormValue {
    description: string;
    monthlyAmount: number;
}

const PAY_FREQUENCY_LABELS: Record<string, string> = {
    Weekly: 'Weekly',
    BiWeekly: 'Bi-Weekly',
    SemiMonthly: 'Semi-Monthly',
    Monthly: 'Monthly',
    Annually: 'Annually'
};

@Component({
    standalone: true,
    imports: [FormField, RouterLink, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatTableModule, MatCardModule, MatTabsModule, MatCheckboxModule, MatMenuModule, CurrencyPipe, DecimalPipe],
    selector: 'app-budget',
    styleUrls: ['./budget.component.scss'],
    templateUrl: 'budget.component.html'
})

export class BudgetComponent implements OnInit {
    budgetService = inject(BudgetService);
    salaryCalculatorService = inject(SalaryCalculatorService);
    dialog = inject(MatDialog);

    savedSalaries: WritableSignal<SalaryCalculationSummary[]> = signal([]);
    selectedSalaryId: WritableSignal<number | null> = signal(null);

    items: WritableSignal<BudgetItem[]> = signal([]);
    summary: WritableSignal<BudgetSummary | null> = signal(null);

    // Which frequency tab is showing. Set to the salary's own cadence once a summary loads,
    // so the most relevant answer is the one on screen first.
    selectedTabIndex: WritableSignal<number> = signal(0);

    // A "what-if" dial rather than stored data: the share of whatever is left over that
    // realistically leaks away on unplanned spending. Applied on the client so it recomputes
    // instantly as you drag the number around.
    unexpectedPercent: WritableSignal<number> = signal(10);

    setUnexpectedPercent(value: string) {
        const parsed = Number(value);
        this.unexpectedPercent.set(Number.isFinite(parsed) ? Math.min(100, Math.max(0, parsed)) : 0);
    }

    /**
     * Negative by design - this is money leaving the leftover. Only a positive leftover can be
     * eaten into; if you are already over budget there is nothing left to lose.
     */
    unexpectedAmount(leftOver: number): number {
        return leftOver > 0 ? -(leftOver * this.unexpectedPercent() / 100) : 0;
    }

    /** What is realistically left to save once unexpected spending is taken off. */
    amountToSave(leftOver: number): number {
        return leftOver + this.unexpectedAmount(leftOver);
    }

    itemColumns = ['include', 'description', 'monthlyAmount', 'actions'];
    breakdownColumns = ['description', 'monthlyAmount', 'amountPerPeriod'];

    budgetItemFormValue = signal<BudgetItemFormValue>({
        description: '',
        monthlyAmount: 0
    });
    budgetItemForm = form(this.budgetItemFormValue, path => {
        required(path.description);
        min(path.monthlyAmount, 0);
    });

    payFrequencyLabel(payFrequency: string): string {
        return PAY_FREQUENCY_LABELS[payFrequency] ?? payFrequency;
    }

    salaryOptionLabel(salary: SalaryCalculationSummary): string {
        return salary.description?.trim() ? salary.description : 'Untitled';
    }

    onSalarySelected(salaryCalculationId: number) {
        this.selectedSalaryId.set(salaryCalculationId);
        this.refresh();
    }

    onSubmit(event: Event) {
        event.preventDefault();

        const salaryCalculationId = this.selectedSalaryId();

        if (salaryCalculationId === null || this.budgetItemForm().invalid()) {
            return;
        }

        this.budgetService.addItem({
            salaryCalculationId,
            isIncluded: true,
            ...this.budgetItemForm().value()
        }).subscribe(() => {
            this.budgetItemFormValue.set({ description: '', monthlyAmount: 0 });
            this.refresh();
        });
    }

    setItemIncluded(item: BudgetItem, isIncluded: boolean) {
        this.budgetService.updateItem(item.id, { isIncluded }).subscribe(() => this.refresh());
    }

    editItem(item: BudgetItem) {
        const data: EditBudgetItemDialogData = {
            description: item.description,
            monthlyAmount: item.monthlyAmount
        };

        this.dialog.open(EditBudgetItemDialogComponent, { data, width: '400px' })
            .afterClosed()
            .subscribe(changes => {
                if (changes === undefined) {
                    return;
                }

                this.budgetService.updateItem(item.id, changes).subscribe(() => this.refresh());
            });
    }

    deleteItem(item: BudgetItem) {
        const data: ConfirmDialogData = {
            title: `Delete ${item.description}?`,
            message: 'This cannot be undone.',
            confirmLabel: 'Delete'
        };

        this.dialog.open(ConfirmDialogComponent, { data, width: '400px' })
            .afterClosed()
            .subscribe(confirmed => {
                if (!confirmed) {
                    return;
                }

                this.budgetService.deleteItem(item.id).subscribe(() => this.refresh());
            });
    }

    private refresh() {
        const salaryCalculationId = this.selectedSalaryId();

        if (salaryCalculationId === null) {
            return;
        }

        this.budgetService.getItems(salaryCalculationId).subscribe(items => this.items.set(items));

        this.budgetService.getSummary(salaryCalculationId).subscribe(summary => {
            this.summary.set(summary);

            // A saved salary no longer carries a cadence of its own, so open on Monthly - the
            // cadence budgets are usually reasoned about in - rather than whichever tab is first.
            const monthly = summary.breakdowns.findIndex(b => b.payFrequency === 'Monthly');
            this.selectedTabIndex.set(Math.max(0, monthly));
        });
    }

    constructor() { }

    ngOnInit() {
        this.salaryCalculatorService.getHistory().subscribe(history => {
            this.savedSalaries.set(history);

            if (history.length > 0) {
                this.onSalarySelected(history[0].id);
            }
        });
    }
}
