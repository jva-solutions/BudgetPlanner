//
//  SalaryView.swift
//  BudgetCalculator
//
//  Swift equivalent of salary-calculator.component. Results recalculate as you type, the
//  same as the web: `result` is a computed property, the SwiftUI cousin of `computed()`.
//

import SwiftUI
import Charts

struct SalaryView: View {
    @Environment(AppStore.self) private var store

    @State private var inputs = SalaryInputs()
    /// The saved salary loaded into the form, if any.
    @State private var loadedId: String?
    @State private var showingSavePrompt = false
    @State private var saveName = ""
    @State private var showingSaved = false

    private var loaded: SavedSalary? { store.salary(id: loadedId) }
    private var isDirty: Bool { loaded.map { $0.inputs != inputs } ?? false }
    private var result: SalaryResult? { try? calculateSalary(inputs, data: store.tax) }

    var body: some View {
        NavigationStack {
            Form {
                paySection
                deductionsSection
                if let result, result.grossYearly > 0 {
                    SalaryResultSections(result: result)
                }
            }
            .navigationTitle(loaded?.name ?? "Salary")
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button("Saved", systemImage: "tray.full") { showingSaved = true }
                }
                ToolbarItem(placement: .topBarTrailing) { saveMenu }
            }
            .keyboardDoneButton()
            .namePrompt(loaded == nil ? "Save salary" : "Save as new", isPresented: $showingSavePrompt, name: $saveName) { name in
                loadedId = store.addSalary(name: name, inputs: inputs).id
            }
            .sheet(isPresented: $showingSaved) {
                SavedSalariesView { saved in
                    inputs = saved.inputs
                    loadedId = saved.id
                }
            }
        }
    }

    private var saveMenu: some View {
        Menu {
            if let loaded {
                Button("Save changes", systemImage: "square.and.arrow.down") {
                    store.updateSalary(id: loaded.id, inputs: inputs)
                }
                .disabled(!isDirty)
            }
            Button(loaded == nil ? "Save" : "Save as new", systemImage: "plus") {
                saveName = result.map { "\($0.jurisdiction.name) · \($0.grossYearly.asCurrencyRounded)" } ?? "My salary"
                showingSavePrompt = true
            }
            .disabled((result?.grossYearly ?? 0) <= 0)
            Button("Start over", systemImage: "arrow.counterclockwise", role: .destructive) {
                inputs = SalaryInputs()
                loadedId = nil
            }
        } label: {
            Label("Save", systemImage: isDirty ? "square.and.arrow.down.badge.clock" : "square.and.arrow.down")
        }
    }

    private var paySection: some View {
        Section {
            Picker("How you're paid", selection: $inputs.payType) {
                Text("Yearly salary").tag(SalaryInputs.PayType.salary)
                Text("Hourly").tag(SalaryInputs.PayType.hourly)
            }
            if inputs.payType == .salary {
                NumberField(label: "Yearly salary", value: $inputs.annualSalary, prefix: "$")
            } else {
                NumberField(label: "Hourly rate", value: $inputs.hourlyRate, prefix: "$")
                NumberField(label: "Hours per week", value: $inputs.hoursPerWeek)
                NumberField(label: "Overtime hours / week", value: $inputs.overtimeHoursPerWeek)
                NumberField(label: "Overtime pay rate", value: $inputs.overtimeMultiplier, suffix: "×")
            }
            Picker("Paid", selection: $inputs.payFrequency) {
                ForEach(Frequency.payFrequencies) { Text($0.label).tag($0) }
            }
            PaydayRow(nextPayday: $inputs.nextPayday, payFrequency: inputs.payFrequency)
            Picker("Filing status", selection: $inputs.filingStatus) {
                ForEach(FilingStatus.allCases) { Text($0.label).tag($0) }
            }
            Picker("State or territory", selection: $inputs.state) {
                ForEach(store.tax.sortedJurisdictions) { Text($0.name).tag($0.code) }
            }
            if inputs.state == "PR" {
                Toggle("Paid from the mainland US (US-source income)", isOn: $inputs.usSourceIncome)
            }
        } header: {
            Text("Your pay")
        } footer: {
            if inputs.payType == .hourly { Text("Use average weekly hours, including overtime you usually work.") }
        }
    }

    private var deductionsSection: some View {
        Section {
            DeductionField(label: "Medical", amount: $inputs.medical)
            DeductionField(label: "Dental & vision", amount: $inputs.dentalVision)
            DeductionField(label: "401(k) / 403(b)", amount: $inputs.retirement)
            DeductionField(label: "Roth 401(k)", amount: $inputs.roth)
            DeductionField(label: inputs.otherLabel.isEmpty ? "Other" : inputs.otherLabel, amount: $inputs.other)
            TextField("Name for \"Other\"", text: $inputs.otherLabel)
        } header: {
            Text("Deductions")
        } footer: {
            Text("Medical and dental/vision come out before tax and also lower Social Security and Medicare. 401(k) lowers income tax only. Roth and Other come out after tax.")
        }
    }
}

