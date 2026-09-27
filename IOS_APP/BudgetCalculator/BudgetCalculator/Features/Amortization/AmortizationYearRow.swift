//
//  AmortizationYearRow.swift
//  BudgetCalculator
//
//  One expandable year. Replaces the web template's multiTemplateDataRows +
//  expandedDetail row + .detail-row { height: 0 } workaround.
//

import SwiftUI

struct AmortizationYearRow: View {

    let group: AmortizationGroupedResults

    /// This is the interesting part of the file.
    ///
    /// The view needs to both READ whether the year is expanded and WRITE it back when the
    /// user taps. A plain `let isExpanded: Bool` only does the first. A `Binding` does
    /// both: it's a read/write reference to state that lives somewhere else — here, the
    /// `Set<Int>` on the view model.
    ///
    /// A Binding is what the `$` prefix produces. `$someState` is not special syntax for
    /// "pass by reference"; it's accessing a projected value that happens to be a
    /// `Binding`. Angular's closest analogue is `[(ngModel)]` two-way binding, or passing
    /// a `WritableSignal` down to a child instead of a plain value.
    @Binding var isExpanded: Bool

    var body: some View {

        // `DisclosureGroup` is the native expand/collapse row. It draws its own chevron,
        // animates the rotation, and handles accessibility — all the things the web
        // template does by hand with `chevron_right`/`expand_more` and an aria-label.
        DisclosureGroup(isExpanded: $isExpanded) {

            // First trailing closure = the content shown when expanded.
            //
            // `ForEach` ≈ Angular's `@for`. It needs stable identity to animate rows
            // correctly, which `AmortizationResult` provides via `Identifiable` — so
            // there's no `track` expression to write.
            ForEach(group.payments) { payment in
                AmortizationPaymentRow(payment: payment)
            }

        } label: {

            // Second closure = the always-visible header row.
            VStack(alignment: .leading, spacing: 6) {
                Text(String(group.year))
                    .font(.headline)
                    // Without this, a year renders as "2,026" — `Text(2026)` would use the
                    // locale's number formatting, thousands separator and all. `String(...)`
                    // sidesteps it. A small trap, and a common one.
                    .monospacedDigit()

                Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 3) {
                    summaryRow("Interest", group.totalPaidInterest)
                    summaryRow("Principal", group.totalPaidPrincipal)
                    summaryRow("Remaining", group.loanAmountAtEndOfYear)
                }
                .font(.caption)
            }
        }
    }

    @ViewBuilder
    private func summaryRow(_ label: String, _ amount: Double) -> some View {
        GridRow {
            Text(label)
                .foregroundStyle(.secondary)
            Text(amount.asCurrency)
                .monospacedDigit()
                .gridColumnAlignment(.trailing)
        }
    }
}

#Preview {
    // `@Previewable` lets a preview hold state, which is what makes an interactive
    // preview possible — tap the chevron in the canvas and it actually expands.
    @Previewable @State var expanded = true

    List {
        AmortizationYearRow(
            group: AmortizationGroupedResults(
                year: 2026,
                totalPaidInterest: 14_876.30,
                totalPaidPrincipal: 4_451.50,
                loanAmountAtEndOfYear: 295_548.50,
                payments: [
                    AmortizationResult(
                        interestPayment: 1250,
                        principalPayment: 360.65,
                        total: 1610.65,
                        loanPrincipalAmount: 299_639.35,
                        paymentNumber: 1,
                        paymentDate: Date()
                    )
                ]
            ),
            isExpanded: $expanded
        )
    }
}
