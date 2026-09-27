//
//  AmortizationView.swift
//  BudgetCalculator
//
//  Swift equivalent of amortization-calculator.component.html.
//

import SwiftUI

/// The web version is a 12-column grid: a form card and a history card on the left, a wide
/// results table on the right. None of that survives a phone screen, so the layout becomes
/// a single scrolling `Form` with sections — the native iOS idiom, and the same information
/// in the same order.
struct AmortizationView: View {

    /// `@State` owns the view model and keeps it alive across redraws.
    ///
    /// This is the piece that trips people up coming from Angular: a SwiftUI `View` is a
    /// struct that gets destroyed and recreated every time anything changes — potentially
    /// dozens of times a second. It is a description of the UI, not the UI itself. So
    /// anything that must persist can't be a plain property.
    ///
    /// `@State` solves that by storing the value outside the struct, in storage SwiftUI
    /// manages. With `@Observable`, `@State` is also the right wrapper for a reference type
    /// — the older `@StateObject` belongs to `ObservableObject`, which this project doesn't use.
    @State private var viewModel = AmortizationViewModel()

    /// Tracks which field has the keyboard, so it can be dismissed. `@FocusState` is a
    /// specialised `@State` the framework writes to when focus moves.
    @FocusState private var focusedField: Field?

    /// A nested enum for the field identifiers. `Hashable` is what `@FocusState` requires.
    private enum Field: Hashable {
        case principal, rate, terms, description
    }

    var body: some View {

        // `NavigationStack` provides the title bar. It's also what would host push
        // navigation if this screen ever drilled down — Angular's router-outlet, roughly,
        // except it's a view rather than a configuration.
        NavigationStack {

            // `Form` gives the grouped-settings look: inset cards, grouped background,
            // standard row insets. It is the closest native equivalent to the stack of
            // <mat-card>s in the web layout, and it costs nothing to get right.
            Form {
                inputSection
                resultsSection
                historySection
            }
            .navigationTitle("Amortization")
            .toolbar {
                // A "Done" button above the keyboard. The decimal pad has no return key,
                // so without this there is no way to dismiss it — a real dead end on iOS,
                // and one the web version never has to think about.
                ToolbarItemGroup(placement: .keyboard) {
                    Spacer()
                    Button("Done") { focusedField = nil }
                }
            }
            // `.task` runs when the view appears and is cancelled automatically if it
            // disappears first. This is `ngOnInit()` — with the cancellation handled for you.
            .task {
                await viewModel.refreshHistory()
            }
            // `.alert` bound to an optional: SwiftUI shows it when the value is non-nil and
            // clears it on dismiss. Declarative, rather than calling `dialog.open(...)`.
            .alert(
                "Something went wrong",
                isPresented: Binding(
                    get: { viewModel.errorMessage != nil },
                    set: { if !$0 { viewModel.errorMessage = nil } }
                )
            ) {
                Button("OK", role: .cancel) { }
            } message: {
                // `if let` unwraps the optional and binds it for the block's duration.
                if let message = viewModel.errorMessage {
                    Text(message)
                }
            }
        }
    }

    // MARK: - Input
    //
    // Breaking `body` into computed properties like this is the standard way to keep views
    // readable. It costs nothing at runtime — they're inlined into the same view tree.

    private var inputSection: some View {
        Section("Loan") {

            // The corrected version of the TextField that started this file.
            //
            // Three things were wrong in the original:
            //   1. `text:` takes a Binding<String>. Pairing it with `format:` needs
            //      `value:` instead — that's the initializer that converts between the
            //      typed value and its text representation.
            //   2. `.numberPad` has no decimal point, so cents were unenterable.
            //      `.decimalPad` does.
            //   3. A literal Text("$") alongside `.currency(code:)` gives you "$ $300,000".
            //      The format already supplies the symbol.
            LabeledContent("Loan Amount") {
                TextField(
                    "0",
                    value: $viewModel.params.principalLoan,
                    format: .currency(code: "USD")
                )
                .keyboardType(.decimalPad)
                .multilineTextAlignment(.trailing)
                .focused($focusedField, equals: .principal)
            }

            LabeledContent("Interest Rate") {
                HStack(spacing: 2) {
                    TextField(
                        "0",
                        value: $viewModel.params.interestRate,
                        // Matches the web input's step="0.001".
                        format: .number.precision(.fractionLength(0...3))
                    )
                    .keyboardType(.decimalPad)
                    .multilineTextAlignment(.trailing)
                    .focused($focusedField, equals: .rate)

                    Text("%")
                        .foregroundStyle(.secondary)
                }
            }

            // The web label is just "Loan Terms", which is ambiguous. The server treats
            // this as a count of monthly payments — a 30-year loan is 360 — so the label
            // says so.
            LabeledContent("Loan Term") {
                HStack(spacing: 4) {
                    TextField("0", value: $viewModel.params.loanTerms, format: .number)
                        .keyboardType(.numberPad)   // whole months, so numberPad is right here
                        .multilineTextAlignment(.trailing)
                        .focused($focusedField, equals: .terms)

                    Text("months")
                        .foregroundStyle(.secondary)
                }
            }

            DatePicker(
                "Starting Date",
                selection: $viewModel.params.startingDate,
                displayedComponents: .date
            )

            // Angular: <mat-slide-toggle [formField]="...saveAmortization">
            Toggle("Save this amortization", isOn: $viewModel.params.saveAmortization)

            // Angular: @if (amortizationCalculatorParams().saveAmortization) { ... }
            //
            // Plain Swift `if` inside a @ViewBuilder. No directive, no structural
            // directive syntax — the builder turns branches into conditional content and
            // SwiftUI animates the insertion.
            if viewModel.params.saveAmortization {
                TextField("Description", text: $viewModel.params.description)
                    .focused($focusedField, equals: .description)
            }

            calculateButton
        }
    }

