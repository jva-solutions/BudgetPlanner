using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BudgetPlanner.API.Data;
using BudgetPlanner.API.Models.DTOs;
using BudgetPlanner.API.Models.Entities;
using BudgetPlanner.API.Models.Params;
using BudgetPlanner.API.Services._Interfaces;
using Microsoft.EntityFrameworkCore;

namespace BudgetPlanner.API.Services
{
    public class SalaryCalculatorService : ISalaryCalculatorService
    {
        private const string JurisdictionFederal = "Federal";
        private const string StatePuertoRico = "PuertoRico";

        private const double FederalStandardDeductionSingle2025 = 15000d;
        private const double SocialSecurityWageBase2025 = 176100d;
        private const double SocialSecurityRate = 0.062;
        private const double MedicareRate = 0.0145;
        private const double AdditionalMedicareRate = 0.009;
        private const double AdditionalMedicareThresholdSingle = 200000d;

        private readonly BudgetPlannerDbContext _context;

        public SalaryCalculatorService(BudgetPlannerDbContext context)
        {
            _context = context;
        }

        public async Task<SalaryCalculationResultDto> CalculateSalary(SalaryCalculatorParams salaryCalculatorParams)
        {
            double medicalDeductionAmount = salaryCalculatorParams.GrossYearlyPay * (salaryCalculatorParams.MedicalPercent / 100d);
            double retirementDeductionAmount = salaryCalculatorParams.GrossYearlyPay * (salaryCalculatorParams.RetirementPercent / 100d);
            double taxableAfterPretaxDeductions = salaryCalculatorParams.GrossYearlyPay - medicalDeductionAmount - retirementDeductionAmount;

            double federalIncomeTax = 0;
            double federalTaxableIncome = 0;
            List<TaxBracketBreakdownDto> federalBracketBreakdown = new List<TaxBracketBreakdownDto>();

            if (salaryCalculatorParams.State != StatePuertoRico)
            {
                federalTaxableIncome = Math.Max(0, taxableAfterPretaxDeductions - FederalStandardDeductionSingle2025);

                List<TaxBracket> federalBrackets = await _context.TaxBrackets
                    .Where(b => b.Jurisdiction == JurisdictionFederal)
                    .OrderBy(b => b.MinIncome)
                    .ToListAsync();

                (federalIncomeTax, federalBracketBreakdown) = CalculateProgressiveTax(federalBrackets, federalTaxableIncome);
            }

            double stateTaxableIncome = taxableAfterPretaxDeductions;

            List<TaxBracket> stateBrackets = await _context.TaxBrackets
                .Where(b => b.Jurisdiction == salaryCalculatorParams.State)
                .OrderBy(b => b.MinIncome)
                .ToListAsync();

            (double stateIncomeTax, List<TaxBracketBreakdownDto> stateBracketBreakdown) = CalculateProgressiveTax(stateBrackets, stateTaxableIncome);

            double socialSecurityTaxableWages = Math.Min(salaryCalculatorParams.GrossYearlyPay, SocialSecurityWageBase2025);
            double socialSecurityTax = socialSecurityTaxableWages * SocialSecurityRate;
            double medicareTax = salaryCalculatorParams.GrossYearlyPay * MedicareRate
                + Math.Max(0, salaryCalculatorParams.GrossYearlyPay - AdditionalMedicareThresholdSingle) * AdditionalMedicareRate;

            double netYearlyPay = salaryCalculatorParams.GrossYearlyPay
                - federalIncomeTax
                - stateIncomeTax
                - socialSecurityTax
                - medicareTax
                - medicalDeductionAmount
                - retirementDeductionAmount;

            double periodsPerYear = PeriodsPerYear(salaryCalculatorParams.PayFrequency);

            SalaryCalculationResultDto result = new SalaryCalculationResultDto
            {
                PayFrequency = salaryCalculatorParams.PayFrequency,
                GrossYearlyPay = salaryCalculatorParams.GrossYearlyPay,
                MedicalDeductionAmount = medicalDeductionAmount,
                RetirementDeductionAmount = retirementDeductionAmount,
                FederalTaxableIncome = federalTaxableIncome,
                StateTaxableIncome = stateTaxableIncome,
                FederalIncomeTax = federalIncomeTax,
                StateIncomeTax = stateIncomeTax,
                SocialSecurityTax = socialSecurityTax,
                MedicareTax = medicareTax,
                NetYearlyPay = netYearlyPay,
                GrossPayPerPeriod = salaryCalculatorParams.GrossYearlyPay / periodsPerYear,
                MedicalDeductionPerPeriod = medicalDeductionAmount / periodsPerYear,
                RetirementDeductionPerPeriod = retirementDeductionAmount / periodsPerYear,
                FederalIncomeTaxPerPeriod = federalIncomeTax / periodsPerYear,
                StateIncomeTaxPerPeriod = stateIncomeTax / periodsPerYear,
                SocialSecurityTaxPerPeriod = socialSecurityTax / periodsPerYear,
                MedicareTaxPerPeriod = medicareTax / periodsPerYear,
                NetPayPerPeriod = netYearlyPay / periodsPerYear,
                FederalBracketBreakdown = federalBracketBreakdown,
                StateBracketBreakdown = stateBracketBreakdown
            };

            if (salaryCalculatorParams.SaveCalculation)
            {
                SalaryCalculation calculation = new SalaryCalculation
                {
                    PayFrequency = salaryCalculatorParams.PayFrequency,
                    State = salaryCalculatorParams.State,
                    GrossYearlyPay = salaryCalculatorParams.GrossYearlyPay,
                    MedicalPercent = salaryCalculatorParams.MedicalPercent,
                    RetirementPercent = salaryCalculatorParams.RetirementPercent,
                    FederalIncomeTax = federalIncomeTax,
                    StateIncomeTax = stateIncomeTax,
                    SocialSecurityTax = socialSecurityTax,
                    MedicareTax = medicareTax,
                    NetYearlyPay = netYearlyPay,
                    CreatedAtUtc = DateTime.UtcNow,
                    Description = salaryCalculatorParams.Description
                };

                _context.SalaryCalculations.Add(calculation);
                await _context.SaveChangesAsync();
            }

            return result;
        }

