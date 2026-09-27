using System;

namespace BudgetPlanner.API.Models.DTOs
{
    public class BudgetItemDto
    {
        public int Id {get;set;}
        public string Description {get;set;} = string.Empty;
        public double MonthlyAmount {get;set;}
        public bool IsIncluded {get;set;}
        public DateTime CreatedAtUtc {get;set;}
    }
}
