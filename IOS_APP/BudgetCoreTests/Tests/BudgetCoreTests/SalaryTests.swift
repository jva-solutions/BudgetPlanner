import Foundation
import Testing
@testable import BudgetCore

@Suite("Salary")
struct SalaryTests {
    let tax = Shared.tax2026

    @Test func replaysRetiredAPI() throws {
        let data = Shared.legacy2025()
        let states = ["Florida": "FL", "Texas": "TX", "PuertoRico": "PR"]
        for c in Shared.json("legacy-salary.json") {
            let i = c["input"] as! [String: Any], o = c["output"] as! [String: Any]
            let gross = i["grossYearlyPay"] as! Double, med = i["medicalPercent"] as! Double
            var inputs = SalaryInputs()
            inputs.annualSalary = gross
            inputs.payFrequency = Frequency(rawValue: i["payFrequency"] as! String)!
            inputs.state = states[i["state"] as! String]!
            inputs.medical = DeductionAmount(mode: .percent, value: med)
            inputs.retirement = DeductionAmount(mode: .percent, value: i["retirementPercent"] as! Double)
            let r = try calculateSalary(inputs, data: data)

            #expect(close(r.federalIncomeTax, o["federalIncomeTax"] as! Double))
            #expect(close(r.stateIncomeTax, o["stateIncomeTax"] as! Double))
            // The API charged Social Security and Medicare on medical premiums; this app does not.
            let medical = gross * med / 100
            let ss = min(gross, 176100) * 0.062 - min(gross - medical, 176100) * 0.062
            let mc = medical * 0.0145 + max(0, gross - 200000) * 0.009 - max(0, gross - medical - 200000) * 0.009
            #expect(close(r.socialSecurity, (o["socialSecurityTax"] as! Double) - ss))
            #expect(close(r.medicare, (o["medicareTax"] as! Double) - mc))
            #expect(close(r.netYearly, (o["netYearlyPay"] as! Double) + ss + mc))
        }
    }

    @Test func floridaByHand() throws {
        var i = SalaryInputs()
        i.annualSalary = 60000
        let r = try calculateSalary(i, data: tax)
        #expect(r.federalTaxableIncome == 43900)
        #expect(close(r.federalIncomeTax, 5020))
        #expect(close(r.netYearly, 50390))
        #expect(close(r.netPerPaycheck, 1938.08))
        #expect(close(r.marginal.total, 19.65))
    }

    @Test func virginiaDeductionAndExemption() throws {
        var i = SalaryInputs()
        i.annualSalary = 50000
        i.state = "VA"
        let r = try calculateSalary(i, data: tax)
        #expect(r.stateTaxableIncome == 50000 - 8750 - 930)
        #expect(close(r.stateIncomeTax, 60 + 60 + 600 + 0.0575 * 23320))
    }

    @Test func medicalLowersFicaButRetirementDoesNot() throws {
        var i = SalaryInputs()
        i.annualSalary = 70000
        i.state = "TX"
        i.medical = .init(mode: .amount, value: 100)
        i.retirement = .init(mode: .percent, value: 10)
        let r = try calculateSalary(i, data: tax)
        #expect(r.ficaWages == 67400)
        #expect(r.federalTaxableIncome == 70000 - 2600 - 7000 - 16100)
    }

    @Test func pennsylvaniaTaxesRetirement() throws {
        var i = SalaryInputs()
        i.annualSalary = 50000
        i.state = "PA"
        i.retirement = .init(mode: .percent, value: 10)
        #expect(close(try calculateSalary(i, data: tax).stateIncomeTax, 1535))
    }

    @Test func puertoRico() throws {
        var i = SalaryInputs()
        i.annualSalary = 40000
        i.state = "PR"
        let local = try calculateSalary(i, data: tax)
        #expect(local.federalIncomeTax == 0)
        #expect(close(local.stateIncomeTax, 1120 + 1610))
        i.usSourceIncome = true
        #expect(try calculateSalary(i, data: tax).federalIncomeTax > 0)
    }

    @Test func hourlyWithOvertime() {
        var i = SalaryInputs()
        i.payType = .hourly
        i.hourlyRate = 20
        i.overtimeHoursPerWeek = 5
        let g = grossYearlyPay(i)
        #expect(g.regular == 41600 && g.overtime == 7800)
    }

    @Test func everyJurisdictionAndStatus() throws {
        for code in tax.jurisdictions.keys {
            for status in FilingStatus.allCases {
                var i = SalaryInputs()
                i.annualSalary = 85000
                i.state = code
                i.filingStatus = status
                let r = try calculateSalary(i, data: tax)
                #expect(r.netYearly > 0 && r.netYearly < 85000, "\(code) \(status)")
            }
        }
    }

    @Test func afterTaxDeductionsComeFromWhatIsLeftAfterTax() throws {
        var i = SalaryInputs()
        i.annualSalary = 50000
        i.roth = .init(mode: .percent, value: 100)
        i.other = .init(mode: .amount, value: 500)
        let r = try calculateSalary(i, data: tax)
        #expect(close(r.roth, 50000 - r.totalTax))
        #expect(r.other == 0)
        #expect(close(r.netYearly, 0))
    }

    @Test func unknownStateThrows() {
        var i = SalaryInputs()
        i.state = "ZZ"
        #expect(throws: SalaryError.unknownState("ZZ")) { try calculateSalary(i, data: tax) }
    }
}
