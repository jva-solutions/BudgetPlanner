export interface AmortizationCalculationSummary {
    id: number
    principalLoan: number
    interestRate: number
    loanTerms: number
    startingDate: Date
    createdAtUtc: Date
    paymentCount: number
    description: string | null
}
