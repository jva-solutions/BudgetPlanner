using BudgetPlanner.API.Data;
using BudgetPlanner.API.Extensions;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplicationServices(builder.Configuration);

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    scope.ServiceProvider.GetRequiredService<BudgetPlannerDbContext>().Database.Migrate();
}

app.UseApplicationPipeline();

app.Run();
