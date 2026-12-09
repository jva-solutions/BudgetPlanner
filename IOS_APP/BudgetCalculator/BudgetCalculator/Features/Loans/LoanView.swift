//
//  LoanView.swift
//  BudgetCalculator
//
//  Swift equivalent of amortization-calculator.component.
//

import SwiftUI

struct LoanView: View {
    @Environment(AppStore.self) private var store

    @State private var inputs = LoanView.freshInputs()
    @State private var loadedId: String?
    @State private var showingSavePrompt = false
    @State private var saveName = ""
    @State private var compareBudgetId = ""
    @State private var addedMessage: String?
    @State private var renaming: SavedLoan?
    @State private var deleting: SavedLoan?

    private var loaded: SavedLoan? { store.loans.first { $0.id == loadedId } }
    private var isDirty: Bool { loaded.map { $0.inputs != inputs } ?? false }
    private var usesPrice: Bool { inputs.price > 0 }
    private var result: LoanResult? {
        let r = calculateLoan(inputs)
        return r.principal > 0 && r.months > 0 ? r : nil
    }

    private static func freshInputs() -> LoanInputs {
        var inputs = LoanInputs()
        let now = CalendarDay.parts(Date())
        inputs.startDate = CalendarDay.iso(CalendarDay.make(now.year, now.month + 1, 1))
        return inputs
    }

    var body: some View {
        NavigationStack {
            Form {
                loanSection
                mortgageSection
                if let result {
                    resultSection(result)
                    compareSection(result)
                    scheduleSection(result)
                } else {
                    Text("Enter a price or loan amount and a term to see payments.").foregroundStyle(.secondary)
                }
                savedSection
            }
            .navigationTitle(loaded?.name ?? "Loans")
            .toolbar { ToolbarItem(placement: .topBarTrailing) { saveMenu } }
            .keyboardDoneButton()
            .namePrompt(loaded == nil ? "Save loan" : "Save as new", isPresented: $showingSavePrompt, name: $saveName) { name in
                loadedId = store.addLoan(name: name, inputs: inputs).id
            }
            .alert(addedMessage ?? "", isPresented: Binding(get: { addedMessage != nil }, set: { if !$0 { addedMessage = nil } })) {
                Button("OK", role: .cancel) {}
            }
            .alert("Rename loan", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
                TextField("Name", text: $saveName)
                Button("Cancel", role: .cancel) {}
                Button("Save") { if let r = renaming { store.updateLoan(id: r.id, name: saveName) } }
            }
            .confirmationDialog("Delete \"\(deleting?.name ?? "")\"?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }),
                                titleVisibility: .visible) {
                Button("Delete", role: .destructive) {
                    if let d = deleting {
                        store.deleteLoan(id: d.id)
                        if loadedId == d.id { loadedId = nil }
                    }
                }
            }
        }
    }

    private var saveMenu: some View {
        Menu {
            if let loaded {
                Button("Save changes", systemImage: "square.and.arrow.down") { store.updateLoan(id: loaded.id, inputs: inputs) }
                    .disabled(!isDirty)
            }
            Button(loaded == nil ? "Save" : "Save as new", systemImage: "plus") {
                saveName = usesPrice ? "Home loan" : "Car loan"
                showingSavePrompt = true
            }
            .disabled(result == nil)
            Button("Start over", systemImage: "arrow.counterclockwise", role: .destructive) {
                inputs = LoanView.freshInputs()
                loadedId = nil
            }
        } label: {
            Label("Save", systemImage: "square.and.arrow.down")
        }
    }

