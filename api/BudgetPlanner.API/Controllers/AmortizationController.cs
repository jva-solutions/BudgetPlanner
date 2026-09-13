using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using BudgetPlanner.API.Models.DTOs;
using BudgetPlanner.API.Models.Params;
using BudgetPlanner.API.Services._Interfaces;
using Microsoft.AspNetCore.Mvc;
using Newtonsoft.Json;

namespace BudgetPlanner.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class AmortizationController : ControllerBase
    {
        private readonly IAmortizationService _amortizationService;

        public AmortizationController(IAmortizationService amortizationService)
        {
            _amortizationService = amortizationService;

            
        }
        [HttpGet("get-amortization-table")]
        public ActionResult<IEnumerable<AmortizationResultsDto>> GetAmortizationTable([FromQuery]AmortizationTableParams amortizationTableParams)
        {
            Console.WriteLine(JsonConvert.SerializeObject(amortizationTableParams));
            var results = _amortizationService.CalculateAmortizationTable(amortizationTableParams);
            return Ok(results);
        }
        
    }
}