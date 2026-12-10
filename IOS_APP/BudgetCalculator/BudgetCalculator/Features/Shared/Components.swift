//
//  Components.swift
//  BudgetCalculator
//
//  Small building blocks shared by several screens.
//

import SwiftUI

/// A labelled number field. `prefix`/`suffix` play the part of matTextPrefix / matTextSuffix.
struct NumberField: View {
    let label: String
    @Binding var value: Double
    var prefix: String? = nil
    var suffix: String? = nil
    @FocusState private var focused: Bool

    var body: some View {
        LabeledContent(label) {
            HStack(spacing: 2) {
                if let prefix { Text(prefix).foregroundStyle(.secondary) }
                TextField(label, value: $value, format: .number.precision(.fractionLength(0...2)))
                    .keyboardType(.decimalPad)
                    .multilineTextAlignment(.trailing)
                    .frame(minWidth: 70)
                    .focused($focused)
                    // Fields start at 0. Selecting the value on focus means typing replaces it,
                    // instead of having to move the cursor past the 0 and delete it.
                    .onChange(of: focused) { _, isFocused in
                        guard isFocused else { return }
                        DispatchQueue.main.async {
                            UIApplication.shared.sendAction(#selector(UIResponder.selectAll(_:)), to: nil, from: nil, for: nil)
                        }
                    }
                if let suffix { Text(suffix).foregroundStyle(.secondary) }
            }
        }
    }
}

/// A deduction typed as % of pay or $ per paycheck.
struct DeductionField: View {
    let label: String
    @Binding var amount: DeductionAmount

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            NumberField(label: label, value: $amount.value,
                        prefix: amount.mode == .amount ? "$" : nil,
                        suffix: amount.mode == .percent ? "%" : nil)
            Picker("\(label) entered as", selection: $amount.mode) {
                Text("$ per check").tag(DeductionAmount.Mode.amount)
                Text("% of pay").tag(DeductionAmount.Mode.percent)
            }
            .pickerStyle(.segmented)
        }
    }
}

/// A big number with a caption, like the web's stat tiles.
struct StatTile: View {
    let label: String
    let value: String
    var note: String? = nil
    var isBad = false

    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.caption).foregroundStyle(.secondary)
            Text(value)
                .font(.title2.weight(.semibold).monospacedDigit())
                .foregroundStyle(isBad ? Color.red : Color.primary)
                .minimumScaleFactor(0.6)
                .lineLimit(1)
            if let note { Text(note).font(.caption2).foregroundStyle(.secondary) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(12)
        .background(.fill.tertiary, in: RoundedRectangle(cornerRadius: 12))
        .overlay(alignment: .leading) {
            RoundedRectangle(cornerRadius: 2).fill(isBad ? Color.red : Brand.green).frame(width: 4).padding(.vertical, 8)
        }
        .accessibilityElement(children: .combine)
    }
}

/// A row with a label on the left and a right-aligned amount.
struct AmountRow: View {
    let label: String
    let value: Double
    var bold = false

    var body: some View {
        LabeledContent(label) {
            Text(value.asCurrency).monospacedDigit()
        }
        .fontWeight(bold ? .semibold : .regular)
    }
}

enum Brand {
    static let navy = Color(red: 0x14 / 255, green: 0x21 / 255, blue: 0x3D / 255)
    static let green = Color(red: 0x1F / 255, green: 0x7A / 255, blue: 0x4D / 255)
    static let amber = Color(red: 0xE9 / 255, green: 0xA2 / 255, blue: 0x3B / 255)
}

/// Asks for a name in an alert. Used for save, rename and new budget.
struct NamePrompt: ViewModifier {
    let title: String
    @Binding var isPresented: Bool
    @Binding var name: String
    let onSave: (String) -> Void

    func body(content: Content) -> some View {
        content.alert(title, isPresented: $isPresented) {
            TextField("Name", text: $name)
            Button("Cancel", role: .cancel) {}
            Button("Save") { onSave(name) }
        }
    }
}

extension View {
    func namePrompt(_ title: String, isPresented: Binding<Bool>, name: Binding<String>, onSave: @escaping (String) -> Void) -> some View {
        modifier(NamePrompt(title: title, isPresented: isPresented, name: name, onSave: onSave))
    }

    /// The decimal pad has no return key; this adds a Done button above it.
    func keyboardDoneButton() -> some View {
        toolbar {
            ToolbarItemGroup(placement: .keyboard) {
                Spacer()
                Button("Done") {
                    UIApplication.shared.sendAction(#selector(UIResponder.resignFirstResponder), to: nil, from: nil, for: nil)
                }
            }
        }
    }
}

/// The notices block used under results: what the estimate leaves out.
struct NoticesSection: View {
    let notices: [String]

    var body: some View {
        if !notices.isEmpty {
            Section("Good to know") {
                ForEach(notices, id: \.self) { Text($0).font(.footnote) }
            }
        }
    }
}
