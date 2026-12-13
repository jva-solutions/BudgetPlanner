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
    /// Day of the month a monthly bill is due (1-31), if known.
    var dueDay: Int?
    /// Instead of a due day: which paycheck of the month pays a monthly item. 1-4 for the first
    /// to fourth, -1 for the last. Only one of `dueDay` and `paycheck` is set.
    var paycheck: Int? = nil
    var included: Bool

    var yearly: Double { max(0, amount) * frequency.periodsPerYear }
    var monthly: Double { yearly / 12 }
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
    var periodsPerYear: Double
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

nonisolated func summarizeBudget(items: [BudgetItem], goals: [SavingsGoal], netYearly: Double, payFrequency: Frequency,
                     today: Date = Date()) -> BudgetSummary {
    let periods = payFrequency.periodsPerYear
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
        .map { CategoryTotal(category: $0.key, monthly: $0.value / 12, perPaycheck: $0.value / periods,
                             share: totalYearly > 0 ? $0.value / totalYearly * 100 : 0) }
        .sorted { $0.monthly != $1.monthly ? $0.monthly > $1.monthly : $0.category < $1.category }

    return BudgetSummary(
        payFrequency: payFrequency,
        periodsPerYear: periods,
        netYearly: netYearly,
        netPerPaycheck: netYearly / periods,
        itemsYearly: itemsYearly,
        goalsYearly: goalsYearly,
        totalYearly: totalYearly,
        totalMonthly: totalYearly / 12,
        totalPerPaycheck: totalYearly / periods,
        leftYearly: leftYearly,
        leftMonthly: leftYearly / 12,
        leftPerPaycheck: leftYearly / periods,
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

nonisolated struct BillCoverage: Identifiable, Sendable {
    var item: BudgetItem
    /// The due date, or for an item paid from a set paycheck, that paycheck's date.
    var dueDate: Date
    /// The latest payday on or before the due date, or nil if the bill is due before the first payday.
    var paycheck: Date?
    var id: String { item.id + CalendarDay.iso(dueDate) }
}

nonisolated struct PaycheckPlan: Identifiable, Sendable {
    var payday: Date
    var bills: [BillCoverage]
    var billsTotal: Double
    var id: Date { payday }
}

/// For each monthly bill with a due day, find the paycheck that has to cover it: the last payday
/// on or before the due date. Items set to a paycheck of the month ("2nd paycheck") go on that
/// paycheck; in a month with fewer paychecks they go on the last one. Looks `months` months ahead
/// from the first payday.
nonisolated func planPaychecks(items: [BudgetItem], firstPayday: Date, payFrequency: Frequency, months: Int = 2)
    -> (paychecks: [PaycheckPlan], uncovered: [BillCoverage]) {
    let first = CalendarDay.parts(firstPayday)
    let until = CalendarDay.make(first.year, first.month + months, first.day - 1)
    var paychecks = paydays(from: firstPayday, payFrequency: payFrequency, until: until)
        .map { PaycheckPlan(payday: $0, bills: [], billsTotal: 0) }
    var uncovered: [BillCoverage] = []

    let bills = items.filter { $0.included && $0.frequency == .monthly && ($0.dueDay ?? 0) > 0 }
    let byPaycheck = items.filter { $0.included && $0.frequency == .monthly && ($0.dueDay ?? 0) == 0 && ($0.paycheck ?? 0) != 0 }
    for offset in 0...months {
        let monthStart = CalendarDay.parts(CalendarDay.make(first.year, first.month + offset, 1))
        for item in bills {
            let day = min(item.dueDay!, CalendarDay.lastDay(year: monthStart.year, month: monthStart.month))
            let dueDate = CalendarDay.make(monthStart.year, monthStart.month, day)
            if dueDate < firstPayday || dueDate > until {
                if offset == 0 && dueDate < firstPayday {
                    uncovered.append(BillCoverage(item: item, dueDate: dueDate, paycheck: nil))
                }
                continue
            }
            if let index = paychecks.lastIndex(where: { $0.payday <= dueDate }) {
                paychecks[index].bills.append(BillCoverage(item: item, dueDate: dueDate, paycheck: paychecks[index].payday))
                paychecks[index].billsTotal += item.amount
            }
        }

        // Counting "1st, 2nd... paycheck" needs every payday of the month, including ones before
        // the first payday. Those already went out, so items set to them are skipped, not uncovered.
        let monthEnd = CalendarDay.make(monthStart.year, monthStart.month + 1, 0)
        let inMonth = paydaysBetween(anchor: firstPayday, payFrequency: payFrequency,
                                     from: CalendarDay.make(monthStart.year, monthStart.month, 1), until: monthEnd)
        for item in byPaycheck where !inMonth.isEmpty {
            let n = item.paycheck!
            let payday = n == -1 ? inMonth[inMonth.count - 1] : inMonth[min(n, inMonth.count) - 1]
            if let index = paychecks.firstIndex(where: { $0.payday == payday }) {
                paychecks[index].bills.append(BillCoverage(item: item, dueDate: payday, paycheck: payday))
                paychecks[index].billsTotal += item.amount
            }
        }
    }
    for index in paychecks.indices {
        paychecks[index].bills.sort { ($0.dueDate, $0.item.name) < ($1.dueDate, $1.item.name) }
    }
    return (paychecks, uncovered)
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
