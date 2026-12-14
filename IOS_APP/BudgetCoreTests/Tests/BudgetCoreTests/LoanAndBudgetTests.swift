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
              due: Int? = nil, paycheck: Int? = nil, dueMonth: Int? = nil, payEarly: Int = 0, included: Bool = true) -> BudgetItem {
        BudgetItem(id: name, name: name, amount: amount, frequency: frequency, category: category, dueDay: due, paycheck: paycheck,
                   dueMonth: dueMonth, payEarly: payEarly, included: included)
    }

    /// Every two weeks from Fri Jan 8, 2027 (today): Jan 8, 22 | Feb 5, 19 | Mar 5, 19 | Apr 2, 16, 30 ...
    func plan(_ items: [BudgetItem], mode: BudgetMode = .dueDate, setAside: Double? = nil, payments: [BillPayment] = [],
              hidden: [String] = [], goals: [SavingsGoal] = [], months: Int = 2, today: String = "2027-01-08") -> BudgetPlan {
        planBudget(items: items, goals: goals, mode: mode, setAside: setAside, payments: payments, hiddenSuggestions: hidden,
                   firstPayday: day("2027-01-08"),
                   payFrequency: .biWeekly, netYearly: 52000, today: day(today), months: months)
    }

    func names(_ p: BudgetPlan, _ iso: String) -> [String] {
        p.paychecks.first { CalendarDay.iso($0.payday) == iso }!.lines.map(\.name)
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
        let p = plan([item("Rent", 1200, due: 1), item("Phone", 60, due: 20)], months: 1)
        #expect(p.paychecks.map { CalendarDay.iso($0.payday) } == ["2027-01-08", "2027-01-22", "2027-02-05"])
        #expect(names(p, "2027-01-08") == ["Phone"])
        #expect(names(p, "2027-01-22") == ["Rent"])
        #expect(p.paychecks[1].due == 1200 && p.paychecks[1].setAside == 1200 && p.paychecks[1].left == 800)
        #expect(p.unpaid.map { "\($0.name) \(CalendarDay.iso($0.dueDate!)) \($0.overdue)" } == ["Rent 2027-01-01 true"])
        // Overdue: most likely paid and not marked, so the running balance leaves it out.
        #expect(p.cash.cushion == 0)
    }

    @Test func billsBeforeFirstPaydayComeFromMoneySetAside() {
        let p = plan([item("Rent", 1200, due: 5)], months: 1, today: "2027-01-02")
        #expect(p.unpaid.map { "\($0.name) \($0.overdue)" } == ["Rent false"])
        #expect(p.cash.cushion == 1200)
    }

    @Test func semiMonthlyFromEnteredDay() {
        #expect(semiMonthlyDays(nil) == (15, nil))
        #expect(semiMonthlyDays(day("2027-01-15")) == (15, nil))
        #expect(semiMonthlyDays(day("2027-01-31")) == (15, nil))
        #expect(semiMonthlyDays(day("2027-02-28")) == (15, nil))
        #expect(semiMonthlyDays(day("2027-01-01")) == (1, 15))
        #expect(semiMonthlyDays(day("2027-01-05")) == (5, 20))
        #expect(semiMonthlyDays(day("2027-01-20")) == (5, 20))
        #expect(paydays(from: day("2027-01-01"), payFrequency: .semiMonthly, until: day("2027-02-28")).map(CalendarDay.iso)
                == ["2027-01-01", "2027-01-15", "2027-02-01", "2027-02-15"])
        #expect(paydays(from: day("2027-01-14"), payFrequency: .semiMonthly, until: day("2027-02-28")).map(CalendarDay.iso)
                == ["2027-01-14", "2027-01-29", "2027-02-14", "2027-02-28"])
    }

    @Test func paydaysFromAnyKnownPayday() {
        let anchor = day("2027-01-08")
        #expect(paydaysBetween(anchor: anchor, payFrequency: .biWeekly, from: day("2026-12-01"), until: day("2026-12-31")).map(CalendarDay.iso)
                == ["2026-12-11", "2026-12-25"])
        #expect(paydaysBetween(anchor: anchor, payFrequency: .weekly, from: day("2027-02-01"), until: day("2027-02-10")).map(CalendarDay.iso)
                == ["2027-02-05"])
        #expect(paydaysBetween(anchor: day("2027-01-31"), payFrequency: .monthly, from: day("2027-04-01"), until: day("2027-05-31")).map(CalendarDay.iso)
                == ["2027-04-30", "2027-05-31"])
    }

    @Test func rollsPastPaydayForward() {
        let today = day("2027-03-10")
        #expect(CalendarDay.iso(nextPayday(anchor: day("2027-01-08"), payFrequency: .biWeekly, today: today)) == "2027-03-19")
        #expect(CalendarDay.iso(nextPayday(anchor: day("2027-01-15"), payFrequency: .semiMonthly, today: today)) == "2027-03-15")
        #expect(CalendarDay.iso(nextPayday(anchor: day("2027-01-31"), payFrequency: .monthly, today: today)) == "2027-03-31")
        #expect(CalendarDay.iso(nextPayday(anchor: day("2027-03-10"), payFrequency: .weekly, today: today)) == "2027-03-10")
        #expect(CalendarDay.iso(nextPayday(anchor: day("2027-04-02"), payFrequency: .biWeekly, today: today)) == "2027-04-02")
    }

    @Test func itemsPaidFromAPaycheckOfTheMonth() {
        let p = plan([item("Rent", 1200, paycheck: 1), item("Car", 300, paycheck: 2), item("Savings", 100, paycheck: -1), item("Gym", 40, paycheck: 3)])
        #expect(p.paychecks.map { CalendarDay.iso($0.payday) } == ["2027-01-08", "2027-01-22", "2027-02-05", "2027-02-19", "2027-03-05"])
        #expect(names(p, "2027-01-08") == ["Rent"])
        #expect(names(p, "2027-01-22") == ["Car", "Gym", "Savings"])
        #expect(names(p, "2027-02-05") == ["Rent"])
        #expect(names(p, "2027-03-05") == ["Rent"])
        #expect(p.unpaid.isEmpty)
    }

    @Test func paycheckThatAlreadyWentOutIsUnpaid() {
        let p = planBudget(items: [item("Rent", 1200, paycheck: 1)], firstPayday: day("2027-01-22"), payFrequency: .biWeekly,
                           netYearly: 52000, today: day("2027-01-20"), months: 1)
        #expect(p.paychecks.map { "\(CalendarDay.iso($0.payday)) \($0.lines.map(\.name))" }
                == [#"2027-01-22 []"#, #"2027-02-05 ["Rent"]"#, #"2027-02-19 []"#])
        #expect(p.unpaid.map { "\($0.name) \(CalendarDay.iso($0.dueDate!)) \($0.overdue)" } == ["Rent 2027-01-08 true"])
    }

    @Test func schedules() {
        #expect(dueMonths(.quarterly, dueMonth: 2) == [2, 5, 8, 11])
        #expect(dueMonths(.semiAnnually, dueMonth: 9) == [3, 9])
        #expect(dueMonths(.annually, dueMonth: 3) == [3])
        #expect(dueMonths(.monthly, dueMonth: nil).count == 12)
        #expect(dueMonths(.annually, dueMonth: nil).isEmpty)
        #expect(dueMonths(.weekly, dueMonth: 3).isEmpty)
        #expect(scheduleLabel(item("x", 1, due: 1)) == "Due 1st")
        #expect(scheduleLabel(item("x", 1, paycheck: -1)) == "Last paycheck")
        #expect(scheduleLabel(item("x", 1)) == "")
        #expect(scheduleLabel(item("x", 1, .annually, dueMonth: 3)) == "Sometime in March")
        #expect(scheduleLabel(item("x", 1, .annually, due: 15, dueMonth: 3)) == "March · due 15th")
        #expect(scheduleLabel(item("x", 1, .quarterly, paycheck: 2, dueMonth: 1)) == "Jan, Apr, Jul, Oct · 2nd paycheck")
        #expect(scheduleLabel(item("x", 1, due: 30, payEarly: 1)) == "Due 30th · 1 paycheck early")
        #expect(scheduleLabel(item("x", 1, .weekly)) == "")
        #expect(budgetMode(.split, payFrequency: .biWeekly) == .split)
        #expect(budgetMode(.split, payFrequency: .monthly) == .dueDate)
    }

    @Test func billDueSometimeInAMonth() {
        let p = plan([item("Registration", 120, .annually, dueMonth: 3)], months: 3)
        let line = p.paychecks.flatMap(\.lines).first { $0.name == "Registration" }!
        #expect(names(p, "2027-03-05") == ["Registration"])
        #expect(line.kind == .window && CalendarDay.iso(line.dueDate!) == "2027-03-31" && line.occurrence == "2027-03")
        #expect(line.options.map(CalendarDay.iso) == ["2027-03-05", "2027-03-19"])
    }

    @Test func quarterlyBillWithDueDay() {
        let p = plan([item("Insurance", 300, .quarterly, due: 15, dueMonth: 2)], months: 6)
        #expect(p.paychecks.filter { !$0.lines.isEmpty }.map { CalendarDay.iso($0.payday) } == ["2027-02-05", "2027-05-14"])
    }

    @Test func monthlyBillWithNoDateIsShared() {
        let p = plan([item("Groceries", 600)], months: 4)
        func amount(_ iso: String) -> Double { p.paychecks.first { CalendarDay.iso($0.payday) == iso }!.lines[0].amount }
        #expect(amount("2027-01-08") == 300 && amount("2027-04-02") == 200 && amount("2027-04-30") == 200)
    }

    @Test func spendingAndGoalsFromEveryPaycheck() {
        let goal = SavingsGoal(id: "g", name: "Trip", target: 2600, saved: 0, targetDate: "2028-01-08", included: true)
        let p = plan([item("Gas", 50, .weekly), item("No month", 260, .annually)], goals: [goal], months: 1)
        #expect(p.paychecks[0].lines.map { "\($0.name) \($0.kind.rawValue) \($0.amount)" }
                == ["Gas spread 100.0", "No month spread 10.0", "Savings goals goals 100.0"])
    }

    @Test func payEarly() {
        let p = plan([item("Car", 300, due: 30, payEarly: 1)], months: 1)
        #expect(names(p, "2027-01-08") == ["Car"])
        #expect(p.paychecks[0].lines[0].early)
    }

    @Test func payments() {
        let p = plan([item("rent", 1200, due: 1), item("phone", 100, due: 20)], payments: [
            BillPayment(id: "a", itemId: "rent", occurrence: "2027-01", paidOn: "2027-01-01", amount: 1200),
            BillPayment(id: "b", itemId: "phone", occurrence: "2027-01", paidOn: "2027-01-21", amount: 95),
        ], months: 1)
        #expect(p.unpaid.isEmpty)
        let phone = p.paychecks[0].lines[0]
        #expect(phone.payment?.amount == 95 && phone.late)
        #expect(p.paychecks[0].due == 0 && p.cash.cushion == 0)
    }

    @Test func evenItOut() {
        let p = plan([item("Phone", 100, due: 20), item("Rent", 1200, due: 1), item("Car", 300, due: 30)])
        let first = p.evenOut[0]
        #expect(first.item.name == "Car")
        #expect(CalendarDay.iso(first.from) == "2027-01-22" && CalendarDay.iso(first.to) == "2027-01-08")
        #expect(first.before == (100, 1500) && first.after == (400, 1200))
        #expect(plan([item("A", 500, due: 10), item("B", 500, due: 25)]).evenOut.isEmpty)
    }

    @Test func hiddenSuggestionsAreNeverMade() {
        let p = plan([item("Phone", 100, due: 20), item("Rent", 1200, due: 1), item("Car", 300, due: 30)], hidden: ["Car"])
        #expect(!p.evenOut.contains { $0.item.name == "Car" })
        // The next best bill for the same two paychecks is suggested instead.
        #expect(p.evenOut.first?.item.name == "Rent")
    }

    @Test func splitSetsAsideHalfAndNothingFromExtraPaychecks() {
        let p = plan([item("Rent", 1200, due: 10), item("Other", 600, due: 25)], mode: .split, months: 4)
        #expect(p.mode == .split && p.splitPerPaycheck == 900)
        #expect(p.paychecks.contains { CalendarDay.iso($0.payday) == "2027-04-30" && $0.setAside == 0 && $0.extra })
        #expect(p.paychecks[0].setAside == 900 && p.paychecks[0].left == 1100)
        #expect(p.evenOut.isEmpty)
    }

    @Test func splitCushion() {
        let bills = [item("Rent", 1200, due: 10), item("Other", 600, due: 25)]
        let none = plan(bills, mode: .split, months: 3).cash
        #expect(close(none.cushion, 300) && !none.entered)
        #expect(CalendarDay.iso(none.lowestOn!) == "2027-01-10" && none.lowestWhat == "Rent")
        let short = plan(bills, mode: .split, setAside: 100, months: 3).cash
        #expect(short.entered && close(short.shortBy, 200) && close(short.lowest, -200))
        let enough = plan(bills, mode: .split, setAside: 500, months: 3).cash
        #expect(enough.shortBy == 0 && close(enough.events.last!.balance, 1400))
        #expect(plan([item("Rent", 1200, due: 28), item("Other", 600, due: 25)], mode: .split, months: 3).cash.cushion == 0)
    }

    @Test func splitSummary() {
        let s = summarizeBudget(items: [item("Rent", 1300)], goals: [], netYearly: 52000, payFrequency: .biWeekly, mode: .split)
        #expect(s.mode == .split && s.checksPerYear == 24)
        #expect(close(s.totalPerPaycheck, 650) && close(s.leftPerPaycheck, 1350) && close(s.leftMonthly, (52000 - 15600) / 12))
    }

    @Test func extraPaychecks() {
        #expect(extraPaycheckMonths(firstPayday: day("2027-01-01"), payFrequency: .biWeekly).map { CalendarDay.iso($0.month) }
                == ["2027-01-01", "2027-07-01", "2027-12-01"])
    }

    @Test func extraPaycheckCountsEarlierPaydaysInFirstMonth() {
        // Paid Jan 1, 15 and 29; the next payday is the 15th, but January still has three.
        #expect(extraPaycheckMonths(firstPayday: day("2027-01-15"), payFrequency: .biWeekly).map { "\(CalendarDay.iso($0.month)) \($0.paychecks)" }
                == ["2027-01-01 3", "2027-07-01 3", "2027-12-01 3"])
    }

    @Test func goalDueTodayIsNotOverdue() {
        let evening = CalendarDay.calendar.date(byAdding: .hour, value: 18, to: day("2027-03-10"))!
        let p = planGoal(SavingsGoal(id: "g", name: "Today", target: 100, saved: 0, targetDate: "2027-03-10", included: true),
                         today: evening, payFrequency: .biWeekly)
        #expect(!p.overdue)
    }

    @Test func roundsLikeTheWeb() {
        // Math.round((v + Number.EPSILON) * 100) / 100 in the web app.
        #expect(round2(1.005) == 1.01)
        #expect(round2(0.145) == 0.15)
        #expect(round2(2.675) == 2.68)
        #expect(round2(-0.005) == 0)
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

    @Test func movesOldBudgetPaydayToSalary() throws {
        let json = """
        {"app":"budget-planner","schemaVersion":1,
         "salaries":[{"id":"a","name":"Job","inputs":{"annualSalary":40000}},{"id":"z","name":"Has one","inputs":{"nextPayday":"2027-02-01"}}],
         "budgets":[{"id":"b","salaryId":"a","name":"Home","nextPayday":"2027-01-08",
                     "items":[{"id":"i","name":"Rent","amount":900,"frequency":"Monthly","category":"Housing","paycheck":2,"included":true}]},
                    {"id":"c","salaryId":"z","name":"Other","nextPayday":"2027-03-01"}],
         "loans":[]}
        """
        let file = try parseExport(Data(json.utf8), tax: Shared.tax2026)
        #expect(file.salaries.map(\.inputs.nextPayday) == ["2027-01-08", "2027-02-01"])
        #expect(file.budgets.first?.items.first?.paycheck == 2)
    }

    @Test func roundTripsThroughCodable() throws {
        var inputs = SalaryInputs()
        inputs.state = "NY"
        inputs.nextPayday = "2027-01-08"
        let file = ExportFile(exportedAt: nowISO(), salaries: [SavedSalary(id: "x", name: "Job", inputs: inputs, createdAt: "", updatedAt: "")],
                              budgets: [], loans: [])
        let back = try parseExport(JSONEncoder().encode(file), tax: Shared.tax2026)
        #expect(back.salaries.first?.inputs == inputs)
    }

    @Test func replacesUnknownOptionsWithDefaults() throws {
        let json = """
        {"app":"budget-planner","schemaVersion":1,
         "salaries":[{"id":"a","name":"Odd","inputs":{"annualSalary":50000,"payFrequency":"Quarterly","filingStatus":"married"}}],
         "budgets":[],"loans":[]}
        """
        let inputs = try parseExport(Data(json.utf8), tax: Shared.tax2026).salaries[0].inputs
        #expect(inputs.payFrequency == .biWeekly)
        #expect(inputs.filingStatus == .single)
    }

    @Test func readsModePaymentsAndSchedules() throws {
        let json = """
        {"app":"budget-planner","schemaVersion":2,
         "salaries":[{"id":"a","name":"Job","inputs":{}}],
         "budgets":[{"id":"b","salaryId":"a","mode":"weird","setAside":250,"trackPayments":true,"hiddenSuggestions":["rent","gone",7],
                     "items":[{"id":"reg","name":"Registration","amount":120,"frequency":"Annually","dueMonth":3,"payEarly":9},
                              {"id":"rent","name":"Rent","amount":900,"frequency":"Monthly","dueMonth":3}],
                     "payments":[{"id":"p","itemId":"reg","occurrence":"2027-03","paidOn":"2027-03-05","amount":118},
                                 {"id":"q","itemId":"gone","occurrence":"2027-03","paidOn":"2027-03-05","amount":1},
                                 {"id":"r","itemId":"reg","occurrence":"March","paidOn":"2027-03-05","amount":1}]}],
         "loans":[]}
        """
        let b = try parseExport(Data(json.utf8), tax: Shared.tax2026).budgets[0]
        #expect(b.mode == .dueDate && b.setAside == 250 && b.trackPayments)
        #expect(b.items.map(\.dueMonth) == [3, nil] && b.items.map(\.payEarly) == [2, 0])
        #expect(b.payments.map(\.id) == ["p"])
        #expect(b.hiddenSuggestions == ["rent"])
        // Round trip: what the app saves reads back the same.
        var saved = b
        saved.mode = .split
        let salary = SavedSalary(id: "a", name: "Job", inputs: SalaryInputs(), createdAt: "", updatedAt: "")
        let back = try parseExport(JSONEncoder().encode(ExportFile(exportedAt: "", salaries: [salary], budgets: [saved], loans: [])), tax: Shared.tax2026)
        #expect(back.budgets == [saved])
    }

    @Test func rejectsOtherFiles() {
        #expect(throws: ImportError.notJSON) { try parseExport(Data("nope".utf8), tax: Shared.tax2026) }
        #expect(throws: ImportError.notOurs) { try parseExport(Data(#"{"app":"x"}"#.utf8), tax: Shared.tax2026) }
        #expect(throws: ImportError.tooNew) { try parseExport(Data(#"{"app":"budget-planner","schemaVersion":9}"#.utf8), tax: Shared.tax2026) }
    }
}
