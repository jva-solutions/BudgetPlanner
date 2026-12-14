# Changelog

What changed in each version of BudgetPlanner, newest first. The web app and the iOS app share
version numbers. Each version is also published on the [Releases](https://github.com/jva-solutions/BudgetPlanner/releases) page.

Sections: **Added** for new features, **Changed** for changes to existing ones, **Fixed** for bug
fixes, **Removed** for things taken out.

## [Unreleased]

## [1.1.0] - 2026-12-14

### Added
- **Choose how your paychecks cover a budget.** Each budget can now use one of two ways:
  - **Half each paycheck** (a quarter if you're paid weekly): the same amount from every paycheck.
    The 3rd paycheck in a month (5th if weekly) is free, with ideas for using it: savings, something
    for yourself, or paying ahead on a debt.
  - **By due date:** each paycheck pays what's due before the next one, as before.

  New budgets ask which one you want. You can switch at any time.
- **Running balance for "Half each paycheck".** The app follows your bill money through every
  paycheck and bill and tells you whether everything gets paid on time. If not, it tells you how much
  to keep set aside now. Enter the money already in your bills account to see whether you're short,
  and on which date.
- **"Even it out" suggestions for "By due date".** When one paycheck carries most of the bills, the
  app suggests setting a bill aside from the earlier paycheck, and shows both paychecks before and
  after. Accept with one tap, or dismiss a suggestion you don't need (hidden suggestions can be shown
  again).
- **Warnings for short paychecks** when a paycheck's bills are more than its take-home pay.
- **Due months for yearly, twice-a-year and every-3-months bills.** Car registration in March,
  insurance every January, April, July and October, and so on. If you don't know the exact day, the
  bill is planned on that month's first paycheck and shows the other paychecks it could come from.
- **Set a bill aside early.** Any bill with a date can come out of a paycheck 1 or 2 paychecks
  earlier than usual.
- **Mark bills paid (optional).** Switch on "Track bills I've paid" in a budget to record the amount
  and date you actually paid, see late payments, and get a list of bills not marked paid yet. It's
  off by default.
- **Calendar export (web).** Add your paydays (with what to set aside) and bill due dates to any
  calendar app as an .ics file, with reminders.
- **Reminders (iOS).** Notifications on paydays and due dates, with a Mark paid button when tracking
  is on. They're scheduled on your phone; nothing is sent anywhere.

### Changed
- The "per paycheck" figures follow the way you chose: half (or a quarter) of the monthly budget,
  or the yearly average when planning by due date.
- Monthly bills with no date are now shared by that month's paychecks in the paycheck plan.
- The paycheck plan shows the next two months, with the rest of the year one tap away.
- Backups now include the new settings and payments (backup format version 2). Backups from this
  version can't be restored in older versions of the app. Older backups still restore here.

### Removed
- The "Support the project" sponsor link on the Your data page.

## [1.0.0] - 2026-12-14

First public version: a budgeting app that starts from your paycheck, on the web (works offline,
installable) and on iOS.

- Salary calculator for salary or hourly pay with overtime, covering federal tax, all 50 states, DC
  and Puerto Rico, Social Security and Medicare. Deductions can be entered as % or $.
- Budgets built on a saved salary, with bills on any schedule, categories, savings goals, the
  paycheck that pays each bill, and months with an extra paycheck.
- Loan calculator with extra payments and mortgage costs, which can add a payment to a budget.
- Federal and state tax tables with their sources.
- Backup and restore, CSV export, print to PDF, and delete everything. All data stays on your device.

[1.1.0]: https://github.com/jva-solutions/BudgetPlanner/compare/v1.0.0...v1.1.0
[1.0.0]: https://github.com/jva-solutions/BudgetPlanner/releases/tag/v1.0.0
