//
//  PaycheckPlanSection.swift
//  BudgetCalculator
//
//  "Your paychecks" on the Budget tab, the Swift side of the paycheck card in
//  budget.component.html: how paychecks cover the budget, the running balance, bills to mark
//  paid, "even it out" suggestions and reminders. The payday is saved on the salary, so every
//  budget built on it shares it.
//

import SwiftUI

/// How far ahead the plan looks: a year, so yearly bills and every extra paycheck are in it.
private let planMonths = 12
/// Paychecks shown before "Show the next 12 months".
private let shownMonths = 2

struct PaycheckPlanSection: View {
    @Environment(AppStore.self) private var store
    let budget: Budget
    let salary: SavedSalary
    let netYearly: Double

    @State private var showYear = false
    @State private var paying: PlanLine?
    @AppStorage(Reminders.budgetKey) private var reminderBudgetId = ""
    @State private var remindersDenied = false

    private var payFrequency: Frequency { salary.inputs.payFrequency }
    private var canSplit: Bool { paychecksPerMonth(payFrequency) > 1 }
    private var splitLabel: String { modeLabel(.split, payFrequency: payFrequency) }
    /// The salary's payday, rolled forward past today.
    private var first: Date? {
        CalendarDay.date(salary.inputs.nextPayday).map { nextPayday(anchor: $0, payFrequency: payFrequency) }
    }
    private var plan: BudgetPlan? {
        first.map {
            planBudget(items: budget.items, goals: budget.goals, mode: budget.mode, setAside: budget.setAside,
                       payments: budget.trackPayments ? budget.payments : [],
                       hiddenSuggestions: budget.hiddenSuggestions, firstPayday: $0, payFrequency: payFrequency, netYearly: netYearly, months: planMonths)
        }
    }

    var body: some View {
        let plan = plan
        Section {
            DatePicker("Next payday", selection: Binding(
                get: { first ?? Date() },
                set: { date in
                    var inputs = salary.inputs
                    inputs.nextPayday = CalendarDay.iso(date)
                    store.updateSalary(id: salary.id, inputs: inputs)
                }
            ), displayedComponents: .date)
            if canSplit {
                Picker("How paychecks cover it", selection: Binding(
                    get: { budgetMode(budget.mode, payFrequency: payFrequency) },
                    set: { mode in store.updateBudget(id: budget.id) { $0.mode = mode } })) {
                    Text(splitLabel).tag(BudgetMode.split)
                    Text("By due date").tag(BudgetMode.dueDate)
                }
                .pickerStyle(.segmented)
            }
            Toggle("Track bills I've paid", isOn: Binding(
                get: { budget.trackPayments },
                set: { on in store.updateBudget(id: budget.id) { $0.trackPayments = on } }))
        } header: {
            Text("Your paychecks")
        } footer: {
            VStack(alignment: .leading, spacing: 4) {
                if canSplit && plan?.mode == .split {
                    Text("The same amount from every paycheck; the \(payFrequency == .weekly ? "5th" : "3rd") paycheck in a month is free.")
                } else if canSplit {
                    Text("Each paycheck pays what's due before the next one.")
                }
                Text("The payday is saved with \(salary.name), shared by all its budgets.")
                if !budget.items.contains(where: { $0.included && !scheduleLabel($0).isEmpty }) {
                    Text("Give bills a due day, a paycheck or a due month to plan them here.")
                }
            }
        }
        .sheet(item: $paying) { line in
            PaymentEditor(line: line, today: CalendarDay.iso(Date())) { amount, paidOn in
                store.savePayment(BillPayment(id: line.payment?.id ?? newId(), itemId: line.item!.id, occurrence: line.occurrence!,
                                              paidOn: paidOn, amount: amount), in: budget.id)
            } onUnpaid: {
                if let payment = line.payment { store.deletePayment(id: payment.id, in: budget.id) }
            }
        }

        if let plan {
            if plan.mode == .split { cashSection(plan.cash) }
            if budget.trackPayments && !plan.unpaid.isEmpty {
                unpaidSection(plan.unpaid)
            } else if !budget.trackPayments, case let due = plan.unpaid.filter({ !$0.overdue }), !due.isEmpty {
                Section {
                    Text("Due before your next payday: " + due.map { "\($0.name) (\(day($0.dueDate)))" }.joined(separator: ", ")
                         + ". Pay these from money you already have.")
                        .font(.footnote)
                }
            }
            if plan.mode == .dueDate { warningsSection(plan) }
            let end = CalendarDay.parts(plan.paychecks.first?.payday ?? Date())
            let shownUntil = CalendarDay.make(end.year, end.month + shownMonths, end.day - 1)
            let shown = plan.paychecks.filter { showYear || $0.payday <= shownUntil }
            ForEach(shown) { paycheckSection($0, mode: plan.mode) }
            if shown.count < plan.paychecks.count || showYear {
                Section {
                    Button(showYear ? "Show less" : "Show the next 12 months") { showYear.toggle() }
                }
            }
            remindersSection
        }
    }

