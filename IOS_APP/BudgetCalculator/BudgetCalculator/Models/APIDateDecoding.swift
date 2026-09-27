//
//  APIDateDecoding.swift
//  BudgetCalculator
//
//  Teaching the decoder how to read ASP.NET's dates.
//

import Foundation

// Why this file exists at all.
//
// Angular never had to care: `JSON.parse` leaves dates as strings, and Angular's `| date`
// pipe hands them to `new Date(...)`, which accepts almost anything. The TS interfaces
// claim `startingDate: Date` but at runtime it's still a string — a lie the compiler
// can't catch.
//
// Swift decodes into a real `Date`, so it needs an exact format. And ASP.NET's
// System.Text.Json emits DateTime WITHOUT a timezone designator, with a variable number
// of fractional-second digits. Both of these are real responses from this API:
//
//     "2026-01-01T00:00:00"
//     "2026-09-15T01:08:29.379065"       <- six fractional digits
//
// Neither is valid ISO 8601, which requires a timezone. So:
//
//   .iso8601                        fails on both (no timezone)
//   .iso8601withFractionalSeconds   fails on both (needs a timezone, caps at 3 digits)
//
// Without a custom strategy here, EVERY request in the app fails to decode.

extension JSONDecoder.DateDecodingStrategy {

    /// Parses the two shapes this API actually emits.
    ///
    /// `static let` on an extension is how Swift adds a named option to an existing type.
    /// At the call site it reads as `decoder.dateDecodingStrategy = .budgetPlannerAPI` —
    /// the leading dot works because Swift already knows the expected type.
    static let budgetPlannerAPI = custom { decoder in

        // Reach into the raw JSON value and pull it out as a String.
        let container = try decoder.singleValueContainer()
        let raw = try container.decode(String.self)

        // `for` over an array, trying each format until one parses. Order matters only
        // for speed — the fractional form is the common case for `createdAtUtc`.
        for formatter in Self.apiFormatters {
            if let date = formatter.date(from: raw) {
                return date
            }
        }

        // `throw` an error rather than returning a fallback date. A wrong-but-plausible
        // date would be far harder to debug than a loud failure, and this error message
        // includes the string that failed and the exact key path to it.
        throw DecodingError.dataCorruptedError(
            in: container,
            debugDescription: "Unrecognized date format: \(raw)"
        )
    }

    /// Built once and reused. `DateFormatter` is genuinely expensive to create —
    /// constructing one per payment row would be noticeable on a 360-payment response.
    private static let apiFormatters: [DateFormatter] = [
        makeFormatter("yyyy-MM-dd'T'HH:mm:ss.SSSSSS"),
        makeFormatter("yyyy-MM-dd'T'HH:mm:ss")
    ]

    private static func makeFormatter(_ format: String) -> DateFormatter {
        let formatter = DateFormatter()
        formatter.dateFormat = format

        // Both of these are non-negotiable for fixed-format parsing.
        //
        // `en_US_POSIX` pins the calendar and numerals. Without it, the formatter follows
        // the DEVICE locale — so the same build parses fine for you and throws for a user
        // on a Buddhist or Japanese calendar, or one with 12-hour time forced on. This is
        // the single most common date bug in iOS codebases.
        formatter.locale = Locale(identifier: "en_US_POSIX")

        // The server sends no timezone, so we have to pick one. UTC is the right choice
        // because these are wall-clock values, not instants: a payment dated 2026-01-01
        // must render as "January" everywhere. Parsing as local time would shift it back
        // to December 31st for anyone west of UTC — including here.
        //
        // The display side has to agree; see `Formatting.swift`.
        formatter.timeZone = TimeZone(identifier: "UTC")

        return formatter
    }
}

extension JSONDecoder {

    /// The decoder the whole app shares. Configured once, in one place.
    static let budgetPlanner: JSONDecoder = {
        // This is an "immediately-invoked closure" — the braces are a function that runs
        // right away, and `()` calls it. It's the idiomatic way to build and configure a
        // value in one expression. The IIFE pattern from JS, essentially.
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .budgetPlannerAPI
        return decoder
    }()
}
