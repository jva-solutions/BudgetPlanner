//
//  Budget.swift
//  BudgetCalculator
//
//  Port of client/src/app/_core/_calc/budget.ts. Months here are 1-based (January = 1),
//  where JavaScript's are 0-based; that is the only intentional difference.
//

import Foundation

nonisolated let defaultCategories = [
    "Housing", "Utilities", "Food", "Transportation", "Insurance", "Health",
    "Debt", "Subscriptions", "Personal", "Kids", "Pets", "Giving", "Savings", "Other",
]

nonisolated struct BudgetItem: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var name: String
    /// Amount each time it is paid, at `frequency`.
    var amount: Double
    var frequency: Frequency
    var category: String
    /// Day of the month the bill is due (1-31), if known.
    var dueDay: Int?
    /// Instead of a due day: which paycheck of the month pays the bill. 1-4 for the first to
    /// fourth, -1 for the last. Only one of `dueDay` and `paycheck` is set.
    var paycheck: Int? = nil
    /// For bills paid every 3 months, twice a year or yearly: the month (1-12) of the first
    /// payment in the year. With no `dueDay` or `paycheck`, the bill is due "sometime that month".
    var dueMonth: Int? = nil
    /// Pay it this many paychecks (0-2) before the one that would normally cover it.
    var payEarly: Int = 0
    var included: Bool

    var yearly: Double { max(0, amount) * frequency.periodsPerYear }
    var monthly: Double { yearly / 12 }
}

/// How paychecks cover the budget. `split`: the same share of the monthly budget from every
/// paycheck (half when paid twice a month, a quarter weekly), so a 3rd or 5th paycheck in a month
/// is free. `dueDate`: each paycheck pays what is due before the next one.
nonisolated enum BudgetMode: String, Codable, CaseIterable, Identifiable, Sendable {
    case split
    case dueDate
    var id: String { rawValue }
}

/// A bill marked as paid. Upcoming bills are worked out from the schedule; only payments are saved.
nonisolated struct BillPayment: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var itemId: String
    /// The month of the bill it pays, "yyyy-mm".
    var occurrence: String
    /// ISO date (yyyy-mm-dd).
    var paidOn: String
    var amount: Double
}

nonisolated struct SavingsGoal: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var name: String
    var target: Double
    var saved: Double
    /// ISO date (yyyy-mm-dd).
    var targetDate: String
    var included: Bool
}

nonisolated struct Budget: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var salaryId: String
    var name: String
    var items: [BudgetItem]
    var goals: [SavingsGoal]
    var customCategories: [String]
    /// Budgets saved before there was a choice plan by due date.
    var mode: BudgetMode = .dueDate
    /// Money already set aside for bills, the start of the running balance.
    var setAside: Double? = nil
    /// Mark bills paid and list the ones that are not. Off, saved payments are kept but not used.
    var trackPayments = false
    var payments: [BillPayment] = []
    /// Items the user asked not to get "even it out" suggestions for.
    var hiddenSuggestions: [String] = []
    var createdAt: String
    var updatedAt: String
}

nonisolated struct GoalPlan: Identifiable, Sendable {
    var goal: SavingsGoal
    var remaining: Double
    var paychecksLeft: Int
    var perPaycheck: Double
    var monthly: Double
    /// True when the target date has passed and money is still missing.
    var overdue: Bool
    var id: String { goal.id }
}

nonisolated struct CategoryTotal: Identifiable, Sendable {
    var category: String
    var monthly: Double
    var perPaycheck: Double
    var share: Double
    var id: String { category }
}

nonisolated struct BudgetSummary: Sendable {
    var payFrequency: Frequency
    var mode: BudgetMode
    var periodsPerYear: Double
    /// Paychecks the budget is spread over in a year: all of them by due date, 12 × the usual
    /// number per month when split (the extra paychecks set nothing aside).
    var checksPerYear: Double
    var netYearly: Double
    var netPerPaycheck: Double
    var itemsYearly: Double
    var goalsYearly: Double
    var totalYearly: Double
    var totalMonthly: Double
    var totalPerPaycheck: Double
    var leftYearly: Double
    var leftMonthly: Double
    var leftPerPaycheck: Double
    /// Percent of take-home pay that is spoken for.
    var percentOfNet: Double
    var excludedCount: Int
    var excludedMonthly: Double
    var categories: [CategoryTotal]
    var goals: [GoalPlan]
}

