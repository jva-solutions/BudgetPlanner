using BudgetPlanner.API.Extensions;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddApplicationServices();

var app = builder.Build();

app.UseApplicationPipeline();

app.Run();
