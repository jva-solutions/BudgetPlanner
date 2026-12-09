//
//  BudgetView.swift
//  BudgetCalculator
//
//  Swift equivalent of budget.component: pick a saved salary and one of its budgets, then
//  plan bills and goals per paycheck.
//

import SwiftUI

struct BudgetView: View {
    @Environment(AppStore.self) private var store

    /// Kept across launches, like the web remembering the last salary in the link.
    @AppStorage("budget.salaryId") private var salaryId = ""
    @AppStorage("budget.budgetId") private var budgetId = ""

    @State private var editingItem: BudgetItem?
    @State private var editingGoal: SavingsGoal?
    @State private var namePrompt: NameAction?
    @State private var newName = ""
    @State private var confirmDelete = false

    private enum NameAction: Identifiable { case new, copy, rename; var id: Self { self } }

    private var salary: SavedSalary? { store.salary(id: salaryId) ?? store.salaries.first }
    private var salaryResult: SalaryResult? { salary.flatMap(store.result(for:)) }
    private var budgets: [Budget] { store.budgets(for: salary?.id) }
    private var budget: Budget? { budgets.first { $0.id == budgetId } ?? budgets.first }
    private var payFrequency: Frequency { salary?.inputs.payFrequency ?? .biWeekly }
    private var summary: BudgetSummary? {
        guard let budget, let salaryResult else { return nil }
        return summarizeBudget(items: budget.items, goals: budget.goals, netYearly: salaryResult.netYearly, payFrequency: payFrequency)
    }

    var body: some View {
        NavigationStack {
            Group {
                if store.salaries.isEmpty {
                    ContentUnavailableView {
                        Label("Start with a salary", systemImage: "wallet.bifold")
                    } description: {
                        Text("A budget starts from a saved salary, so it knows your take-home pay and how often you're paid. Work one out on the Salary tab and save it.")
                    }
                } else {
                    Form {
                        pickerSection
                        if let budget, let summary {
                            summarySection(summary)
                            itemsSection(budget)
                            goalsSection(budget, summary)
                            if !summary.categories.isEmpty { categoriesSection(summary) }
                            if let salary {
                                PaycheckPlanSection(budget: budget, salary: salary, netPerPaycheck: summary.netPerPaycheck)
                            }
                        } else if salary != nil {
                            Section {
                                Text("No budget for \(salary?.name ?? "this salary") yet. You can keep several, for example \"Now\" and \"After the move\".")
                                Button("Create a budget") { newName = "My budget"; namePrompt = .new }
                            }
                        }
                    }
                }
            }
            .navigationTitle(budget?.name ?? "Budget")
            .toolbar { if salary != nil { ToolbarItem(placement: .topBarTrailing) { budgetMenu } } }
            .keyboardDoneButton()
            .sheet(item: $editingItem) { item in
                ItemEditor(item: item, categories: categories, isNew: !(budget?.items.contains { $0.id == item.id } ?? false)) { saved in
                    if let budget { store.upsertItem(saved, in: budget.id) }
                } onDelete: {
                    if let budget { store.updateBudget(id: budget.id) { $0.items.removeAll { $0.id == item.id } } }
                }
            }
            .sheet(item: $editingGoal) { goal in
                GoalEditor(goal: goal, isNew: !(budget?.goals.contains { $0.id == goal.id } ?? false)) { saved in
                    if let budget { store.upsertGoal(saved, in: budget.id) }
                } onDelete: {
                    if let budget { store.updateBudget(id: budget.id) { $0.goals.removeAll { $0.id == goal.id } } }
                }
            }
            .alert(namePromptTitle, isPresented: Binding(get: { namePrompt != nil }, set: { if !$0 { namePrompt = nil } })) {
                TextField("Name", text: $newName)
                Button("Cancel", role: .cancel) {}
                Button("Save") { applyName() }
            }
            .confirmationDialog("Delete \"\(budget?.name ?? "")\"?", isPresented: $confirmDelete, titleVisibility: .visible) {
                Button("Delete", role: .destructive) { if let budget { store.deleteBudget(id: budget.id) } }
            } message: {
                Text("Its items and goals will be deleted. This cannot be undone.")
            }
        }
    }

    private var categories: [String] {
        var seen = Set<String>()
        return (defaultCategories + (budget?.customCategories ?? []) + (budget?.items.map(\.category) ?? []))
            .filter { seen.insert($0).inserted }
    }

    private var namePromptTitle: String {
        switch namePrompt {
        case .new: "New budget"
        case .copy: "Copy budget"
        case .rename: "Rename budget"
        case nil: ""
        }
    }

    private func applyName() {
        guard let salary else { return }
        switch namePrompt {
        case .new: budgetId = store.addBudget(salaryId: salary.id, name: newName).id
        case .copy: budgetId = store.addBudget(salaryId: salary.id, name: newName, copying: budget).id
        case .rename: if let budget { store.updateBudget(id: budget.id) { $0.name = newName.isEmpty ? $0.name : newName } }
        case nil: break
        }
    }

