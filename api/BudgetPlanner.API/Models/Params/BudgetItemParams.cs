namespace BudgetPlanner.API.Models.Params
{
    public class BudgetItemParams
    {
        public int SalaryCalculationId {get;set;}
        public string Description {get;set;} = string.Empty;
        public double MonthlyAmount {get;set;}
        public bool IsIncluded {get;set;} = true;
    }
}
