# Web app questionnaire

Answer by putting an `x` in the boxes (`[x]`) and writing in the blanks. Skip anything you're unsure of: the **(recommended)** option is what I'll use if you leave it blank. Goes with `docs/web-app-plan.md`.

---

## A. General

**A1. Languages for the app**
- [X] English only (recommended for v1)
- [ ] English + Spanish
- [ ] Other: ____

**A2. Who is it for at first?**
- [X] US workers in all states + PR (recommended)
- [ ] Puerto Rico first, then the rest of the US
- [ ] Other: ____

**A3. Theme**
- [X] Light + dark mode, following the device setting (recommended)
- [ ] Light only
- [ ] Dark only

**A4. Use the brand colours and fonts from the brand brief (navy, green, amber; Space Grotesk + Inter)?**
- [X] Yes (recommended)
- [ ] No, keep the current Angular Material look
- [ ] Later

---

## B. Tax brackets

**B1. Filing statuses in v1**
- [ ] Single only
- [X] Single + married filing jointly + head of household (recommended)
- [ ] All, including married filing separately

**B2. Tax years**
- [X] Start with 2026 and add 2027 when state data is published (recommended)
- [ ] Wait and launch with 2027 only
- [ ] Let the user pick from every year we have data for

**B3. City and county income taxes (NYC, Ohio and Pennsylvania localities, Maryland counties…)**
- [X] Leave out of v1; show a notice for affected states (recommended)
- [ ] Include the biggest ones (NYC, Philadelphia, etc.)
- [ ] Never

**B4. State payroll deductions (state disability insurance, paid family leave, etc.)**
- [X] Leave out of v1; show a notice (recommended)
- [ ] Include them

**B5. Tax credits (Child Tax Credit, Earned Income Credit, state credits)**
- [X] Leave out; the app shows tax before credits (recommended)
- [ ] Include the Child Tax Credit (needs number of children)
- [ ] Include more: ____

**B6. Puerto Rico**
- [X] Keep current behavior: PR income tax + Social Security + Medicare, no federal income tax (recommended)
- [X] Also support PR residents with US-source income (federal tax applies)
- [ ] PR-specific details to add: ____

**B7. The Tax Brackets page should show**
- [X] Federal and state tables side by side (recommended)
- [ ] An example: "on $X, you'd pay…" (recommended)
- [ ] A chart of effective tax rate by income
- [X] Source link and "last verified" date (recommended)
- [ ] Compare two states

---

## C. Salary calculator

**C1. Pay types**
- [X] Salary (yearly) + hourly (recommended)
- [ ] Also: commission / variable pay

**C2. Hourly details** (pick all that apply)
- [X] Rate × hours per week (recommended)
- [X] Regular overtime hours (recommended)
- [X] Overtime multiplier editable (1.5 by default) (recommended)
- [X] Different hours each week (average them)

**C3. Extra income**
- [X] None in v1 (recommended)
- [ ] Yearly bonus
- [ ] Tips
- [ ] A second job

**C4. Pretax deductions to support** (pick all that apply)
- [X] Medical insurance (recommended)
- [X] Dental / vision (recommended, as one "other insurance" line)
- [X] Traditional 401(k) / 403(b) (recommended)
- [ ] HSA
- [ ] FSA
- [ ] Commuter benefits

**C5. Post-tax deductions**
- [X] Roth 401(k)
- [X] Other post-tax (union dues, garnishments…) as a free-text line
- [ ] None in v1 (recommended)

**C6. How deductions are entered**
- [X] % of gross or a $ amount per paycheck, user's choice (recommended)
- [ ] % only (current)
- [ ] $ only

**C7. Results to show**
- [X] Per paycheck and per year (recommended)
- [X] Effective and marginal tax rate (recommended)
- [X] Bracket-by-bracket breakdown (recommended, current)
- [X] A pie/bar chart of where the paycheck goes

