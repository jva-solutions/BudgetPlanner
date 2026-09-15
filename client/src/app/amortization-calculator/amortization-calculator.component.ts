import { Component, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { AmortizationCalculatorParams } from '../_core/_models/Params/amortizationCalculatorParams';
import { form, FormField } from '@angular/forms/signals';
import { ButtonDirective } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { IftaLabelModule } from 'primeng/iftalabel';
import { AmortizationService } from '../_core/_services/amortization.service';
import { AmortizationGroupedResults } from '../_core/_models/ApiResponse/amortizationTableResults';
import { AmortizationCalculationSummary } from '../_core/_models/ApiResponse/amortizationCalculationSummary';
import { InputGroupModule } from 'primeng/inputgroup';
import { InputGroupAddonModule } from 'primeng/inputgroupaddon';
import { Percentage } from '@primeicons/angular/percentage';
import { ChevronDown } from '@primeicons/angular/chevron-down';
import { ChevronRight } from '@primeicons/angular/chevron-right';
import { Play } from '@primeicons/angular/play';
import { FluidModule } from 'primeng/fluid';
import { TableModule } from 'primeng/table';
import { DatePickerModule } from 'primeng/datepicker';
import { CardModule } from 'primeng/card';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { InputTextModule } from 'primeng/inputtext';
@Component({
    standalone: true,
    imports: [Percentage,ChevronDown,ChevronRight,Play,DatePickerModule,TableModule,FluidModule, FormField, ButtonDirective, InputNumberModule, IftaLabelModule, CardModule, ToggleSwitchModule, InputTextModule, InputGroupModule, InputGroupAddonModule, DatePipe, CurrencyPipe ],
    selector: 'app-amortization-calculator',
    templateUrl: 'amortization-calculator.component.html'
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
    amortizationCalculatorForm = form(this.amortizationCalculatorParams);

    amortizationTableResults : WritableSignal<AmortizationGroupedResults[]> = signal([])

    expandedRowKeys: WritableSignal<Record<number, boolean>> = signal({});

    savedAmortizations: WritableSignal<AmortizationCalculationSummary[]> = signal([])

    onSubmit(event: Event){
        event.preventDefault();
        this.calculate();
    }

    onRowExpand(event: { data: { year: number } }) {
        this.expandedRowKeys.update(keys => ({ ...keys, [event.data.year]: true }));
    }

    onRowCollapse(event: { data: { year: number } }) {
        this.expandedRowKeys.update(({ [event.data.year]: _, ...rest }) => rest);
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