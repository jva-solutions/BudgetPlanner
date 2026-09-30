# Unit tests for BudgetPlanner.API

## Context

`api/BudgetPlanner.TEST/` is a freshly scaffolded xUnit project — one empty `[Fact]`, no project
reference, nothing else. The API it should be testing has **zero test coverage** and contains real
arithmetic worth pinning down: progressive tax brackets, FICA caps, loan amortization, and
per-pay-frequency budget splits.

Exploring that code also turned up several genuine defects. Per the chosen approach, the suite
**documents current behavior so it runs green**, and each defect additionally gets a
`[Fact(Skip = "BUG: ...")]` spec written against the *correct* behavior — so the bug is recorded in
code, next to the test that pins today's output, and un-skipping it is a one-word change once fixed.

Three things block any test from compiling today, so they come first: no `ProjectReference`, no EF
provider in the test project, and no solution file.

## Established facts (verified)

| Fact | Value |
|---|---|
| SDK installed | `10.0.401` only; both projects target `net10.0` |
| Test framework | xUnit **2.9.3** (v2, VSTest-based) + `Microsoft.NET.Test.Sdk` 17.14.1 + `coverlet.collector` |
| Mocking / assertion libs | **None** — no Moq, NSubstitute, FluentAssertions. Plain `Assert`. |
| Test project deps | **No `ProjectReference`**, no EF provider — cannot see any API type |
| Solution file | **None anywhere** in the first-party tree |
| EF Core | **10.0.12**, provider `Microsoft.EntityFrameworkCore.Sqlite` |
| `Microsoft.EntityFrameworkCore.InMemory` | **Not referenced and not in the local NuGet cache** |
| DbContext ctor | `BudgetPlannerDbContext(DbContextOptions<BudgetPlannerDbContext>)` — **no parameterless ctor, no `OnConfiguring`** |
| Seed data | `HasData` seeds **14 `TaxBracket` rows**, applied by `EnsureCreated()` |
| CI | `.github/workflows/dotnet.yml` pins `8.0.x` and runs bare `dotnet restore` at repo root — broken on both counts |

### Provider choice: SQLite in-memory, not EF InMemory

Two independent reasons, both verified:

1. `BudgetItem.IsIncluded` is configured `HasDefaultValue(true)` in `OnModelCreating`. **The EF
   InMemory provider ignores store defaults**, so a test for "a row inserted without `IsIncluded`
   defaults to included" would pass against SQLite and silently mean nothing against InMemory.
2. `Microsoft.EntityFrameworkCore.Sqlite` 10.0.12 is already in the local NuGet cache; InMemory is
   not, and would need a fresh download from nuget.org.

SQLite in-memory requires the `SqliteConnection` to be **held open** for the database's lifetime —
closing it drops the database. That's what the fixture below is for.

### Testability constraints found

- **Every public method of `SalaryCalculatorService`, `BudgetService` and `TaxBracketService` needs a
  DbContext.** The genuinely pure arithmetic — `CalculateProgressiveTax` — is `private static` with no
  `InternalsVisibleTo`, so it can only be reached through `CalculateSalary` with seeded brackets.
- **`AmortizationService.CalculateAmortizationTable` touches the database only inside
  `if (SaveAmortization)`.** With `SaveAmortization = false` it can be tested as
  `new AmortizationService(null!)` — no fixture, no database. This is the cheapest high-coverage
  target in the repo.
- **`PayFrequencies` is pure static** with no dependencies at all.
- `DateTime.UtcNow` is called directly in three places with no `IClock` seam. Never assert an exact
  timestamp; assert a range, or seed entities through the context instead of through `AddItem` /
  `CalculateSalary` when the test cares about ordering.

## Step 1 — Unblock the project

**`api/BudgetPlanner.TEST/BudgetPlanner.TEST.csproj`** — add:

```xml
<ItemGroup>
  <PackageReference Include="Microsoft.EntityFrameworkCore.Sqlite" Version="10.0.12" />
</ItemGroup>

<ItemGroup>
  <ProjectReference Include="../BudgetPlanner.API/BudgetPlanner.API.csproj" />
</ItemGroup>
```

**`api/BudgetPlanner.sln`** — new, covering both projects (`dotnet new sln` + `dotnet sln add`).

**`.github/workflows/dotnet.yml`** — bump `dotnet-version` to `10.0.x`, point the three steps at
`api/BudgetPlanner.sln`, and bump `actions/setup-dotnet@v3` → `@v4`.

