using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace BudgetPlanner.API.Migrations
{
    /// <inheritdoc />
    public partial class InitialCreate : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "AmortizationCalculations",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    PrincipalLoan = table.Column<double>(type: "REAL", nullable: false),
                    InterestRate = table.Column<double>(type: "REAL", nullable: false),
                    LoanTerms = table.Column<int>(type: "INTEGER", nullable: false),
                    StartingDate = table.Column<DateTime>(type: "TEXT", nullable: false),
                    CreatedAtUtc = table.Column<DateTime>(type: "TEXT", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AmortizationCalculations", x => x.Id);
                });

            migrationBuilder.CreateTable(
                name: "AmortizationPayments",
                columns: table => new
                {
                    Id = table.Column<int>(type: "INTEGER", nullable: false)
                        .Annotation("Sqlite:Autoincrement", true),
                    AmortizationCalculationId = table.Column<int>(type: "INTEGER", nullable: false),
                    PaymentNumber = table.Column<int>(type: "INTEGER", nullable: false),
                    PaymentDate = table.Column<DateTime>(type: "TEXT", nullable: false),
                    InterestPayment = table.Column<double>(type: "REAL", nullable: false),
                    PrincipalPayment = table.Column<double>(type: "REAL", nullable: false),
                    LoanPrincipalAmount = table.Column<double>(type: "REAL", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_AmortizationPayments", x => x.Id);
                    table.ForeignKey(
                        name: "FK_AmortizationPayments_AmortizationCalculations_AmortizationCalculationId",
                        column: x => x.AmortizationCalculationId,
                        principalTable: "AmortizationCalculations",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_AmortizationPayments_AmortizationCalculationId",
                table: "AmortizationPayments",
                column: "AmortizationCalculationId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "AmortizationPayments");

            migrationBuilder.DropTable(
                name: "AmortizationCalculations");
        }
    }
}
