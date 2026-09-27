import { Component, computed, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { form, FormField, max, min } from '@angular/forms/signals';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatSelectModule } from '@angular/material/select';
import { MatTableModule } from '@angular/material/table';
import { MatCardModule } from '@angular/material/card';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatMenuModule } from '@angular/material/menu';
import { MatDialog } from '@angular/material/dialog';
import { ConfirmDialogComponent, ConfirmDialogData } from '../_shared/dialogs/confirm-dialog/confirm-dialog.component';
import { EditDescriptionDialogComponent, EditDescriptionDialogData } from '../_shared/dialogs/edit-description-dialog/edit-description-dialog.component';
import { SalaryCalculatorService } from '../_core/_services/salaryCalculator.service';
import { SalaryCalculatorParams } from '../_core/_models/Params/salaryCalculatorParams';
import { SalaryCalculationResult } from '../_core/_models/ApiResponse/salaryCalculationResult';
import { SalaryCalculationSummary } from '../_core/_models/ApiResponse/salaryCalculationSummary';

@Component({
    standalone: true,
    imports: [FormField, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, MatSelectModule, MatTableModule, MatCardModule, MatSlideToggleModule, MatMenuModule, DatePipe, CurrencyPipe],
    selector: 'app-salary-calculator',
    templateUrl: 'salary-calculator.component.html'
})

export class SalaryCalculatorComponent implements OnInit {
    salaryCalculatorService = inject(SalaryCalculatorService);
    dialog = inject(MatDialog);

    payFrequencyOptions = [
        { label: 'Weekly', value: 'Weekly' },
        { label: 'Bi-Weekly', value: 'BiWeekly' },
        { label: 'Semi-Monthly', value: 'SemiMonthly' },
        { label: 'Monthly', value: 'Monthly' },
        { label: 'Annually', value: 'Annually' }
    ];

    stateOptions = [
        { label: 'Puerto Rico', value: 'PuertoRico' },
        { label: 'Florida', value: 'Florida' },
        { label: 'Texas', value: 'Texas' }
    ];

    salaryCalculatorParams = signal<SalaryCalculatorParams>({
        payFrequency: 'BiWeekly',
        grossYearlyPay: 0,
        state: 'Florida',
        medicalPercent: 0,
        retirementPercent: 0,
        saveCalculation: false,
        description: ''
    });
    // Range constraints live in the schema, not on the inputs: signal forms owns the
    // native min/max attributes and rejects them being set directly in the template.
    salaryCalculatorForm = form(this.salaryCalculatorParams, path => {
        min(path.grossYearlyPay, 0);
        min(path.medicalPercent, 0);
        max(path.medicalPercent, 100);
        min(path.retirementPercent, 0);
        max(path.retirementPercent, 100);
    });

    salaryResult: WritableSignal<SalaryCalculationResult | null> = signal(null);

    savedCalculations: WritableSignal<SalaryCalculationSummary[]> = signal([]);

    savedColumns = ['description', 'createdAtUtc', 'actions'];
    summaryColumns = ['category', 'yearly', 'perPeriod'];
    breakdownColumns = ['bracket', 'rate', 'taxableAmount', 'tax'];

    // Built here rather than inline in the template so the table receives a stable
    // array reference and only re-renders when the result actually changes.
    summaryRows = computed(() => {
        const result = this.salaryResult();
        if (!result) {
            return [];
        }
        return [
            { category: 'Gross Pay', yearly: result.grossYearlyPay, perPeriod: result.grossPayPerPeriod },
            { category: 'Medical Deduction', yearly: result.medicalDeductionAmount, perPeriod: result.medicalDeductionPerPeriod },
            { category: '401k Deduction', yearly: result.retirementDeductionAmount, perPeriod: result.retirementDeductionPerPeriod },
            { category: 'Federal Income Tax', yearly: result.federalIncomeTax, perPeriod: result.federalIncomeTaxPerPeriod },
            { category: 'State Income Tax', yearly: result.stateIncomeTax, perPeriod: result.stateIncomeTaxPerPeriod },
            { category: 'Social Security', yearly: result.socialSecurityTax, perPeriod: result.socialSecurityTaxPerPeriod },
            { category: 'Medicare', yearly: result.medicareTax, perPeriod: result.medicareTaxPerPeriod },
            { category: 'Total Tax', yearly: result.totalTax, perPeriod: result.totalTaxPerPeriod }
        ];
    });

    onSubmit(event: Event) {
        event.preventDefault();
        this.calculate();
    }

    useSavedCalculation(saved: SalaryCalculationSummary) {
        this.salaryCalculatorParams.set({
            // Pay frequency is not stored on a saved entry - it only decides how the figures are
            // sliced for display, so keep whichever view the user is currently looking at.
            payFrequency: this.salaryCalculatorParams().payFrequency,
            grossYearlyPay: saved.grossYearlyPay,
            state: saved.state,
            medicalPercent: saved.medicalPercent,
            retirementPercent: saved.retirementPercent,
            saveCalculation: false,
            description: ''
        });
        this.calculate();
    }

    editDescription(saved: SalaryCalculationSummary) {
        const data: EditDescriptionDialogData = {
            title: 'Edit description',
            label: 'Description:',
            value: saved.description
        };

        this.dialog.open(EditDescriptionDialogComponent, { data, width: '400px' })
            .afterClosed()
            .subscribe(description => {
                if (description === undefined) {
                    return;
                }

                this.salaryCalculatorService.updateDescription(saved.id, description)
                    .subscribe(() => this.refreshHistory());
            });
    }

    /**
     * Overwrites the saved entry with whatever the calculator is showing right now. The inputs are
     * sent rather than the results - the API recalculates so a saved row can never disagree with
     * the inputs it is stored against.
     */
    updateWithCurrent(saved: SalaryCalculationSummary) {
        if (this.salaryResult() === null) {
            return;
        }

        this.salaryCalculatorService.updateCalculation(saved.id, this.salaryCalculatorForm().value())
            .subscribe(() => this.refreshHistory());
    }

    deleteCalculation(saved: SalaryCalculationSummary) {
        const name = saved.description?.trim() ? saved.description : 'this calculation';
        const itemWarning = saved.budgetItemCount > 0
            ? ` This also deletes ${saved.budgetItemCount} budget item${saved.budgetItemCount === 1 ? '' : 's'} attached to it.`
            : '';

        const data: ConfirmDialogData = {
            title: `Delete ${name}?`,
            message: `This cannot be undone.${itemWarning}`,
            confirmLabel: 'Delete'
        };

        this.dialog.open(ConfirmDialogComponent, { data, width: '400px' })
            .afterClosed()
            .subscribe(confirmed => {
                if (!confirmed) {
                    return;
                }

                this.salaryCalculatorService.deleteCalculation(saved.id)
                    .subscribe(() => this.refreshHistory());
            });
    }

    private calculate() {
        this.salaryCalculatorService.calculateSalary(this.salaryCalculatorForm().value()).subscribe(
            result => {
                this.salaryResult.set(result);
                this.refreshHistory();
            }
        )
    }

    private refreshHistory() {
        this.salaryCalculatorService.getHistory().subscribe(
            history => this.savedCalculations.set(history)
        )
    }

    payFrequencyLabel(payFrequency: string): string {
        return this.payFrequencyOptions.find(option => option.value === payFrequency)?.label ?? payFrequency;
    }

    constructor() { }

    ngOnInit() {
        this.refreshHistory();
    }
}
