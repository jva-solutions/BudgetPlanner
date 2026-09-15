namespace BudgetPlanner.API.Models.Entities
{
    public class TaxBracket
    {
        public int Id {get;set;}
        public string Jurisdiction {get;set;} = string.Empty;
        public double MinIncome {get;set;}
        public double? MaxIncome {get;set;}
        public double Rate {get;set;}
    }
}
