using System.Collections.Generic;

namespace BudgetPlanner.API.Models.DTOs
{
    public class BudgetFrequencyBreakdownDto
    {
        public string PayFrequency {get;set;} = string.Empty;
        public double PeriodsPerYear {get;set;}
        public double NetPayPerPeriod {get;set;}
        public double TotalSetAsidePerPeriod {get;set;}
        public double RemainingPerPeriod => NetPayPerPeriod - TotalSetAsidePerPeriod;
        public List<BudgetItemBreakdownDto> Items {get;set;} = new List<BudgetItemBreakdownDto>();
    }
}
