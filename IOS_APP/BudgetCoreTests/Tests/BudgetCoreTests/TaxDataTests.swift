import Foundation
import Testing
@testable import BudgetCore

@Suite("2026 tax data check")
struct TaxDataTests {
    let tax = Shared.tax2026

    @Test func appCopyMatchesWebFile() throws {
        // The app bundles its own copy; it must never drift from the web's.
        #expect(try Data(contentsOf: Shared.appTax) == Data(contentsOf: Shared.webTax))
    }

    @Test func coversFiftyStatesDCAndPuertoRico() {
        #expect(tax.jurisdictions.count == 52)
        #expect(tax.jurisdictions["PR"]?.federalIncomeTax == false)
        #expect(tax.jurisdictions.values.filter { !$0.federalIncomeTax }.map(\.code) == ["PR"])
    }

    @Test func federalFiguresMatchIRS() {
        #expect(tax.federal.standardDeduction.single == 16100)
        #expect(close(progressiveTax(640600, brackets: tax.federal.brackets.single, jurisdiction: "F").tax, 192979.25))
        #expect(close(progressiveTax(768700, brackets: tax.federal.brackets.marriedJoint, jurisdiction: "F").tax, 206583.5))
        #expect(close(progressiveTax(640600, brackets: tax.federal.brackets.headOfHousehold, jurisdiction: "F").tax, 191171))
        #expect(tax.fica.socialSecurityWageBase == 184500)
    }

    @Test(arguments: Shared.tax2026.jurisdictions.keys.sorted())
    func wellFormed(code: String) {
        let j = tax.jurisdictions[code]!
        #expect(j.code == code)
        for status in [StateFilingStatus.single, .married] {
            let list = j.brackets[status]
            if j.type == .none { #expect(list.isEmpty); continue }
            #expect(!list.isEmpty)
            for (i, b) in list.enumerated() {
                #expect(b.rate >= 0 && b.rate < (code == "PR" ? 35 : 15))
                if i > 0 {
                    #expect(b.over > list[i - 1].over)
                    #expect(b.rate >= list[i - 1].rate)
                }
            }
        }
    }

    @Test func normalizesStateNames() {
        #expect(tax.normalizeStateCode("PuertoRico") == "PR")
        #expect(tax.normalizeStateCode("new york") == "NY")
        #expect(tax.normalizeStateCode("ny") == "NY")
        #expect(tax.normalizeStateCode("Atlantis") == nil)
    }

    @Test func progressiveTaxEdges() {
        let b = [Bracket(rate: 10, over: 0), Bracket(rate: 20, over: 10000), Bracket(rate: 30, over: 50000)]
        #expect(close(progressiveTax(60000, brackets: b, jurisdiction: "X").tax, 12000))
        #expect(progressiveTax(10000, brackets: b, jurisdiction: "X").marginalRate == 20)
        #expect(progressiveTax(0, brackets: b, jurisdiction: "X").marginalRate == 10)
        #expect(progressiveTax(1000, brackets: [Bracket(rate: 2.75, over: 26050)], jurisdiction: "OH").marginalRate == 0)
    }
}
