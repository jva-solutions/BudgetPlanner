//
//  TaxData.swift
//  BudgetCalculator
//
//  Port of client/src/app/_core/_calc/taxData.ts. The JSON in Resources/tax/ is a copy of
//  client/public/tax/ — a test checks they are identical.
//

import Foundation

nonisolated enum FilingStatus: String, Codable, CaseIterable, Identifiable, Sendable {
    case single
    case marriedJoint
    case headOfHousehold

    var id: String { rawValue }

    var label: String {
        switch self {
        case .single: "Single"
        case .marriedJoint: "Married filing jointly"
        case .headOfHousehold: "Head of household"
        }
    }

    /// States publish single and married-joint tables; head of household uses the single table.
    var stateStatus: StateFilingStatus { self == .marriedJoint ? .married : .single }
}

nonisolated enum StateFilingStatus: String, Codable, Sendable {
    case single, married
}

/// One marginal bracket: `rate` (percent) applies to income above `over` up to the next bracket.
nonisolated struct Bracket: Codable, Hashable, Sendable {
    var rate: Double
    var over: Double
}

/// A value per filing status, decoded from `{ "single": ..., "married": ... }`.
nonisolated struct ByStateStatus<Value: Codable & Sendable>: Codable, Sendable {
    var single: Value
    var married: Value
    subscript(status: StateFilingStatus) -> Value { status == .married ? married : single }
}

nonisolated struct ByFilingStatus<Value: Codable & Sendable>: Codable, Sendable {
    var single: Value
    var marriedJoint: Value
    var headOfHousehold: Value
    subscript(status: FilingStatus) -> Value {
        switch status {
        case .single: single
        case .marriedJoint: marriedJoint
        case .headOfHousehold: headOfHousehold
        }
    }
}

nonisolated struct Jurisdiction: Codable, Identifiable, Sendable {
    enum Kind: String, Codable, Sendable { case none, flat, progressive }

    var code: String
    var name: String
    var type: Kind
    /// False only for Puerto Rico, where local-source income is not subject to federal income tax.
    var federalIncomeTax: Bool
    var brackets: ByStateStatus<[Bracket]>
    var standardDeduction: ByStateStatus<Double>
    var personalExemption: ByStateStatus<Double>
    /// A flat credit taken off the tax (some states use this instead of an exemption).
    var personalCredit: ByStateStatus<Double>?
    /// True where 401(k)/403(b) contributions do not reduce state taxable income (Pennsylvania).
    var taxesRetirementContributions: Bool?
    var notes: [String]
    var source: String
    var verified: String

    var id: String { code }
}

nonisolated struct TaxYearData: Codable, Sendable {
    struct Federal: Codable, Sendable {
        var brackets: ByFilingStatus<[Bracket]>
        var standardDeduction: ByFilingStatus<Double>
        var source: String
        var verified: String
    }

    struct Fica: Codable, Sendable {
        var socialSecurityRate: Double
        var socialSecurityWageBase: Double
        var medicareRate: Double
        var additionalMedicareRate: Double
        var additionalMedicareThreshold: ByFilingStatus<Double>
        var source: String
        var verified: String
    }

    var year: Int
    var verified: String
    var notes: [String]
    var federal: Federal
    var fica: Fica
    var jurisdictions: [String: Jurisdiction]

    /// Sorted by name, for pickers.
    var sortedJurisdictions: [Jurisdiction] {
        jurisdictions.values.sorted { $0.name < $1.name }
    }

    static func load(from data: Data) throws -> TaxYearData {
        try JSONDecoder().decode(TaxYearData.self, from: data)
    }

    /// Accepts a postal code, a legacy key like "PuertoRico" or a full name like "New York".
    func normalizeStateCode(_ value: String) -> String? {
        let trimmed = value.trimmingCharacters(in: .whitespaces)
        if jurisdictions[trimmed.uppercased()] != nil { return trimmed.uppercased() }
        let legacy = ["PuertoRico": "PR", "Florida": "FL", "Texas": "TX"]
        if let code = legacy[trimmed] { return code }
        let squash = { (s: String) in s.lowercased().replacingOccurrences(of: " ", with: "") }
        return jurisdictions.values.first { squash($0.name) == squash(trimmed) }?.code
    }
}