/// Whole paychecks between `today` and `targetDate`, at least 1 so a plan always exists.
nonisolated func paychecksUntil(_ targetDate: Date, today: Date, payFrequency: Frequency) -> Int {
    let days = targetDate.timeIntervalSince(today) / 86_400
    guard days > 0 else { return 1 }
    return max(1, Int((days / 365.25 * payFrequency.periodsPerYear).rounded()))
}

nonisolated func planGoal(_ goal: SavingsGoal, today: Date, payFrequency: Frequency) -> GoalPlan {
    let remaining = max(0, goal.target - goal.saved)
    let target = CalendarDay.date(goal.targetDate) ?? today
    let left = paychecksUntil(target, today: today, payFrequency: payFrequency)
    let perPaycheck = remaining / Double(left)
    // Compared with the start of today, so a goal due today is not already late.
    let t = CalendarDay.parts(today)
    return GoalPlan(goal: goal, remaining: remaining, paychecksLeft: left, perPaycheck: perPaycheck,
                    monthly: perPaycheck * payFrequency.periodsPerYear / 12,
                    overdue: target < CalendarDay.make(t.year, t.month, t.day) && remaining > 0)
}

/// Paychecks in a usual month: 4 weekly, 2 every two weeks or twice a month, else 1.
nonisolated func paychecksPerMonth(_ payFrequency: Frequency) -> Int {
    switch payFrequency {
    case .weekly: 4
    case .biWeekly, .semiMonthly: 2
    default: 1
    }
}

/// Paid once a month or less, both modes come out the same, so those budgets always plan by due date.
nonisolated func budgetMode(_ mode: BudgetMode, payFrequency: Frequency) -> BudgetMode {
    paychecksPerMonth(payFrequency) > 1 && mode == .split ? .split : .dueDate
}

nonisolated func modeLabel(_ mode: BudgetMode, payFrequency: Frequency) -> String {
    if mode == .dueDate { return "By due date" }
    return payFrequency == .weekly ? "A quarter each paycheck" : "Half each paycheck"
}

nonisolated func summarizeBudget(items: [BudgetItem], goals: [SavingsGoal], netYearly: Double, payFrequency: Frequency,
                     today: Date = Date(), mode requested: BudgetMode = .dueDate) -> BudgetSummary {
    let periods = payFrequency.periodsPerYear
    let mode = budgetMode(requested, payFrequency: payFrequency)
    let checksPerYear = mode == .split ? Double(paychecksPerMonth(payFrequency) * 12) : periods
    let included = items.filter(\.included)
    let excluded = items.filter { !$0.included }
    let itemsYearly = included.reduce(0) { $0 + $1.yearly }
    let plans = goals.filter(\.included).map { planGoal($0, today: today, payFrequency: payFrequency) }
    let goalsYearly = plans.reduce(0) { $0 + $1.perPaycheck * periods }
    let totalYearly = itemsYearly + goalsYearly
    let leftYearly = netYearly - totalYearly

    var byCategory: [String: Double] = [:]
    for item in included { byCategory[item.category, default: 0] += item.yearly }
    if goalsYearly > 0 { byCategory["Savings goals", default: 0] += goalsYearly }
    let categories = byCategory
        .map { CategoryTotal(category: $0.key, monthly: $0.value / 12, perPaycheck: $0.value / checksPerYear,
                             share: totalYearly > 0 ? $0.value / totalYearly * 100 : 0) }
        .sorted { $0.monthly != $1.monthly ? $0.monthly > $1.monthly : $0.category < $1.category }

    return BudgetSummary(
        payFrequency: payFrequency,
        mode: mode,
        periodsPerYear: periods,
        checksPerYear: checksPerYear,
        netYearly: netYearly,
        netPerPaycheck: netYearly / periods,
        itemsYearly: itemsYearly,
        goalsYearly: goalsYearly,
        totalYearly: totalYearly,
        totalMonthly: totalYearly / 12,
        totalPerPaycheck: totalYearly / checksPerYear,
        leftYearly: leftYearly,
        leftMonthly: leftYearly / 12,
        leftPerPaycheck: netYearly / periods - totalYearly / checksPerYear,
        percentOfNet: netYearly > 0 ? totalYearly / netYearly * 100 : 0,
        excludedCount: excluded.count,
        excludedMonthly: excluded.reduce(0) { $0 + $1.monthly },
        categories: categories,
        goals: plans)
}

