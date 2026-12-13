//
//  Salary.swift
//  BudgetCalculator
//
//  Port of client/src/app/_core/_calc/salary.ts. Same inputs, same order of operations,
//  same results — the tests replay the web app's fixtures to prove it.
//

import Foundation

/// A deduction typed either as a percent of gross pay or as dollars per paycheck.
nonisolated struct DeductionAmount: Codable, Hashable, Sendable {
    enum Mode: String, Codable, CaseIterable, Sendable { case percent, amount }
    var mode: Mode
    var value: Double
}

nonisolated struct SalaryInputs: Codable, Hashable, Sendable {
    enum PayType: String, Codable, CaseIterable, Sendable { case salary, hourly }

    var payType: PayType = .salary
    var annualSalary: Double = 0
    var hourlyRate: Double = 0
    /// Average regular hours per week.
    var hoursPerWeek: Double = 40
    /// Average overtime hours per week.
    var overtimeHoursPerWeek: Double = 0
    var overtimeMultiplier: Double = 1.5
    var payFrequency: Frequency = .biWeekly
    var filingStatus: FilingStatus = .single
    /// Postal code, e.g. "NY" or "PR".
    var state: String = "FL"
    /// Puerto Rico only: income from US (mainland) sources is subject to federal income tax.
    var usSourceIncome: Bool = false
    /// Pre-tax, Section 125: lowers income tax and Social Security/Medicare wages.
    var medical = DeductionAmount(mode: .amount, value: 0)
    /// Pre-tax, Section 125.
    var dentalVision = DeductionAmount(mode: .amount, value: 0)
    /// Pre-tax 401(k)/403(b): lowers income tax but not Social Security/Medicare wages.
    var retirement = DeductionAmount(mode: .percent, value: 0)
    /// After-tax Roth 401(k).
    var roth = DeductionAmount(mode: .percent, value: 0)
    /// Any other after-tax deduction.
    var other = DeductionAmount(mode: .amount, value: 0)
    var otherLabel: String = ""
    /// A payday (yyyy-mm-dd), or "" if not given. Plans which paycheck pays each bill in every
    /// budget built on this salary. A past date is rolled forward by the pay schedule.
    var nextPayday: String = ""
}

nonisolated struct SalaryLine: Identifiable, Hashable, Sendable {
    enum Kind: Sendable { case gross, pretax, tax, posttax, net }
    var id: String
    var label: String
    var yearly: Double
    var perPaycheck: Double
    var kind: Kind
}

nonisolated struct SalaryResult: Sendable {
    struct Marginal: Hashable, Sendable {
        var federal: Double
        var state: Double
        var fica: Double
        var total: Double { federal + state + fica }
    }

    var taxYear: Int
    var payFrequency: Frequency
    var periodsPerYear: Double
    var jurisdiction: Jurisdiction
    var grossYearly: Double
    var regularYearly: Double
    var overtimeYearly: Double
    var medical: Double
    var dentalVision: Double
    var retirement: Double
    var roth: Double
    var other: Double
    var federalTaxableIncome: Double
    var stateTaxableIncome: Double
    var ficaWages: Double
    var federalIncomeTax: Double
    var federalApplies: Bool
    var stateIncomeTaxBeforeCredit: Double
    var stateCredit: Double
    var stateIncomeTax: Double
    var socialSecurity: Double
    var medicare: Double
    var additionalMedicare: Double
    var totalTax: Double
    var netYearly: Double
    var netPerPaycheck: Double
    /// Percent of gross paid in tax (income + FICA).
    var effectiveRate: Double
    var marginal: Marginal
    var federalRows: [BracketRow]
    var stateRows: [BracketRow]
    var lines: [SalaryLine]
    /// Things the estimate leaves out for this situation.
    var notices: [String]
}

nonisolated enum SalaryError: Error, Equatable {
    case unknownState(String)
}

nonisolated func grossYearlyPay(_ inputs: SalaryInputs) -> (regular: Double, overtime: Double, total: Double) {
    if inputs.payType == .salary {
        let regular = max(0, inputs.annualSalary)
        return (regular, 0, regular)
    }
    let rate = max(0, inputs.hourlyRate)
    let regular = rate * max(0, inputs.hoursPerWeek) * 52
    let overtime = rate * max(0, inputs.overtimeMultiplier) * max(0, inputs.overtimeHoursPerWeek) * 52
    return (regular, overtime, regular + overtime)
}

/// Yearly dollars for a deduction, never more than gross pay.
nonisolated func deductionYearly(_ amount: DeductionAmount, grossYearly: Double, periodsPerYear: Double) -> Double {
    let value = max(0, amount.value.isFinite ? amount.value : 0)
    let yearly = amount.mode == .percent ? grossYearly * value / 100 : value * periodsPerYear
    return min(yearly, grossYearly)
}

