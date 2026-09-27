using System;

namespace BudgetPlanner.API.Models.DTOs
{
    public class SalaryCalculationSummaryDto
    {
        public int Id {get;set;}
        public string State {get;set;} = string.Empty;
        public double GrossYearlyPay {get;set;}
        public double MedicalPercent {get;set;}
        public double RetirementPercent {get;set;}
        public double FederalIncomeTax {get;set;}
        public double StateIncomeTax {get;set;}
        public double SocialSecurityTax {get;set;}
        public double MedicareTax {get;set;}
        public double NetYearlyPay {get;set;}
        public DateTime CreatedAtUtc {get;set;}
        public string? Description {get;set;}
        // Surfaced so the client can warn how many budget items a delete would take with it.
        public int BudgetItemCount {get;set;}
    }
}