nonisolated private func daysBetween(_ a: Date, _ b: Date) -> Int {
    let pa = CalendarDay.parts(a), pb = CalendarDay.parts(b)
    let utc = { (y: Int, m: Int, d: Int) -> Date in
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(identifier: "UTC")!
        return c.date(from: DateComponents(year: y, month: m, day: d))!
    }
    return Int((utc(pb.year, pb.month, pb.day).timeIntervalSince(utc(pa.year, pa.month, pa.day)) / 86_400).rounded())
}

nonisolated private func isLastDay(_ d: Date) -> Bool {
    let p = CalendarDay.parts(d)
    return p.day == CalendarDay.lastDay(year: p.year, month: p.month)
}

/// The two days of the month someone paid twice a month gets paid, worked out from one known
/// payday. A `nil` second day means "the last day of the month".
///   15th or a month's last day -> 15th and last day (the most common schedule)
///   1st -> 1st and 15th
///   any other day up to the 15th (say the 5th) -> that day and 15 days later (the 20th)
///   a later day (say the 20th) -> 15 days earlier and that day
nonisolated func semiMonthlyDays(_ anchor: Date?) -> (first: Int, second: Int?) {
    guard let anchor else { return (15, nil) }
    let day = CalendarDay.parts(anchor).day
    if day == 15 || isLastDay(anchor) { return (15, nil) }
    if day == 1 { return (1, 15) }
    return day < 15 ? (day, day + 15) : (day - 15, day)
}

/// Every payday between `from` and `until` (inclusive), given any one known payday `anchor`,
/// which can be before, inside or after the range. Port of `paydaysBetween` in budget.ts.
nonisolated func paydaysBetween(anchor: Date, payFrequency: Frequency, from: Date, until: Date) -> [Date] {
    var result: [Date] = []
    guard until >= from else { return result }
    if payFrequency == .weekly || payFrequency == .biWeekly {
        let step = payFrequency == .weekly ? 7 : 14
        let k = Int((Double(daysBetween(anchor, from)) / Double(step)).rounded(.up))
        var d = CalendarDay.addDays(anchor, k * step)
        while d <= until {
            result.append(d)
            d = CalendarDay.addDays(d, step)
        }
        return result
    }

    let (first, second) = semiMonthlyDays(anchor)
    let a = CalendarDay.parts(anchor)
    let monthEnd = isLastDay(anchor)
    func push(_ d: Date) { if d >= from && d <= until { result.append(d) } }
    let start = CalendarDay.parts(from)
    var y = start.year, m = start.month
    while CalendarDay.make(y, m, 1) <= until {
        let last = CalendarDay.lastDay(year: y, month: m)
        switch payFrequency {
        case .semiMonthly:
            push(CalendarDay.make(y, m, min(first, last)))
            push(CalendarDay.make(y, m, second.map { min($0, last) } ?? last))
        case .monthly:
            push(CalendarDay.make(y, m, monthEnd ? last : min(a.day, last)))
        default:
            if m == a.month { push(CalendarDay.make(y, m, min(a.day, last))) }
        }
        m += 1
        if m > 12 { m = 1; y += 1 }
    }
    return result
}

