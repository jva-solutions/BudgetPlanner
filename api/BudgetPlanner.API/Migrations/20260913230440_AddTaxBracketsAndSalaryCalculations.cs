using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace BudgetPlanner.API.Migrations
{
    /// <inheritdoc />
    public partial class AddTaxBracketsAndSalaryCalculations : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SalaryCalculations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    PayFrequency = table.Column<string>(type: "TEXT", nullable: false),
                    State = table.Column<string>(type: "TEXT", nullable: false),
                    GrossYearlyPay = table.Column<double>(type: "REAL", nullable: false),
                    MedicalPercent = table.Column<double>(type: "REAL", nullable: false),
                    RetirementPercent = table.Column<double>(type: "REAL", nullable: false),
                    FederalIncomeTax = table.Column<double>(type: "REAL", nullable: false),
                    StateIncomeTax = table.Column<double>(type: "REAL", nullable: false),
                    SocialSecurityTax = table.Column<double>(type: "REAL", nullable: false),
                    MedicareTax = table.Column<double>(type: "REAL", nullable: false),
                    NetYearlyPay = table.Column<double>(type: "REAL", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "TEXT", nullable: false),
                    Description = table.Column<string>(type: "TEXT", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SalaryCalculations", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "TaxBrackets",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    Jurisdiction = table.Column<string>(type: "TEXT", nullable: false),
                    MinIncome = table.Column<double>(type: "REAL", nullable: false),
                    MaxIncome = table.Column<double>(type: "REAL", nullable: true),
                    Rate = table.Column<double>(type: "REAL", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TaxBrackets", x => x.Id);
                });

            migrationBuilder.InsertData(
                table: "TaxBrackets",
                columns: new[] { "Id", "Jurisdiction", "MaxIncome", "MinIncome", "Rate" },
                values: new object[,]
                {
                    { 1, "Federal", 11925.0, 0.0, 10.0 },
                    { 2, "Federal", 48475.0, 11925.0, 12.0 },
                    { 3, "Federal", 103350.0, 48475.0, 22.0 },
                    { 4, "Federal", 197300.0, 103350.0, 24.0 },
                    { 5, "Federal", 250525.0, 197300.0, 32.0 },
                    { 6, "Federal", 626350.0, 250525.0, 35.0 },
                    { 7, "Federal", null, 626350.0, 37.0 },
                    { 8, "PuertoRico", 9000.0, 0.0, 0.0 },
                    { 9, "PuertoRico", 25000.0, 9000.0, 7.0 },
                    { 10, "PuertoRico", 41500.0, 25000.0, 14.0 },
                    { 11, "PuertoRico", 61500.0, 41500.0, 25.0 },
                    { 12, "PuertoRico", null, 61500.0, 33.0 },
                    { 13, "Florida", null, 0.0, 0.0 },
                    { 14, "Texas", null, 0.0, 0.0 }
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SalaryCalculations");

            migrationBuilder.DropTable(
                name: "TaxBrackets");
        }
    }
}