nonisolated func calculateSalary(_ inputs: SalaryInputs, data: TaxYearData) throws -> SalaryResult {
    guard let jurisdiction = data.jurisdictions[inputs.state] else {
        throw SalaryError.unknownState(inputs.state)
    }
    let periods = inputs.payFrequency.periodsPerYear
    let status = inputs.filingStatus
    let sStatus = status.stateStatus
    let gross = grossYearlyPay(inputs)
    let grossYearly = gross.total

    // Deductions are taken in this order, each capped at what is left, so they can never exceed pay.
    var remaining = grossYearly
    func take(_ amount: DeductionAmount) -> Double {
        let value = min(deductionYearly(amount, grossYearly: grossYearly, periodsPerYear: periods), remaining)
        remaining -= value
        return value
    }
    let medical = take(inputs.medical)
    let dentalVision = take(inputs.dentalVision)
    let retirement = take(inputs.retirement)
    let section125 = medical + dentalVision

    // Federal income tax
    let federalApplies = jurisdiction.federalIncomeTax || inputs.usSourceIncome
    let federalTaxableIncome = max(0, grossYearly - section125 - retirement - data.federal.standardDeduction[status])
    let federal = progressiveTax(federalTaxableIncome, brackets: data.federal.brackets[status], jurisdiction: "Federal")
    let federalIncomeTax = federalApplies ? federal.tax : 0

    // State income tax
    let stateRetirement = jurisdiction.taxesRetirementContributions == true ? 0 : retirement
    let stateTaxableIncome = jurisdiction.type == .none ? 0 : max(0,
        grossYearly - section125 - stateRetirement
        - jurisdiction.standardDeduction[sStatus]
        - jurisdiction.personalExemption[sStatus])
    let state = jurisdiction.type == .none
        ? ProgressiveTaxResult(tax: 0, marginalRate: 0, rows: [])
        : progressiveTax(stateTaxableIncome, brackets: jurisdiction.brackets[sStatus], jurisdiction: jurisdiction.name)
    let stateCredit = min(state.tax, jurisdiction.personalCredit?[sStatus] ?? 0)
    let stateIncomeTax = state.tax - stateCredit

    // Social Security and Medicare: Section 125 premiums are exempt, 401(k) contributions are not.
    let ficaWages = max(0, grossYearly - section125)
    let fica = data.fica
    let socialSecurity = min(ficaWages, fica.socialSecurityWageBase) * fica.socialSecurityRate / 100
    let medicareBase = ficaWages * fica.medicareRate / 100
    let threshold = fica.additionalMedicareThreshold[status]
    let additionalMedicare = max(0, ficaWages - threshold) * fica.additionalMedicareRate / 100
    let medicare = medicareBase + additionalMedicare

    // After-tax deductions come out of what is left after tax, so take-home never goes below 0.
    let totalTax = federalIncomeTax + stateIncomeTax + socialSecurity + medicare
    remaining = max(0, remaining - totalTax)
    let roth = take(inputs.roth)
    let other = take(inputs.other)

    let netYearly = grossYearly - section125 - retirement - roth - other - totalTax

    let ficaMarginal = (ficaWages < fica.socialSecurityWageBase ? fica.socialSecurityRate : 0)
        + fica.medicareRate + (ficaWages >= threshold ? fica.additionalMedicareRate : 0)
    let marginal = SalaryResult.Marginal(
        federal: federalApplies ? federal.marginalRate : 0,
        state: jurisdiction.type == .none ? 0 : state.marginalRate,
        fica: ficaMarginal)

    func line(_ id: String, _ label: String, _ yearly: Double, _ kind: SalaryLine.Kind) -> SalaryLine {
        SalaryLine(id: id, label: label, yearly: yearly, perPaycheck: yearly / periods, kind: kind)
    }
    let otherLabel = inputs.otherLabel.trimmingCharacters(in: .whitespaces)
    let lines = [
        line("gross", "Gross pay", grossYearly, .gross),
        line("medical", "Medical", medical, .pretax),
        line("dentalVision", "Dental & vision", dentalVision, .pretax),
        line("retirement", "401(k) / 403(b)", retirement, .pretax),
        line("federal", "Federal income tax", federalIncomeTax, .tax),
        line("state", "\(jurisdiction.name) income tax", stateIncomeTax, .tax),
        line("socialSecurity", "Social Security", socialSecurity, .tax),
        line("medicare", "Medicare", medicare, .tax),
        line("roth", "Roth 401(k)", roth, .posttax),
        line("other", otherLabel.isEmpty ? "Other" : otherLabel, other, .posttax),
        line("net", "Take-home pay", netYearly, .net),
    ].filter { [.gross, .net, .tax].contains($0.kind) || $0.yearly > 0 }

    var notices = jurisdiction.notes
    if status == .headOfHousehold && jurisdiction.type != .none {
        notices.append("State tax uses the single-filer table for head of household.")
    }
    if inputs.state == "PR" && inputs.usSourceIncome {
        notices.append("Federal income tax is shown in full; the Puerto Rico credit for tax paid to the US is not calculated.")
    }

    return SalaryResult(
        taxYear: data.year,
        payFrequency: inputs.payFrequency,
        periodsPerYear: periods,
        jurisdiction: jurisdiction,
        grossYearly: grossYearly,
        regularYearly: gross.regular,
        overtimeYearly: gross.overtime,
        medical: medical, dentalVision: dentalVision, retirement: retirement, roth: roth, other: other,
        federalTaxableIncome: federalTaxableIncome,
        stateTaxableIncome: stateTaxableIncome,
        ficaWages: ficaWages,
        federalIncomeTax: federalIncomeTax,
        federalApplies: federalApplies,
        stateIncomeTaxBeforeCredit: state.tax,
        stateCredit: stateCredit,
        stateIncomeTax: stateIncomeTax,
        socialSecurity: socialSecurity,
        medicare: medicare,
        additionalMedicare: additionalMedicare,
        totalTax: totalTax,
        netYearly: netYearly,
        netPerPaycheck: netYearly / periods,
        effectiveRate: grossYearly > 0 ? totalTax / grossYearly * 100 : 0,
        marginal: marginal,
        federalRows: federalApplies ? federal.rows : [],
        stateRows: state.rows,
        lines: lines,
        notices: notices)
}
