using System.Collections.Generic;
using System.Threading.Tasks;
using BudgetPlanner.API.Models.DTOs;
using BudgetPlanner.API.Services._Interfaces;
using Microsoft.AspNetCore.Mvc;

namespace BudgetPlanner.API.Controllers
{
    [ApiController]
    [Route("api/[controller]")]
    public class TaxBracketsController : ControllerBase
    {
        private readonly ITaxBracketService _taxBracketService;

        public TaxBracketsController(ITaxBracketService taxBracketService)
        {
            _taxBracketService = taxBracketService;
        }

        [HttpGet("get-tax-brackets")]
        public async Task<ActionResult<IEnumerable<TaxBracketDto>>> GetTaxBrackets()
        {
            var results = await _taxBracketService.GetAllTaxBrackets();
            return Ok(results);
        }
    }
}
