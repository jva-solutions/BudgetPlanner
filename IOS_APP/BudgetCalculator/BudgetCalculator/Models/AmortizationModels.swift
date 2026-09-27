//
//  AmortizationModels.swift
//  BudgetCalculator
//
//  Swift equivalents of client/src/app/_core/_models/.
//

import Foundation

// MARK: - Request
//
// Angular:  export interface AmortizationCalculatorParams { principalLoan: number; ... }
// Swift:    a struct.
//
// The first big departure from TypeScript: this is a VALUE type, not a reference type.
// Assigning it copies it. `var a = b` then mutating `a` leaves `b` untouched — nothing
// like a JS object, where both names point at the same thing. SwiftUI leans on this
// heavily: it can compare old and new values to decide what to redraw.
//
// A TS `interface` vanishes at runtime. A Swift `struct` is a real type that exists at
// runtime and can carry behaviour (see `isValid` below).
struct AmortizationParams {

    // `var` = mutable, `let` = constant. Swift infers the type from the value, so
    // `var principalLoan = 0.0` would also work — but the explicit `: Double` reads
    // better on a model and is what the API expects (C# `double`).
    var principalLoan: Double = 0
    var interestRate: Double = 0

    /// Number of MONTHLY payments — not years.
    ///
    /// The web UI just says "Loan Terms", which is ambiguous. The server walks
    /// `paymentDate.AddMonths(1)` once per payment and stops at `paymentNumber == LoanTerms`,
    /// so a 30-year loan is 360 here, not 30.
    var loanTerms: Int = 0

    // `Date()` with no arguments means "right now" — same as `new Date()`.
    var startingDate: Date = Date()

    var saveAmortization: Bool = false
    var description: String = ""

    /// Angular does this with `form(..., path => { min(path.principalLoan, 0) ... })`.
    /// Swift has no built-in form validation, so it's just a computed property.
    ///
    /// A computed property has no storage — the body runs fresh on every access. That
    /// makes it the closest thing to Angular's `computed()`, with one difference worth
    /// remembering: `computed()` caches until a dependency changes, this does not.
    /// For cheap work like this, that's irrelevant.
    ///
    /// Why stricter than the web form: the server's payment formula divides by zero when
    /// `loanTerms` or `interestRate` is 0, producing NaN, and its `while (principal > 0)`
    /// loop then never terminates — it hangs the API. The web form's own defaults can
    /// trigger it. Blocking submit here is the cheap fix.
    var isValid: Bool {
        principalLoan > 0 && interestRate > 0 && loanTerms >= 1
    }
}

// MARK: - Responses

/// One row of the per-year rollup. Mirrors `AmortizationGroupedResultsDto`.
///
/// `Decodable`, not `Codable`. `Codable` is just an alias for `Decodable & Encodable`,
/// and we only ever read these from the server — asking for `Encodable` would make the
/// compiler generate encoding machinery that is never called.
///
/// `Identifiable` is what `ForEach` uses to track rows across redraws. It's Angular's
/// `@for (... ; track x)`, except the compiler enforces it instead of a template warning.
struct AmortizationGroupedResults: Decodable, Identifiable {

    let year: Int
    let totalPaidInterest: Double
    let totalPaidPrincipal: Double
    let loanAmountAtEndOfYear: Double
    let payments: [AmortizationResult]

    // `Identifiable` requires an `id`. A computed property satisfies it — the year is
    // already unique within a result set, so there's no need to store anything extra.
    var id: Int { year }

    // CodingKeys maps JSON keys to Swift property names.
    //
    // Normally you can omit this entirely: the compiler matches JSON keys to property
    // names automatically, and the API already emits camelCase. It's here for exactly
    // one key — the server's property is literally named `amortizationResultsDto`, so
    // that's the wire format. Rather than carry that name through the whole app, rename
    // it once, here.
    //
    // Note that listing ONE case means listing them ALL. CodingKeys replaces the
    // synthesized version wholesale; any property left out stops being decoded.
    enum CodingKeys: String, CodingKey {
        case year
        case totalPaidInterest
        case totalPaidPrincipal
        case loanAmountAtEndOfYear
        case payments = "amortizationResultsDto"
    }
}

/// A single monthly payment. Mirrors `AmortizationResultsDto`.
struct AmortizationResult: Decodable, Identifiable {

    let interestPayment: Double
    let principalPayment: Double

    /// The server exposes this as a C# computed property (`=> InterestPayment + PrincipalPayment`).
    /// It's read-only there, but it IS serialized, so it arrives as a normal JSON number
    /// and decodes like any other field. It would only matter if we tried to encode this
    /// struct back — which is why these are `Decodable` only.
    let total: Double

    /// Remaining balance AFTER this payment.
    let loanPrincipalAmount: Double

    let paymentNumber: Int
    let paymentDate: Date

    var id: Int { paymentNumber }
}

/// A saved calculation. Mirrors `AmortizationCalculationSummaryDto`.
struct AmortizationCalculationSummary: Decodable, Identifiable {

    let id: Int
    let principalLoan: Double
    let interestRate: Double
    let loanTerms: Int
    let startingDate: Date
    let createdAtUtc: Date
    let paymentCount: Int

    // C# `string?` -> Swift `String?`.
    //
    // The `?` makes this an Optional: a value that is either `.some(String)` or `.none`.
    // Unlike TS, where `string | null` is advisory and you can happily forget to check,
    // Swift will not let you use this as a String until you unwrap it. That's the whole
    // point — it turns "forgot to handle null" from a runtime crash into a compile error.
    let description: String?

    /// Angular renders `saved.description` raw, which shows blank for unnamed rows.
    /// This gives them a label instead.
    ///
    /// `??` is the nil-coalescing operator — TS's `??`, same meaning: use the left side
    /// unless it's nil. The chain here is: unwrap, trim, reject if empty, else fall back.
    var displayName: String {
        guard let description, !description.trimmingCharacters(in: .whitespaces).isEmpty else {
            return "Untitled"
        }
        return description
    }
}
