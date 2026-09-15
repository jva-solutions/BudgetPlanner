namespace BudgetPlanner.API.Models.DTOs
{
    public class TaxBracketDto
    {
        public int Id {get;set;}
        public string Jurisdiction {get;set;} = string.Empty;
        public double MinIncome {get;set;}
        public double? MaxIncome {get;set;}
        public double Rate {get;set;}
    }
}
