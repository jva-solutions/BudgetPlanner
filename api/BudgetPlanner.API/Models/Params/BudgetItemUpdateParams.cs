namespace BudgetPlanner.API.Models.Params
{
    /// <summary>
    /// A partial update: every field is nullable so a caller can send just the one it is changing.
    /// Anything left null is untouched, which is what keeps the include toggle from wiping out a
    /// description and an amount edit from silently switching an item off.
    /// </summary>
    public class BudgetItemUpdateParams
    {
        public bool? IsIncluded {get;set;}
        public string? Description {get;set;}
        public double? MonthlyAmount {get;set;}
    }
}
