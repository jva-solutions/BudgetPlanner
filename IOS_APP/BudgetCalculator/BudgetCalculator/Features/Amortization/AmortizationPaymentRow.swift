//
//  AmortizationPaymentRow.swift
//  BudgetCalculator
//
//  One monthly payment. Replaces the inner <table> in the web template.
//

import SwiftUI

/// In Angular a child component needs a `@Component` decorator, a selector, a standalone
/// flag or an NgModule declaration, and an entry in the parent's `imports` array.
///
/// In SwiftUI a component is a struct conforming to `View`. That's the entire ceremony.
/// No decorator, no registration, no import of the component itself — same module, same
/// visibility. This is one of the nicer surprises coming from Angular.
struct AmortizationPaymentRow: View {

    /// `let` properties are the inputs. Angular needs `input()` or `@Input()` to mark
    /// them; here every stored property is automatically part of the memberwise
    /// initializer, so the call site reads `AmortizationPaymentRow(payment: p)`.
    let payment: AmortizationResult

    /// `some View` is an opaque return type: "this returns one specific View type, and the
    /// compiler knows which one, but you don't have to write it out." Without it you'd be
    /// spelling out nested generics like
    /// `VStack<TupleView<(HStack<...>, VStack<...>)>>` by hand.
    var body: some View {

        // `VStack` = vertical stack ≈ a flex column. `alignment:` and `spacing:` are the
        // direct equivalents of `align-items` and `gap`.
        VStack(alignment: .leading, spacing: 6) {

            HStack {
                Text(payment.paymentDate.asMonthName)
                    .font(.subheadline.weight(.semibold))

                // `Spacer()` expands to fill available space, pushing its neighbours
                // apart. It's how you get `justify-content: space-between` without a
                // modifier — and it's a real view, not a style.
                Spacer()

                Text("Payment \(payment.paymentNumber)")
                    .font(.caption)
                    // Semantic colors, not hex values. These adapt to light and dark mode
                    // automatically — the thing layout.service.ts does by hand with a
                    // `dark-mode` class on <html>.
                    .foregroundStyle(.secondary)
            }

            // `Grid` aligns columns across rows, which keeps the numbers lined up the way
            // the web table did. The alternative — an HStack per line — would let each row
            // size its own label independently and look ragged.
            Grid(alignment: .leading, horizontalSpacing: 12, verticalSpacing: 3) {
                valueRow("Principal", payment.principalPayment)
                valueRow("Interest", payment.interestPayment)
                valueRow("Total", payment.total, emphasized: true)
                valueRow("Remaining", payment.loanPrincipalAmount)
            }
            .font(.caption)
        }
        .padding(.vertical, 4)
    }

    /// A method returning a view, rather than a separate struct.
    ///
    /// `@ViewBuilder` is what lets the body contain multiple views and `if` statements
    /// without explicit `return`s — the same attribute that makes `body` itself work. Use
    /// a method like this for small repeated fragments, and a separate struct when the
    /// fragment has its own state.
    @ViewBuilder
    private func valueRow(_ label: String, _ amount: Double, emphasized: Bool = false) -> some View {
        GridRow {
            Text(label)
                .foregroundStyle(.secondary)
            Text(amount.asCurrency)
                // `.monospacedDigit()` fixes every digit to the same width so columns of
                // numbers don't shimmy as values change. Worth applying to any figure that
                // updates in place.
                .monospacedDigit()
                .fontWeight(emphasized ? .semibold : .regular)
                // `.gridColumnAlignment` right-aligns this column only — decimal points
                // line up down the grid.
                .gridColumnAlignment(.trailing)
        }
    }
}

// `#Preview` renders this view in Xcode's canvas without launching the app — roughly
// Storybook, except built into the language and hot-reloaded as you type.
//
// It runs on sample data, so no API and no simulator boot is needed. Open this file in
// Xcode and hit the canvas to see it.
#Preview {
    List {
        AmortizationPaymentRow(
            payment: AmortizationResult(
                interestPayment: 1250,
                principalPayment: 360.65,
                total: 1610.65,
                loanPrincipalAmount: 299_639.35,
                paymentNumber: 1,
                paymentDate: Date()
            )
        )
    }
}

// The memberwise initializer used in that preview only exists because every property is a
// `let` with no default. Swift synthesizes it for structs automatically — but note that
// `Decodable` conformance doesn't remove it, which is what makes these types easy to
// build by hand in previews and tests.
