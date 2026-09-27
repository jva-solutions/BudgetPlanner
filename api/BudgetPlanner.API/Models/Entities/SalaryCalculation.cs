using System;
using System.Collections.Generic;

namespace BudgetPlanner.API.Models.Entities
{
    public class SalaryCalculation
    {
        public int Id {get;set;}
        // Pay frequency is deliberately not stored: it only decides how a yearly figure is sliced
        // for display, and the budget calculator derives every cadence from NetYearlyPay instead.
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
        public List<BudgetItem> BudgetItems {get;set;} = new List<BudgetItem>();
    }
}
