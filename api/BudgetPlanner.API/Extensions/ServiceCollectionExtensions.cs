using System.Text.Json.Serialization;
using BudgetPlanner.API.Services;
using BudgetPlanner.API.Services._Interfaces;

namespace BudgetPlanner.API.Extensions;

public static class ServiceCollectionExtensions
{
    public static IServiceCollection AddApplicationServices(this IServiceCollection services)
    {
        services.AddOpenApi();
        services.AddControllers();

        services.ConfigureHttpJsonOptions(options =>
        {
        });

        services.AddScoped<IWeatherForecastService, WeatherForecastService>();
        services.AddScoped<IAmortizationService, AmortizationService>();

        return services;
    }
}