        public async Task<IEnumerable<SalaryCalculationSummaryDto>> GetCalculationHistory()
        {
            return await _context.SalaryCalculations
                .OrderByDescending(c => c.CreatedAtUtc)
                .Select(c => new SalaryCalculationSummaryDto
                {
                    Id = c.Id,
                    PayFrequency = c.PayFrequency,
                    State = c.State,
                    GrossYearlyPay = c.GrossYearlyPay,
                    MedicalPercent = c.MedicalPercent,
                    RetirementPercent = c.RetirementPercent,
                    FederalIncomeTax = c.FederalIncomeTax,
                    StateIncomeTax = c.StateIncomeTax,
                    SocialSecurityTax = c.SocialSecurityTax,
                    MedicareTax = c.MedicareTax,
                    NetYearlyPay = c.NetYearlyPay,
                    CreatedAtUtc = c.CreatedAtUtc,
                    Description = c.Description
                })
                .ToListAsync();
        }

        private static (double totalTax, List<TaxBracketBreakdownDto> breakdown) CalculateProgressiveTax(IEnumerable<TaxBracket> brackets, double taxableIncome)
        {
            List<TaxBracketBreakdownDto> breakdown = new List<TaxBracketBreakdownDto>();
            double totalTax = 0;

            foreach (TaxBracket bracket in brackets.OrderBy(b => b.MinIncome))
            {
                if (taxableIncome <= bracket.MinIncome)
                {
                    break;
                }

                double upperBound = bracket.MaxIncome.HasValue ? Math.Min(bracket.MaxIncome.Value, taxableIncome) : taxableIncome;
                double taxableAmountInBracket = Math.Max(0, upperBound - bracket.MinIncome);

                if (taxableAmountInBracket <= 0)
                {
                    continue;
                }

                double taxForBracket = taxableAmountInBracket * (bracket.Rate / 100d);
                totalTax += taxForBracket;

                breakdown.Add(new TaxBracketBreakdownDto
                {
                    Jurisdiction = bracket.Jurisdiction,
                    MinIncome = bracket.MinIncome,
                    MaxIncome = bracket.MaxIncome,
                    Rate = bracket.Rate,
                    TaxableAmountInBracket = taxableAmountInBracket,
                    TaxForBracket = taxForBracket
                });
            }

            return (totalTax, breakdown);
        }

        private static double PeriodsPerYear(string payFrequency) => payFrequency switch
        {
            "Weekly" => 52,
            "BiWeekly" => 26,
            "SemiMonthly" => 24,
            "Monthly" => 12,
            "Annually" => 1,
            _ => 1
        };
    }
}
