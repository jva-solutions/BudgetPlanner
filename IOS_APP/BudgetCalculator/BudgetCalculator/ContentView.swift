//
//  ContentView.swift
//  BudgetCalculator
//
//  The app shell — Swift equivalent of app.routes.ts plus the side navigation. Each tab keeps
//  its own state while you switch between them.
//

import SwiftUI

struct ContentView: View {
    @Environment(AppStore.self) private var store
    /// Reopens on the tab you used last.
    @AppStorage("selectedTab") private var selectedTab = "salary"

    var body: some View {
        TabView(selection: $selectedTab) {
            Tab("Salary", systemImage: "wallet.bifold", value: "salary") { SalaryView() }
            Tab("Budget", systemImage: "creditcard", value: "budget") { BudgetView() }
            Tab("Loans", systemImage: "house", value: "loans") { LoanView() }
            Tab("Taxes", systemImage: "building.columns", value: "taxes") { TaxBracketsView() }
            Tab("Your data", systemImage: "lock.shield", value: "data") { DataView() }
        }
        .tint(Brand.green)
        // Any change to a budget or salary (from any tab) can move a reminder.
        .onChange(of: store.budgets) { Task { await Reminders.refresh(store: store) } }
        .onChange(of: store.salaries) { Task { await Reminders.refresh(store: store) } }
        .overlay(alignment: .top) {
            if let error = store.storageError {
                Text(error)
                    .font(.footnote)
                    .padding(8)
                    .background(.red.opacity(0.9), in: RoundedRectangle(cornerRadius: 8))
                    .foregroundStyle(.white)
                    .padding()
            }
        }
    }
}

#Preview {
    ContentView().environment(AppStore(fileURL: URL.temporaryDirectory.appending(path: "preview.json")))
}
