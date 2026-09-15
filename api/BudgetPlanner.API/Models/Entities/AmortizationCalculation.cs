using System;
using System.Collections.Generic;

namespace BudgetPlanner.API.Models.Entities
{
    public class AmortizationCalculation
    {
        public int Id {get;set;}
        public double PrincipalLoan {get;set;}
        public double InterestRate {get;set;}
        public int LoanTerms {get;set;}
        public DateTime StartingDate {get;set;}
        public DateTime CreatedAtUtc {get;set;}
        public string? Description {get;set;}
        public List<AmortizationPayment> Payments {get;set;} = new List<AmortizationPayment>();
    }
}