    // MARK: - Sections

    private func cashSection(_ c: CashCheck) -> some View {
        Section {
            LabeledContent("Already set aside") {
                TextField("Optional", value: Binding(
                    get: { budget.setAside },
                    set: { value in store.updateBudget(id: budget.id) { $0.setAside = value.map { max(0, $0) } } }
                ), format: .number.precision(.fractionLength(0...2)))
                .keyboardType(.decimalPad)
                .multilineTextAlignment(.trailing)
            }
            Group {
                if c.cushion == 0 {
                    Label("\(splitLabel) covers every bill on time for the next 12 months.", systemImage: "checkmark.circle.fill")
                        .foregroundStyle(Brand.green)
                } else if !c.entered {
                    Text("To follow this from today, keep at least **\(c.cushion.asCurrency)** set aside now. Without it, the money runs out on \(day(c.lowestOn)) (\(c.lowestWhat)).")
                } else if c.shortBy > 0.005 {
                    Text("**\(c.shortBy.asCurrency) short** on \(day(c.lowestOn)) (\(c.lowestWhat)). Keep \(c.cushion.asCurrency) set aside now, or pay that bill from a paycheck early.")
                        .foregroundStyle(.red)
                } else {
                    Label("Your \(c.start.asCurrency) covers every bill. Lowest balance: \(c.lowest.asCurrency) on \(day(c.lowestOn)).", systemImage: "checkmark.circle.fill")
                        .foregroundStyle(Brand.green)
                }
            }
            .font(.footnote)
        } footer: {
            Text("Money already in the account you pay bills from.")
        }
    }

    private func unpaidSection(_ unpaid: [PlanLine]) -> some View {
        Section {
            ForEach(unpaid) { bill in
                HStack {
                    VStack(alignment: .leading) {
                        Text(bill.name)
                        Text(bill.kind == .window ? "Due in \(month(bill.dueDate))" : "\(bill.overdue ? "Was due" : "Due") \(day(bill.dueDate))")
                            .font(.caption).foregroundStyle(bill.overdue ? .red : .secondary)
                    }
                    Spacer()
                    Text(bill.amount.asCurrency).monospacedDigit()
                    Button("Mark paid") { paying = bill }.buttonStyle(.borderless)
                }
            }
        } header: {
            Text("Not marked paid yet")
        } footer: {
            Text("Due before your next payday, so they come from money you already have.")
        }
    }

    @ViewBuilder
    private func warningsSection(_ plan: BudgetPlan) -> some View {
        let short = plan.paychecks.filter { $0.left < -0.005 }
        if !short.isEmpty || !plan.evenOut.isEmpty || hiddenCount > 0 {
            Section {
                ForEach(short) { p in
                    Text("**\(day(p.payday)) is \((-p.left).asCurrency) short:** its bills are more than its take-home pay. Pay some of them from an earlier paycheck.")
                        .font(.footnote).foregroundStyle(.red)
                }
                ForEach(plan.evenOut) { e in
                    VStack(alignment: .leading, spacing: 6) {
                        Text("**Even out your \(day(e.to)) and \(day(e.from)) paychecks.** \(day(e.from)) covers \(e.before.1.asCurrency) of bills; \(day(e.to)) only \(e.before.0.asCurrency).")
                        Text("Set aside **\(e.amount.asCurrency)** for **\(e.item.name)**\(e.dueDate.map { " (due \(day($0)))" } ?? "") from your \(day(e.to)) paycheck instead, or pay it then.")
                        Text("\(day(e.to)): \(e.before.0.asCurrency) → **\(e.after.0.asCurrency)** · \(day(e.from)): \(e.before.1.asCurrency) → **\(e.after.1.asCurrency)**")
                            .monospacedDigit().foregroundStyle(.secondary)
                        HStack {
                            Button("Set aside from \(day(e.to))") {
                                var item = e.item
                                item.payEarly += 1
                                store.upsertItem(item, in: budget.id)
                            }
                            .buttonStyle(.bordered)
                            Button("Don't suggest", role: .destructive) {
                                store.hideSuggestion(itemId: e.item.id, in: budget.id)
                            }
                            .buttonStyle(.borderless)
                            .accessibilityLabel("Stop suggesting \(e.item.name)")
                        }
                    }
                    .font(.footnote)
                    .swipeActions {
                        Button("Stop suggesting", systemImage: "xmark", role: .destructive) {
                            store.hideSuggestion(itemId: e.item.id, in: budget.id)
                        }
                    }
                }
                if hiddenCount > 0 {
                    Button("Show \(hiddenCount) hidden suggestion\(hiddenCount > 1 ? "s" : "")") {
                        store.updateBudget(id: budget.id) { $0.hiddenSuggestions = [] }
                    }
                    .font(.footnote)
                }
            } header: {
                Text("Even it out")
            }
        }
    }

    /// Hidden suggestions for bills still in the budget.
    private var hiddenCount: Int {
        budget.hiddenSuggestions.filter { id in budget.items.contains { $0.id == id } }.count
    }