/// Paydays from `firstPayday` until `until` (inclusive).
nonisolated func paydays(from firstPayday: Date, payFrequency: Frequency, until: Date) -> [Date] {
    paydaysBetween(anchor: firstPayday, payFrequency: payFrequency, from: firstPayday, until: until)
}

/// The next payday on or after `today`, from a payday the user entered. A date already in the
/// past rolls forward by the pay schedule, so it never needs updating.
nonisolated func nextPayday(anchor: Date, payFrequency: Frequency, today: Date = Date()) -> Date {
    let t = CalendarDay.parts(today)
    let start = CalendarDay.make(t.year, t.month, t.day)
    if anchor >= start { return anchor }
    return paydaysBetween(anchor: anchor, payFrequency: payFrequency, from: start,
                          until: CalendarDay.make(t.year + 1, t.month, t.day)).first ?? anchor
}

/// "1st paycheck", "Last paycheck" — the label for an item's `paycheck` value.
nonisolated func paycheckLabel(_ paycheck: Int) -> String {
    paycheck == -1 ? "Last paycheck" : "\(ordinal(paycheck)) paycheck"
}

nonisolated func ordinal(_ n: Int) -> String {
    let suffix = (11...13).contains(n % 100) ? "th" : [1: "st", 2: "nd", 3: "rd"][n % 10] ?? "th"
    return "\(n)\(suffix)"
}

nonisolated private let monthNames = ["January", "February", "March", "April", "May", "June",
                                       "July", "August", "September", "October", "November", "December"]

/// How many months apart the payments of a bill are; nil for spending with no due date.
nonisolated func monthsApart(_ frequency: Frequency) -> Int? {
    switch frequency {
    case .monthly: 1
    case .quarterly: 3
    case .semiAnnually: 6
    case .annually: 12
    default: nil
    }
}

/// Bills that can be given a due month (monthly ones are due every month).
nonisolated func takesDueMonth(_ frequency: Frequency) -> Bool {
    frequency == .quarterly || frequency == .semiAnnually || frequency == .annually
}

/// Whether a bill is due in `month` (1-12): every month for monthly bills, every 3, 6 or 12
/// months from `dueMonth` for the others. Weekly spending and bills without a due month have no schedule.
nonisolated func dueInMonth(_ frequency: Frequency, dueMonth: Int?, month: Int) -> Bool {
    guard let step = monthsApart(frequency) else { return false }
    if step == 1 { return true }
    guard let dueMonth else { return false }
    return ((month - dueMonth) % step + step) % step == 0
}

/// The months (1-12) a bill is due in, earliest first.
nonisolated func dueMonths(_ frequency: Frequency, dueMonth: Int?) -> [Int] {
    (1...12).filter { dueInMonth(frequency, dueMonth: dueMonth, month: $0) }
}

/// "Due 1st", "2nd paycheck", "March · due 15th", "Sometime in March", or "" when there is no schedule.
nonisolated func scheduleLabel(_ item: BudgetItem) -> String {
    let when = item.dueDay.map { "due \(ordinal($0))" } ?? item.paycheck.map(paycheckLabel) ?? ""
    var label: String
    if item.frequency == .monthly {
        label = when.isEmpty ? "" : when.prefix(1).uppercased() + when.dropFirst()
    } else if takesDueMonth(item.frequency), let dueMonth = item.dueMonth {
        let months = dueMonths(item.frequency, dueMonth: dueMonth)
        let names = months.count == 1 ? monthNames[months[0] - 1] : months.map { String(monthNames[$0 - 1].prefix(3)) }.joined(separator: ", ")
        label = when.isEmpty ? "Sometime in \(names)" : "\(names) · \(when)"
    } else {
        return ""
    }
    return item.payEarly > 0 ? "\(label) · \(item.payEarly) paycheck\(item.payEarly > 1 ? "s" : "") early" : label
}

