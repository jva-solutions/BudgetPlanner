using Scalar.AspNetCore;

namespace BudgetPlanner.API.Extensions;

public static class WebApplicationExtensions
{
    public static WebApplication UseApplicationPipeline(this WebApplication app)
    {
        if (app.Environment.IsDevelopment())
        {
            app.MapOpenApi();
        }
        app.UseCors( _ =>
        {
            _.AllowAnyOrigin();
        });

        

        app.MapScalarApiReference();

        app.UseHttpsRedirection();
        app.MapControllers();

        return app;
    }
}