/// The results part of the form. Split out so the salary screen and the compare screen can share it.
struct SalaryResultSections: View {
    let result: SalaryResult

    var body: some View {
        Section("Take-home") {
            Grid(horizontalSpacing: 10, verticalSpacing: 10) {
                GridRow {
                    StatTile(label: "Per paycheck", value: result.netPerPaycheck.asCurrency, note: result.payFrequency.label)
                    StatTile(label: "Per month", value: (result.netYearly / 12).asCurrency)
                }
                GridRow {
                    StatTile(label: "Effective tax rate", value: result.effectiveRate.asPercent)
                    StatTile(label: "Marginal tax rate", value: result.marginal.total.asPercent,
                             note: "Fed \(result.marginal.federal.asPercent) · State \(result.marginal.state.asPercent) · FICA \(result.marginal.fica.asPercent)")
                }
            }
            .listRowInsets(EdgeInsets(top: 10, leading: 10, bottom: 10, trailing: 10))
        }

        Section("Where each paycheck goes") {
            PaycheckChart(result: result)
        }

        Section {
            ForEach(result.lines) { line in
                LabeledContent {
                    VStack(alignment: .trailing) {
                        Text(line.perPaycheck.asCurrency).monospacedDigit()
                        Text("\(line.yearly.asCurrency) / yr").font(.caption).foregroundStyle(.secondary).monospacedDigit()
                    }
                } label: {
                    Text(line.kind == .gross || line.kind == .net ? line.label : "− \(line.label)")
                        .fontWeight(line.kind == .net ? .semibold : .regular)
                }
            }
            if result.overtimeYearly > 0 {
                Text("Includes \(result.overtimeYearly.asCurrency) a year of overtime.").font(.footnote).foregroundStyle(.secondary)
            }
        } header: {
            Text("Breakdown per paycheck")
        } footer: {
            Text("\(result.jurisdiction.name) · \(String(result.taxYear)) tax tables. Your yearly tax, spread evenly across paychecks.")
        }

        Section("How the tax was worked out") {
            AmountRow(label: "Federal taxable income", value: result.federalTaxableIncome)
            if !result.federalApplies {
                Text("Not taxed federally: Puerto Rico-source income.").font(.footnote).foregroundStyle(.secondary)
            }
            AmountRow(label: "\(result.jurisdiction.name) taxable income", value: result.stateTaxableIncome)
            if result.stateCredit > 0 { AmountRow(label: "Personal credit", value: -result.stateCredit) }
            AmountRow(label: "Social Security & Medicare wages", value: result.ficaWages)
            DisclosureGroup("Bracket by bracket") {
                BracketRowsView(title: "Federal", rows: result.federalRows)
                BracketRowsView(title: result.jurisdiction.name, rows: result.stateRows)
            }
        }

        NoticesSection(notices: result.notices)
    }
}

