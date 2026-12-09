# Web app plan: move the API logic into the Angular app

Goal: the web app runs entirely in the browser (GitHub Pages, works offline), with no .NET API or MySQL. Later the native Swift app in `IOS_APP/` gets the same features, so the **tax data (JSON) and the reference test cases are shared** by both apps, and the math is written to match exactly.

Decisions from `web-app-questionnaire.md` are built into each phase below; see "Decisions summary" at the end.

> **Status (2026-12-09): phases 0–5 are built** on branch `feature/client-only-app`. The API and Docker files are removed. Still open: the iOS app, 2027 tax tables once they are published, and turning on the visit counter if wanted. Known simplifications (each is shown to the user as a notice): no local taxes, state payroll programs (SDI, paid leave), credits or phase-outs beyond the flat personal credits; head of household uses state single-filer tables; Puerto Rico's credit for US tax and its gradual adjustment tax are not calculated.

Order of work (as requested): **0. Foundation → 1. Tax brackets → 2. Salary calculator → 3. Budget calculator → 4. Amortization calculator → 5. Offline + deploy.**

## What exists today

| Piece | Where | Size | Notes |
|---|---|---|---|
| Salary math | `api/.../Services/SalaryCalculatorService.cs` | 286 lines | Federal + one state, FICA, pretax medical/401k. Single filer only. Gross yearly pay only (no hourly input). |
| Budget math | `api/.../Services/BudgetService.cs` | 187 lines | Items stored monthly; every cadence derived from the **yearly** total (keeps biweekly correct). Include/exclude toggle. |
| Amortization | `api/.../Services/AmortizationService.cs` | 128 lines | Monthly schedule grouped by year. |
| Pay frequencies | `api/.../Services/PayFrequencies.cs` | 39 lines | Weekly 52, BiWeekly 26, SemiMonthly 24, Monthly 12, Annually 1. |
| Tax data | `api/.../Data/BudgetPlannerDbContext.cs` (seed) | 14 rows | **2025** federal single brackets, Puerto Rico, Florida, Texas. |
| Client services | `client/src/app/_core/_services/*.service.ts` | 6 files | All call the API with `HttpClient`. |
| Tests | `api/BudgetPlanner.TEST/` | — | **Contains only `bin/` and `obj/`, no test source files.** There are no existing test cases to copy. |

Issues found while reading (fixed as part of the move):
1. Tax figures are 2025 and partly out of date (e.g. standard deduction is $15,000 in code; the IRS figure is $15,750 for 2025 and $16,100 for 2026 after the 2025 law change). Social Security wage base is the 2025 $176,100 (2026: $184,500).
2. State tax ignores state standard deductions and personal exemptions (taxable state income = gross minus pretax deductions).
3. Pretax medical (Section 125) premiums are not removed from Social Security/Medicare wages; they usually are. 401(k) correctly isn't.
4. Amortization with a 0% interest rate divides 0 by 0 and returns a broken schedule. The monthly rate uses a `float` literal (`12f`).

## Phase 0: Foundation (do first, small)

**Pure calculation modules** in `client/src/app/_core/_calc/`, plain TypeScript with no Angular imports, so they are easy to test and easy to mirror in Swift for the iOS app:

```
_calc/
  payFrequencies.ts   periodsPerYear(), BUDGET_CADENCES
  progressiveTax.ts   calculateProgressiveTax(brackets, taxableIncome) → { total, breakdown }
  salary.ts           calculateSalary(inputs, taxYearData) → SalaryResult
  budget.ts           summarizeBudget(salaryResult, items) → BudgetSummary
  amortization.ts     amortize(inputs) → schedule; compareToBudget(...)
```

**Local storage layer** in `client/src/app/_core/_storage/`:
- One `LocalStore` with a schema version and simple migrations, saved to IndexedDB (fallback: `localStorage`). The data is small (a few saved calculations), so either works; IndexedDB survives better on iOS.
- IDs become UUID strings (`crypto.randomUUID()`), not database integers.
- **Store inputs, recompute results on load.** The API already does this for updates ("a saved row can never drift from the inputs"); keep that rule, and store the tax year used.

