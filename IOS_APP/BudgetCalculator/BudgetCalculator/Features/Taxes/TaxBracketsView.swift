//
//  TaxBracketsView.swift
//  BudgetCalculator
//
//  Swift equivalent of tax-brackets.component.
//

import SwiftUI

struct TaxBracketsView: View {
    @Environment(AppStore.self) private var store
    @State private var status: FilingStatus = .single
    @State private var state = "FL"

    private var tax: TaxYearData { store.tax }
    private var jurisdiction: Jurisdiction { tax.jurisdictions[state] ?? tax.sortedJurisdictions[0] }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    Picker("Filing status", selection: $status) {
                        ForEach(FilingStatus.allCases) { Text($0.label).tag($0) }
                    }
                    Picker("State or territory", selection: $state) {
                        ForEach(tax.sortedJurisdictions) { Text($0.name).tag($0.code) }
                    }
                } footer: {
                    Text("\(String(tax.year)) tax year. Each rate applies only to the part of taxable income inside its band.")
                }

                Section {
                    if !jurisdiction.federalIncomeTax {
                        Text("Puerto Rico residents do not pay federal income tax on Puerto Rico-source income. These rates apply only to US-source income.")
                            .font(.footnote)
                    }
                    BracketTable(brackets: tax.federal.brackets[status])
                    AmountRow(label: "Standard deduction", value: tax.federal.standardDeduction[status])
                } header: {
                    Text("Federal · \(status.label)")
                } footer: {
                    SourceLine(name: "IRS Rev. Proc. 2025-32", url: tax.federal.source, verified: tax.federal.verified)
                }

                Section {
                    let s = status.stateStatus
                    switch jurisdiction.type {
                    case .none:
                        Text("No income tax on wages")
                    case .flat, .progressive:
                        BracketTable(brackets: jurisdiction.brackets[s])
                        LabeledContent("Standard deduction", value: jurisdiction.standardDeduction[s] > 0 ? jurisdiction.standardDeduction[s].asCurrencyRounded : "None")
                        LabeledContent("Personal exemption", value: jurisdiction.personalExemption[s] > 0 ? jurisdiction.personalExemption[s].asCurrencyRounded : "None")
                        if let credit = jurisdiction.personalCredit { AmountRow(label: "Personal credit", value: credit[s]) }
                    }
                    ForEach(jurisdiction.notes, id: \.self) { Text($0).font(.footnote) }
                } header: {
                    Text(jurisdiction.type == .progressive
                         ? "\(jurisdiction.name) · \(status.stateStatus == .married ? "married" : "single") table"
                         : jurisdiction.name)
                } footer: {
                    SourceLine(name: jurisdiction.code == "PR" ? "PwC Worldwide Tax Summaries" : "Tax Foundation, 2026 state rates",
                               url: jurisdiction.source, verified: jurisdiction.verified)
                }

                Section {
                    LabeledContent("Social Security", value: "\(tax.fica.socialSecurityRate.asPercent) up to \(tax.fica.socialSecurityWageBase.asCurrencyRounded)")
                    LabeledContent("Medicare", value: "\(tax.fica.medicareRate.asPercent) of all wages")
                    LabeledContent("Additional Medicare", value: "\(tax.fica.additionalMedicareRate.asPercent) above \(tax.fica.additionalMedicareThreshold[status].asCurrencyRounded)")
                    ForEach(tax.notes, id: \.self) { Text($0).font(.footnote) }
                } header: {
                    Text("Social Security and Medicare")
                } footer: {
                    SourceLine(name: "Social Security Administration", url: tax.fica.source, verified: tax.fica.verified)
                }
            }
            .navigationTitle("Tax brackets")
        }
    }
}

private struct BracketTable: View {
    let brackets: [Bracket]

    private var rows: [(from: Double, to: Double?, rate: Double)] {
        let sorted = brackets.sorted { $0.over < $1.over }
        var rows = sorted.enumerated().map { i, b in (b.over, i + 1 < sorted.count ? sorted[i + 1].over : nil, b.rate) }
        if let first = sorted.first, first.over > 0 { rows.insert((0, first.over, 0), at: 0) }
        return rows
    }

    var body: some View {
        ForEach(rows, id: \.from) { row in
            LabeledContent {
                Text(row.rate.asPercent).monospacedDigit()
            } label: {
                Text(row.to.map { "\(row.from.asCurrencyRounded) – \($0.asCurrencyRounded)" } ?? "\(row.from.asCurrencyRounded) and up")
                    .monospacedDigit()
            }
        }
    }
}

private struct SourceLine: View {
    let name: String
    let url: String
    let verified: String

    var body: some View {
        // Built as an AttributedString: markdown inside an interpolated Text is not parsed reliably.
        var linked = AttributedString(name)
        linked.link = URL(string: url)
        return Text("Source: ") + Text(linked) + Text(" · checked \(verified)")
    }
}
