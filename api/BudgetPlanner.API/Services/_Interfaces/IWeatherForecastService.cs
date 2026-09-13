namespace BudgetPlanner.API.Services;

public interface IWeatherForecastService
{
    IEnumerable<WeatherForecast> GetForecast();
}
