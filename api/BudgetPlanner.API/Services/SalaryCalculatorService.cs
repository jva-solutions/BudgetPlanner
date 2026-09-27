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
            SalaryCalculationResultDto result = await ComputeResult(salaryCalculatorParams);

            if (salaryCalculatorParams.SaveCalculation)
            {
                SalaryCalculation calculation = new SalaryCalculation
                {
                    CreatedAtUtc = DateTime.UtcNow,
                    Description = salaryCalculatorParams.Description
                };

                ApplyTo(calculation, salaryCalculatorParams, result);

                _context.SalaryCalculations.Add(calculation);
                await _context.SaveChangesAsync();
            }

            return result;
        }

        public async Task<SalaryCalculationSummaryDto?> UpdateDescription(int id, SalaryCalculationDescriptionParams descriptionParams)
        {
            SalaryCalculation? calculation = await FindWithItemCount(id);

            if (calculation == null)
            {
                return null;
            }

            calculation.Description = descriptionParams.Description;
            await _context.SaveChangesAsync();

            return ToDto(calculation);
        }

        /// <summary>
        /// Overwrites a saved entry with a freshly calculated set of figures. The taxes are
        /// recomputed here rather than accepted from the caller, so a saved row can never drift
        /// from the inputs it claims to be based on. Id, CreatedAtUtc, Description and the attached
        /// budget items all survive - this is an update of the numbers, not a replacement of the row.
        /// </summary>
        public async Task<SalaryCalculationSummaryDto?> UpdateCalculation(int id, SalaryCalculatorParams salaryCalculatorParams)
        {
            SalaryCalculation? calculation = await FindWithItemCount(id);

            if (calculation == null)
            {
                return null;
            }

            SalaryCalculationResultDto result = await ComputeResult(salaryCalculatorParams);

            ApplyTo(calculation, salaryCalculatorParams, result);
            await _context.SaveChangesAsync();

            return ToDto(calculation);
        }

        public async Task<bool> DeleteCalculation(int id)
        {
            SalaryCalculation? calculation = await _context.SalaryCalculations
                .FirstOrDefaultAsync(c => c.Id == id);

            if (calculation == null)
            {
                return false;
            }

            // Attached budget items go with it - the cascade is configured on the relationship.
            _context.SalaryCalculations.Remove(calculation);
            await _context.SaveChangesAsync();

            return true;
        }

        /// <summary>
        /// Loads the entity with its items included, so <see cref="ToDto"/> can report an accurate
        /// BudgetItemCount without a second round trip.
        /// </summary>
        private Task<SalaryCalculation?> FindWithItemCount(int id) => _context.SalaryCalculations
            .Include(c => c.BudgetItems)
            .FirstOrDefaultAsync(c => c.Id == id);

        private async Task<SalaryCalculationResultDto> ComputeResult(SalaryCalculatorParams salaryCalculatorParams)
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

            double periodsPerYear = PayFrequencies.PeriodsPerYear(salaryCalculatorParams.PayFrequency);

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

            return result;
        }

        public async Task<IEnumerable<SalaryCalculationSummaryDto>> GetCalculationHistory()
        {
            return await _context.SalaryCalculations
                .OrderByDescending(c => c.CreatedAtUtc)
                .Select(c => new SalaryCalculationSummaryDto
                {
                    Id = c.Id,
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
                    Description = c.Description,
                    BudgetItemCount = c.BudgetItems.Count
                })
                .ToListAsync();
        }

        /// <summary>
        /// Copies inputs and computed figures onto an entity. CreatedAtUtc and Description are
        /// deliberately left alone: the insert path sets them once, and the update path must not
        /// reset a row's save date or wipe a name the user chose separately.
        /// </summary>
        private static void ApplyTo(SalaryCalculation calculation, SalaryCalculatorParams salaryCalculatorParams, SalaryCalculationResultDto result)
        {
            calculation.State = salaryCalculatorParams.State;
            calculation.GrossYearlyPay = salaryCalculatorParams.GrossYearlyPay;
            calculation.MedicalPercent = salaryCalculatorParams.MedicalPercent;
            calculation.RetirementPercent = salaryCalculatorParams.RetirementPercent;
            calculation.FederalIncomeTax = result.FederalIncomeTax;
            calculation.StateIncomeTax = result.StateIncomeTax;
            calculation.SocialSecurityTax = result.SocialSecurityTax;
            calculation.MedicareTax = result.MedicareTax;
            calculation.NetYearlyPay = result.NetYearlyPay;
        }

        private static SalaryCalculationSummaryDto ToDto(SalaryCalculation c) => new SalaryCalculationSummaryDto
        {
            Id = c.Id,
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
            Description = c.Description,
            BudgetItemCount = c.BudgetItems.Count
        };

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
    }
}