**Delete `api/BudgetPlanner.TEST/UnitTest1.cs`** — the empty placeholder.

## Step 2 — Shared fixture

**`api/BudgetPlanner.TEST/TestDb.cs`** — one small `IDisposable` helper used by every DB-backed test
class. Keeps the connection open, calls `EnsureCreated()` (which applies the 14-row tax bracket seed),
and exposes helpers for seeding a `SalaryCalculation` / `BudgetItem` with an explicit `CreatedAtUtc`
so ordering tests are deterministic.

```csharp
var connection = new SqliteConnection("DataSource=:memory:");
connection.Open();
var options = new DbContextOptionsBuilder<BudgetPlannerDbContext>().UseSqlite(connection).Options;
var context = new BudgetPlannerDbContext(options);
context.Database.EnsureCreated();
```

Use a fresh `TestDb` per test (xUnit constructs the test class per test), not a shared fixture —
these are microseconds and isolation matters more than speed.

## Step 3 — The tests

Six files, roughly 50 tests. Expected values below are **hand-verified against the seeded brackets**.

### `PayFrequenciesTests.cs` — pure, no setup

| Test | Assert |
|---|---|
| `PeriodsPerYear` for each known cadence | 52 / 26 / 24 / 12 / 1 |
| `BudgetCadences` contents and order | exactly `["Weekly","BiWeekly","SemiMonthly","Monthly"]` |
| `BudgetCadences` excludes `Annually` | deliberate — documented in the source comment |
| Unknown cadence falls back | `PeriodsPerYear("weekly") == 1` — **wrong case silently returns 1**, indistinguishable from `Annually` |
| `null` input | returns `1`, does not throw (`switch` matches `null` against `_`) |

### `AmortizationServiceTests.cs` — no DbContext needed

Construct `new AmortizationService(null!)` and keep `SaveAmortization = false`.

> **Trap to avoid:** `CalculateAmortizationTable` mutates its argument (`params.InterestRate /= 100`).
> **Build a fresh `AmortizationTableParams` in every test** — a shared fixture instance runs the
> second test at 1/100th the rate.

| Test | Expected |
|---|---|
| 300,000 @ 5% / 360 months from 2026-01-01 | 30 year-groups, 360 payments total |
| First payment interest | `300000 * (0.05/12) = 1250.00` exactly |
| Final balance | last row `LoanPrincipalAmount == 0` |
| Row count invariant | `rows.Count <= LoanTerms` (**not** `==` — see the early-exit case) |
| Grouping | first and last years are partial; `LoanAmountAtEndOfYear` = last payment of that calendar year |
| `TotalPaidInterest` per group | equals the sum of that group's `InterestPayment` values |
| `PrincipalLoan = 0` | empty result, no crash, loop never entered |
| `PrincipalLoan < 0` | empty result, no crash |
| `LoanTerms == 1` with `InterestRate == 0` | one clean row — works by accident (else-branch fires before NaN propagates) |
| Interest rounding | `InterestPayment` is `Math.Round(..., 2)` each month; principal is **not** rounded, so assert with a tolerance (`1e-6`) |

Use `Assert.Equal(expected, actual, precision)` or an explicit tolerance for every non-rounded double.

### `SalaryCalculatorServiceTests.cs` — DbContext, seed already present

**Worked case A — Gross 100,000 / Florida / Medical 5% / Retirement 10% / BiWeekly:**

| Figure | Expected |
|---|---|
| `MedicalDeductionAmount` | `5000` |
| `RetirementDeductionAmount` | `10000` |
| `FederalTaxableIncome` | `70000` (= 85000 − 15000 standard deduction) |
| `FederalIncomeTax` | `10314.00` (1192.50 + 4386.00 + 4735.50) |
| `FederalBracketBreakdown.Count` | `3` |
| `StateIncomeTax` | `0`, but breakdown has **1 entry** with `TaxableAmountInBracket = 85000`, `Rate = 0` |
| `SocialSecurityTax` | `6200` |
| `MedicareTax` | `1450` |
| `NetYearlyPay` | `67036` |
| `NetPayPerPeriod` | `67036 / 26` |

**Worked case B — Gross 100,000 / PuertoRico / 0% / 0% / Monthly:**

