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
    /// ISO date of the next payday, used to plan which paycheck covers each bill.
    var nextPayday: String?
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
    return GoalPlan(goal: goal, remaining: remaining, paychecksLeft: left, perPaycheck: perPaycheck,
                    monthly: perPaycheck * payFrequency.periodsPerYear / 12,
                    overdue: target < today && remaining > 0)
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

/// Paydays from `firstPayday` until `until` (inclusive). Weekly and every-two-weeks count days;
/// twice-a-month pays on the 15th and the last day; monthly keeps the day of the month (or the
/// month's last day when shorter); yearly keeps the date.
nonisolated func paydays(from firstPayday: Date, payFrequency: Frequency, until: Date) -> [Date] {
    var result: [Date] = []
    if payFrequency == .weekly || payFrequency == .biWeekly {
        let step = payFrequency == .weekly ? 7 : 14
        var d = firstPayday
        while d <= until {
            result.append(d)
            d = CalendarDay.addDays(d, step)
        }
        return result
    }

    let first = CalendarDay.parts(firstPayday)
    func push(_ d: Date) { if d >= firstPayday && d <= until { result.append(d) } }
    var y = first.year, m = first.month
    while CalendarDay.make(y, m, 1) <= until {
        let last = CalendarDay.lastDay(year: y, month: m)
        switch payFrequency {
        case .semiMonthly:
            push(CalendarDay.make(y, m, 15))
            push(CalendarDay.make(y, m, last))
        case .monthly:
            push(CalendarDay.make(y, m, min(first.day, last)))
        default:
            if m == first.month { push(CalendarDay.make(y, m, min(first.day, last))) }
        }
        m += 1
        if m > 12 { m = 1; y += 1 }
    }
    return result
}

nonisolated struct BillCoverage: Identifiable, Sendable {
    var item: BudgetItem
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
/// on or before the due date. Looks `months` months ahead from the first payday.
nonisolated func planPaychecks(items: [BudgetItem], firstPayday: Date, payFrequency: Frequency, months: Int = 2)
    -> (paychecks: [PaycheckPlan], uncovered: [BillCoverage]) {
    let first = CalendarDay.parts(firstPayday)
    let until = CalendarDay.make(first.year, first.month + months, first.day - 1)
    var paychecks = paydays(from: firstPayday, payFrequency: payFrequency, until: until)
        .map { PaycheckPlan(payday: $0, bills: [], billsTotal: 0) }
    var uncovered: [BillCoverage] = []

    let bills = items.filter { $0.included && $0.frequency == .monthly && ($0.dueDay ?? 0) > 0 }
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
    }
    for index in paychecks.indices {
        paychecks[index].bills.sort { $0.dueDate < $1.dueDate }
    }
    return (paychecks, uncovered)
}

/// Months in the next `months` months that have an extra paycheck (3 every-two-weeks or 5 weekly).
nonisolated func extraPaycheckMonths(firstPayday: Date, payFrequency: Frequency, months: Int = 12) -> [(month: Date, paychecks: Int)] {
    guard payFrequency == .weekly || payFrequency == .biWeekly else { return [] }
    let normal = payFrequency == .weekly ? 4 : 2
    let first = CalendarDay.parts(firstPayday)
    let until = CalendarDay.make(first.year, first.month + months, 0)
    var counts: [(month: Date, paychecks: Int)] = []
    for d in paydays(from: firstPayday, payFrequency: payFrequency, until: until) {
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