struct BracketRowsView: View {
    let title: String
    let rows: [BracketRow]

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.subheadline.weight(.semibold))
            if rows.isEmpty {
                Text("No income tax").font(.footnote).foregroundStyle(.secondary)
            }
            ForEach(rows, id: \.self) { row in
                HStack {
                    Text("\(row.rate.asPercent) on \(row.amountInBracket.asCurrencyRounded)")
                    Spacer()
                    Text(row.tax.asCurrency).monospacedDigit()
                }
                .font(.footnote)
            }
        }
        .padding(.vertical, 4)
    }
}

/// A single stacked bar, built with Swift Charts.
struct PaycheckChart: View {
    let result: SalaryResult

    private struct Slice: Identifiable {
        let label: String
        let value: Double
        let color: Color
        var id: String { label }
    }

    private var slices: [Slice] {
        let r = result
        return [
            Slice(label: "Take-home", value: max(0, r.netYearly), color: Brand.green),
            Slice(label: "Federal tax", value: r.federalIncomeTax, color: Brand.navy),
            Slice(label: "State tax", value: r.stateIncomeTax, color: .blue),
            Slice(label: "Social Security & Medicare", value: r.socialSecurity + r.medicare, color: .gray),
            Slice(label: "Pre-tax deductions", value: r.medical + r.dentalVision + r.retirement, color: Brand.amber),
            Slice(label: "After-tax deductions", value: r.roth + r.other, color: .orange),
        ].filter { $0.value > 0 }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            Chart(slices) { slice in
                BarMark(x: .value("Amount", slice.value / result.periodsPerYear))
                    .foregroundStyle(slice.color)
            }
            .chartXAxis(.hidden)
            .frame(height: 28)
            .accessibilityHidden(true)

            ForEach(slices) { slice in
                HStack {
                    Circle().fill(slice.color).frame(width: 10, height: 10).accessibilityHidden(true)
                    Text(slice.label)
                    Spacer()
                    Text((slice.value / result.periodsPerYear).asCurrency).monospacedDigit()
                    Text((slice.value / result.grossYearly * 100).asPercent).foregroundStyle(.secondary).monospacedDigit()
                        .frame(minWidth: 52, alignment: .trailing)
                }
                .font(.footnote)
                .accessibilityElement(children: .combine)
            }
        }
    }
}

/// Optional "next payday" with a preview of the next few, so the schedule can be checked.
struct PaydayRow: View {
    @Binding var nextPayday: String
    let payFrequency: Frequency

    private var upcoming: [Date] {
        guard let anchor = CalendarDay.date(nextPayday) else { return [] }
        let first = BudgetCalculator.nextPayday(anchor: anchor, payFrequency: payFrequency)
        let p = CalendarDay.parts(first)
        return Array(paydays(from: first, payFrequency: payFrequency, until: CalendarDay.make(p.year + 1, p.month, p.day)).prefix(4))
    }

    private var note: String {
        guard !upcoming.isEmpty else {
            return "Plans which paycheck pays each bill in your budgets. A past date moves forward on its own."
        }
        var text = ""
        if payFrequency == .semiMonthly {
            let (a, b) = semiMonthlyDays(CalendarDay.date(nextPayday))
            text = "Paid on the \(ordinal(a)) and \(b.map { "the \(ordinal($0))" } ?? "the last day") of each month. "
        }
        return text + "Next paydays: " + upcoming.map { $0.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day()) }.joined(separator: " · ") + "."
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            if CalendarDay.date(nextPayday) != nil {
                HStack {
                    DatePicker("Next payday", selection: Binding(
                        get: { CalendarDay.date(nextPayday) ?? Date() },
                        set: { nextPayday = CalendarDay.iso($0) }), displayedComponents: .date)
                    Button("Remove next payday", systemImage: "xmark.circle.fill") { nextPayday = "" }
                        .labelStyle(.iconOnly)
                        .foregroundStyle(.secondary)
                        .buttonStyle(.borderless)
                }
            } else {
                LabeledContent("Next payday") {
                    Button("Add") { nextPayday = CalendarDay.iso(Date()) }.buttonStyle(.borderless)
                }
            }
            Text(note).font(.caption).foregroundStyle(.secondary)
        }
    }
}
