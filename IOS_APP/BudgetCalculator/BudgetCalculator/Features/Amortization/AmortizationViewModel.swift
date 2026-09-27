//
//  AmortizationViewModel.swift
//  BudgetCalculator
//
//  Swift equivalent of the AmortizationCalculatorComponent class
//  (client/src/app/amortization-calculator/amortization-calculator.component.ts).
//

import Foundation
import Observation

/// In Angular, state and behaviour live in the component class and the template is a
/// separate file. SwiftUI views are structs that get thrown away and rebuilt constantly,
/// so state that must survive a redraw lives here instead — a plain class the view holds
/// onto. Same split, different reason.
///
/// `@Observable` is the modern replacement for `ObservableObject` + `@Published`. It
/// rewrites the properties below so SwiftUI can see reads and writes, and redraws only the
/// views that actually touched the property that changed. You'll see older tutorials using
/// `ObservableObject`; this is what replaced it.
///
/// The parallel to Angular signals is close: `var results` here behaves much like
/// `results = signal([])` there, except you read and write it as an ordinary property
/// instead of calling `results()` and `results.set(...)`.
///
/// No `@MainActor` annotation is needed — this project builds with
/// `SWIFT_DEFAULT_ACTOR_ISOLATION = MainActor`, so types are main-actor-isolated by
/// default. That's why the code after each `await` can touch UI state directly, with no
/// `DispatchQueue.main.async` anywhere.
@Observable
final class AmortizationViewModel {

    // MARK: - State
    //
    // Angular: amortizationCalculatorParams = signal<AmortizationCalculatorParams>({...})
    var params = AmortizationParams()

    // Angular: amortizationTableResults = signal([])
    var results: [AmortizationGroupedResults] = []

    // Angular: savedAmortizations = signal([])
    var history: [AmortizationCalculationSummary] = []

    /// Angular tracks expansion with `expandedRowKeys: signal<Record<number, boolean>>`
    /// and then has to handle "key present but false" vs "key absent" — hence the
    /// `?? false` in `isRowExpanded`.
    ///
    /// A `Set<Int>` says the same thing with one state instead of three: the year is in
    /// the set or it isn't. `contains` is O(1), same as the object lookup.
    var expandedYears: Set<Int> = []

    /// The web app has neither of these — every request there is a bare `.subscribe` with
    /// no error branch and no spinner, so a failed call just does nothing visible. Swift's
    /// `throws` makes ignoring errors the awkward path, so the port handles them.
    var errorMessage: String?
    var isLoading = false

    private let service = AmortizationService()

    // MARK: - Derived state
    //
    // Angular: amortizationCalculatorForm(...).invalid()
    //
    // Computed properties are the `computed()` equivalent. No stored value, no setter —
    // the body runs on each access and SwiftUI picks up the dependency on `params`
    // automatically, because reading `params` inside here is still a read.
    var canCalculate: Bool {
        params.isValid && !isLoading
    }

    /// Explains *why* the button is disabled. The web app leaves the user guessing.
    var validationHint: String? {
        // `switch` on a tuple, with `_` as a wildcard. Swift requires switches to be
        // exhaustive, which is why the final `default` is there.
        switch (params.principalLoan, params.interestRate, params.loanTerms) {
        case (0, _, _):
            return "Enter a loan amount."
        case (_, 0, _):
            return "Enter an interest rate above 0%."
        case (_, _, let terms) where terms < 1:
            // `where` adds a condition to a pattern — no equivalent in a JS switch.
            return "Enter a loan term of at least 1 month."
        default:
            return nil
        }
    }

    // MARK: - Actions

    /// Angular's `calculate()`:
    ///
    ///     this.amortizationService.getAmortizationTable(...).subscribe(_ => {
    ///         this.amortizationTableResults.set(_);
    ///         this.expandedRowKeys.set({});
    ///         this.refreshHistory();
    ///     })
    ///
    /// The Swift version does the same four things, but reads as straight-line code. That
    /// is the whole payoff of async/await over callbacks: no nesting, and the order on the
    /// page is the order things happen.
    func calculate() async {
        // Belt and braces. The button is already disabled, but `loanTerms: 0` or
        // `interestRate: 0` sends the server into an infinite loop it can't recover from
        // (see AmortizationParams.isValid), so this is worth checking twice.
        guard params.isValid else { return }

        isLoading = true
        errorMessage = nil
        // `defer` runs when the scope exits, no matter which path it takes — including a
        // thrown error or an early return. It's the reliable way to pair setup and
        // teardown, and it keeps the two lines next to each other instead of repeated at
        // every exit.
        defer { isLoading = false }

        do {
            results = try await service.getAmortizationTable(params)
            expandedYears = []
            await refreshHistory()
        } catch {
            errorMessage = error.localizedDescription
            results = []
        }
    }

    /// Angular calls this from `ngOnInit()`. In SwiftUI the view calls it from `.task { }`.
    func refreshHistory() async {
        do {
            history = try await service.getHistory()
        } catch {
            // A failed history load shouldn't blow away a result the user is reading, so
            // this only reports when there's nothing else on screen.
            if results.isEmpty {
                errorMessage = error.localizedDescription
            }
        }
    }

    /// Angular's `useSavedAmortization(saved)` — restore a saved calculation and re-run it.
    ///
    /// Note `saveAmortization` resets to false and `description` clears, matching the web
    /// app: re-running a saved row shouldn't silently create a duplicate row.
    func useSaved(_ saved: AmortizationCalculationSummary) async {
        params = AmortizationParams(
            principalLoan: saved.principalLoan,
            interestRate: saved.interestRate,
            loanTerms: saved.loanTerms,
            startingDate: saved.startingDate,
            saveAmortization: false,
            description: ""
        )
        await calculate()
    }

    /// Angular: `toggleRow(year)`, spreading the record to add or remove a key.
    /// A Set makes it one call.
    func toggleYear(_ year: Int) {
        if expandedYears.contains(year) {
            expandedYears.remove(year)
        } else {
            expandedYears.insert(year)
        }
    }

    func isExpanded(_ year: Int) -> Bool {
        expandedYears.contains(year)
    }
}
