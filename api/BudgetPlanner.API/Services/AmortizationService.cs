using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BudgetPlanner.API.Models.DTOs;
using BudgetPlanner.API.Models.Params;
using BudgetPlanner.API.Services._Interfaces;

namespace BudgetPlanner.API.Services
{
    public class AmortizationService : IAmortizationService
    {
        public IEnumerable<AmortizationResultsDto> CalculateAmortizationTable(AmortizationTableParams amortizationTableParams)
        {
            List<AmortizationResultsDto> LoanAmortization = new List<AmortizationResultsDto>();
            double currentPrincipalAmount = amortizationTableParams.PrincipalLoan;
            int currentMonth = 1;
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

                if(currentMonth != amortizationTableParams.LoanTerms)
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
                    Month = currentMonth
                };

                LoanAmortization.Add(ardto);

                currentMonth++;

            
            }

            return LoanAmortization;
        }
        
    }
}