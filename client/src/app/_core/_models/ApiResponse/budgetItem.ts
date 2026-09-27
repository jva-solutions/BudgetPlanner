export interface BudgetItem {
    id: number
    description: string
    monthlyAmount: number
    isIncluded: boolean
    createdAtUtc: Date
}