    private var calculateButton: some View {
        // `Button`'s action closure is synchronous, but `calculate()` is async. `Task { }`
        // is the bridge: it starts a new unit of async work and returns immediately, so the
        // tap handler doesn't block. You'll write this constantly.
        Button {
            focusedField = nil
            Task { await viewModel.calculate() }
        } label: {
            HStack {
                Spacer()
                if viewModel.isLoading {
                    ProgressView()
                } else {
                    Text("Calculate Loan")
                }
                Spacer()
            }
        }
        .buttonStyle(.borderedProminent)
        .disabled(!viewModel.canCalculate)
        // `.listRowInsets` overrides the Form's default row padding so the button spans
        // the full card width.
        .listRowInsets(EdgeInsets(top: 8, leading: 16, bottom: 8, trailing: 16))
    }

    // MARK: - Results

    @ViewBuilder
    private var resultsSection: some View {
        Section {
            if viewModel.results.isEmpty {
                // `ContentUnavailableView` is the native empty state — correct spacing,
                // typography and dark-mode colors for free. The web equivalent is a bare
                // <p class="p-4 text-on-surface-variant">.
                ContentUnavailableView(
                    "No results yet",
                    systemImage: "chart.line.uptrend.xyaxis",
                    description: Text("Calculate a loan to see the amortization schedule.")
                )
            } else {
                ForEach(viewModel.results) { group in
                    AmortizationYearRow(
                        group: group,
                        // Building a Binding by hand.
                        //
                        // `$viewModel.expandedYears` would be a Binding to the whole Set —
                        // not what the row needs. This constructs a Binding<Bool> for one
                        // specific year, reading from and writing to the Set. It's exactly
                        // what `$` generates automatically in simpler cases, written out so
                        // you can see there's no magic in it.
                        isExpanded: Binding(
                            get: { viewModel.isExpanded(group.year) },
                            set: { _ in viewModel.toggleYear(group.year) }
                        )
                    )
                }
            }
        } header: {
            Text("Schedule")
        } footer: {
            if let hint = viewModel.validationHint {
                Text(hint)
            }
        }
    }

    // MARK: - History

    @ViewBuilder
    private var historySection: some View {
        Section("Saved") {
            if viewModel.history.isEmpty {
                Text("No saved amortizations yet.")
                    .foregroundStyle(.secondary)
            } else {
                ForEach(viewModel.history) { saved in
                    Button {
                        Task { await viewModel.useSaved(saved) }
                    } label: {
                        HStack {
                            VStack(alignment: .leading, spacing: 2) {
                                Text(saved.displayName)
                                Text("\(saved.principalLoan.asCurrencyRounded) · \(saved.interestRate.asPercent) · \(saved.loanTerms) mo")
                                    .font(.caption)
                                    .foregroundStyle(.secondary)
                                Text(saved.createdAtUtc.asShortDateTime)
                                    .font(.caption2)
                                    .foregroundStyle(.tertiary)
                            }
                            Spacer()
                            // SF Symbols: thousands of system icons, no asset files and no
                            // font to install. This is the `<mat-icon>play_arrow</mat-icon>`
                            // from the web template.
                            Image(systemName: "play.circle.fill")
                                .foregroundStyle(.tint)
                        }
                    }
                    // Without this the whole row would render in the accent color, because
                    // it's inside a Button.
                    .buttonStyle(.plain)
                }
            }
        }
    }
}

#Preview {
    AmortizationView()
}
