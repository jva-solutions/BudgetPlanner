using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace BudgetPlanner.API.Models.DTOs
{
    public class AmortizationResultsDto
    {
        public double InterestPayment {get; set;}
        public double PrincipalPayment {get; set;}
        public double Total => InterestPayment + PrincipalPayment;
        public double LoanPrincipalAmount {get;set;}
        public int PaymentNumber {get;set;}
        public DateTime PaymentDate {get;set;}
        
    }
}