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
    }
}
