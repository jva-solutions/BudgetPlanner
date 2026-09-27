using BudgetPlanner.API.Models.Entities;
using Microsoft.EntityFrameworkCore;

namespace BudgetPlanner.API.Data
{
    public class BudgetPlannerDbContext : DbContext
    {
        public BudgetPlannerDbContext(DbContextOptions<BudgetPlannerDbContext> options) : base(options) { }

        public DbSet<AmortizationCalculation> AmortizationCalculations => Set<AmortizationCalculation>();
        public DbSet<AmortizationPayment> AmortizationPayments => Set<AmortizationPayment>();
        public DbSet<TaxBracket> TaxBrackets => Set<TaxBracket>();
        public DbSet<SalaryCalculation> SalaryCalculations => Set<SalaryCalculation>();
        public DbSet<BudgetItem> BudgetItems => Set<BudgetItem>();

        protected override void OnModelCreating(ModelBuilder modelBuilder)
        {
            modelBuilder.Entity<AmortizationCalculation>()
                .HasMany(c => c.Payments)
                .WithOne(p => p.AmortizationCalculation)
                .HasForeignKey(p => p.AmortizationCalculationId)
                .OnDelete(DeleteBehavior.Cascade);

            modelBuilder.Entity<SalaryCalculation>()
                .HasMany(c => c.BudgetItems)
                .WithOne(i => i.SalaryCalculation)
                .HasForeignKey(i => i.SalaryCalculationId)
                .OnDelete(DeleteBehavior.Cascade);

            // A C# property initializer is not a database default, so without this EF backfills
            // existing rows with the CLR default (false) and silently drops them from every total.
            modelBuilder.Entity<BudgetItem>()
                .Property(i => i.IsIncluded)
                .HasDefaultValue(true);

            modelBuilder.Entity<TaxBracket>().HasData(
                // Federal 2025 Single filer brackets
                new TaxBracket { Id = 1, Jurisdiction = "Federal", MinIncome = 0, MaxIncome = 11925, Rate = 10 },
                new TaxBracket { Id = 2, Jurisdiction = "Federal", MinIncome = 11925, MaxIncome = 48475, Rate = 12 },
                new TaxBracket { Id = 3, Jurisdiction = "Federal", MinIncome = 48475, MaxIncome = 103350, Rate = 22 },
                new TaxBracket { Id = 4, Jurisdiction = "Federal", MinIncome = 103350, MaxIncome = 197300, Rate = 24 },
                new TaxBracket { Id = 5, Jurisdiction = "Federal", MinIncome = 197300, MaxIncome = 250525, Rate = 32 },
                new TaxBracket { Id = 6, Jurisdiction = "Federal", MinIncome = 250525, MaxIncome = 626350, Rate = 35 },
                new TaxBracket { Id = 7, Jurisdiction = "Federal", MinIncome = 626350, MaxIncome = null, Rate = 37 },
                // Puerto Rico individual brackets
                new TaxBracket { Id = 8, Jurisdiction = "PuertoRico", MinIncome = 0, MaxIncome = 9000, Rate = 0 },
                new TaxBracket { Id = 9, Jurisdiction = "PuertoRico", MinIncome = 9000, MaxIncome = 25000, Rate = 7 },
                new TaxBracket { Id = 10, Jurisdiction = "PuertoRico", MinIncome = 25000, MaxIncome = 41500, Rate = 14 },
                new TaxBracket { Id = 11, Jurisdiction = "PuertoRico", MinIncome = 41500, MaxIncome = 61500, Rate = 25 },
                new TaxBracket { Id = 12, Jurisdiction = "PuertoRico", MinIncome = 61500, MaxIncome = null, Rate = 33 },
                // Florida - no state income tax
                new TaxBracket { Id = 13, Jurisdiction = "Florida", MinIncome = 0, MaxIncome = null, Rate = 0 },
                // Texas - no state income tax
                new TaxBracket { Id = 14, Jurisdiction = "Texas", MinIncome = 0, MaxIncome = null, Rate = 0 }
            );
        }
    }
}
