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
        public IEnumerable<AmortizationResultsDto> CalculateAmortizationTable(AmortizationTableParams amortizationTableParams);
    }
}