    private var loanSection: some View {
        Section {
            NumberField(label: "Price", value: $inputs.price, prefix: "$")
            if usesPrice {
                DeductionField(label: "Down payment", amount: $inputs.downPayment)
            } else {
                NumberField(label: "Loan amount", value: $inputs.loanAmount, prefix: "$")
            }
            NumberField(label: "Interest rate (APR)", value: $inputs.apr, suffix: "%")
            HStack {
                NumberField(label: "Term", value: $inputs.term)
                Picker("Term unit", selection: $inputs.termUnit) {
                    Text("years").tag(LoanInputs.TermUnit.years)
                    Text("months").tag(LoanInputs.TermUnit.months)
                }
                .labelsHidden()
                .fixedSize()
            }
            DatePicker("First payment", selection: Binding(
                get: { CalendarDay.date(inputs.startDate) ?? Date() },
                set: { inputs.startDate = CalendarDay.iso($0) }), displayedComponents: .date)
            NumberField(label: "Extra each month", value: $inputs.extraMonthly, prefix: "$")
        } header: {
            Text("The loan")
        } footer: {
            Text(usesPrice ? "Set the price to 0 to enter a loan amount instead." : "Enter a price to use a down payment instead.")
        }
    }

    private var mortgageSection: some View {
        Section {
            DisclosureGroup("Mortgage costs (optional)") {
                NumberField(label: "Property tax / year", value: $inputs.propertyTaxYearly, prefix: "$")
                NumberField(label: "Insurance / year", value: $inputs.insuranceYearly, prefix: "$")
                NumberField(label: "PMI rate / year", value: $inputs.pmiRate, suffix: "%")
                NumberField(label: "HOA / month", value: $inputs.hoaMonthly, prefix: "$")
                Text("PMI needs a price and stops at 78% loan-to-value.").font(.caption).foregroundStyle(.secondary)
            }
        }
    }

    private func resultSection(_ r: LoanResult) -> some View {
        Section {
            Grid(horizontalSpacing: 10, verticalSpacing: 10) {
                GridRow {
                    StatTile(label: "Monthly payment", value: r.totalMonthly.asCurrency,
                             note: r.totalMonthly != r.monthlyPrincipalAndInterest ? "\(r.monthlyPrincipalAndInterest.asCurrency) principal & interest" : nil)
                    StatTile(label: "Total interest", value: r.totalInterest.asCurrency)
                }
                GridRow {
                    StatTile(label: "Paid off", value: r.payoffDate.asCalendarDay, note: "\(r.payments.count) payments")
                    StatTile(label: "Loan amount", value: r.principal.asCurrencyRounded,
                             note: r.downPayment > 0 ? "after \(r.downPayment.asCurrencyRounded) down" : nil)
                }
            }
            .listRowInsets(EdgeInsets(top: 10, leading: 10, bottom: 10, trailing: 10))

            if inputs.extraMonthly > 0 && r.withoutExtraMonths > r.payments.count {
                Text("Paying \(inputs.extraMonthly.asCurrency) extra each month saves \((r.withoutExtraInterest - r.totalInterest).asCurrency) in interest and finishes \(r.withoutExtraMonths - r.payments.count) months early.")
                    .font(.footnote)
            }
            if r.totalMonthly != r.monthlyPrincipalAndInterest {
                DisclosureGroup("Monthly payment breakdown") {
                    AmountRow(label: "Principal & interest", value: r.monthlyPrincipalAndInterest)
                    if inputs.extraMonthly > 0 { AmountRow(label: "Extra principal", value: inputs.extraMonthly) }
                    if r.monthlyPropertyTax > 0 { AmountRow(label: "Property tax", value: r.monthlyPropertyTax) }
                    if r.monthlyInsurance > 0 { AmountRow(label: "Insurance", value: r.monthlyInsurance) }
                    if r.monthlyPmi > 0 { AmountRow(label: "PMI", value: r.monthlyPmi) }
                    if r.monthlyHoa > 0 { AmountRow(label: "HOA", value: r.monthlyHoa) }
                    AmountRow(label: "Total", value: r.totalMonthly, bold: true)
                }
            }
        }
    }

