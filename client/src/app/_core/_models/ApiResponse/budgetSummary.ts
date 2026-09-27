import { BudgetFrequencyBreakdown } from './budgetFrequencyBreakdown';

export interface BudgetSummary {
    salaryCalculationId: number
    salaryDescription: string | null
    netYearlyPay: number
    totalMonthlyBudget: number
    totalYearlyBudget: number
    yearlySurplus: number
    percentOfNetPay: number
    excludedItemCount: number
    excludedMonthlyTotal: number
    breakdowns: BudgetFrequencyBreakdown[]
}
