//
//  BudgetCalculatorApp.swift
//  BudgetCalculator
//
//  Created by Jonathan Velazquez on 9/18/26.
//

import SwiftUI
import UserNotifications

@main
struct BudgetCalculatorApp: App {
    /// One store for the whole app, handed to every screen through the environment —
    /// the Swift version of an Angular `providedIn: 'root'` service.
    @State private var store: AppStore
    /// Kept for the app's lifetime: the notification center only holds it weakly.
    private let reminderDelegate: ReminderDelegate
    @Environment(\.scenePhase) private var scenePhase

    init() {
        let store = AppStore()
        _store = State(initialValue: store)
        // Set before launch finishes, so a Mark paid tap that opens the app is not missed.
        reminderDelegate = ReminderDelegate(store: store)
        UNUserNotificationCenter.current().delegate = reminderDelegate
        Reminders.registerCategories()
    }

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(store)
        }
        .onChange(of: scenePhase) { _, phase in
            // Paydays roll forward and bills get paid elsewhere: rebuild reminders when the app opens.
            if phase == .active { Task { await Reminders.refresh(store: store) } }
        }
    }
}
