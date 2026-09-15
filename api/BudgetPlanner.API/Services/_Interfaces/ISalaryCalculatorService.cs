using System.Collections.Generic;
using System.Threading.Tasks;
using BudgetPlanner.API.Models.DTOs;
using BudgetPlanner.API.Models.Params;

namespace BudgetPlanner.API.Services._Interfaces
{
    public interface ISalaryCalculatorService
    {
        public Task<SalaryCalculationResultDto> CalculateSalary(SalaryCalculatorParams salaryCalculatorParams);
        public Task<IEnumerable<SalaryCalculationSummaryDto>> GetCalculationHistory();
    }
}
