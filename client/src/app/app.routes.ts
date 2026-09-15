import { Routes } from '@angular/router';
import { BudgetComponent } from './budget-calculator/budget.component';
import { HomeComponent } from './home/home.component';
import { AmortizationCalculatorComponent } from './amortization-calculator/amortization-calculator.component';
import { TaxBracketsComponent } from './tax-brackets/tax-brackets.component';
import { SalaryCalculatorComponent } from './salary-calculator/salary-calculator.component';

export const routes: Routes = [
    {
        path:'',
        title: 'Home',
        component: HomeComponent
    },
    {
        path:'amortization-calculator',
        title: 'Amortization Calculator',
        component: AmortizationCalculatorComponent
    },
    {
        path:'tax-brackets',
        title: 'Tax Brackets',
        component: TaxBracketsComponent
    },
    {
        path:'budget-calculator',
        title: 'Budget Calculator',
        component: BudgetComponent
    },
    {
        path:'salary-calculator',
        title: 'Salary Calculator',
        component: SalaryCalculatorComponent
    }

];
