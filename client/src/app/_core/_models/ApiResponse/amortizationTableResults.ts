export interface AmortizationResult {
    interestPayment: number
    principalPayment: number
    total: number
    loanPrincipalAmount: number
    paymentNumber: number
    paymentDate: Date
}

export interface AmortizationGroupedResults {
    year: number
    totalPaidInterest: number
    totalPaidPrincipal: number
    loanAmountAtEndOfYear: number
    amortizationResultsDto: AmortizationResult[]
}
