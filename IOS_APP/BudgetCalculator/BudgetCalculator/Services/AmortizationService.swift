//
//  AmortizationService.swift
//  BudgetCalculator
//
//  Swift equivalent of client/src/app/_core/_services/amortization.service.ts.
//

import Foundation

/// Why this layer exists is the same reason it exists in Angular: the view shouldn't know
/// about URLs, query strings or status codes. It asks for amortization data and gets model
/// objects back.
///
/// All the loan math lives on the server, in
/// api/BudgetPlanner.API/Services/AmortizationService.cs — this is a faithful port of the
/// web app, and the web app calls the API for every number it displays. So there's no
/// payment formula to reimplement here, which is the point: this screen is a lesson in
/// async/await and Codable rather than arithmetic.
struct AmortizationService {

    private let client: APIClient

    /// Default parameter value — the caller can write `AmortizationService()` and get the
    /// shared client, or pass a different one. Angular's `inject()` with a provider
    /// override, minus the framework.
    init(client: APIClient = .shared) {
        self.client = client
    }

    /// `GET /api/amortization/get-amortization-table`
    ///
    /// Note this GET is not idempotent: when `saveAmortization` is true the server writes a
    /// history row as a side effect. That's the existing API's design and the web app relies
    /// on it, so the port keeps the behaviour — and refreshes history afterwards, exactly
    /// like `calculate()` does in the Angular component.
    func getAmortizationTable(_ params: AmortizationParams) async throws -> [AmortizationGroupedResults] {

        // ASP.NET's model binding is case-insensitive, so camelCase keys bind to the
        // PascalCase C# properties on AmortizationTableParams — same keys the Angular
        // service sends.
        //
        // The dictionary is `[String: String?]` and the client drops nil entries, which
        // is how `description` disappears from the URL when there's nothing to save.
        try await client.get(
            "/api/amortization/get-amortization-table",
            query: [
                "principalLoan": String(params.principalLoan),
                "interestRate": String(params.interestRate),
                "loanTerms": String(params.loanTerms),
                "startingDate": Self.requestDateFormatter.string(from: params.startingDate),
                "saveAmortization": String(params.saveAmortization),
                "description": params.saveAmortization ? params.description : nil
            ]
        )
    }

    /// `GET /api/amortization/history`
    func getHistory() async throws -> [AmortizationCalculationSummary] {
        // No explicit return type annotation needed here — the compiler infers `T` in
        // `client.get` from this function's declared return type.
        try await client.get("/api/amortization/history")
    }

    /// Dates go OUT in the shape ASP.NET expects: no timezone designator.
    ///
    /// Angular sends `date.toISOString()`, which converts to UTC and appends a `Z`. That's
    /// a real bug in the web app: a user in UTC+5 who picks January 1st sends
    /// `2025-12-31T19:00:00Z`, and the server's `AddMonths` loop starts the whole schedule
    /// a month early.
    ///
    /// Formatting in the CURRENT timezone avoids it. The string then says exactly what the
    /// user saw in the picker — no conversion, no drift. `.current` is the one place in
    /// this app where a fixed UTC timezone would be wrong: the goal here is to preserve the
    /// wall-clock value, not the instant.
    private static let requestDateFormatter: DateFormatter = {
        let formatter = DateFormatter()
        formatter.dateFormat = "yyyy-MM-dd'T'HH:mm:ss"
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.timeZone = .current
        return formatter
    }()
}
