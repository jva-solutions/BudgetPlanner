//
//  ProgressiveTax.swift
//  BudgetCalculator
//
//  Port of client/src/app/_core/_calc/progressiveTax.ts.
//

import Foundation

nonisolated struct BracketRow: Hashable, Sendable {
    var jurisdiction: String
    var from: Double
    /// nil for the top bracket.
    var to: Double?
    var rate: Double
    var amountInBracket: Double
    var tax: Double
}

nonisolated struct ProgressiveTaxResult: Sendable {
    var tax: Double
    /// Percent rate on the next dollar of taxable income.
    var marginalRate: Double
    var rows: [BracketRow]
}

/// Tax on `taxableIncome` under marginal brackets. Income below the first bracket's `over` is
/// untaxed, which is how tables that start above $0 (Delaware, Ohio...) are meant to be read.
nonisolated func progressiveTax(_ taxableIncome: Double, brackets: [Bracket], jurisdiction: String) -> ProgressiveTaxResult {
    let income = max(0, taxableIncome)
    let sorted = brackets.sorted { $0.over < $1.over }
    var rows: [BracketRow] = []
    var tax = 0.0
    var marginalRate = 0.0

    for (index, bracket) in sorted.enumerated() {
        let to = index + 1 < sorted.count ? sorted[index + 1].over : nil
        if bracket.over <= income {
            marginalRate = bracket.rate
        }
        guard income > bracket.over else { continue }
        let amount = min(income, to ?? .infinity) - bracket.over
        let bracketTax = amount * bracket.rate / 100
        tax += bracketTax
        rows.append(BracketRow(jurisdiction: jurisdiction, from: bracket.over, to: to, rate: bracket.rate,
                               amountInBracket: amount, tax: bracketTax))
    }
    return ProgressiveTaxResult(tax: tax, marginalRate: marginalRate, rows: rows)
}
