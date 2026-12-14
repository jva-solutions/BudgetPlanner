//
//  Reminders.swift
//  BudgetCalculator
//
//  Payday and bill reminders as local notifications: scheduled on the phone from the budget
//  plan, so nothing is sent anywhere and they work offline. iOS keeps at most 64 pending
//  notifications per app, so only the next `limit` are scheduled; they are rebuilt whenever the
//  budget or salary changes and when the app comes to the front.
//

import Foundation
import UserNotifications

enum Reminders {
    /// The budget reminders follow, in UserDefaults; empty when reminders are off.
    nonisolated static let budgetKey = "reminders.budgetId"
    nonisolated static let billCategory = "bill"
    nonisolated static let markPaidAction = "markPaid"
    /// Below iOS's 64, leaving room in case a rebuild overlaps one being delivered.
    private static let limit = 60
    /// Reminders arrive at 9 in the morning.
    private static let hour = 9
    /// A couple of months is plenty: the list is rebuilt every time the app opens.
    private static let months = 3

    /// Adds the Mark paid button to bill reminders. Called once at launch.
    static func registerCategories() {
        let markPaid = UNNotificationAction(identifier: markPaidAction, title: "Mark paid", options: [])
        UNUserNotificationCenter.current().setNotificationCategories([
            UNNotificationCategory(identifier: billCategory, actions: [markPaid], intentIdentifiers: []),
        ])
    }

    static func requestPermission() async -> Bool {
        (try? await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])) ?? false
    }

    /// Replaces the scheduled reminders with the next ones for the chosen budget, or removes them all when reminders are off.
    @MainActor
    static func refresh(store: AppStore) async {
        let center = UNUserNotificationCenter.current()
        center.removeAllPendingNotificationRequests()
        let id = UserDefaults.standard.string(forKey: budgetKey) ?? ""
        guard !id.isEmpty, let budget = store.budgets.first(where: { $0.id == id }),
              let salary = store.salary(id: budget.salaryId), let result = store.result(for: salary),
              let anchor = CalendarDay.date(salary.inputs.nextPayday) else { return }
        let payFrequency = salary.inputs.payFrequency
        let plan = planBudget(items: budget.items, goals: budget.goals, mode: budget.mode, setAside: budget.setAside,
                              payments: budget.trackPayments ? budget.payments : [], firstPayday: nextPayday(anchor: anchor, payFrequency: payFrequency),
                              payFrequency: payFrequency, netYearly: result.netYearly, months: months)
        for request in requests(plan, budgetId: budget.id, tracking: budget.trackPayments).prefix(limit) {
            try? await center.add(request)
        }
    }

    /// Payday reminders (what to set aside and which bills it pays) and a reminder on each bill's
    /// due date not marked paid (the first paycheck that could pay a bill due sometime in a month).
    /// Without tracking, bill reminders have no Mark paid button.
    private static func requests(_ plan: BudgetPlan, budgetId: String, tracking: Bool) -> [UNNotificationRequest] {
        var dated: [(date: Date, request: UNNotificationRequest)] = []
        func add(_ id: String, _ date: Date, _ content: UNMutableNotificationContent) {
            let p = CalendarDay.parts(date)
            let components = DateComponents(year: p.year, month: p.month, day: p.day, hour: hour)
            guard let fire = CalendarDay.calendar.date(from: components), fire > Date() else { return }
            content.sound = .default
            let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: false)
            dated.append((fire, UNNotificationRequest(identifier: id, content: content, trigger: trigger)))
        }
        func billContent(_ bill: PlanLine, title: String) -> UNMutableNotificationContent {
            let content = UNMutableNotificationContent()
            content.title = title
            guard tracking else { return content }
            content.body = "Tap Mark paid once it's paid."
            content.categoryIdentifier = billCategory
            content.userInfo = ["budgetId": budgetId, "itemId": bill.item?.id ?? "", "occurrence": bill.occurrence ?? "", "amount": bill.amount]
            return content
        }

        for p in plan.paychecks {
            let bills = p.lines.filter { $0.payment == nil && $0.occurrence != nil }
            let content = UNMutableNotificationContent()
            content.title = plan.mode == .split && p.extra ? "Payday: extra paycheck, nothing to set aside" : "Payday: set aside \(p.setAside.asCurrency)"
            content.body = bills.isEmpty ? "No bills due from this paycheck."
                : "Bills from this paycheck: " + bills.map { "\($0.name) \($0.amount.asCurrency)" }.joined(separator: ", ")
            add("payday-\(CalendarDay.iso(p.payday))", p.payday, content)
            for bill in bills {
                let window = bill.kind == .window
                add("bill-\(bill.item?.id ?? "")-\(bill.occurrence ?? "")", window ? bill.options.first ?? p.payday : bill.dueDate ?? p.payday,
                    billContent(bill, title: window ? "\(bill.name) is due this month (\(bill.amount.asCurrency))"
                                                    : "\(bill.name) is due today (\(bill.amount.asCurrency))"))
            }
        }
        for bill in plan.unpaid where !bill.overdue {
            add("bill-\(bill.item?.id ?? "")-\(bill.occurrence ?? "")", bill.dueDate ?? Date(),
                billContent(bill, title: "\(bill.name) is due today (\(bill.amount.asCurrency))"))
        }
        return dated.sorted { $0.date < $1.date }.map(\.request)
    }
}

/// Shows reminders while the app is open and handles the Mark paid button.
final class ReminderDelegate: NSObject, UNUserNotificationCenterDelegate {
    private let store: AppStore

    init(store: AppStore) {
        self.store = store
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification) async
        -> UNNotificationPresentationOptions {
        [.banner, .list, .sound]
    }

    nonisolated func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse) async {
        guard response.actionIdentifier == Reminders.markPaidAction else { return }
        let info = response.notification.request.content.userInfo
        guard let budgetId = info["budgetId"] as? String, let itemId = info["itemId"] as? String, !itemId.isEmpty,
              let occurrence = info["occurrence"] as? String, !occurrence.isEmpty, let amount = info["amount"] as? Double else { return }
        await MainActor.run {
            store.savePayment(BillPayment(id: newId(), itemId: itemId, occurrence: occurrence, paidOn: CalendarDay.iso(Date()), amount: amount),
                              in: budgetId)
        }
        await Reminders.refresh(store: store)
    }
}
