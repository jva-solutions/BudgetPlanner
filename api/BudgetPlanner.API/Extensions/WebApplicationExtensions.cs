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
        // AllowAnyOrigin alone is enough for simple GETs, but a POST/DELETE carrying a JSON body
        // triggers a preflight OPTIONS that also needs the method and the Content-Type header to
        // be allowed - without these the browser blocks the request before it is ever sent.
        app.UseCors( _ =>
        {
            _.AllowAnyOrigin()
             .AllowAnyMethod()
             .AllowAnyHeader();
        });


        

        app.MapScalarApiReference();

        app.UseHttpsRedirection();
        app.MapControllers();

        return app;
    }
}
