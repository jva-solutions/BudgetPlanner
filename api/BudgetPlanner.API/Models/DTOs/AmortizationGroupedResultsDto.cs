using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;

namespace BudgetPlanner.API.Models.DTOs
{
    public class AmortizationGroupedResultsDto
    {
        public int Year {get;set;}
        public double TotalPaidInterest {get;set;}
        public double TotalPaidPrincipal {get;set;}
        public double LoanAmountAtEndOfYear {get;set;}
        public List<AmortizationResultsDto> amortizationResultsDto {get;set;} = new List<AmortizationResultsDto>();
        
    }
}