    private var budgetMenu: some View {
        Menu {
            Button("New budget", systemImage: "plus") { newName = "Budget \(budgets.count + 1)"; namePrompt = .new }
            if let budget {
                Button("Rename", systemImage: "pencil") { newName = budget.name; namePrompt = .rename }
                Button("Make a copy", systemImage: "plus.square.on.square") { newName = "\(budget.name) (copy)"; namePrompt = .copy }
                Button("Delete", systemImage: "trash", role: .destructive) { confirmDelete = true }
            }
        } label: {
            Label("Budget actions", systemImage: "ellipsis.circle")
        }
    }

    private var pickerSection: some View {
        Section {
            Picker("Salary", selection: Binding(get: { salary?.id ?? "" }, set: { salaryId = $0; budgetId = "" })) {
                ForEach(store.salaries) { Text($0.name).tag($0.id) }
            }
            if budgets.count > 1 {
                Picker("Budget", selection: Binding(get: { budget?.id ?? "" }, set: { budgetId = $0 })) {
                    ForEach(budgets) { Text($0.name).tag($0.id) }
                }
            }
        }
    }

    private func summarySection(_ s: BudgetSummary) -> some View {
        Section {
            Grid(horizontalSpacing: 10, verticalSpacing: 10) {
                GridRow {
                    StatTile(label: "Take-home per check", value: s.netPerPaycheck.asCurrency, note: payFrequency.label)
                    StatTile(label: "Set aside per paycheck", value: s.totalPerPaycheck.asCurrency,
                             note: "\(s.percentOfNet.asPercent) of take-home")
                }
                GridRow {
                    StatTile(label: s.leftPerPaycheck < 0 ? "Short per paycheck" : "Left per paycheck",
                             value: s.leftPerPaycheck.asCurrency, note: "\(s.leftMonthly.asCurrency) a month",
                             isBad: s.leftPerPaycheck < 0)
                    StatTile(label: "Spending per month", value: s.totalMonthly.asCurrency,
                             note: s.excludedCount > 0 ? "\(s.excludedCount) switched off: \(s.excludedMonthly.asCurrency)/mo" : nil)
                }
            }
            .listRowInsets(EdgeInsets(top: 10, leading: 10, bottom: 10, trailing: 10))
        }
    }

    private func itemsSection(_ budget: Budget) -> some View {
        Section {
            ForEach(budget.items.sorted { ($0.category, -$0.monthly) < ($1.category, -$1.monthly) }) { item in
                Button { editingItem = item } label: {
                    HStack {
                        VStack(alignment: .leading) {
                            Text(item.name).foregroundStyle(.primary)
                            Text("\(item.category) · \(item.amount.asCurrency) \(item.frequency.label.lowercased())"
                                 + (item.whenPaid.map { " · \($0)" } ?? ""))
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        VStack(alignment: .trailing) {
                            Text((item.yearly / payFrequency.periodsPerYear).asCurrency).monospacedDigit().foregroundStyle(.primary)
                            Text("per check").font(.caption2).foregroundStyle(.secondary)
                        }
                    }
                    .opacity(item.included ? 1 : 0.45)
                }
                .tint(.primary)
                .swipeActions(edge: .leading) {
                    Button(item.included ? "Switch off" : "Switch on", systemImage: item.included ? "eye.slash" : "eye") {
                        var copy = item
                        copy.included.toggle()
                        store.upsertItem(copy, in: budget.id)
                    }
                    .tint(.gray)
                }
                .swipeActions {
                    Button("Delete", systemImage: "trash", role: .destructive) {
                        store.updateBudget(id: budget.id) { $0.items.removeAll { $0.id == item.id } }
                    }
                }
            }
            Button("Add item", systemImage: "plus") {
                editingItem = BudgetItem(id: newId(), name: "", amount: 0, frequency: .monthly, category: "Housing", dueDay: nil, paycheck: nil, included: true)
            }
        } header: {
            Text("Bills and spending")
        } footer: {
            Text("Swipe right to switch an item off without deleting it.")
        }
    }

    private func goalsSection(_ budget: Budget, _ s: BudgetSummary) -> some View {
        Section("Savings goals") {
            ForEach(budget.goals) { goal in
                let plan = s.goals.first { $0.id == goal.id }
                Button { editingGoal = goal } label: {
                    VStack(alignment: .leading, spacing: 6) {
                        HStack {
                            Text(goal.name).foregroundStyle(.primary)
                            Spacer()
                            if let plan { Text("\(plan.perPaycheck.asCurrency) / check").monospacedDigit().foregroundStyle(.primary) }
                        }
                        ProgressView(value: min(goal.saved, max(goal.target, 1)), total: max(goal.target, 1)).tint(Brand.green)
                        Text("\(goal.saved.asCurrencyRounded) of \(goal.target.asCurrencyRounded) by \(goal.targetDate.asCalendarDay)"
                             + (plan.map { " · \($0.paychecksLeft) paychecks left" } ?? "")
                             + (plan?.overdue == true ? " · date has passed" : ""))
                            .font(.caption).foregroundStyle(plan?.overdue == true ? .red : .secondary)
                    }
                    .opacity(goal.included ? 1 : 0.45)
                }
                .tint(.primary)
            }
            Button("Add goal", systemImage: "plus") {
                let nextYear = Calendar.current.date(byAdding: .year, value: 1, to: Date())!
                editingGoal = SavingsGoal(id: newId(), name: "", target: 1000, saved: 0, targetDate: CalendarDay.iso(nextYear), included: true)
            }
        }
    }

    private func categoriesSection(_ s: BudgetSummary) -> some View {
        Section("By category") {
            ForEach(s.categories) { c in
                VStack(alignment: .leading, spacing: 4) {
                    HStack {
                        Text(c.category)
                        Spacer()
                        Text("\(c.perPaycheck.asCurrency) / check").monospacedDigit().foregroundStyle(.secondary)
                    }
                    .font(.subheadline)
                    ProgressView(value: c.share, total: 100).tint(Brand.green).accessibilityHidden(true)
                }
                .accessibilityElement(children: .combine)
            }
        }
    }
}

/// "Which paycheck pays which bill", plus the extra-paycheck note. The payday is saved on the
/// salary, so every budget built on it shares it.
private struct PaycheckPlanSection: View {
    @Environment(AppStore.self) private var store
    let budget: Budget
    let salary: SavedSalary
    let netPerPaycheck: Double

