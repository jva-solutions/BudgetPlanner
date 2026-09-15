using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BudgetPlanner.API.Models.DTOs;
using BudgetPlanner.API.Models.Params;

namespace BudgetPlanner.API.Services._Interfaces
{
    public interface IAmortizationService
    {
        public Task<IEnumerable<AmortizationGroupedResultsDto>> CalculateAmortizationTable(AmortizationTableParams amortizationTableParams);
        public Task<IEnumerable<AmortizationCalculationSummaryDto>> GetCalculationHistory();
    }
}