using System.Collections.Generic;
using System.Threading.Tasks;
using BudgetPlanner.API.Models.DTOs;

namespace BudgetPlanner.API.Services._Interfaces
{
    public interface ITaxBracketService
    {
        public Task<IEnumerable<TaxBracketDto>> GetAllTaxBrackets();
    }
}
