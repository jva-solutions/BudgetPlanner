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

    /// A monthly bill, or one with a due month: it can be given a day or a paycheck.
    private var scheduled: Bool { item.frequency == .monthly || (takesDueMonth(item.frequency) && item.dueMonth != nil) }
    /// Paying early applies to bills with a date, a paycheck, or a month (not to a monthly bill with no date).
    private var canPayEarly: Bool { scheduled && (item.frequency != .monthly || timing != .none) }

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
                if takesDueMonth(item.frequency) {
                    Section {
                        Picker(item.frequency == .annually ? "Due month" : "First due month", selection: Binding(
                            get: { item.dueMonth ?? 0 }, set: { item.dueMonth = $0 == 0 ? nil : $0 })) {
                            Text("Not set").tag(0)
                            ForEach(1...12, id: \.self) { Text(Calendar.current.monthSymbols[$0 - 1]).tag($0) }
                        }
                    } footer: {
                        if let dueMonth = item.dueMonth {
                            let others = dueMonths(item.frequency, dueMonth: dueMonth).filter { $0 != dueMonth }
                            if !others.isEmpty {
                                Text("Also due in " + others.map { Calendar.current.monthSymbols[$0 - 1] }.formatted(.list(type: .and)) + ".")
                            }
                        } else {
                            Text("Without a month, it is saved up for a little each paycheck.")
                        }
                    }
                }
                if scheduled {
                    Section {
                        Picker("When it's paid", selection: $timing) {
                            Text(item.frequency == .monthly ? "No set date" : "Sometime that month").tag(Timing.none)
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
                        if canPayEarly {
                            Picker("Pay it", selection: $item.payEarly) {
                                Text("From the paycheck before it's due").tag(0)
                                Text("1 paycheck early").tag(1)
                                Text("2 paychecks early").tag(2)
                            }
                        }
                    } footer: {
                        switch timing {
                        case .paycheck: Text("In a month with fewer paychecks, it comes out of the last one.")
                        case .none: Text(item.frequency == .monthly ? "Shared by the month's paychecks."
                                         : "Planned on the month's first paycheck, so the money is ready early.")
                        case .dueDay: if canPayEarly { Text("Paying early can even out paychecks when bills bunch up.") }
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
            .onAppear { timing = item.dueDay != nil ? .dueDay : item.paycheck != nil ? .paycheck : .none }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        var saved = item
                        saved.name = saved.name.trimmingCharacters(in: .whitespaces)
                        saved.amount = max(0, saved.amount)
                        saved.dueDay = scheduled && timing == .dueDay ? (saved.dueDay ?? 1) : nil
                        saved.paycheck = scheduled && timing == .paycheck ? (saved.paycheck ?? 1) : nil
                        saved.dueMonth = takesDueMonth(saved.frequency) ? saved.dueMonth : nil
                        saved.payEarly = canPayEarly ? saved.payEarly : 0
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

/// Names a new budget and picks how paychecks cover it (the web's new budget dialog). Paid once
/// a month or less, both ways come out the same, so only the name is asked.
struct NewBudgetSheet: View {
    @Environment(\.dismiss) private var dismiss
    @State var name: String
    let payFrequency: Frequency
    let onSave: (String, BudgetMode) -> Void
    @State private var mode: BudgetMode = .dueDate

    var body: some View {
        NavigationStack {
            Form {
                TextField("Name", text: $name)
                if paychecksPerMonth(payFrequency) > 1 {
                    Section {
                        Picker("How should your paychecks cover it?", selection: $mode) {
                            VStack(alignment: .leading) {
                                Text(modeLabel(.split, payFrequency: payFrequency))
                                Text("Set aside \(payFrequency == .weekly ? "a quarter" : "half") of the monthly budget from every paycheck. The \(payFrequency == .weekly ? "5th" : "3rd") paycheck in a month is free.")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                            .tag(BudgetMode.split)
                            VStack(alignment: .leading) {
                                Text("By due date")
                                Text("Each paycheck pays what's due before the next one. Amounts change from paycheck to paycheck.")
                                    .font(.caption).foregroundStyle(.secondary)
                            }
                            .tag(BudgetMode.dueDate)
                        }
                        .pickerStyle(.inline)
                        .labelsHidden()
                    } header: {
                        Text("How should your paychecks cover it?")
                    } footer: {
                        Text("You can switch later.")
                    }
                }
            }
            .navigationTitle("New budget")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") {
                        onSave(name, paychecksPerMonth(payFrequency) > 1 ? mode : .dueDate)
                        dismiss()
                    }
                }
            }
        }
    }
}

/// Marks a bill paid, with the amount actually paid (a utility bill can differ from the plan).
struct PaymentEditor: View {
    @Environment(\.dismiss) private var dismiss
    let line: PlanLine
    let today: String
    let onSave: (Double, String) -> Void
    let onUnpaid: () -> Void
    @State private var amount = 0.0
    @State private var paidOn = Date()

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    NumberField(label: "Amount paid", value: $amount, prefix: "$")
                    DatePicker("Paid on", selection: $paidOn, displayedComponents: .date)
                } header: {
                    Text(line.name)
                } footer: {
                    if line.kind == .window, let due = line.dueDate {
                        Text("Due sometime in \(due.formatted(.dateTime.month(.wide))).")
                    } else if let due = line.dueDate {
                        Text("Due \(due.formatted(.dateTime.month(.abbreviated).day())).")
                    }
                }
                if line.payment != nil {
                    Button("Mark not paid", role: .destructive) { onUnpaid(); dismiss() }
                }
            }
            .navigationTitle(line.payment != nil ? "Payment" : "Mark paid")
            .navigationBarTitleDisplayMode(.inline)
            .keyboardDoneButton()
            .onAppear {
                amount = line.payment?.amount ?? line.amount
                paidOn = CalendarDay.date(line.payment?.paidOn ?? today) ?? Date()
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("Cancel") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("Save") { onSave(max(0, amount), CalendarDay.iso(paidOn)); dismiss() }
                }
            }
        }
        .presentationDetents([.medium])
    }
}