| Figure | Expected |
|---|---|
| `FederalIncomeTax`, `FederalTaxableIncome` | both `0`; `FederalBracketBreakdown` **empty** |
| `StateIncomeTax` | `21135` (0 + 1120 + 2310 + 5000 + 12705) |
| `StateBracketBreakdown.Count` | `5` — the 0% bracket **does** produce a row |
| SS / Medicare | still charged: `6200` / `1450` |
| `NetYearlyPay` | `71215` |

**Boundaries and behavior:**

| Test | Expected |
|---|---|
| SS wage base | Gross `176100` → `10918.20`; Gross `176101` → still `10918.20` |
| Additional Medicare | Gross `200000` → `2900`; Gross `200001` → `2900.0235` |
| Zero taxable income | breakdown is **empty** (`Count == 0`, not a zero-amount row) — `taxableIncome <= MinIncome` breaks on the first bracket |
| `State` standard deduction | state taxable income is `taxableAfterPretax` with **no** standard deduction — the only difference from federal |
| `SaveCalculation = false` | nothing persisted; `SalaryCalculations` stays empty |
| `SaveCalculation = true` | persists `State`, `GrossYearlyPay`, both percents, the four taxes, `NetYearlyPay`, `Description`. **`PayFrequency` is deliberately not persisted** |
| `UpdateDescription` | unknown id → `null`; known id → description updated |
| `UpdateCalculation` | recomputes taxes from inputs; preserves `Id`, `CreatedAtUtc` and attached budget items |
| `DeleteCalculation` | unknown id → `false`; known id → `true` and **cascades to its `BudgetItem` rows** |
| `GetCalculationHistory` | ordered `CreatedAtUtc` descending; `BudgetItemCount` correct — seed distinct timestamps |

### `BudgetServiceTests.cs` — DbContext

| Test | Expected |
|---|---|
| `GetSummary` always returns 4 breakdowns | `Weekly, BiWeekly, SemiMonthly, Monthly` in that order — never `Annually` |
| `AmountPerPeriod` = `MonthlyAmount * 12 / periods` | for `100/mo`: Monthly `100`, SemiMonthly `50`, BiWeekly `46.1538…`, Weekly `23.0769…` (tolerance) |
| Bi-weekly is **less** than half the monthly amount | the documented intent — two extra paychecks absorb the difference |
| Invariant | `Breakdowns[i].Items.Sum(AmountPerPeriod) ≈ Breakdowns[i].TotalSetAsidePerPeriod` for all four |
| Excluded items | omitted from `TotalMonthlyBudget`, `TotalYearlyBudget`, `PercentOfNetPay` and **every** `Breakdowns[].Items` list |
| Excluded items reported separately | `ExcludedItemCount`, `ExcludedMonthlyTotal` (monthly only — there is no yearly sibling) |
| Excluding an item raises surplus | `YearlySurplus` is a computed DTO property = `NetYearlyPay − TotalYearlyBudget` |
| `PercentOfNetPay` guard | `NetYearlyPay <= 0` → returns `0`, no divide-by-zero |
| `AddItem` with unknown salary id | returns `null` |
| `AddItem` returns populated `Id` | DTO built from the entity after `SaveChangesAsync` |
| `UpdateItem` PATCH semantics | `null` field = "don't touch"; `""` description **does** apply; unknown id → `null` |
| `IsIncluded` store default | insert a `BudgetItem` without setting it → reads back `true` (**this is the test that requires SQLite, not InMemory**) |
| `DeleteItem` | unknown id → `false` |
| Not-found contract mismatch | `GetSummary(999)` → `null` but `GetItems(999)` → **empty list**. Pin both; they disagree by design accident |

### `TaxBracketServiceTests.cs` — DbContext

| Test | Expected |
|---|---|
| Returns all 14 seeded rows | seed is applied by `EnsureCreated()` |
| Ordering | by `Jurisdiction` **string**, then `MinIncome` → `Federal`(7), `Florida`(1), `PuertoRico`(5), `Texas`(1). Note Florida sorts between Federal and PuertoRico |
| Open-ended brackets | `MaxIncome` is `null` for the top Federal, top PuertoRico, Florida and Texas rows |
| Empty table | returns an empty list, never `null` |

### `KnownBugSpecs.cs` — all `[Fact(Skip = "BUG: ...")]`

One file so the backlog is visible in one place. Each states the correct behavior and the fix.

