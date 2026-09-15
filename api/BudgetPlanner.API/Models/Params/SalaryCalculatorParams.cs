namespace BudgetPlanner.API.Models.Params
{
    public class SalaryCalculatorParams
    {
        public string PayFrequency {get;set;} = string.Empty;
        public double GrossYearlyPay {get;set;}
        public string State {get;set;} = string.Empty;
        public double MedicalPercent {get;set;}
        public double RetirementPercent {get;set;}
        public bool SaveCalculation {get;set;}
        public string? Description {get;set;}
    }
}
