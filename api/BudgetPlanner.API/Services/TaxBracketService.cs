using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BudgetPlanner.API.Data;
using BudgetPlanner.API.Models.DTOs;
using BudgetPlanner.API.Services._Interfaces;
using Microsoft.EntityFrameworkCore;

namespace BudgetPlanner.API.Services
{
    public class TaxBracketService : ITaxBracketService
    {
        private readonly BudgetPlannerDbContext _context;

        public TaxBracketService(BudgetPlannerDbContext context)
        {
            _context = context;
        }

        public async Task<IEnumerable<TaxBracketDto>> GetAllTaxBrackets()
        {
            return await _context.TaxBrackets
                .OrderBy(b => b.Jurisdiction)
                .ThenBy(b => b.MinIncome)
                .Select(b => new TaxBracketDto
                {
                    Id = b.Id,
                    Jurisdiction = b.Jurisdiction,
                    MinIncome = b.MinIncome,
                    MaxIncome = b.MaxIncome,
                    Rate = b.Rate
                })
                .ToListAsync();
        }
    }
}
