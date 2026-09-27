namespace BudgetPlanner.API.Models.DTOs
{
    public class BudgetItemBreakdownDto
    {
        public int Id {get;set;}
        public string Description {get;set;} = string.Empty;
        public double MonthlyAmount {get;set;}
        public bool IsIncluded {get;set;}

        /// <summary>
        /// What to set aside from each paycheck at this cadence: (MonthlyAmount * 12) / periods.
        /// </summary>
        public double AmountPerPeriod {get;set;}
    }
}
