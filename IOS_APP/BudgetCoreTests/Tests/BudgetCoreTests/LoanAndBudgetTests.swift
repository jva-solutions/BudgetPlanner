import Foundation
import Testing
@testable import BudgetCore

@Suite("Loans")
struct LoanTests {
    @Test func replaysRetiredAPI() {
        for c in Shared.json("legacy-amortization.json") {
            let i = c["input"] as! [String: Any]
            let expected = c["payments"] as! [[String: Any]]
            let payments = buildSchedule(principal: i["principalLoan"] as! Double, apr: i["interestRate"] as! Double,
                                         months: i["loanTerms"] as! Int, startDate: "2027-01-01")
            #expect(payments.count == expected.count)
            for (p, old) in zip(payments, expected) {
                #expect(close(p.interest, old["interestPayment"] as! Double))
                #expect(abs(p.principal - (old["principalPayment"] as! Double)) < 0.02)
                #expect(abs(p.balance - (old["loanPrincipalAmount"] as! Double)) < 0.02)
            }
            #expect(payments.last?.balance == 0)
        }
    }

    @Test func zeroPercent() {
        var i = LoanInputs()
        i.loanAmount = 12000
        i.term = 12
        i.termUnit = .months
        i.startDate = "2027-01-01"
        let r = calculateLoan(i)
        #expect(r.monthlyPrincipalAndInterest == 1000)
        #expect(r.payments.count == 12 && r.totalInterest == 0)
    }

    @Test func standardPayment() {
        #expect(monthlyPayment(principal: 200000, apr: 6, months: 360) == 1199.1)
    }

    @Test func extraPaymentsAndEscrow() {
        var i = LoanInputs()
        i.price = 300000
        i.downPayment = .init(mode: .percent, value: 10)
        i.apr = 6
        i.term = 30
        i.startDate = "2027-01-01"
        i.propertyTaxYearly = 3600
        i.insuranceYearly = 1200
        i.pmiRate = 0.5
        i.hoaMonthly = 50
        i.extraMonthly = 200
        let r = calculateLoan(i)
        #expect(r.principal == 270000)
        #expect(r.monthlyPmi == 112.5)
        #expect(close(r.totalMonthly, r.monthlyPrincipalAndInterest + 200 + 300 + 100 + 112.5 + 50))
        #expect(r.payments.count < r.withoutExtraMonths)
        #expect(r.payments.last!.pmi == 0)
    }

    @Test func yearGroupsAndDates() {
        var i = LoanInputs()
        i.loanAmount = 10000
        i.apr = 5
        i.term = 24
        i.termUnit = .months
        i.startDate = "2027-07-31"
        let r = calculateLoan(i)
        #expect(r.years.map(\.year) == [2027, 2028, 2029])
        #expect(r.payments[1].date == "2027-08-31")
        #expect(r.payments[2].date == "2027-09-30")
    }
}

@Suite("Budget")
struct BudgetTests {
    func item(_ name: String, _ amount: Double, _ frequency: Frequency = .monthly, category: String = "Other",
              due: Int? = nil, included: Bool = true) -> BudgetItem {
        BudgetItem(id: name, name: name, amount: amount, frequency: frequency, category: category, dueDay: due, included: included)
    }

    @Test func summary() {
        let s = summarizeBudget(items: [item("Rent", 1300, category: "Housing"), item("Food", 50, .weekly, category: "Food"),
                                        item("Off", 999, included: false)],
                                goals: [], netYearly: 52000, payFrequency: .biWeekly)
        #expect(s.netPerPaycheck == 2000)
        #expect(close(s.leftPerPaycheck, 1300))
        #expect(s.excludedCount == 1 && s.excludedMonthly == 999)
        #expect(s.categories.first?.category == "Housing")
    }

    @Test func goal() {
        let p = planGoal(SavingsGoal(id: "g", name: "Trip", target: 2600, saved: 0, targetDate: "2028-01-01", included: true),
                         today: day("2027-01-01"), payFrequency: .biWeekly)
        #expect(p.paychecksLeft == 26 && p.perPaycheck == 100)
    }