    private var payFrequency: Frequency { salary.inputs.payFrequency }
    /// The salary's payday, rolled forward past today.
    private var first: Date? {
        CalendarDay.date(salary.inputs.nextPayday).map { nextPayday(anchor: $0, payFrequency: payFrequency) }
    }

    var body: some View {
        Section {
            DatePicker("Next payday", selection: Binding(
                get: { first ?? Date() },
                set: { date in
                    var inputs = salary.inputs
                    inputs.nextPayday = CalendarDay.iso(date)
                    store.updateSalary(id: salary.id, inputs: inputs)
                }
            ), displayedComponents: .date)

            if let first {
                let plan = planPaychecks(items: budget.items, firstPayday: first, payFrequency: payFrequency)
                ForEach(plan.paychecks) { p in
                    VStack(alignment: .leading, spacing: 4) {
                        HStack {
                            Text(p.payday.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day())).fontWeight(.semibold)
                            Spacer()
                            Text("\((netPerPaycheck - p.billsTotal).asCurrency) left").monospacedDigit()
                                .foregroundStyle(netPerPaycheck - p.billsTotal < 0 ? .red : .primary)
                        }
                        if p.bills.isEmpty {
                            Text("No due bills").font(.caption).foregroundStyle(.secondary)
                        }
                        ForEach(p.bills) { bill in
                            HStack {
                                Text("\(bill.item.name) · " + (bill.item.dueDay != nil
                                    ? "due \(bill.dueDate.formatted(.dateTime.month(.abbreviated).day()))"
                                    : bill.item.whenPaid ?? ""))
                                Spacer()
                                Text(bill.item.amount.asCurrency).monospacedDigit()
                            }
                            .font(.caption)
                        }
                    }
                    .accessibilityElement(children: .combine)
                }
                if !plan.uncovered.isEmpty {
                    Text("Due before your next payday: " + plan.uncovered.map(\.item.name).joined(separator: ", ")
                         + ". Pay these from money you already have.")
                        .font(.footnote)
                }
                let extra = extraPaycheckMonths(firstPayday: first, payFrequency: payFrequency)
                if !extra.isEmpty {
                    Text("Extra paycheck months: "
                         + extra.map { "\($0.month.formatted(.dateTime.month(.wide).year())) (\($0.paychecks))" }.joined(separator: ", ")
                         + ". The per-paycheck figures spread monthly bills over all \(Int(payFrequency.periodsPerYear)) paychecks, so in a normal month they set aside a little less than the bills. The extra paycheck makes up the difference.")
                        .font(.footnote)
                }
            }
        } header: {
            Text("Which paycheck pays which bill")
        } footer: {
            Text("Saved with \(salary.name), shared by all its budgets. Give monthly bills a due day or a paycheck to plan them here.")
        }
    }
}

extension BudgetItem {
    /// "Due 1st", "2nd paycheck", or nil when not set.
    var whenPaid: String? {
        guard frequency == .monthly else { return nil }
        if let dueDay { return "due \(ordinal(dueDay))" }
        return paycheck.map(paycheckLabel)
    }
}

extension Int {
    /// 1 → "1st", 22 → "22nd".
    var ordinal: String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .ordinal
        return formatter.string(from: NSNumber(value: self)) ?? "\(self)"
    }
}
