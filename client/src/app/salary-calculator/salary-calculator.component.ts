import { Component, inject, OnInit, signal, WritableSignal } from '@angular/core';
import { CurrencyPipe, DatePipe } from '@angular/common';
import { form, FormField } from '@angular/forms/signals';
import { ButtonDirective } from 'primeng/button';
import { InputNumberModule } from 'primeng/inputnumber';
import { IftaLabelModule } from 'primeng/iftalabel';
import { InputGroupModule } from 'primeng/inputgroup';
import { InputGroupAddonModule } from 'primeng/inputgroupaddon';
import { SelectModule } from 'primeng/select';
import { TableModule } from 'primeng/table';
import { CardModule } from 'primeng/card';
import { ToggleSwitchModule } from 'primeng/toggleswitch';
import { InputTextModule } from 'primeng/inputtext';
import { Percentage } from '@primeicons/angular/percentage';
import { Play } from '@primeicons/angular/play';
import { SalaryCalculatorService } from '../_core/_services/salaryCalculator.service';
import { SalaryCalculatorParams } from '../_core/_models/Params/salaryCalculatorParams';
import { SalaryCalculationResult } from '../_core/_models/ApiResponse/salaryCalculationResult';
import { SalaryCalculationSummary } from '../_core/_models/ApiResponse/salaryCalculationSummary';

@Component({
    standalone: true,
    imports: [Percentage, Play, FormField, ButtonDirective, InputNumberModule, IftaLabelModule, InputGroupModule, InputGroupAddonModule, SelectModule, TableModule, CardModule, ToggleSwitchModule, InputTextModule, DatePipe, CurrencyPipe],
    selector: 'app-salary-calculator',
    templateUrl: 'salary-calculator.component.html'
})

export class SalaryCalculatorComponent implements OnInit {
    salaryCalculatorService = inject(SalaryCalculatorService);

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
    salaryCalculatorForm = form(this.salaryCalculatorParams);

    salaryResult: WritableSignal<SalaryCalculationResult | null> = signal(null);

    savedCalculations: WritableSignal<SalaryCalculationSummary[]> = signal([]);

    onSubmit(event: Event) {
        event.preventDefault();
        this.calculate();
    }

    useSavedCalculation(saved: SalaryCalculationSummary) {
        this.salaryCalculatorParams.set({
            payFrequency: saved.payFrequency,
            grossYearlyPay: saved.grossYearlyPay,
            state: saved.state,
            medicalPercent: saved.medicalPercent,
            retirementPercent: saved.retirementPercent,
            saveCalculation: false,
            description: ''
        });
        this.calculate();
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
