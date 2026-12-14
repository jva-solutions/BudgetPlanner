# BudgetPlanner

> **How this was built:** BudgetPlanner is my own idea. I designed it and built the first version myself. To get it deployed on GitHub and to build the iOS app, I used Claude.
>
> **Why I built it:** The reason I built this application was that I found myself going back and forth between the ADP salary calculator and different Excel budget templates to create a budget plan that fits my needs. Additionally, I like to play with amortization tables to see how much certain purchases or loans could affect my paycheck. At the end of the day, I know applications like mine might already exist (in their own way), but I like the idea of how my version of budgeting looks. I decided to share it so maybe someone may find my vision of organizing budgets helpful. I hope you find my application helpful.

A budgeting app that starts from your paycheck. Work out your take-home pay once (hourly or salary), add your bills, and see each one as money set aside from the paycheck that has to cover it, so you know what's left before payday. Includes a loan calculator that shows what a payment does to your budget.

Free and open source. No ads, no account, no subscription. Everything runs in your browser and your data stays on your device.

> Not financial or tax advice. The tax and take-home figures are estimates.

## What it does

- **Salary calculator.** Salary or hourly pay (with averaged overtime). Covers federal income tax, all 50 states, DC and Puerto Rico, Social Security and Medicare. Pre-tax and after-tax deductions can be entered as % or $ per paycheck. Shows effective and marginal rates, a paycheck chart and a bracket-by-bracket breakdown. You can save, duplicate and compare salaries.
- **Budget.** Several budgets per saved salary. Bills can be weekly, monthly, yearly and so on, with a due day, a paycheck of the month, or a due month ("registration, sometime in March"). Use the built-in categories or add your own. Also covers savings goals and months with an extra paycheck.
- **Two ways to cover a budget.** *Half each paycheck* sets aside the same share of the monthly budget from every paycheck (a quarter when paid weekly), so the 3rd or 5th paycheck in a month is free; a running balance shows how much has to be set aside already for every bill to be paid on time. *By due date* has each paycheck pay what's due before the next one, and suggests paying a bill a paycheck early when one paycheck carries most of the bills.
- **Mark bills paid** (optional, switched on per budget) with the amount actually paid, and see what's overdue. Paydays and bills can be added to a calendar (.ics) on the web; the iOS app reminds you on paydays and due dates, with a Mark paid button on the reminder.
- **Loan calculator.** Price and down payment, or a loan amount. Handles extra monthly payments, and for mortgages property tax, insurance, PMI and HOA fees. Shows the full schedule. You can compare a loan with a budget and add it with one click.
- **Tax brackets.** Federal and state tables side by side, with sources and the date each was checked.
- **Your data.** JSON backup and restore, CSV export, print to PDF, and delete everything.
- Works offline after the first visit (installable PWA). Light and dark themes follow your device.

## Project layout

| Folder | What's in it |
|---|---|
| `client/` | Angular web app (all calculations run in the browser) |
| `client/public/tax/` | Tax tables, one JSON file per year (shared with the iOS app) |
| `client/src/app/_core/_calc/` | Tax, salary, budget and loan math, plain TypeScript with unit tests |
| `client/src/app/_core/_storage/` | IndexedDB storage, export and import |
| `client/e2e/` | Browser tests (Playwright) including WCAG A/AA checks |
| `IOS_APP/BudgetCalculator/` | iOS app (SwiftUI, fully offline, same features and backup format as the web) |
| `IOS_APP/BudgetCoreTests/` | Swift tests for the iOS math, run against the same tax file and fixtures as the web |
| `docs/` | Plan and decisions |

## Running it

```sh
cd client
bun install
bun start                          # https://localhost:4200 (uses certs/ for HTTPS)
bun run test -- --watch=false      # unit tests, including the tax data check
bunx playwright install chromium   # once
bun run e2e                        # browser tests
```

iOS (Xcode 27):

```sh
open IOS_APP/BudgetCalculator/BudgetCalculator.xcodeproj   # run on a simulator or phone
cd IOS_APP/BudgetCoreTests && swift test                   # math tests, no simulator needed
```

Pushing to `main` runs the tests and publishes the site to GitHub Pages (`.github/workflows/pages.yml`). One-time setup: **Settings → Pages → Source: GitHub Actions**.

Optional: to count visits without cookies, add a repository variable `GOATCOUNTER_ENDPOINT` (**Settings → Secrets and variables → Actions → Variables**) set to your GoatCounter URL, e.g. `https://<your-code>.goatcounter.com/count`. The Pages build fills it into `client/src/app/_core/counter.ts`; the file itself stays empty, so local runs, tests and forks never count. Without the variable the counter is off.

## Updating tax tables (once a year)

New figures usually come out in October (IRS) and January (states).

1. Copy `client/public/tax/2026.json` to `2027.json` and set `year` and `verified`.
2. **Federal:** brackets and standard deductions for all three filing statuses, from the IRS revenue procedure for that year.
3. **Social Security wage base:** from SSA (https://www.ssa.gov/oact/cola/cbb.html).
4. **States:** from the Tax Foundation's "State Individual Income Tax Rates and Brackets" table for that year. Update each state's `source` and `verified`.
5. **Puerto Rico:** check Hacienda or the PwC tax summary for changes.
6. Add the file to `YEARS` in `client/src/app/_core/_services/taxData.service.ts`.
7. Run `bun run test -- --watch=false`. The data check fails on gaps, bad rates or missing places. Update the federal figures in `taxData.spec.ts`.
8. **iOS:** copy the new file to `IOS_APP/BudgetCalculator/BudgetCalculator/Resources/tax-2027.json`, change the file name in `AppStore.swift`, and run `swift test` in `IOS_APP/BudgetCoreTests` (a test checks the copy matches the web file).

## Suggestions and bugs

Ideas and bug reports for either app are welcome: [open an issue](../../issues/new/choose). See [CONTRIBUTING.md](CONTRIBUTING.md) for how it works, and please don't post real financial details.

## License

[MIT](LICENSE)