    private func paycheckSection(_ p: PlannedPaycheck, mode: BudgetMode) -> some View {
        let bills = p.lines.filter { $0.kind != .spread && $0.kind != .goals }
        let everyday = p.lines.filter { $0.kind == .spread || $0.kind == .goals }
        return Section {
            HStack {
                Text("Set aside")
                Spacer()
                Text(p.setAside.asCurrency).monospacedDigit()
                Text("· \(p.left.asCurrency) left").monospacedDigit().foregroundStyle(p.left < 0 ? .red : .secondary)
            }
            .font(.subheadline)
            if mode == .split && p.extra {
                Text("**Extra paycheck: nothing to set aside.** Ideas: \(freeIdeas).")
                    .font(.footnote).foregroundStyle(Brand.green)
            }
            ForEach(bills) { bill in billRow(bill, payday: p.payday) }
            if !everyday.isEmpty {
                LabeledContent("Everyday spending and goals") {
                    Text(everyday.reduce(0) { $0 + $1.amount }.asCurrency).monospacedDigit()
                }
                .font(.footnote)
                .accessibilityHint(everyday.map(\.name).joined(separator: ", "))
            }
            if bills.isEmpty && everyday.isEmpty {
                Text("No due bills").font(.footnote).foregroundStyle(.secondary)
            }
        } header: {
            Text(p.payday.formatted(.dateTime.weekday(.abbreviated).month(.abbreviated).day()))
        } footer: {
            if mode == .split { Text("Bills from this paycheck: \(p.due.asCurrency)") }
        }
    }

    private func billRow(_ bill: PlanLine, payday: Date) -> some View {
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text(bill.name)
                Text(lineLabel(bill, payday: payday)).font(.caption).foregroundStyle(.secondary)
                if let payment = bill.payment {
                    Text("Paid \(day(CalendarDay.date(payment.paidOn)))\(bill.late ? " (late)" : "")")
                        .font(.caption).foregroundStyle(bill.late ? .red : Brand.green)
                }
            }
            Spacer()
            Text((bill.payment?.amount ?? bill.amount).asCurrency).monospacedDigit()
            if bill.occurrence != nil && budget.trackPayments {
                Button { paying = bill } label: {
                    Image(systemName: bill.payment != nil ? "checkmark.circle.fill" : "circle")
                        .foregroundStyle(bill.payment != nil ? Brand.green : .secondary)
                        .imageScale(.large)
                }
                .buttonStyle(.borderless)
                .accessibilityLabel(bill.payment != nil ? "Payment for \(bill.name)" : "Mark \(bill.name) paid")
            }
        }
    }

    private var remindersSection: some View {
        Section {
            Toggle("Remind me on paydays and due dates", isOn: Binding(
                get: { reminderBudgetId == budget.id },
                set: { on in
                    Task {
                        if on {
                            remindersDenied = !(await Reminders.requestPermission())
                            if !remindersDenied { reminderBudgetId = budget.id }
                        } else {
                            reminderBudgetId = ""
                        }
                        await Reminders.refresh(store: store)
                    }
                }))
        } footer: {
            if remindersDenied {
                Text("Notifications are off for this app. Turn them on in Settings › Notifications.").foregroundStyle(.red)
            } else {
                Text("Reminders follow one budget at a time, and come from this iPhone: nothing is sent anywhere."
                     + (budget.trackPayments ? " Bill reminders have a Mark paid button." : ""))
            }
        }
    }

    // MARK: - Text

    /// "due Feb 1", "2nd paycheck", "possibly this paycheck or Mar 20 (due sometime in March)", "shared by March's paychecks".
    private func lineLabel(_ line: PlanLine, payday: Date) -> String {
        let early = line.early ? " · set aside early" : ""
        switch line.kind {
        case .due: return "due \(day(line.dueDate))\(early)"
        case .paycheck: return paycheckLabel(line.item?.paycheck ?? 1) + early
        case .window:
            let others = line.options.filter { $0 != payday }.map { day($0) }
            return "possibly this paycheck\(others.isEmpty ? "" : " or " + others.joined(separator: " or ")) (due sometime in \(month(line.dueDate)))\(early)"
        case .split: return "shared by \(month(payday))'s paychecks"
        case .spread, .goals: return ""
        }
    }

    /// Ideas for a free paycheck, naming the user's own goals and debts.
    private var freeIdeas: String {
        let goals = budget.goals.filter(\.included).map(\.name)
        let debts = budget.items.filter { $0.included && $0.category == "Debt" }.map(\.name)
        return [
            goals.isEmpty ? "move it to savings" : "put it toward \(goals.prefix(2).joined(separator: " or "))",
            "buy something for yourself",
            debts.first.map { "pay ahead on \($0)" } ?? "pay ahead on a debt",
        ].joined(separator: ", ")
    }

    private func day(_ date: Date?) -> String { date?.formatted(.dateTime.month(.abbreviated).day()) ?? "" }
    private func month(_ date: Date?) -> String { date?.formatted(.dateTime.month(.wide)) ?? "" }
}
