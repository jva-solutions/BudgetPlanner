using System.Collections.Generic;

namespace BudgetPlanner.API.Models.DTOs
{
    public class BudgetSummaryDto
    {
        public int SalaryCalculationId {get;set;}
        public string? SalaryDescription {get;set;}
        public double NetYearlyPay {get;set;}
        public double TotalMonthlyBudget {get;set;}
        public double TotalYearlyBudget {get;set;}
        public double YearlySurplus => NetYearlyPay - TotalYearlyBudget;
        public double PercentOfNetPay {get;set;}

        /// <summary>
        /// Items toggled off are left out of every total above, so surface what is being
        /// ignored rather than letting it vanish silently.
        /// </summary>
        public int ExcludedItemCount {get;set;}
        public double ExcludedMonthlyTotal {get;set;}
        public List<BudgetFrequencyBreakdownDto> Breakdowns {get;set;} = new List<BudgetFrequencyBreakdownDto>();
    }
}
