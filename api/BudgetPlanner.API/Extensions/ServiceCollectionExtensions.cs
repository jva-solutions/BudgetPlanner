using System.Text.Json.Serialization;
using BudgetPlanner.API.Data;
using BudgetPlanner.API.Services;
using BudgetPlanner.API.Services._Interfaces;
using Microsoft.EntityFrameworkCore;

namespace BudgetPlanner.API.Extensions;

public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddApplicationServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddOpenApi();
        services.AddControllers();

        services.ConfigureHttpJsonOptions(options =>
        {
        });

        services.AddDbContext<BudgetPlannerDbContext>(options =>
        {
            var connectionString = configuration.GetConnectionString("BudgetPlannerDb");
            options.UseMySql(connectionString, ServerVersion.AutoDetect(connectionString));
        });

        services.AddScoped<IWeatherForecastService, WeatherForecastService>();
        services.AddScoped<IAmortizationService, AmortizationService>();
        services.AddScoped<ITaxBracketService, TaxBracketService>();
        services.AddScoped<ISalaryCalculatorService, SalaryCalculatorService>();
        services.AddScoped<IBudgetService, BudgetService>();

        return services;
    }
}