/// `due`: a set due day. `paycheck`: paid from a set paycheck of the month. `window`: due sometime
/// in a month, planned on that month's first paycheck. `split`: a monthly bill with no date,
/// shared by that month's paychecks. `spread`: weekly or other spending with no due date, the same
/// from every paycheck. `goals`: savings goals.
nonisolated enum PlanLineKind: String, Sendable {
    case due, paycheck, window, split, spread, goals
}

nonisolated struct PlanLine: Identifiable, Sendable {
    /// nil for the savings goals line.
    var item: BudgetItem?
    var name: String
    var kind: PlanLineKind
    var amount: Double
    /// When it has to be paid: the due day, the paycheck for a "2nd paycheck" bill, or the last
    /// day of the month for a bill due sometime that month. nil for split and spread lines.
    var dueDate: Date?
    /// The month of the bill ("yyyy-mm") for bills that can be marked paid, else nil.
    var occurrence: String?
    var payment: BillPayment?
    /// Marked paid after its due date.
    var late = false
    /// Moved to an earlier paycheck by the item's `payEarly`.
    var early = false
    /// For a bill due sometime in a month: the paydays left in that month it could come from.
    var options: [Date] = []
    /// Only for unpaid bills: the due date has passed. Otherwise it is due before the next payday.
    var overdue = false
    var id: String { "\(item?.id ?? "goals")|\(kind.rawValue)|\(dueDate.map(CalendarDay.iso) ?? "")" }
}

nonisolated struct PlannedPaycheck: Identifiable, Sendable {
    var payday: Date
    var lines: [PlanLine]
    /// What this paycheck pays that is not marked paid.
    var due: Double
    /// What to set aside from this paycheck: `due` by due date, the monthly share when split.
    var setAside: Double
    /// Take-home pay minus `setAside`.
    var left: Double
    /// A 3rd every-two-weeks or 5th weekly paycheck in its month. Split budgets set nothing aside from it.
    var extra: Bool
    var id: Date { payday }
}

nonisolated struct CashEvent: Sendable {
    var date: Date
    var name: String
    /// Positive for money set aside, negative for a bill paid.
    var amount: Double
    /// Balance after it, starting from the money already set aside.
    var balance: Double
}

/// The money set aside for bills, followed through every paycheck and bill.
nonisolated struct CashCheck: Sendable {
    /// Money already set aside, from the budget; 0 when not entered.
    var start: Double
    var entered: Bool
    /// The least that has to be set aside now so the balance never goes below zero.
    var cushion: Double
    /// How much the money already set aside is short of `cushion`.
    var shortBy: Double
    /// Lowest balance, starting from `start`.
    var lowest: Double
    /// When the balance is lowest and the bill that takes it there; nil when it never dips.
    var lowestOn: Date?
    var lowestWhat: String
    var events: [CashEvent]
}

/// Paying a bill one paycheck early to even out two paychecks.
nonisolated struct EvenOut: Identifiable, Sendable {
    var item: BudgetItem
    var amount: Double
    var dueDate: Date?
    var from: Date
    var to: Date
    var before: (Double, Double)
    var after: (Double, Double)
    var id: String { item.id }
}

nonisolated struct BudgetPlan: Sendable {
    var mode: BudgetMode
    /// Every paycheck from the first payday, `months` months ahead.
    var paychecks: [PlannedPaycheck]
    /// Bills due this month before the first payday and not marked paid.
    var unpaid: [PlanLine]
    var cash: CashCheck
    /// By due date only: bills to pay a paycheck early when one paycheck carries much more than the one before.
    var evenOut: [EvenOut]
    /// Set aside from each paycheck when split.
    var splitPerPaycheck: Double
}

/// A paycheck counts as lopsided when it carries more than this share of it and the one before.
nonisolated private let lopsided = 0.65
/// "Even it out" looks at this many months of paychecks, the part shown first.
nonisolated private let evenOutMonths = 2

nonisolated private func monthKey(_ year: Int, _ month: Int) -> String { String(format: "%04d-%02d", year, month) }

