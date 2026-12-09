//
//  Editors.swift
//  BudgetCalculator
//
//  Add/edit sheets for budget items and savings goals (the web's dialogs).
//

import SwiftUI

struct ItemEditor: View {
    @Environment(\.dismiss) private var dismiss
    @State var item: BudgetItem
    let categories: [String]
    let isNew: Bool
    let onSave: (BudgetItem) -> Void
    let onDelete: () -> Void

    private enum Timing: Hashable { case none, dueDay, paycheck }
    @State private var timing: Timing = .none
    @State private var newCategory = ""

    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $item.name)
                NumberField(label: "Amount", value: $item.amount, prefix: "$")
                Picker("How often", selection: $item.frequency) {
                    ForEach(Frequency.allCases) { Text($0.label).tag($0) }
                }
                Section("Category") {
                    Picker("Category", selection: $item.category) {
                        ForEach(categories, id: \.self) { Text($0).tag($0) }
                    }
                    HStack {
                        TextField("Or type a new one", text: $newCategory)
                        Button("Use") {
                            let trimmed = newCategory.trimmingCharacters(in: .whitespaces)
                            if !trimmed.isEmpty { item.category = trimmed; newCategory = "" }
                        }
                        .disabled(newCategory.trimmingCharacters(in: .whitespaces).isEmpty)
                    }
                }
                if item.frequency == .monthly {
                    Section {
                        Picker("When it's paid", selection: $timing) {
                            Text("No set date").tag(Timing.none)
                            Text("By a due date").tag(Timing.dueDay)
                            Text("From a paycheck").tag(Timing.paycheck)
                        }
                        switch timing {
                        case .dueDay:
                            Stepper("Due on the \((item.dueDay ?? 1).ordinal)", value: Binding(
                                get: { item.dueDay ?? 1 }, set: { item.dueDay = $0 }), in: 1...31)
                        case .paycheck:
                            Picker("Paycheck of the month", selection: Binding(
                                get: { item.paycheck ?? 1 }, set: { item.paycheck = $0 })) {
                                ForEach([1, 2, 3, 4, -1], id: \.self) { Text(paycheckLabel($0)).tag($0) }
                            }
                        case .none:
                            EmptyView()
                        }
                    } footer: {
                        if timing == .paycheck { Text("In a month with fewer paychecks, it comes out of the last one.") }
                    }
                }
                Toggle("Count it in the budget", isOn: $item.included)
                if !isNew {
                    Button("Delete item", role: .destructive) { onDelete(); dismiss() }
                }
            }
            .navigationTitle(isNew ? "Add item" : "Edit item")
            .navigationBarTitleDisplayMode(.inline)
            .keyboardDoneButton()
            .onAppear { timing = item.dueDay != nil ? .dueDay : item.paycheck != nil ? .paycheck : .none }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        var saved = item
                        saved.name = saved.name.trimmingCharacters(in: .whitespaces)
                        saved.amount = max(0, saved.amount)
                        let monthly = saved.frequency == .monthly
                        saved.dueDay = monthly && timing == .dueDay ? (saved.dueDay ?? 1) : nil
                        saved.paycheck = monthly && timing == .paycheck ? (saved.paycheck ?? 1) : nil
                        onSave(saved)
                        dismiss()
                    }
                    .disabled(item.name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }
}

struct GoalEditor: View {
    @Environment(\.dismiss) private var dismiss
    @State var goal: SavingsGoal
    let isNew: Bool
    let onSave: (SavingsGoal) -> Void
    let onDelete: () -> Void

    var body: some View {
        NavigationStack {
            Form {
                TextField("Goal (emergency fund, trip...)", text: $goal.name)
                NumberField(label: "Target", value: $goal.target, prefix: "$")
                NumberField(label: "Saved so far", value: $goal.saved, prefix: "$")
                DatePicker("Reach it by", selection: Binding(
                    get: { CalendarDay.date(goal.targetDate) ?? Date() },
                    set: { goal.targetDate = CalendarDay.iso($0) }), displayedComponents: .date)
                Toggle("Count it in the budget", isOn: $goal.included)
                if !isNew {
                    Button("Delete goal", role: .destructive) { onDelete(); dismiss() }
                }
            }
            .navigationTitle(isNew ? "Add savings goal" : "Edit savings goal")
            .navigationBarTitleDisplayMode(.inline)
            .keyboardDoneButton()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        var saved = goal
                        saved.name = saved.name.trimmingCharacters(in: .whitespaces)
                        saved.target = max(0, saved.target)
                        saved.saved = max(0, saved.saved)
                        onSave(saved)
                        dismiss()
                    }
                    .disabled(goal.name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
        }
    }
}
