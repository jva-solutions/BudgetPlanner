namespace BudgetPlanner.API.Models.DTOs
{
    public class TaxBracketBreakdownDto
    {
        public string Jurisdiction {get;set;} = string.Empty;
        public double MinIncome {get;set;}
        public double? MaxIncome {get;set;}
        public double Rate {get;set;}
        public double TaxableAmountInBracket {get;set;}
        public double TaxForBracket {get;set;}
    }
}
