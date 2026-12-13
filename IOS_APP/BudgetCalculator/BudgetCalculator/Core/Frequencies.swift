//
//  Frequencies.swift
//  BudgetCalculator
//
//  Port of client/src/app/_core/_calc/frequencies.ts. Keep the two in step.
//

import Foundation

/// How often money moves. `String` raw values are the same strings the web app stores,
/// so a backup made on the web decodes here unchanged.
nonisolated enum Frequency: String, Codable, CaseIterable, Identifiable, Sendable {
    case weekly = "Weekly"
    case biWeekly = "BiWeekly"
    case semiMonthly = "SemiMonthly"
    case monthly = "Monthly"
    case quarterly = "Quarterly"
    case semiAnnually = "SemiAnnually"
    case annually = "Annually"

    var id: String { rawValue }

    var periodsPerYear: Double {
        switch self {
        case .weekly: 52
        case .biWeekly: 26
        case .semiMonthly: 24
        case .monthly: 12
        case .quarterly: 4
        case .semiAnnually: 2
        case .annually: 1
        }
    }

    var label: String {
        switch self {
        case .weekly: "Weekly"
        case .biWeekly: "Every two weeks"
        case .semiMonthly: "Twice a month"
        case .monthly: "Monthly"
        case .quarterly: "Every 3 months"
        case .semiAnnually: "Twice a year"
        case .annually: "Yearly"
        }
    }

    /// The frequencies a paycheck can have (bills can also be quarterly or twice a year).
    static let payFrequencies: [Frequency] = [.weekly, .biWeekly, .semiMonthly, .monthly, .annually]
}

/// Rounds to cents exactly like the web's `Math.round((value + Number.EPSILON) * 100) / 100`:
/// the same tiny nudge up, then halves round toward +infinity, as `Math.round` does.
nonisolated func round2(_ value: Double) -> Double {
    let x = (value + Double.ulpOfOne) * 100
    let down = x.rounded(.down)
    return (x - down >= 0.5 ? down + 1 : down) / 100
}

// MARK: - Calendar dates
//
// Budgets and loans deal in calendar days ("rent is due on the 1st"), not instants, so they
// are stored as "yyyy-MM-dd" strings like the web app and handled in the device's calendar.

nonisolated enum CalendarDay {
    static var calendar: Calendar {
        var calendar = Calendar(identifier: .gregorian)
        calendar.timeZone = .current
        return calendar
    }

    static func date(_ iso: String) -> Date? {
        let parts = iso.split(separator: "-").compactMap { Int($0) }
        guard parts.count == 3 else { return nil }
        return calendar.date(from: DateComponents(year: parts[0], month: parts[1], day: parts[2]))
    }

    static func iso(_ date: Date) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    static func isValid(_ iso: String) -> Bool {
        iso.range(of: #"^\d{4}-\d{2}-\d{2}$"#, options: .regularExpression) != nil && date(iso) != nil
    }

    static func make(_ year: Int, _ month: Int, _ day: Int) -> Date {
        // Month and day may overflow (month 13, day 0); the calendar normalises them,
        // like JavaScript's `new Date(y, m, d)`.
        calendar.date(from: DateComponents(year: year, month: month, day: day))!
    }

    static func lastDay(year: Int, month: Int) -> Int {
        calendar.component(.day, from: make(year, month + 1, 0))
    }

    static func parts(_ date: Date) -> (year: Int, month: Int, day: Int) {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return (c.year!, c.month!, c.day!)
    }

    static func addDays(_ date: Date, _ days: Int) -> Date {
        let p = parts(date)
        return make(p.year, p.month, p.day + days)
    }
}
