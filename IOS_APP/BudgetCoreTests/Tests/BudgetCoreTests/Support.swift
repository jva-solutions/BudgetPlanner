import Foundation
@testable import BudgetCore

/// Paths into the shared web folders, found relative to this file.
enum Shared {
    static let repo = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .deletingLastPathComponent().deletingLastPathComponent()
    static let webTax = repo.appending(path: "client/public/tax/2026.json")
    static let appTax = repo.appending(path: "IOS_APP/BudgetCalculator/BudgetCalculator/Resources/tax-2026.json")
    static let fixtures = repo.appending(path: "client/src/app/_core/_calc/fixtures")

    static let tax2026: TaxYearData = try! TaxYearData.load(from: Data(contentsOf: webTax))

    static func json(_ name: String) -> [[String: Any]] {
        let data = try! Data(contentsOf: fixtures.appending(path: name))
        return try! JSONSerialization.jsonObject(with: data) as! [[String: Any]]
    }

    /// The 2025 figures the retired API used, so its saved outputs can be replayed.
    static func legacy2025() -> TaxYearData {
        let fed = [(10.0, 0.0), (12, 11925), (22, 48475), (24, 103350), (32, 197300), (35, 250525), (37, 626350)]
            .map { Bracket(rate: $0.0, over: $0.1) }
        let pr = [(0.0, 0.0), (7, 9000), (14, 25000), (25, 41500), (33, 61500)].map { Bracket(rate: $0.0, over: $0.1) }
        func none(_ code: String, _ name: String) -> Jurisdiction {
            Jurisdiction(code: code, name: name, type: .none, federalIncomeTax: true,
                         brackets: .init(single: [], married: []), standardDeduction: .init(single: 0, married: 0),
                         personalExemption: .init(single: 0, married: 0), personalCredit: nil,
                         taxesRetirementContributions: nil, notes: [], source: "", verified: "")
        }
        var puertoRico = none("PR", "Puerto Rico")
        puertoRico.type = .progressive
        puertoRico.federalIncomeTax = false
        puertoRico.brackets = .init(single: pr, married: pr)
        return TaxYearData(
            year: 2025, verified: "", notes: [],
            federal: .init(brackets: .init(single: fed, marriedJoint: fed, headOfHousehold: fed),
                           standardDeduction: .init(single: 15000, marriedJoint: 15000, headOfHousehold: 15000),
                           source: "", verified: ""),
            fica: .init(socialSecurityRate: 6.2, socialSecurityWageBase: 176100, medicareRate: 1.45,
                        additionalMedicareRate: 0.9,
                        additionalMedicareThreshold: .init(single: 200000, marriedJoint: 200000, headOfHousehold: 200000),
                        source: "", verified: ""),
            jurisdictions: ["FL": none("FL", "Florida"), "TX": none("TX", "Texas"), "PR": puertoRico])
    }
}

func close(_ a: Double, _ b: Double, _ tolerance: Double = 0.005) -> Bool { abs(a - b) <= tolerance }

func day(_ iso: String) -> Date { CalendarDay.date(iso)! }