    @Test func paydaySchedules() {
        let until = day("2027-02-28")
        #expect(paydays(from: day("2027-01-01"), payFrequency: .biWeekly, until: until).map(CalendarDay.iso)
                == ["2027-01-01", "2027-01-15", "2027-01-29", "2027-02-12", "2027-02-26"])
        #expect(paydays(from: day("2027-01-15"), payFrequency: .semiMonthly, until: until).map(CalendarDay.iso)
                == ["2027-01-15", "2027-01-31", "2027-02-15", "2027-02-28"])
        #expect(paydays(from: day("2027-01-31"), payFrequency: .monthly, until: day("2027-03-31")).map(CalendarDay.iso)
                == ["2027-01-31", "2027-02-28", "2027-03-31"])
    }

    @Test func billCoverage() {
        let plan = planPaychecks(items: [item("Rent", 1200, due: 1), item("Phone", 60, due: 20)],
                                 firstPayday: day("2027-01-08"), payFrequency: .biWeekly, months: 1)
        #expect(plan.paychecks.map { CalendarDay.iso($0.payday) } == ["2027-01-08", "2027-01-22", "2027-02-05"])
        #expect(plan.paychecks[0].bills.map(\.item.name) == ["Phone"])
        #expect(plan.paychecks[1].bills.map(\.item.name) == ["Rent"])
        #expect(plan.uncovered.map(\.item.name) == ["Rent"])
    }

    @Test func extraPaychecks() {
        #expect(extraPaycheckMonths(firstPayday: day("2027-01-01"), payFrequency: .biWeekly).map { CalendarDay.iso($0.month) }
                == ["2027-01-01", "2027-07-01", "2027-12-01"])
    }
}

@Suite("Backups")
struct BackupTests {
    @Test func readsWebFormatAndMigrates() throws {
        let json = """
        {"app":"budget-planner","schemaVersion":1,
         "salaries":[{"id":"a","name":"Old","inputs":{"annualSalary":40000,"state":"PuertoRico"}}],
         "budgets":[{"id":"b","salaryId":"a","name":"Home","items":[{"id":"i","name":"Rent","amount":900,"frequency":"Monthly","category":"Housing","dueDay":1,"included":true}]},
                    {"id":"c","salaryId":"missing"}],
         "loans":[{"id":"l","name":"Car","inputs":{"loanAmount":20000,"apr":5}}]}
        """
        let file = try parseExport(Data(json.utf8), tax: Shared.tax2026)
        #expect(file.salaries.first?.inputs.state == "PR")
        #expect(file.salaries.first?.inputs.payFrequency == .biWeekly)
        #expect(file.budgets.map(\.id) == ["b"])
        #expect(file.budgets.first?.items.first?.dueDay == 1)
        #expect(file.loans.first?.inputs.term == 5)
    }

    @Test func roundTripsThroughCodable() throws {
        var inputs = SalaryInputs()
        inputs.state = "NY"
        let file = ExportFile(exportedAt: nowISO(), salaries: [SavedSalary(id: "x", name: "Job", inputs: inputs, createdAt: "", updatedAt: "")],
                              budgets: [], loans: [])
        let back = try parseExport(JSONEncoder().encode(file), tax: Shared.tax2026)
        #expect(back.salaries.first?.inputs == inputs)
    }

    @Test func rejectsOtherFiles() {
        #expect(throws: ImportError.notJSON) { try parseExport(Data("nope".utf8), tax: Shared.tax2026) }
        #expect(throws: ImportError.notOurs) { try parseExport(Data(#"{"app":"x"}"#.utf8), tax: Shared.tax2026) }
        #expect(throws: ImportError.tooNew) { try parseExport(Data(#"{"app":"budget-planner","schemaVersion":9}"#.utf8), tax: Shared.tax2026) }
    }
}