**C8. Saved calculations**
- [X] Save, rename, update, delete (recommended, current)
- [X] Duplicate a saved calculation ("what if I get a raise?")
- [X] Compare two saved calculations side by side

---

## D. Budget calculator

**D1. Item amounts**
- [X] Each item has its own frequency (weekly, biweekly, monthly, yearly) (recommended)
- [ ] Monthly only (current)

**D2. Categories**
- [ ] None in v1 (recommended)
- [X] Fixed list (housing, transport, food, debt, savings, fun…)
- [X] User-defined categories

**D3. Due dates**
- [ ] No (recommended for v1)
- [X] Yes: each bill has a due day, and the app shows which paycheck covers it

**D4. Savings goals** (e.g. "$1,000 emergency fund by June")
- [ ] Later
- [X] v1, as a budget item with a target and date

**D5. Actual paycheck entry** ("this check was $1,840, not $1,650")
- [X] Later, after v1 (recommended)
- [ ] In v1

**D6. Show the 50/30/20 split?**
- [X] No; the app is about your own paycheck, not a rule (recommended)
- [ ] Optional, as information only

**D7. Months with three biweekly paychecks**
- [X] Show a note on which months have three (recommended)
- [ ] Ignore

**D8. More than one budget per salary** (e.g. "current" and "after moving")
- [ ] One budget per saved salary (recommended, current)
- [X] Several

---

## E. Amortization calculator

**E1. Inputs**
- [X] Loan amount, APR, term in months, start date (recommended, current)
- [X] Also term in years
- [X] Also down payment + price (car/home)

**E2. Extra payments**
- [ ] Later
- [X] v1: an extra monthly amount, showing interest saved and new payoff date

**E3. Payment schedule options**
- [X] Monthly only (recommended)
- [ ] Also biweekly loan payments

**E4. Compare with budget**
- [X] Before → after for each pay schedule, with a warning if negative (recommended)
- [X] Also an "Add to budget" button (recommended)
- [ ] Also "how much can I borrow?" (work backwards from what's left per paycheck)

**E5. Loan types to label** (only affects wording)
- [X] Generic "loan" (recommended)
- [ ] Car, personal, student, mortgage presets

**E6. Mortgages: include property tax, insurance, PMI?**
- [ ] No (recommended for v1)
- [X] Yes

---

## F. Data and privacy

**F1. Where data is saved**
- [X] In the browser only (IndexedDB) (recommended)
- [ ] Also optional sync (needs a server; goes against the plan)

**F2. Export / import formats**
- [X] JSON backup of everything (recommended)
- [X] CSV per table (budget items, loan schedule)
- [X] PDF / print view

**F3. Visit counting**
- [X] A cookie-free counter like GoatCounter, visits only (recommended, needed for the launch test)
- [ ] No counting at all

**F4. Several people on one device** (e.g. you and a partner)
- [X] No (recommended)
- [ ] Profiles

---

## G. Technical

**G1. After the move, the .NET API, MySQL and Docker**
- [X] Delete them; they stay in git history (recommended)
- [X] Keep them in an `archive/` folder
- [ ] Keep them as they are

**G2. Web address**
- [X] `github.io` address for now (recommended)
- [ ] Custom domain now: ____

**G3. Installable/offline (PWA)**
- [X] Yes, in v1 (recommended)
- [ ] Later

**G4. iOS later**
- [ ] Wrap the Angular app with Capacitor (recommended)
- [X] Finish the Swift app in `IOS_APP/`
- [ ] Undecided

**G5. Tests**
- [X] Unit tests for all the math + the tax data check (recommended)
- [X] Also end-to-end tests in a browser

**G6. Accessibility**
- [X] Meet WCAG AA (contrast, keyboard, screen readers) (recommended)
- [ ] Best effort

---

## H. Anything else

**H1. Features you want that aren't listed:**

____

**H2. Features you definitely do NOT want:**

____

**H3. Anything about how you budget that the app must respect:**

____
