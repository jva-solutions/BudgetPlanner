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
    public class SalaryCalculatorController : ControllerBase
    {
        private readonly ISalaryCalculatorService _salaryCalculatorService;

        public SalaryCalculatorController(ISalaryCalculatorService salaryCalculatorService)
        {
            _salaryCalculatorService = salaryCalculatorService;
        }

        [HttpGet("get-salary-calculation")]
        public async Task<ActionResult<SalaryCalculationResultDto>> GetSalaryCalculation([FromQuery] SalaryCalculatorParams salaryCalculatorParams)
        {
            var results = await _salaryCalculatorService.CalculateSalary(salaryCalculatorParams);
            return Ok(results);
        }

        [HttpGet("history")]
        public async Task<ActionResult<IEnumerable<SalaryCalculationSummaryDto>>> GetHistory()
        {
            var results = await _salaryCalculatorService.GetCalculationHistory();
            return Ok(results);
        }

        [HttpPatch("{id}")]
        public async Task<ActionResult<SalaryCalculationSummaryDto>> UpdateDescription(int id, [FromBody] SalaryCalculationDescriptionParams descriptionParams)
        {
            var result = await _salaryCalculatorService.UpdateDescription(id, descriptionParams);

            if (result == null)
            {
                return NotFound();
            }

            return Ok(result);
        }

        [HttpPut("{id}")]
        public async Task<ActionResult<SalaryCalculationSummaryDto>> UpdateCalculation(int id, [FromBody] SalaryCalculatorParams salaryCalculatorParams)
        {
            var result = await _salaryCalculatorService.UpdateCalculation(id, salaryCalculatorParams);

            if (result == null)
            {
                return NotFound();
            }

            return Ok(result);
        }

        [HttpDelete("{id}")]
        public async Task<IActionResult> DeleteCalculation(int id)
        {
            bool deleted = await _salaryCalculatorService.DeleteCalculation(id);

            if (!deleted)
            {
                return NotFound();
            }

            return NoContent();
        }
    }
}
