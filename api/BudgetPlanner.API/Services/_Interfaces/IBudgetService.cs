using System.Collections.Generic;
using System.Threading.Tasks;
using BudgetPlanner.API.Models.DTOs;
using BudgetPlanner.API.Models.Params;

namespace BudgetPlanner.API.Services._Interfaces
{
    public interface IBudgetService
    {
        public Task<IEnumerable<BudgetItemDto>> GetItems(int salaryCalculationId);
        public Task<BudgetItemDto?> AddItem(BudgetItemParams budgetItemParams);
        public Task<BudgetItemDto?> UpdateItem(int id, BudgetItemUpdateParams budgetItemUpdateParams);
        public Task<bool> DeleteItem(int id);
        public Task<BudgetSummaryDto?> GetSummary(int salaryCalculationId);
    }
}
