using System.Collections.Generic;

namespace BudgetPlanner.API.Services
{
    /// <summary>
    /// Shared pay frequency helpers. Both the salary and budget calculations convert between
    /// yearly totals and per-paycheck amounts, so the period counts live in one place.
    /// </summary>
    public static class PayFrequencies
    {
        public const string Weekly = "Weekly";
        public const string BiWeekly = "BiWeekly";
        public const string SemiMonthly = "SemiMonthly";
        public const string Monthly = "Monthly";
        public const string Annually = "Annually";

        /// <summary>
        /// The cadences the budget calculator offers as "how much do I set aside each paycheck?"
        /// lenses. Annually is deliberately excluded - setting aside once a year is not a budget.
        /// </summary>
        public static readonly IReadOnlyList<string> BudgetCadences = new[]
        {
            Weekly,
            BiWeekly,
            SemiMonthly,
            Monthly
        };

        public static double PeriodsPerYear(string payFrequency) => payFrequency switch
        {
            Weekly => 52,
            BiWeekly => 26,
            SemiMonthly => 24,
            Monthly => 12,
            Annually => 1,
            _ => 1
        };
    }
}