    private func compareSection(_ r: LoanResult) -> some View {
        Section("Does it fit your budget?") {
            if store.budgets.isEmpty {
                Text("Save a salary and a budget to see how this payment fits.").foregroundStyle(.secondary)
            } else {
                Picker("Compare with", selection: $compareBudgetId) {
                    Text("Choose a budget").tag("")
                    ForEach(store.budgets) { b in
                        Text("\(b.name) · \(store.salary(id: b.salaryId)?.name ?? "")").tag(b.id)
                    }
                }
                if let budget = store.budgets.first(where: { $0.id == compareBudgetId }),
                   let salary = store.salary(id: budget.salaryId), let salaryResult = store.result(for: salary) {
                    let s = summarizeBudget(items: budget.items, goals: budget.goals, netYearly: salaryResult.netYearly,
                                            payFrequency: salary.inputs.payFrequency)
                    let perCheck = r.totalMonthly * 12 / s.periodsPerYear
                    let alreadyAdded = budget.items.contains { $0.id == loadedId }
                    AmountRow(label: "Left over now (month)", value: s.leftMonthly)
                    AmountRow(label: "− This loan", value: r.totalMonthly)
                    LabeledContent("Left over after") {
                        VStack(alignment: .trailing) {
                            Text((s.leftMonthly - r.totalMonthly).asCurrency).monospacedDigit()
                            Text("\((s.leftPerPaycheck - perCheck).asCurrency) per paycheck").font(.caption).monospacedDigit()
                        }
                        .foregroundStyle(s.leftMonthly - r.totalMonthly < 0 ? .red : .primary)
                    }
                    .fontWeight(.semibold)
                    Text("This payment is \((s.netYearly > 0 ? r.totalMonthly * 12 / s.netYearly * 100 : 0).asPercent) of take-home pay."
                         + (alreadyAdded ? " It is already in this budget, so \"left over now\" includes it." : ""))
                        .font(.footnote)
                    Button(alreadyAdded ? "Update in budget" : "Add to budget", systemImage: "text.badge.plus") {
                        addToBudget(budget, result: r, wasAdded: alreadyAdded)
                    }
                }
            }
        }
    }

    private func addToBudget(_ budget: Budget, result r: LoanResult, wasAdded: Bool) {
        let name = loaded?.name ?? (usesPrice ? "Home loan payment" : "Loan payment")
        let item = BudgetItem(id: loadedId ?? newId(), name: name, amount: r.totalMonthly, frequency: .monthly,
                              category: usesPrice && (inputs.propertyTaxYearly > 0 || inputs.insuranceYearly > 0) ? "Housing" : "Debt",
                              dueDay: Int(inputs.startDate.suffix(2)), included: true)
        store.upsertItem(item, in: budget.id)
        addedMessage = "\(wasAdded ? "Updated" : "Added") \"\(name)\" in \(budget.name)"
    }

    private func scheduleSection(_ r: LoanResult) -> some View {
        Section("Payment schedule") {
            ForEach(r.years) { year in
                DisclosureGroup {
                    ForEach(year.payments) { p in
                        VStack(alignment: .leading, spacing: 2) {
                            HStack {
                                Text("#\(p.number) · \(p.date.asCalendarDay)")
                                Spacer()
                                Text(p.balance.asCurrency).monospacedDigit()
                            }
                            Text("Interest \(p.interest.asCurrency) · Principal \((p.principal + p.extra).asCurrency)"
                                 + (p.pmi > 0 ? " · PMI \(p.pmi.asCurrency)" : ""))
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        .font(.footnote.monospacedDigit())
                        .accessibilityElement(children: .combine)
                    }
                } label: {
                    VStack(alignment: .leading) {
                        Text(String(year.year)).fontWeight(.semibold)
                        Text("Interest \(year.interest.asCurrencyRounded) · Principal \(year.principal.asCurrencyRounded) · Left \(year.endBalance.asCurrencyRounded)")
                            .font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
        }
    }

    @ViewBuilder
    private var savedSection: some View {
        if !store.loans.isEmpty {
            Section("Saved loans") {
                ForEach(store.loans) { saved in
                    Button {
                        inputs = saved.inputs
                        loadedId = saved.id
                    } label: {
                        HStack {
                            Text(saved.name).foregroundStyle(.primary)
                            Spacer()
                            if saved.id == loadedId { Image(systemName: "checkmark").accessibilityLabel("Open") }
                        }
                    }
                    .tint(.primary)
                    .swipeActions {
                        Button("Delete", systemImage: "trash", role: .destructive) { deleting = saved }
                        Button("Rename", systemImage: "pencil") { saveName = saved.name; renaming = saved }.tint(.blue)
                    }
                }
            }
        }
    }
}
