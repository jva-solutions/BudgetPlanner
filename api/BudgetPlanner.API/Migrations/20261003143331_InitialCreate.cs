using System;
using Microsoft.EntityFrameworkCore.Metadata;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

#pragma warning disable CA1814 // Prefer jagged arrays over multidimensional

namespace BudgetPlanner.API.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterDatabase()
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "AmortizationCalculations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("MySql:ValueGenerationStrategy", MySqlValueGenerationStrategy.IdentityColumn),
                    PrincipalLoan = table.Column<double>(type: "double", nullable: false),
                    InterestRate = table.Column<double>(type: "double", nullable: false),
                    LoanTerms = table.Column<int>(type: "int", nullable: false),
                    StartingDate = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    Description = table.Column<string>(type: "longtext", nullable: true)
                        .Annotation("MySql:CharSet", "utf8mb4")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AmortizationCalculations", x => x.Id);
                })
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "SalaryCalculations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("MySql:ValueGenerationStrategy", MySqlValueGenerationStrategy.IdentityColumn),
                    State = table.Column<string>(type: "longtext", nullable: false)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    GrossYearlyPay = table.Column<double>(type: "double", nullable: false),
                    MedicalPercent = table.Column<double>(type: "double", nullable: false),
                    RetirementPercent = table.Column<double>(type: "double", nullable: false),
                    FederalIncomeTax = table.Column<double>(type: "double", nullable: false),
                    StateIncomeTax = table.Column<double>(type: "double", nullable: false),
                    SocialSecurityTax = table.Column<double>(type: "double", nullable: false),
                    MedicareTax = table.Column<double>(type: "double", nullable: false),
                    NetYearlyPay = table.Column<double>(type: "double", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    Description = table.Column<string>(type: "longtext", nullable: true)
                        .Annotation("MySql:CharSet", "utf8mb4")
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SalaryCalculations", x => x.Id);
                })
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "TaxBrackets",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("MySql:ValueGenerationStrategy", MySqlValueGenerationStrategy.IdentityColumn),
                    Jurisdiction = table.Column<string>(type: "longtext", nullable: false)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    MinIncome = table.Column<double>(type: "double", nullable: false),
                    MaxIncome = table.Column<double>(type: "double", nullable: true),
                    Rate = table.Column<double>(type: "double", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_TaxBrackets", x => x.Id);
                })
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "AmortizationPayments",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("MySql:ValueGenerationStrategy", MySqlValueGenerationStrategy.IdentityColumn),
                    AmortizationCalculationId = table.Column<int>(type: "int", nullable: false),
                    PaymentNumber = table.Column<int>(type: "int", nullable: false),
                    PaymentDate = table.Column<DateTime>(type: "datetime(6)", nullable: false),
                    InterestPayment = table.Column<double>(type: "double", nullable: false),
                    PrincipalPayment = table.Column<double>(type: "double", nullable: false),
                    LoanPrincipalAmount = table.Column<double>(type: "double", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AmortizationPayments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AmortizationPayments_AmortizationCalculations_AmortizationCa~",
                        column: x => x.AmortizationCalculationId,
                        principalTable: "AmortizationCalculations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                })
                .Annotation("MySql:CharSet", "utf8mb4");

            migrationBuilder.CreateTable(
                name: "BudgetItems",
                columns: table => new
                {
                    Id = table.Column<int>(type: "int", nullable: false)
                        .Annotation("MySql:ValueGenerationStrategy", MySqlValueGenerationStrategy.IdentityColumn),
                    SalaryCalculationId = table.Column<int>(type: "int", nullable: false),
                    Description = table.Column<string>(type: "longtext", nullable: false)
                        .Annotation("MySql:CharSet", "utf8mb4"),
                    MonthlyAmount = table.Column<double>(type: "double", nullable: false),
                    IsIncluded = table.Column<bool>(type: "tinyint(1)", nullable: false, defaultValue: true),
                    CreatedAtUtc = table.Column<DateTime>(type: "datetime(6)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_BudgetItems", x => x.Id);
                    table.ForeignKey(
                        name: "FK_BudgetItems_SalaryCalculations_SalaryCalculationId",
                        column: x => x.SalaryCalculationId,
                        principalTable: "SalaryCalculations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                })
                .Annotation("MySql:CharSet", "utf8mb4");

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

            migrationBuilder.CreateIndex(
                name: "IX_AmortizationPayments_AmortizationCalculationId",
                table: "AmortizationPayments",
                column: "AmortizationCalculationId");

            migrationBuilder.CreateIndex(
                name: "IX_BudgetItems_SalaryCalculationId",
                table: "BudgetItems",
                column: "SalaryCalculationId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AmortizationPayments");

            migrationBuilder.DropTable(
                name: "BudgetItems");

            migrationBuilder.DropTable(
                name: "TaxBrackets");

            migrationBuilder.DropTable(
                name: "AmortizationCalculations");

            migrationBuilder.DropTable(
                name: "SalaryCalculations");
        }
    }
}