/// Works out what each paycheck pays and sets aside, from the first payday `months` ahead.
/// Port of `planBudget` in budget.ts; see there for the rules.
nonisolated func planBudget(items: [BudgetItem], goals: [SavingsGoal] = [], mode requested: BudgetMode = .dueDate,
                            setAside: Double? = nil, payments: [BillPayment] = [], hiddenSuggestions: [String] = [], firstPayday first: Date,
                            payFrequency: Frequency, netYearly: Double, today now: Date = Date(), months: Int = 12) -> BudgetPlan {
    let tp = CalendarDay.parts(now)
    let today = CalendarDay.make(tp.year, tp.month, tp.day)
    let mode = budgetMode(requested, payFrequency: payFrequency)
    let periods = payFrequency.periodsPerYear
    let perMonth = paychecksPerMonth(payFrequency)
    let netPerPaycheck = netYearly / periods
    let f = CalendarDay.parts(first)
    let until = CalendarDay.make(f.year, f.month + months, f.day - 1)
    let monthStart = CalendarDay.make(tp.year, tp.month, 1)
    let u = CalendarDay.parts(until)

    // Every payday from the start of this month to the end of the last month planned: "2nd
    // paycheck", the last paycheck of a month and extra paychecks need whole months.
    let allDays = paydaysBetween(anchor: first, payFrequency: payFrequency, from: min(monthStart, first),
                                 until: CalendarDay.make(u.year, u.month + 1, 0))
    var inMonth: [String: [Date]] = [:]
    for d in allDays {
        let p = CalendarDay.parts(d)
        inMonth[monthKey(p.year, p.month), default: []].append(d)
    }
    var paychecks = allDays.filter { $0 >= first && $0 <= until }.map { payday in
        let p = CalendarDay.parts(payday)
        return PlannedPaycheck(payday: payday, lines: [], due: 0, setAside: 0, left: 0,
                               extra: (inMonth[monthKey(p.year, p.month)]?.firstIndex(of: payday) ?? 0) >= perMonth)
    }
    func indexOf(_ payday: Date) -> Int? { paychecks.firstIndex { $0.payday == payday } }

    let paid = Dictionary(payments.map { ("\($0.itemId)|\($0.occurrence)", $0) }, uniquingKeysWith: { _, last in last })
    var unpaid: [PlanLine] = []
    func line(_ item: BudgetItem?, _ kind: PlanLineKind, _ amount: Double, _ dueDate: Date? = nil, _ occurrence: String? = nil) -> PlanLine {
        let payment = item.flatMap { i in occurrence.flatMap { paid["\(i.id)|\($0)"] } }
        return PlanLine(item: item, name: item?.name ?? "Savings goals", kind: kind, amount: amount, dueDate: dueDate,
                        occurrence: occurrence, payment: payment,
                        late: payment != nil && dueDate != nil && payment!.paidOn > CalendarDay.iso(dueDate!))
    }
    /// Puts a dated bill on paycheck `index`, or `payEarly` paychecks before it (never before the first).
    func place(_ l: PlanLine, _ index: Int) {
        var l = l
        let target = max(0, index - min(2, max(0, l.item?.payEarly ?? 0)))
        l.early = target < index
        paychecks[target].lines.append(l)
    }
    /// A bill whose paycheck is already past: listed as unpaid unless it was marked paid.
    func missed(_ l: PlanLine) {
        guard l.payment == nil, let due = l.dueDate, due >= monthStart else { return }
        var bill = l
        bill.overdue = due < today
        unpaid.append(bill)
    }

    let included = items.filter(\.included)
    var y = tp.year, m = tp.month
    while CalendarDay.make(y, m, 1) <= until {
        let key = monthKey(y, m)
        let days = inMonth[key] ?? []
        let ahead = days.filter { $0 >= first && $0 <= until }
        let last = CalendarDay.lastDay(year: y, month: m)
        for item in included where dueInMonth(item.frequency, dueMonth: item.dueMonth, month: m) {
            if let dueDay = item.dueDay {
                let dueDate = CalendarDay.make(y, m, min(dueDay, last))
                if dueDate > until { continue }
                let l = line(item, .due, item.amount, dueDate, key)
                if let index = paychecks.lastIndex(where: { $0.payday <= dueDate }) { place(l, index) } else { missed(l) }
            } else if let n = item.paycheck {
                guard !days.isEmpty else { continue }
                let payday = n == -1 ? days[days.count - 1] : days[min(n, days.count) - 1]
                if payday > until { continue }
                let l = line(item, .paycheck, item.amount, payday, key)
                if payday >= first, let index = indexOf(payday) { place(l, index) } else { missed(l) }
            } else if item.frequency == .monthly {
                for payday in ahead {
                    if let index = indexOf(payday) { paychecks[index].lines.append(line(item, .split, item.amount / Double(days.count))) }
                }
            } else if let firstOption = ahead.first, let index = indexOf(firstOption) {
                var l = line(item, .window, item.amount, CalendarDay.make(y, m, last), key)
                l.options = ahead
                place(l, index)
            } else if !days.contains(where: { $0 > until }) {
                // No paycheck left this month to pay it from (past the plan's end is planned later).
                missed(line(item, .window, item.amount, CalendarDay.make(y, m, last), key))
            }
        }
        m += 1
        if m > 12 { m = 1; y += 1 }
    }

    // Spending with no due date (and bills missing their due month) comes out of every paycheck.
    let spread = included.filter { monthsApart($0.frequency) == nil || (takesDueMonth($0.frequency) && $0.dueMonth == nil) }
    let summary = summarizeBudget(items: items, goals: goals, netYearly: netYearly, payFrequency: payFrequency, today: today, mode: mode)
    let goalsPerPaycheck = summary.goalsYearly / periods
    let splitPerPaycheck = summary.totalMonthly / Double(perMonth)
    for i in paychecks.indices {
        for item in spread { paychecks[i].lines.append(line(item, .spread, item.yearly / periods)) }
        if goalsPerPaycheck > 0 { paychecks[i].lines.append(line(nil, .goals, goalsPerPaycheck)) }
        paychecks[i].lines.sort { ($0.dueDate ?? .distantFuture, $0.name) < ($1.dueDate ?? .distantFuture, $1.name) }
        paychecks[i].due = paychecks[i].lines.filter { $0.payment == nil }.reduce(0) { $0 + $1.amount }
        paychecks[i].setAside = mode == .split ? (paychecks[i].extra ? 0 : splitPerPaycheck) : paychecks[i].due
        paychecks[i].left = netPerPaycheck - paychecks[i].setAside
    }
    unpaid.sort { ($0.dueDate!, $0.name) < ($1.dueDate!, $1.name) }

    return BudgetPlan(mode: mode, paychecks: paychecks, unpaid: unpaid,
                      cash: checkCash(paychecks, unpaid: unpaid, setAside: setAside, today: today),
                      evenOut: mode == .dueDate ? evenOut(paychecks, first: first, netPerPaycheck: netPerPaycheck, hidden: Set(hiddenSuggestions)) : [],
                      splitPerPaycheck: splitPerPaycheck)
}

