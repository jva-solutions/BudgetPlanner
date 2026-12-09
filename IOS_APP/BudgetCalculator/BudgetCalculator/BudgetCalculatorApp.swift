//
//  BudgetCalculatorApp.swift
//  BudgetCalculator
//
//  Created by Jonathan Velazquez on 9/18/26.
//

import SwiftUI

@main
struct BudgetCalculatorApp: App {
    /// One store for the whole app, handed to every screen through the environment —
    /// the Swift version of an Angular `providedIn: 'root'` service.
    @State private var store = AppStore()

    var body: some Scene {
        WindowGroup {
            ContentView()
                .environment(store)
        }
    }
}
