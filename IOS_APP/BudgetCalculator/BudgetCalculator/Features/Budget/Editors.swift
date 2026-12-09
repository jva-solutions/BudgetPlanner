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

    @State private var hasDueDay = false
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
                        Toggle("Has a due date", isOn: $hasDueDay)
                        if hasDueDay {
                            Stepper("Due on the \((item.dueDay ?? 1).ordinal)", value: Binding(
                                get: { item.dueDay ?? 1 }, set: { item.dueDay = $0 }), in: 1...31)
                        }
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
            .onAppear { hasDueDay = item.dueDay != nil }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        var saved = item
                        saved.name = saved.name.trimmingCharacters(in: .whitespaces)
                        saved.amount = max(0, saved.amount)
                        saved.dueDay = saved.frequency == .monthly && hasDueDay ? (saved.dueDay ?? 1) : nil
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