**Services keep their public method names** (`calculateSalary`, `getHistory`, `updateDescription`, `updateCalculation`, `deleteCalculation`, …) and still return `Observable`s (`of(...)`), so the components barely change. Remove `HttpClient`, `HttpParamsService` and `ENVIRONMENT.apiUrl` usage.

**Tests:** Vitest is already in `client/package.json`. Because the .NET test project is empty, create reference cases before deleting anything: run the current API locally for ~10 salary inputs and ~5 loans, save the outputs as JSON fixtures, and check the TypeScript matches (then update fixtures where the fixes above intentionally change results). Add hand-checked cases from IRS examples.

**Export / import:** one JSON file with everything (and CSV per table later). This is also the backup for the offline app.

## Phase 1: Tax brackets (all 50 states + DC + Puerto Rico)

**Data, not code.** One JSON file per tax year in `client/public/tax/`, e.g. `2026.json`:

```jsonc
{
  "year": 2026,
  "federal": {
    "standardDeduction": { "single": 16100, "marriedJoint": 32200, "headOfHousehold": 24150 },
    "brackets": { "single": [ { "min": 0, "max": 12400, "rate": 10 }, … { "min": 640600, "max": null, "rate": 37 } ], "marriedJoint": [ … ], "headOfHousehold": [ … ] },
    "source": "IRS Rev. Proc. 2025-32"
  },
  "fica": { "socialSecurityRate": 6.2, "socialSecurityWageBase": 184500, "medicareRate": 1.45,
            "additionalMedicareRate": 0.9, "additionalMedicareThreshold": { "single": 200000, "marriedJoint": 250000, "headOfHousehold": 200000 } },
  "jurisdictions": {
    "FL": { "name": "Florida", "type": "none" },
    "IL": { "name": "Illinois", "type": "flat", "rate": …, "personalExemption": { … } },
    "CA": { "name": "California", "type": "progressive", "brackets": { "single": [ … ], "marriedJoint": [ … ] },
            "standardDeduction": { … }, "personalExemption": { … }, "localTaxes": false },
    "PR": { "name": "Puerto Rico", "type": "progressive", "federalIncomeTax": false, "brackets": { … }, … }
    // 50 states + DC + PR = 52 entries
  },
  "sources": [ { "what": "State rates and brackets as of Jan 1, 2026", "url": "https://taxfoundation.org/data/all/state/state-income-tax-rates-2026/" } ],
  "verified": "YYYY-MM-DD"
}
```