| Spec | Bug |
|---|---|
| `Payment_Dates_Should_Not_Drift_After_Short_Month` | `paymentDate = paymentDate.AddMonths(1)` is applied iteratively, so a loan starting **2025-01-31** clamps to Feb 28 and **never recovers** (Mar 28, Apr 28…). Fix: `StartingDate.AddMonths(paymentNumber - 1)` |
| `Calculate_Should_Not_Mutate_Caller_Params` | `params.InterestRate /= 100` mutates the argument; a second call on the same instance runs at 1/100th the rate |
| `Zero_Interest_Rate_Should_Amortize_Evenly` | `r = 0` → `0/0` → `NaN` monthly payment → one row of `NaN` → `System.Text.Json` throws → **500** |
| `Zero_Loan_Terms_Should_Be_Rejected` | `LoanTerms = 0` → division by zero → `±Infinity` → serialization throws → **500** |
| `Negative_Loan_Terms_Should_Be_Rejected` | **Effectively an infinite loop** — the balance grows each iteration and `paymentNumber` can never equal a negative `LoanTerms`. Terminates only when `AddMonths` overflows `DateTime.MaxValue`, ~96k iterations later. ⚠️ **Leave this skipped. If ever enabled, guard it with a `CancellationToken`/timeout — do not let it run unbounded in CI.** |
| `Final_Payment_Should_Trim_Overpayment` | The final-payment branch keys on `paymentNumber == LoanTerms`, not on the balance. If rounding zeroes the balance early, the loop exits and the last row carries a **negative** `LoanPrincipalAmount` |
| `State_Match_Should_Be_Case_Insensitive` | `"puerto rico"` / `"PUERTORICO"` fail the `!= "PuertoRico"` check → resident is taxed **federally** *and* gets **zero** state tax. Silent wrong answer |
| `UpdateCalculation_Should_Apply_Description` | `UpdateCalculation` takes a full `SalaryCalculatorParams` (which has `Description`) but `ApplyTo` never assigns it — a `PUT` with a new description is a silent no-op. It also ignores `params.SaveCalculation` |
| `Budget_Totals_Should_Reject_NaN_Amounts` | No validation on `MonthlyAmount`; a single `NaN` poisons every total including `PercentOfNetPay` (the `Net > 0` guard doesn't help) → serialization throws |
| `Negative_Gross_Should_Not_Produce_Negative_FICA` | `Math.Min(-50000, 176100)` → SS `= -3100`. Income tax clamps via `Math.Max`/`break`, FICA does not |

## Verification

1. **Restore and build** — proves the `ProjectReference` and solution wiring:
   ```
   dotnet build api/BudgetPlanner.sln
   ```
2. **Run the suite** — must be fully green, with the bug specs reported as skipped:
   ```
   dotnet test api/BudgetPlanner.sln --verbosity normal
   ```
   Expect roughly 50 passed, ~10 skipped, **0 failed**. A failure means an expected value above is
   wrong and should be recomputed against the source, not "fixed" by loosening the assertion.
3. **Confirm the skip list is intentional** — `dotnet test --verbosity normal` prints each skip reason;
   every one should start `BUG:`.
4. **Coverage sanity check** (coverlet is already referenced):
   ```
   dotnet test api/BudgetPlanner.sln --collect:"XPlat Code Coverage"
   ```
   Expect high coverage on the four services; `Program.cs`, controllers and the WeatherForecast
   scaffolding will be uncovered, which is fine — these are unit tests, not integration tests.
5. **Confirm the API still runs** — the only production-code change is the solution file, but check
   `dotnet run --project api/BudgetPlanner.API` still serves `https://localhost:5062`.

## Deliberately not doing

- **Fixing any of the bugs.** The suite documents them; the skipped specs turn green when you fix them.
- **Controller / HTTP-level tests.** `Microsoft.AspNetCore.Mvc.Testing` isn't referenced, and
  `Program.cs` calls `Database.Migrate()` at startup, which complicates `WebApplicationFactory`.
  Service-level tests with a directly constructed context give better value per line here.
- **Adding FluentAssertions, Moq or AutoFixture.** Plain `Assert` is enough for this shape of test, and
  the DbSets are expression-bodied `Set<T>()` — non-settable, so mocking the context is impractical
  anyway. A real SQLite context is both simpler and more faithful.
- **Angular (`client/`) or iOS tests** — out of scope; `app.spec.ts` is still the CLI scaffold.
- **Removing `WeatherForecastService`** or the leftover `Console.WriteLine` in `AmortizationService`.
