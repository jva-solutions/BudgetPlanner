using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace BudgetPlanner.API.Models.Params
{
    public class AmortizationTableParams
    {
        public double PrincipalLoan { get; set; }
        public double InterestRate { get; set; }
        public int LoanTerms { get; set; }
        public DateTime StartingDate {get;set;}
        public bool SaveAmortization {get;set;}
        public string? Description {get;set;}
    }
}