export interface SalaryCalculationSummary {
    id: number
    state: string
    grossYearlyPay: number
    medicalPercent: number
    retirementPercent: number
    federalIncomeTax: number
    stateIncomeTax: number
    socialSecurityTax: number
    medicareTax: number
    netYearlyPay: number
    createdAtUtc: Date
    description: string | null
    budgetItemCount: number
}
