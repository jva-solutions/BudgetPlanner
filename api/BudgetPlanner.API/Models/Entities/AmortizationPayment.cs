using System;

namespace BudgetPlanner.API.Models.Entities
{
    public class AmortizationPayment
    {
        public int Id {get;set;}
        public int AmortizationCalculationId {get;set;}
        public AmortizationCalculation AmortizationCalculation {get;set;} = null!;
        public int PaymentNumber {get;set;}
        public DateTime PaymentDate {get;set;}
        public double InterestPayment {get;set;}
        public double PrincipalPayment {get;set;}
        public double LoanPrincipalAmount {get;set;}
    }
}
