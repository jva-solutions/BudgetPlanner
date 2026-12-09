import { Routes } from '@angular/router';
import { HomeComponent } from './home/home.component';

export const routes: Routes = [
    { path: '', title: 'Budget Planner', component: HomeComponent },
    {
        path: 'salary-calculator',
        title: 'Salary calculator · Budget Planner',
        loadComponent: () => import('./salary-calculator/salary-calculator.component').then(m => m.SalaryCalculatorComponent),
    },
    {
        path: 'budget-calculator',
        title: 'Budget · Budget Planner',
        loadComponent: () => import('./budget-calculator/budget.component').then(m => m.BudgetComponent),
    },
    {
        path: 'amortization-calculator',
        title: 'Loan calculator · Budget Planner',
        loadComponent: () => import('./amortization-calculator/amortization-calculator.component').then(m => m.AmortizationCalculatorComponent),
    },
    {
        path: 'tax-brackets',
        title: 'Tax brackets · Budget Planner',
        loadComponent: () => import('./tax-brackets/tax-brackets.component').then(m => m.TaxBracketsComponent),
    },
    {
        path: 'data',
        title: 'Your data & privacy · Budget Planner',
        loadComponent: () => import('./data/data.component').then(m => m.DataComponent),
    },
    { path: '**', redirectTo: '' },
];
