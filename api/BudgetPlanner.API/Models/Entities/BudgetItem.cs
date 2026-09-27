using System;

namespace BudgetPlanner.API.Models.Entities
{
    public class BudgetItem
    {
        public int Id {get;set;}
        public int SalaryCalculationId {get;set;}
        public SalaryCalculation SalaryCalculation {get;set;} = null!;
        public string Description {get;set;} = string.Empty;

        /// <summary>
        /// Stored as a monthly amount. Every other view (per paycheck, yearly) is derived from
        /// this, always by way of the yearly total - never by halving the monthly figure.
        /// </summary>
        public double MonthlyAmount {get;set;}

        /// <summary>
        /// When false the item is kept on the list but left out of every total, so you can park
        /// an expense without deleting it. Defaults to true for new and pre-existing rows.
        /// </summary>
        public bool IsIncluded {get;set;} = true;
        public DateTime CreatedAtUtc {get;set;}
    }
}
