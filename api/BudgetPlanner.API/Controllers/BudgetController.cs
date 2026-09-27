using System.Collections.Generic;
using System.Threading.Tasks;
using BudgetPlanner.API.Models.DTOs;
using BudgetPlanner.API.Models.Params;
using BudgetPlanner.API.Services._Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace BudgetPlanner.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class BudgetController : ControllerBase
    {
        private readonly IBudgetService _budgetService;

        public BudgetController(IBudgetService budgetService)
        {
            _budgetService = budgetService;
        }

        [HttpGet("items")]
        public async Task<ActionResult<IEnumerable<BudgetItemDto>>> GetItems([FromQuery] int salaryCalculationId)
        {
            var results = await _budgetService.GetItems(salaryCalculationId);
            return Ok(results);
        }

        [HttpPost("items")]
        public async Task<ActionResult<BudgetItemDto>> AddItem([FromBody] BudgetItemParams budgetItemParams)
        {
            var result = await _budgetService.AddItem(budgetItemParams);

            if (result == null)
            {
                return NotFound($"Salary calculation {budgetItemParams.SalaryCalculationId} was not found.");
            }

            return Ok(result);
        }

        [HttpPatch("items/{id}")]
        public async Task<ActionResult<BudgetItemDto>> UpdateItem(int id, [FromBody] BudgetItemUpdateParams budgetItemUpdateParams)
        {
            var result = await _budgetService.UpdateItem(id, budgetItemUpdateParams);

            if (result == null)
            {
                return NotFound();
            }

            return Ok(result);
        }

        [HttpDelete("items/{id}")]
        public async Task<IActionResult> DeleteItem(int id)
        {
            bool deleted = await _budgetService.DeleteItem(id);

            if (!deleted)
            {
                return NotFound();
            }

            return NoContent();
        }

        [HttpGet("summary")]
        public async Task<ActionResult<BudgetSummaryDto>> GetSummary([FromQuery] int salaryCalculationId)
        {
            var result = await _budgetService.GetSummary(salaryCalculationId);

            if (result == null)
            {
                return NotFound($"Salary calculation {salaryCalculationId} was not found.");
            }

            return Ok(result);
        }
    }
}
