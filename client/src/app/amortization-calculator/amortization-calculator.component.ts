import { Component, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { AmortizationCalculatorParams } from '../_core/_models/Params/amortizationCalculatorParams';
import { form, FormField, max, min } from '@angular/forms/signals';
import { AmortizationService } from '../_core/_services/amortization.service';
import { AmortizationGroupedResults } from '../_core/_models/ApiResponse/amortizationTableResults';
import { AmortizationCalculationSummary } from '../_core/_models/ApiResponse/amortizationCalculationSummary';
import { MatButtonModule } from '@angular/material/button';
import { MatIconModule } from '@angular/material/icon';
import { MatFormFieldModule } from '@angular/material/form-field';
import { MatInputModule } from '@angular/material/input';
import { MatTableModule } from '@angular/material/table';
import { MatCardModule } from '@angular/material/card';
import { MatSlideToggleModule } from '@angular/material/slide-toggle';
import { MatDatepicker, MatDatepickerModule } from '@angular/material/datepicker';
@Component({
    standalone: true,
    imports: [FormField, MatButtonModule, MatIconModule, MatFormFieldModule, MatInputModule, MatTableModule, MatCardModule, MatSlideToggleModule, MatDatepickerModule, DatePipe, CurrencyPipe ],
    selector: 'app-amortization-calculator',
    templateUrl: 'amortization-calculator.component.html',
    // A detail row is rendered for every year; when its cell is empty (collapsed) this
    // keeps it from taking up any vertical space.
    styles: `
        .detail-row {
            height: 0;
        }

        .detail-row td {
            padding: 0;
            border-bottom: none;
        }
    `
})

export class AmortizationCalculatorComponent implements OnInit {
    amortizationService = inject(AmortizationService);

    amortizationCalculatorParams = signal<AmortizationCalculatorParams>({
        principalLoan: 0,
        interestRate: 0,
        loanTerms: 0,
        startingDate: new Date(),
        saveAmortization: false,
        description: ''
    });
    // Range constraints live in the schema, not on the inputs: signal forms owns the
    // native min/max attributes and rejects them being set directly in the template.
    amortizationCalculatorForm = form(this.amortizationCalculatorParams, path => {
        min(path.principalLoan, 0);
        max(path.interestRate, 100);
        min(path.interestRate, 0);
    });

    amortizationTableResults : WritableSignal<AmortizationGroupedResults[]> = signal([])

    expandedRowKeys: WritableSignal<Record<number, boolean>> = signal({});

    savedAmortizations: WritableSignal<AmortizationCalculationSummary[]> = signal([])

    savedColumns = ['description', 'createdAtUtc', 'actions'];
    yearColumns = ['expand', 'year', 'totalInterest', 'totalPrincipal', 'remainingPrincipal'];
    monthColumns = ['month', 'paymentNumber', 'principal', 'interest', 'total', 'remainingPrincipal'];

    onSubmit(event: Event){
        event.preventDefault();
        this.calculate();
    }

    isRowExpanded(year: number): boolean {
        return this.expandedRowKeys()[year] ?? false;
    }

    toggleRow(year: number) {
        this.expandedRowKeys.update(keys => {
            if (keys[year]) {
                const { [year]: _, ...rest } = keys;
                return rest;
            }
            return { ...keys, [year]: true };
        });
    }

    // The month grid is reached through the multi-year view, so close the picker as soon as
    // a month is chosen rather than letting it drill down to a day.
    onMonthSelected(date: Date, picker: MatDatepicker<Date>) {
        this.amortizationCalculatorForm.startingDate().value.set(date);
        picker.close();
    }

    useSavedAmortization(saved: AmortizationCalculationSummary) {
        this.amortizationCalculatorParams.set({
            principalLoan: saved.principalLoan,
            interestRate: saved.interestRate,
            loanTerms: saved.loanTerms,
            startingDate: new Date(saved.startingDate),
            saveAmortization: false,
            description: ''
        });
        this.calculate();
    }

    private calculate() {
        this.amortizationService.getAmortizationTable(this.amortizationCalculatorForm().value()).subscribe(
            _ => {
                this.amortizationTableResults.set(_);
                this.expandedRowKeys.set({});
                this.refreshHistory();
            }
        )
    }

    private refreshHistory() {
        this.amortizationService.getHistory().subscribe(
            _ => this.savedAmortizations.set(_)
        )
    }


    constructor() { }

    ngOnInit() {
        this.refreshHistory();
    }
}