/// Follows the money set aside: each paycheck adds its `setAside`, and each bill not marked paid
/// comes out on its due date (bills due before the first payday today, everything else on its
/// paycheck's payday). On the same day, money goes in before bills come out. Overdue bills are
/// left out: most were paid and just not marked, and they are listed to be marked either way.
nonisolated private func checkCash(_ paychecks: [PlannedPaycheck], unpaid: [PlanLine], setAside: Double?, today: Date) -> CashCheck {
    var flows: [(date: Date, name: String, amount: Double)] = unpaid.filter { !$0.overdue }.map { (today, $0.name, -$0.amount) }
    for p in paychecks {
        flows.append((p.payday, "Set aside from paycheck", p.setAside))
        for l in p.lines where l.payment == nil {
            flows.append((l.kind == .due ? l.dueDate! : p.payday, l.name, -l.amount))
        }
    }
    // Stable, like JavaScript's sort: by date, money in first, then smaller bills first.
    flows = flows.enumerated().sorted { a, b in
        if a.element.date != b.element.date { return a.element.date < b.element.date }
        if a.element.amount != b.element.amount { return a.element.amount > b.element.amount }
        return a.offset < b.offset
    }.map(\.element)

    let start = max(0, setAside ?? 0)
    var balance = 0.0, lowest = 0.0, lowestAt = -1
    var events: [CashEvent] = []
    for (i, f) in flows.enumerated() {
        balance += f.amount
        if balance < lowest - 0.005 {
            lowest = balance
            lowestAt = i
        }
        events.append(CashEvent(date: f.date, name: f.name, amount: f.amount, balance: start + balance))
    }
    let cushion = lowest < 0 ? -lowest : 0
    return CashCheck(start: start, entered: setAside != nil, cushion: cushion, shortBy: max(0, cushion - start),
                     lowest: start + lowest, lowestOn: lowestAt >= 0 ? flows[lowestAt].date : nil,
                     lowestWhat: lowestAt >= 0 ? flows[lowestAt].name : "", events: events)
}

