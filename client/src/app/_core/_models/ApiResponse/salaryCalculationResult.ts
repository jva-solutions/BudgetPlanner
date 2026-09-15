export interface TaxBracketBreakdown {
    jurisdiction: string
    minIncome: number
    maxIncome: number | null
    rate: number
    taxableAmountInBracket: number
    taxForBracket: number
}

export interface SalaryCalculationResult {
    payFrequency: string
    grossYearlyPay: number
    medicalDeductionAmount: number
    retirementDeductionAmount: number
    federalTaxableIncome: number
    stateTaxableIncome: number
    federalIncomeTax: number
    stateIncomeTax: number
    socialSecurityTax: number
    medicareTax: number
    totalTax: number
    netYearlyPay: number
    grossPayPerPeriod: number
    medicalDeductionPerPeriod: number
    retirementDeductionPerPeriod: number
    federalIncomeTaxPerPeriod: number
    stateIncomeTaxPerPeriod: number
    socialSecurityTaxPerPeriod: number
    medicareTaxPerPeriod: number
    totalTaxPerPeriod: number
    netPayPerPeriod: number
    federalBracketBreakdown: TaxBracketBreakdown[]
    stateBracketBreakdown: TaxBracketBreakdown[]
}
