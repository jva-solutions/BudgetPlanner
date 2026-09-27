//
//  ContentView.swift
//  BudgetCalculator
//
//  Created by Jonathan Velazquez on 9/18/26.
//
//  The app shell — Swift equivalent of app.routes.ts plus the <mat-sidenav> in
//  _shared/navigation/navigation.component.html.
//

import SwiftUI

struct ContentView: View {

    var body: some View {
        // The web app uses a side drawer with five nav items. On iPhone the equivalent is
        // a TabView: tabs along the bottom, each owning its own NavigationStack and its own
        // navigation history.
        //
        // This is also where the routing comparison stops being one-to-one. Angular's
        // router matches a URL to a component and destroys the previous one. A TabView
        // keeps every tab alive — switch away and back, and the scroll position, entered
        // text and loaded results are all still there. No route params, no guards, no
        // resolvers; just views that exist.
        TabView {
            // The trailing-closure-plus-`Tab` form. Each tab's content is a full screen.
            Tab("Amortization", systemImage: "chart.line.uptrend.xyaxis") {
                AmortizationView()
            }

            // Remaining screens from app.routes.ts, to port next. They map to these tabs:
            //
            //   Tab("Home",    systemImage: "house")            { HomeView() }
            //   Tab("Budget",  systemImage: "creditcard")       { BudgetView() }
            //   Tab("Salary",  systemImage: "wallet.bifold")    { SalaryCalculatorView() }
            //   Tab("Taxes",   systemImage: "building.columns") { TaxBracketsView() }
            //
            // Each one is a new folder under Features/ alongside Amortization/, plus a
            // service in Services/ mirroring the matching *.service.ts. The Models,
            // Networking and Formatting files already handle everything they need — the
            // generic `APIClient.get` works for any Decodable, so no networking code has
            // to be written again.
        }
    }
}

#Preview {
    ContentView()
}
