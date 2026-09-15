using System.Collections.Generic;

namespace BudgetPlanner.API.Models.DTOs
{
    public class SalaryCalculationResultDto
    {
        public string PayFrequency {get;set;} = string.Empty;
        public double GrossYearlyPay {get;set;}
        public double MedicalDeductionAmount {get;set;}
        public double RetirementDeductionAmount {get;set;}
        public double FederalTaxableIncome {get;set;}
        public double StateTaxableIncome {get;set;}
        public double FederalIncomeTax {get;set;}
        public double StateIncomeTax {get;set;}
        public double SocialSecurityTax {get;set;}
        public double MedicareTax {get;set;}
        public double TotalTax => FederalIncomeTax + StateIncomeTax + SocialSecurityTax + MedicareTax;
        public double NetYearlyPay {get;set;}
        public double GrossPayPerPeriod {get;set;}
        public double MedicalDeductionPerPeriod {get;set;}
        public double RetirementDeductionPerPeriod {get;set;}
        public double FederalIncomeTaxPerPeriod {get;set;}
        public double StateIncomeTaxPerPeriod {get;set;}
        public double SocialSecurityTaxPerPeriod {get;set;}
        public double MedicareTaxPerPeriod {get;set;}
        public double TotalTaxPerPeriod => FederalIncomeTaxPerPeriod + StateIncomeTaxPerPeriod + SocialSecurityTaxPerPeriod + MedicareTaxPerPeriod;
        public double NetPayPerPeriod {get;set;}
        public List<TaxBracketBreakdownDto> FederalBracketBreakdown {get;set;} = new List<TaxBracketBreakdownDto>();
        public List<TaxBracketBreakdownDto> StateBracketBreakdown {get;set;} = new List<TaxBracketBreakdownDto>();
    }
}
