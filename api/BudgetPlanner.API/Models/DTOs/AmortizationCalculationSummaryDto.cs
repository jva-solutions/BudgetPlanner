using System;

namespace BudgetPlanner.API.Models.DTOs
{
    public class AmortizationCalculationSummaryDto
    {
        public int Id {get;set;}
        public double PrincipalLoan {get;set;}
        public double InterestRate {get;set;}
        public int LoanTerms {get;set;}
        public DateTime StartingDate {get;set;}
        public DateTime CreatedAtUtc {get;set;}
        public int PaymentCount {get;set;}
        public string? Description {get;set;}
    }
}
