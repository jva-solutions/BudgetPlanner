//
//  Formatting.swift
//  BudgetCalculator
//
//  Swift equivalents of Angular's | currency, | number and | date pipes.
//

import Foundation

extension Double {
    /// `| currency` — "$1,234.57"
    var asCurrency: String { formatted(.currency(code: "USD")) }

    /// Currency without cents — for large balances where cents are noise.
    var asCurrencyRounded: String { formatted(.currency(code: "USD").precision(.fractionLength(0))) }

    /// "5.75%" — up to two decimals, trailing zeros trimmed.
    var asPercent: String { formatted(.number.precision(.fractionLength(0...2))) + "%" }
}

extension String {
    /// "2027-01-08" → "Jan 8, 2027". Calendar dates are shown in the device's calendar, never
    /// shifted by time zone, because "rent is due on the 1st" is not an instant in time.
    var asCalendarDay: String {
        CalendarDay.date(self)?.formatted(date: .abbreviated, time: .omitted) ?? self
    }
}