/// When a paycheck carries more than `lopsided` of it and the one before (or more than take-home
/// pay), suggests the bill that, paid from the earlier paycheck instead, brings the two closest.
/// Paying early is always safe, so only later-to-earlier moves are suggested. Bills in `hidden`
/// are never suggested.
nonisolated private func evenOut(_ paychecks: [PlannedPaycheck], first: Date, netPerPaycheck: Double, hidden: Set<String>) -> [EvenOut] {
    let f = CalendarDay.parts(first)
    let end = CalendarDay.make(f.year, f.month + evenOutMonths, f.day - 1)
    let shown = paychecks.filter { $0.payday <= end }
    var result: [EvenOut] = []
    var i = 0
    while i + 1 < shown.count && result.count < 3 {
        defer { i += 1 }
        let a = shown[i].due, b = shown[i + 1].due
        if b <= 0 || (b <= lopsided * (a + b) && b <= netPerPaycheck) { continue }
        let gap = { (l: PlanLine) in abs(a + l.amount - (b - l.amount)) }
        let best = shown[i + 1].lines
            .filter { l in
                guard let item = l.item, !hidden.contains(item.id), l.payment == nil, !l.early,
                      [.due, .paycheck, .window].contains(l.kind) else { return false }
                return !result.contains { $0.item.id == item.id } && gap(l) < abs(a - b)
            }
            .reduce(nil as PlanLine?) { best, l in best.map { gap(l) < gap($0) ? l : $0 } ?? l }
        if let best {
            result.append(EvenOut(item: best.item!, amount: best.amount, dueDate: best.dueDate, from: shown[i + 1].payday,
                                  to: shown[i].payday, before: (a, b), after: (a + best.amount, b - best.amount)))
        }
    }
    return result
}

/// Months in the next `months` months that have an extra paycheck (3 every-two-weeks or 5 weekly).
/// The first month counts its paydays before `firstPayday` too, so its extra paycheck is not missed.
nonisolated func extraPaycheckMonths(firstPayday: Date, payFrequency: Frequency, months: Int = 12) -> [(month: Date, paychecks: Int)] {
    guard payFrequency == .weekly || payFrequency == .biWeekly else { return [] }
    let normal = payFrequency == .weekly ? 4 : 2
    let first = CalendarDay.parts(firstPayday)
    let until = CalendarDay.make(first.year, first.month + months, 0)
    var counts: [(month: Date, paychecks: Int)] = []
    for d in paydaysBetween(anchor: firstPayday, payFrequency: payFrequency,
                            from: CalendarDay.make(first.year, first.month, 1), until: until) {
        let p = CalendarDay.parts(d)
        let month = CalendarDay.make(p.year, p.month, 1)
        if counts.last?.month == month {
            counts[counts.count - 1].paychecks += 1
        } else {
            counts.append((month, 1))
        }
    }
    return counts.filter { $0.paychecks > normal }
}
