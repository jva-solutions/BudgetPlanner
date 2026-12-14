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
    @State private var creatingBudget = false

    /// A new budget also asks for its mode, in `NewBudgetSheet`; copy and rename only need a name.
    private enum NameAction: Identifiable { case copy, rename; var id: Self { self } }

    private var salary: SavedSalary? { store.salary(id: salaryId) ?? store.salaries.first }
    private var salaryResult: SalaryResult? { salary.flatMap(store.result(for:)) }
    private var budgets: [Budget] { store.budgets(for: salary?.id) }
    private var budget: Budget? { budgets.first { $0.id == budgetId } ?? budgets.first }
    private var payFrequency: Frequency { salary?.inputs.payFrequency ?? .biWeekly }
    private var summary: BudgetSummary? {
        guard let budget, let salaryResult else { return nil }
        return summarizeBudget(items: budget.items, goals: budget.goals, netYearly: salaryResult.netYearly, payFrequency: payFrequency,
                               mode: budget.mode)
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
                            itemsSection(budget, summary)
                            if let salary {
                                PaycheckPlanSection(budget: budget, salary: salary, netYearly: summary.netYearly)
                            }
                            goalsSection(budget, summary)
                            if !summary.categories.isEmpty { categoriesSection(summary) }
                        } else if salary != nil {
                            Section {
                                Text("No budget for \(salary?.name ?? "this salary") yet. You can keep several, for example \"Now\" and \"After the move\".")
                                Button("Create a budget") { newName = "My budget"; creatingBudget = true }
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
                    if let budget { store.deleteItem(id: item.id, in: budget.id) }
                }
            }
            .sheet(isPresented: $creatingBudget) {
                NewBudgetSheet(name: newName, payFrequency: payFrequency) { name, mode in
                    if let salary { budgetId = store.addBudget(salaryId: salary.id, name: name, mode: mode).id }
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
        case .copy: "Copy budget"
        case .rename: "Rename budget"
        case nil: ""
        }
    }

    private func applyName() {
        guard let salary else { return }
        switch namePrompt {
        case .copy: budgetId = store.addBudget(salaryId: salary.id, name: newName, copying: budget).id
        case .rename: if let budget { store.updateBudget(id: budget.id) { $0.name = newName.isEmpty ? $0.name : newName } }
        case nil: break
        }
    }

    private var budgetMenu: some View {
        Menu {
            Button("New budget", systemImage: "plus") { newName = "Budget \(budgets.count + 1)"; creatingBudget = true }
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
                    StatTile(label: s.mode == .split ? "Set aside each paycheck" : "Set aside per paycheck (average)", value: s.totalPerPaycheck.asCurrency,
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

    private func itemsSection(_ budget: Budget, _ s: BudgetSummary) -> some View {
        Section {
            ForEach(budget.items.sorted { ($0.category, -$0.monthly) < ($1.category, -$1.monthly) }) { item in
                Button { editingItem = item } label: {
                    HStack {
                        VStack(alignment: .leading) {
                            Text(item.name).foregroundStyle(.primary)
                            Text("\(item.category) · \(item.amount.asCurrency) \(item.frequency.label.lowercased())"
                                 + (scheduleLabel(item).isEmpty ? "" : " · \(scheduleLabel(item))"))
                                .font(.caption).foregroundStyle(.secondary)
                        }
                        Spacer()
                        VStack(alignment: .trailing) {
                            Text((item.yearly / s.checksPerYear).asCurrency).monospacedDigit().foregroundStyle(.primary)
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
                        store.deleteItem(id: item.id, in: budget.id)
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

extension Int {
    /// 1 → "1st", 22 → "22nd".
    var ordinal: String {
        let formatter = NumberFormatter()
        formatter.numberStyle = .ordinal
        return formatter.string(from: NSNumber(value: self)) ?? "\(self)"
    }
}
