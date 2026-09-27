import { BudgetItemBreakdown } from './budgetItemBreakdown';

export interface BudgetFrequencyBreakdown {
    payFrequency: string
    periodsPerYear: number
    netPayPerPeriod: number
    totalSetAsidePerPeriod: number
    remainingPerPeriod: number
    items: BudgetItemBreakdown[]
}
