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
    public class BudgetService : IBudgetService
    {
        private const double MonthsPerYear = 12d;

        private readonly BudgetPlannerDbContext _context;

        public BudgetService(BudgetPlannerDbContext context)
        {
            _context = context;
        }

        public async Task<IEnumerable<BudgetItemDto>> GetItems(int salaryCalculationId)
        {
            return await _context.BudgetItems
                .Where(i => i.SalaryCalculationId == salaryCalculationId)
                .OrderBy(i => i.CreatedAtUtc)
                .Select(i => new BudgetItemDto
                {
                    Id = i.Id,
                    Description = i.Description,
                    MonthlyAmount = i.MonthlyAmount,
                    IsIncluded = i.IsIncluded,
                    CreatedAtUtc = i.CreatedAtUtc
                })
                .ToListAsync();
        }

        public async Task<BudgetItemDto?> AddItem(BudgetItemParams budgetItemParams)
        {
            bool salaryExists = await _context.SalaryCalculations
                .AnyAsync(c => c.Id == budgetItemParams.SalaryCalculationId);

            if (!salaryExists)
            {
                return null;
            }

            BudgetItem item = new BudgetItem
            {
                SalaryCalculationId = budgetItemParams.SalaryCalculationId,
                Description = budgetItemParams.Description,
                MonthlyAmount = budgetItemParams.MonthlyAmount,
                IsIncluded = budgetItemParams.IsIncluded,
                CreatedAtUtc = DateTime.UtcNow
            };

            _context.BudgetItems.Add(item);
            await _context.SaveChangesAsync();

            return ToDto(item);
        }

        /// <summary>
        /// Applies only the fields the caller actually sent, so the include toggle and an edit of
        /// the description or amount can share one endpoint without overwriting each other.
        /// </summary>
        public async Task<BudgetItemDto?> UpdateItem(int id, BudgetItemUpdateParams budgetItemUpdateParams)
        {
            BudgetItem? item = await _context.BudgetItems.FirstOrDefaultAsync(i => i.Id == id);

            if (item == null)
            {
                return null;
            }

            if (budgetItemUpdateParams.IsIncluded is not null)
            {
                item.IsIncluded = budgetItemUpdateParams.IsIncluded.Value;
            }

            if (budgetItemUpdateParams.Description is not null)
            {
                item.Description = budgetItemUpdateParams.Description;
            }

            if (budgetItemUpdateParams.MonthlyAmount is not null)
            {
                item.MonthlyAmount = budgetItemUpdateParams.MonthlyAmount.Value;
            }

            await _context.SaveChangesAsync();

            return ToDto(item);
        }

        private static BudgetItemDto ToDto(BudgetItem item) => new BudgetItemDto
        {
            Id = item.Id,
            Description = item.Description,
            MonthlyAmount = item.MonthlyAmount,
            IsIncluded = item.IsIncluded,
            CreatedAtUtc = item.CreatedAtUtc
        };

        public async Task<bool> DeleteItem(int id)
        {
            BudgetItem? item = await _context.BudgetItems.FirstOrDefaultAsync(i => i.Id == id);

            if (item == null)
            {
                return false;
            }

            _context.BudgetItems.Remove(item);
            await _context.SaveChangesAsync();

            return true;
        }

        public async Task<BudgetSummaryDto?> GetSummary(int salaryCalculationId)
        {
            SalaryCalculation? salary = await _context.SalaryCalculations
                .FirstOrDefaultAsync(c => c.Id == salaryCalculationId);

            if (salary == null)
            {
                return null;
            }

            List<BudgetItem> items = await _context.BudgetItems
                .Where(i => i.SalaryCalculationId == salaryCalculationId)
                .OrderBy(i => i.CreatedAtUtc)
                .ToListAsync();

            // Only items left switched on feed the totals; the rest are reported separately so
            // they stay visible without affecting the maths.
            List<BudgetItem> includedItems = items.Where(i => i.IsIncluded).ToList();
            List<BudgetItem> excludedItems = items.Where(i => !i.IsIncluded).ToList();

            double totalMonthlyBudget = includedItems.Sum(i => i.MonthlyAmount);
            double totalYearlyBudget = totalMonthlyBudget * MonthsPerYear;

            BudgetSummaryDto summary = new BudgetSummaryDto
            {
                SalaryCalculationId = salary.Id,
                SalaryDescription = salary.Description,
                NetYearlyPay = salary.NetYearlyPay,
                TotalMonthlyBudget = totalMonthlyBudget,
                TotalYearlyBudget = totalYearlyBudget,
                PercentOfNetPay = salary.NetYearlyPay > 0
                    ? totalYearlyBudget / salary.NetYearlyPay * 100d
                    : 0d,
                ExcludedItemCount = excludedItems.Count,
                ExcludedMonthlyTotal = excludedItems.Sum(i => i.MonthlyAmount)
            };

            // Every cadence derives from the YEARLY total, never by splitting the monthly figure.
            // That is what makes a bi-weekly set-aside (yearly / 26) smaller than half the monthly
            // amount - the two "extra" paychecks in the year absorb the difference.
            foreach (string cadence in PayFrequencies.BudgetCadences)
            {
                double periodsPerYear = PayFrequencies.PeriodsPerYear(cadence);

                summary.Breakdowns.Add(new BudgetFrequencyBreakdownDto
                {
                    PayFrequency = cadence,
                    PeriodsPerYear = periodsPerYear,
                    NetPayPerPeriod = salary.NetYearlyPay / periodsPerYear,
                    TotalSetAsidePerPeriod = totalYearlyBudget / periodsPerYear,
                    Items = includedItems.Select(i => new BudgetItemBreakdownDto
                    {
                        Id = i.Id,
                        Description = i.Description,
                        MonthlyAmount = i.MonthlyAmount,
                        IsIncluded = i.IsIncluded,
                        AmountPerPeriod = i.MonthlyAmount * MonthsPerYear / periodsPerYear
                    }).ToList()
                });
            }

            return summary;
        }
    }
}
