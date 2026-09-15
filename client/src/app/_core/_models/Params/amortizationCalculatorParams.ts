export interface AmortizationCalculatorParams{
    principalLoan: number;
    interestRate: number;
    loanTerms: number;
    startingDate: Date;
    saveAmortization: boolean;
    description: string;
}