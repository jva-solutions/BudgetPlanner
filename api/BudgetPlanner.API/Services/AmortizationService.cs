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
    public class AmortizationService : IAmortizationService
    {
        private readonly BudgetPlannerDbContext _context;

        public AmortizationService(BudgetPlannerDbContext context)
        {
            _context = context;
        }

        public async Task<IEnumerable<AmortizationGroupedResultsDto>> CalculateAmortizationTable(AmortizationTableParams amortizationTableParams)
        {
            double originalInterestRate = amortizationTableParams.InterestRate;
            amortizationTableParams.InterestRate /= 100; //convert to Percentage
            List<AmortizationResultsDto> LoanAmortization = new List<AmortizationResultsDto>();
            double currentPrincipalAmount = amortizationTableParams.PrincipalLoan;
            int paymentNumber = 1;
            DateTime paymentDate = amortizationTableParams.StartingDate;
            double monthlyRate = amortizationTableParams.InterestRate / 12f;
            // double monthlyPaymentDouble = (double)(monthlyRate * amortizationTableParams.PrincipalLoan) / (1.0 - Math.Pow(amortizationTableParams.InterestRate, -amortizationTableParams.LoanTerms));
            double monthlyPaymentDouble = amortizationTableParams.PrincipalLoan*(monthlyRate * Math.Pow(1+monthlyRate, amortizationTableParams.LoanTerms) / (Math.Pow(1+monthlyRate, amortizationTableParams.LoanTerms) - 1));
            Console.WriteLine(monthlyPaymentDouble);
            double monthlyPayment = Math.Round((double)monthlyPaymentDouble, 2);

            while(currentPrincipalAmount > 0)
            {
                double interestPayment = Math.Round(currentPrincipalAmount * monthlyRate, 2);

                // Calculate principal for the current month
                double principalPayment = monthlyPayment - interestPayment;

                if(paymentNumber != amortizationTableParams.LoanTerms)
                {
                    currentPrincipalAmount -= principalPayment;
                }
                else
                {
                    principalPayment = currentPrincipalAmount;
                    currentPrincipalAmount = 0;
                }

                AmortizationResultsDto ardto = new AmortizationResultsDto
                {
                    InterestPayment = interestPayment,
                    PrincipalPayment = principalPayment,
                    LoanPrincipalAmount = currentPrincipalAmount,
                    PaymentNumber = paymentNumber,
                    PaymentDate = paymentDate
                };

                LoanAmortization.Add(ardto);

                paymentDate = paymentDate.AddMonths(1);
                paymentNumber++;


            }

            List<AmortizationGroupedResultsDto> amortizationGroupedResultsDto = LoanAmortization.GroupBy(x => x.PaymentDate.Year).Select(x =>
            {
                return new AmortizationGroupedResultsDto
                {
                    Year = x.Key,
                    TotalPaidInterest = x.Sum(x => x.InterestPayment),
                    TotalPaidPrincipal = x.Sum(x => x.PrincipalPayment),
                    LoanAmountAtEndOfYear = x.Select(x => x.LoanPrincipalAmount).Last(),
                    amortizationResultsDto  = x.ToList()
                };
            }).ToList();

            if (amortizationTableParams.SaveAmortization)
            {
                AmortizationCalculation calculation = new AmortizationCalculation
                {
                    PrincipalLoan = amortizationTableParams.PrincipalLoan,
                    InterestRate = originalInterestRate,
                    LoanTerms = amortizationTableParams.LoanTerms,
                    StartingDate = amortizationTableParams.StartingDate,
                    CreatedAtUtc = DateTime.UtcNow,
                    Description = amortizationTableParams.Description,
                    Payments = LoanAmortization.Select(p => new AmortizationPayment
                    {
                        PaymentNumber = p.PaymentNumber,
                        PaymentDate = p.PaymentDate,
                        InterestPayment = p.InterestPayment,
                        PrincipalPayment = p.PrincipalPayment,
                        LoanPrincipalAmount = p.LoanPrincipalAmount
                    }).ToList()
                };

                _context.AmortizationCalculations.Add(calculation);
                await _context.SaveChangesAsync();
            }

            return amortizationGroupedResultsDto;
        }

        public async Task<IEnumerable<AmortizationCalculationSummaryDto>> GetCalculationHistory()
        {
            return await _context.AmortizationCalculations
                .OrderByDescending(c => c.CreatedAtUtc)
                .Select(c => new AmortizationCalculationSummaryDto
                {
                    Id = c.Id,
                    PrincipalLoan = c.PrincipalLoan,
                    InterestRate = c.InterestRate,
                    LoanTerms = c.LoanTerms,
                    StartingDate = c.StartingDate,
                    CreatedAtUtc = c.CreatedAtUtc,
                    PaymentCount = c.Payments.Count,
                    Description = c.Description
                })
                .ToListAsync();
        }
    }
}
