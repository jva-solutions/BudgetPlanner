//
//  Formatting.swift
//  BudgetCalculator
//
//  Swift equivalents of Angular's | currency and | date pipes.
//

import Foundation

// Angular formats in the template:  {{ amount | currency }}   {{ date | date:'MMMM' }}
//
// Swift formats at the call site with `.formatted(...)`, which is available on the value
// itself. There is no pipe operator and no template language — it's just a method call,
// type-checked like anything else. A typo in `| curency` fails silently in Angular; here
// it doesn't compile.
//
// The extensions below name the few formats this screen uses, so the views read cleanly
// and the rules live in one place.

extension Double {

    /// `| currency` — "$1,234.57"
    ///
    /// `extension` adds methods to an existing type, including types you don't own like
    /// `Double`. It's Swift's answer to a utility function, and it keeps the call site
    /// reading left to right: `amount.asCurrency` rather than `formatCurrency(amount)`.
    var asCurrency: String {
        formatted(.currency(code: "USD"))
    }

    /// Currency without cents — useful for large balances where cents are noise.
    var asCurrencyRounded: String {
        formatted(.currency(code: "USD").precision(.fractionLength(0)))
    }

    /// "5.125%" — trailing zeros trimmed, matching the web's `step="0.001"` input.
    var asPercent: String {
        formatted(.number.precision(.fractionLength(0...3))) + "%"
    }
}

extension Date {

    /// `| date:'MMMM'` — "January"
    ///
    /// Formatted in UTC to match how `APIDateDecoding` parsed it. The server sends no
    /// timezone, so these are wall-clock values: a payment dated 2026-01-01 has to render
    /// as January everywhere. Letting this default to the device timezone would show
    /// "December" for anyone west of UTC — the exact bug the decoder was set up to avoid,
    /// reintroduced on the way out.
    var asMonthName: String {
        Self.monthFormatter.string(from: self)
    }

    /// `| date:'short'` — "9/15/26, 1:08 AM"
    ///
    /// This one intentionally uses the device's timezone and locale. `createdAtUtc` is a
    /// genuine instant ("when did I save this?"), not a wall-clock date, so showing it in
    /// the reader's local time is correct.
    var asShortDateTime: String {
        formatted(date: .numeric, time: .shortened)
    }

    private static let monthFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.dateFormat = "MMMM"
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = TimeZone(identifier: "UTC")
        return formatter
    }()
}
