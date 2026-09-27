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
        public Task<SalaryCalculationSummaryDto?> UpdateDescription(int id, SalaryCalculationDescriptionParams descriptionParams);
        public Task<SalaryCalculationSummaryDto?> UpdateCalculation(int id, SalaryCalculatorParams salaryCalculatorParams);
        public Task<bool> DeleteCalculation(int id);
    }
}