- Jurisdiction keys become two-letter codes (`FL`, `TX`, `PR`). Saved data using the old names (`Florida`, `PuertoRico`) maps across in a storage migration.
- `type`: `none` | `flat` | `progressive`. Fields missing for a state mean "none".
- `federalIncomeTax: false` for Puerto Rico (residents generally don't pay federal income tax on PR-source wages; Social Security and Medicare still apply). Keep the current behavior, now as data.
- **Also: PR residents with US-source income** (questionnaire B6). A toggle "Paid by a US mainland employer / US-source income" applies federal income tax too. Both PR and federal tax would then apply; the credit that reduces double taxation is **not** calculated in v1, so the app must say the result may overstate tax and show both amounts separately.
- **Validation test** for every year file: all 52 jurisdictions present; brackets ascending and gap-free; last bracket open (`max: null`); rates between 0 and 100; every jurisdiction has a source.

**Sources:** federal from the IRS Rev. Proc. for that year; FICA from the SSA wage base announcement; states from the Tax Foundation's yearly state table (as of Jan 1) checked against each state's revenue department; Puerto Rico from Hacienda (Departamento de Hacienda).

**Which year:** ship **2026** first (complete published data). Add **2027** as soon as it's available: the IRS figures are usually out in October and the SSA 2027 wage base is reported as $192,300, but state tables are typically compiled as of Jan 1.

**Out of scope for v1 (shown as a notice, not silently ignored):** city/county income taxes (e.g. NYC, Ohio and Pennsylvania localities, Maryland counties), state payroll contributions such as disability or paid-leave programs, and tax credits. Candidates for v2.

**Filing statuses:** single, married filing jointly, head of household (B1), for federal and every state that distinguishes them.

**Tax Brackets page:** pick year, filing status and state → federal and state tables side by side, rate type, standard deduction/exemption, source link and "last verified" date. (No income example or chart on this page in v1.)

**Yearly maintenance checklist** (put it in the README): October: IRS Rev. Proc. + SSA wage base → federal/FICA. January: state table + PR. Bump the default year.

## Phase 2: Salary calculator

**Inputs**
- Pay type: **salary** (yearly amount) or **hourly**: rate × hours per week, regular overtime hours with an editable multiplier (1.5 default), and an option to enter **different hours for several weeks and use the average**. Converts to gross yearly pay. No bonus/tips/second job in v1.
- Pay frequency (weekly, biweekly, semi-monthly, monthly, annually), tax year, state, filing status (single, married filing jointly, head of household), PR US-source toggle.
- **Pretax:** medical insurance, other insurance (dental/vision, one line), traditional 401(k)/403(b).
- **Post-tax:** Roth 401(k), plus a free-text "other post-tax deduction" line (union dues, garnishments…).
- Every deduction can be entered as **% of gross or $ per paycheck** (user's choice).

**Math changes vs the API**
- Federal: gross − pretax medical − 401(k) − standard deduction (by filing status) → progressive brackets. Skipped for PR.
- State: apply the state's standard deduction / personal exemption from the data, then flat or progressive brackets.
- FICA: Social Security up to the wage base and Medicare (+0.9% above the threshold) on wages **after** Section 125 medical, **before** 401(k) is subtracted.
- Roth 401(k) and other post-tax deductions come out of net pay after all taxes.
- Show per paycheck and per year, effective and marginal rate, the bracket breakdown, and a **chart of where the paycheck goes** (taxes, deductions, take-home).

**Saved calculations:** save, rename, update with new inputs, delete (deleting also deletes its budgets), **duplicate** ("what if I get a raise?"), and **compare two side by side**. All local.

Keep the existing notice that these are yearly tax liability estimates, not payroll withholding.

## Phase 3: Budget calculator (from a saved salary)

- Pick a saved salary calculation; the net pay per paycheck comes from it.
- **Several budgets per salary** (e.g. "current" and "after moving"); each has a name.
- Budget items: description, amount **and its own frequency** (weekly, biweekly, monthly, yearly), included toggle, **category**, optional **due day**. Everything converts through the yearly total, as the API does now, so biweekly stays correct (26 paychecks, two "extra" a year).
- **Categories:** a fixed starter list (housing, transport, food, debt, savings, fun, other) plus user-defined categories.
- **Due dates and paychecks:** the user enters their next payday; the app lists upcoming paychecks and which bills each one covers (a bill is covered by the last paycheck on or before its due day).
- **Savings goals:** a budget item with a target amount and a target date; the app works out the amount per paycheck needed.
- Tabs per cadence (weekly, biweekly, semi-monthly, monthly): net pay per paycheck, set-aside per paycheck, **what's left per paycheck**, % of net pay, totals by category, excluded items listed separately.
- A note listing the months with three biweekly paychecks.
- No 50/30/20 split.
- Recalculate automatically when the linked salary changes.

**Later (not v1):** enter a paycheck's actual amount when it differs (overtime, short week); CSV bank statement import; payday reminder.

## Phase 4: Amortization calculator

**Standalone tool**
- **Price and down payment** (loan amount = price − down payment) or the loan amount directly; APR; term in **months or years**; start date → monthly payment, schedule grouped by year, total interest, total paid, payoff date. Generic "loan" wording.
- **Extra monthly payment:** shows interest saved and the new payoff date.
- **Mortgage extras (optional fields):** yearly property tax, yearly home insurance, monthly PMI. They are added to the monthly payment (as escrow) but are not part of the amortization schedule.
- Monthly payments only.
- Fix: 0% APR (payment = principal ÷ months); exact last payment; no float literals.
- Save loans locally (inputs only; schedule recomputed).

**Compare with my budget**
- Optional "Compare with" picker: a saved salary + one of its budgets. The payment compared is the full monthly payment (loan + extra + mortgage extras).
- For each cadence: net pay per paycheck · current set-aside · **new loan payment per paycheck** (monthly payment × 12 ÷ periods per year) · what's left **before → after** · % of net pay before → after. A clear warning when "after" goes negative.
- "Add to budget" button: adds the monthly payment as a budget item (category: debt) to that budget.

## Phase 5: Offline + GitHub Pages

- GitHub Actions workflow in `.github/workflows/` to build Angular and deploy to Pages; set `--base-href /BudgetPlanner/` (or a custom domain); handle Angular routes on Pages (hash routing, or a `404.html` copy of `index.html`).
- PWA (`ng add @angular/pwa`): installable on phones, works offline.
- Pages: privacy (no data collected; everything stays in your browser; cookie-free visit counter only), "not financial advice".
- **Export/import:** JSON backup of everything, CSV per table (budget items, loan schedule), and a print/PDF view (browser print stylesheet).
- Light + dark mode following the device; brand colours and fonts from the brand brief (navy `#14213D`, green `#1F7A4D`, amber `#E9A23B`, paper `#F7F5F0`; Space Grotesk + Inter). English only. Meets WCAG AA (contrast, keyboard, screen readers).
- `api/`, `docker/` and `docker-compose.yml`: see open decision below.

## Build order

Personal project, open to anyone who wants it. No market test, no launch date, no staged releases: build the full scope (everything in the phases above) in this order, and the author uses it as it grows.

| # | Step | In it |
|---|---|---|
| 0 | Foundation | `_calc/`, `LocalStore`, JSON export/import, reference outputs captured from the current API |
| 1 | Tax data | `2026.json`, 52 jurisdictions, 3 filing statuses, PR toggle; Tax Brackets page |
| 2 | Salary | Salary/hourly (+overtime, averaged hours), pre/post-tax deductions (% or $), results + chart, save/duplicate/compare |
| 3 | Budget | Several budgets, item frequencies, categories, due dates + which paycheck covers each bill, savings goals, what's left per paycheck, three-paycheck note |
| 4 | Amortization | Price/down payment, months/years, extra payment, mortgage extras, 0% fix, compare + add to budget |
| 5 | Ship | GitHub Pages, PWA, dark mode, brand, privacy page, CSV + print/PDF |
| 6 | iOS | Swift app reads the same tax JSON and matches the web results |

## Decisions summary (from the questionnaire)

English only · US all states + DC + PR · light/dark following device · brand colours/fonts · single, MFJ, HoH · 2026 first, 2027 when published · no local taxes, state payroll deductions or credits in v1 (notices instead) · PR default + US-source toggle · salary + hourly (overtime, editable multiplier, averaged hours), no extra income · pretax medical, dental/vision, 401(k)/403(b); post-tax Roth 401(k) + other · % or $ · chart · save/duplicate/compare · item frequencies, fixed + custom categories, due dates, savings goals, several budgets per salary · actual-paycheck entry later · no 50/30/20 · three-paycheck note · loans: months or years, price + down payment, extra payment, monthly only, generic wording, mortgage extras · IndexedDB only, JSON + CSV + print/PDF, cookie-free counter, no profiles · github.io address · PWA · iOS = native Swift (`IOS_APP/`) · WCAG AA · no market test; the author is the tester · unit tests for all the math + tax data check + end-to-end tests · delete API/Docker after the move.

## Settled

- **API and Docker:** delete `api/`, `docker/` and `docker-compose.yml` once the web app no longer needs them (they stay in git history).
- **Testing:** the author tests the app by using it (no market test). The code keeps **unit tests for all the math** (taxes, salary, budget, amortization) plus the tax data file check (all 52 places, no bracket gaps, sane rates), and **end-to-end browser tests** for the main flows, as chosen in the questionnaire.
