//
//  Records.swift
//  BudgetCalculator
//
//  What gets saved, and the backup file format. The format is the same JSON the web app
//  exports (client/src/app/_core/_storage/records.ts), so a backup from either one restores
//  on the other.
//

import Foundation

nonisolated struct SavedSalary: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var name: String
    var inputs: SalaryInputs
    var createdAt: String
    var updatedAt: String
}

nonisolated struct SavedLoan: Codable, Identifiable, Hashable, Sendable {
    var id: String
    var name: String
    var inputs: LoanInputs
    var createdAt: String
    var updatedAt: String
}

/// Version of the export file and of the record shapes inside it. 2 added the budget's mode,
/// money set aside and payments, and bills' due month and paying early.
nonisolated let currentSchemaVersion = 2

nonisolated struct ExportFile: Codable, Sendable {
    var app: String = "budget-planner"
    var schemaVersion: Int = currentSchemaVersion
    var exportedAt: String
    var salaries: [SavedSalary]
    var budgets: [Budget]
    var loans: [SavedLoan]
}

nonisolated enum ImportError: LocalizedError, Equatable {
    case notJSON, notOurs, tooNew

    var errorDescription: String? {
        switch self {
        case .notJSON: "This file is not valid JSON."
        case .notOurs: "This file is not a Budget Planner export."
        case .tooNew: "This file was made by a newer version of the app. Update the app and try again."
        }
    }
}

nonisolated func newId() -> String { UUID().uuidString.lowercased() }

nonisolated func nowISO() -> String { ISO8601DateFormatter().string(from: Date()) }

// MARK: - Lenient reading
//
// Backups may come from an older app version or be edited by hand. Instead of failing the
// whole import on one odd field, each record is read field by field, with defaults for
// anything missing — the same approach as `cleanSalary` and friends on the web.

private typealias JSON = [String: Any]

nonisolated private func str(_ v: Any?, _ fallback: String = "") -> String { (v as? String) ?? fallback }
nonisolated private func num(_ v: Any?, _ fallback: Double = 0) -> Double {
    guard let n = v as? NSNumber, CFGetTypeID(n) != CFBooleanGetTypeID() else { return fallback }
    let d = n.doubleValue
    return d.isFinite ? d : fallback
}
nonisolated private func bool(_ v: Any?, _ fallback: Bool) -> Bool {
    guard let n = v as? NSNumber, CFGetTypeID(n) == CFBooleanGetTypeID() else { return fallback }
    return n.boolValue
}
nonisolated private func nonEmpty(_ s: String, _ fallback: () -> String) -> String { s.isEmpty ? fallback() : s }

nonisolated private func deduction(_ v: Any?, _ fallback: DeductionAmount) -> DeductionAmount {
    guard let o = v as? JSON else { return fallback }
    return DeductionAmount(mode: DeductionAmount.Mode(rawValue: str(o["mode"])) ?? fallback.mode,
                           value: num(o["value"], fallback.value))
}

nonisolated func cleanSalaryInputs(_ value: Any?, tax: TaxYearData) -> SalaryInputs {
    var i = SalaryInputs()
    guard let o = value as? JSON else { return i }
    i.payType = SalaryInputs.PayType(rawValue: str(o["payType"])) ?? i.payType
    i.annualSalary = num(o["annualSalary"], i.annualSalary)
    i.hourlyRate = num(o["hourlyRate"], i.hourlyRate)
    i.hoursPerWeek = num(o["hoursPerWeek"], i.hoursPerWeek)
    i.overtimeHoursPerWeek = num(o["overtimeHoursPerWeek"], i.overtimeHoursPerWeek)
    i.overtimeMultiplier = num(o["overtimeMultiplier"], i.overtimeMultiplier)
    // Bills can be quarterly or twice a year, but a paycheck can't, so those are not accepted here.
    i.payFrequency = Frequency(rawValue: str(o["payFrequency"])).flatMap { Frequency.payFrequencies.contains($0) ? $0 : nil } ?? i.payFrequency
    i.filingStatus = FilingStatus(rawValue: str(o["filingStatus"])) ?? i.filingStatus
    i.state = tax.normalizeStateCode(str(o["state"], i.state)) ?? i.state
    i.usSourceIncome = bool(o["usSourceIncome"], i.usSourceIncome)
    i.medical = deduction(o["medical"], i.medical)
    i.dentalVision = deduction(o["dentalVision"], i.dentalVision)
    i.retirement = deduction(o["retirement"], i.retirement)
    i.roth = deduction(o["roth"], i.roth)
    i.other = deduction(o["other"], i.other)
    i.otherLabel = str(o["otherLabel"], i.otherLabel)
    let payday = str(o["nextPayday"])
    i.nextPayday = CalendarDay.isValid(payday) ? payday : ""
    return i
}

nonisolated func cleanLoanInputs(_ value: Any?) -> LoanInputs {
    var i = LoanInputs()
    guard let o = value as? JSON else { return i }
    i.price = num(o["price"])
    i.downPayment = deduction(o["downPayment"], i.downPayment)
    i.loanAmount = num(o["loanAmount"])
    i.apr = num(o["apr"])
    i.term = num(o["term"], i.term)
    i.termUnit = LoanInputs.TermUnit(rawValue: str(o["termUnit"])) ?? i.termUnit
    i.startDate = str(o["startDate"])
    i.extraMonthly = num(o["extraMonthly"])
    i.propertyTaxYearly = num(o["propertyTaxYearly"])
    i.insuranceYearly = num(o["insuranceYearly"])
    i.pmiRate = num(o["pmiRate"])
    i.hoaMonthly = num(o["hoaMonthly"])
    return i
}

nonisolated private func cleanItem(_ value: Any?) -> BudgetItem? {
    guard let o = value as? JSON else { return nil }
    let due = Int(num(o["dueDay"]).rounded())
    let paycheck = Int(num(o["paycheck"]))
    let frequency = Frequency(rawValue: str(o["frequency"])) ?? .monthly
    let dueMonth = Int(num(o["dueMonth"]).rounded())
    return BudgetItem(
        id: nonEmpty(str(o["id"]), newId),
        name: str(o["name"], "Item"),
        amount: max(0, num(o["amount"])),
        frequency: frequency,
        category: nonEmpty(str(o["category"]), { "Other" }),
        dueDay: (1...31).contains(due) ? due : nil,
        paycheck: !(1...31).contains(due) && [1, 2, 3, 4, -1].contains(paycheck) ? paycheck : nil,
        dueMonth: takesDueMonth(frequency) && (1...12).contains(dueMonth) ? dueMonth : nil,
        payEarly: min(2, max(0, Int(num(o["payEarly"]).rounded()))),
        included: bool(o["included"], true))
}

nonisolated private func cleanGoal(_ value: Any?) -> SavingsGoal? {
    guard let o = value as? JSON else { return nil }
    let date = str(o["targetDate"])
    return SavingsGoal(
        id: nonEmpty(str(o["id"]), newId),
        name: str(o["name"], "Goal"),
        target: max(0, num(o["target"])),
        saved: max(0, num(o["saved"])),
        targetDate: CalendarDay.isValid(date) ? date : CalendarDay.iso(Date()),
        included: bool(o["included"], true))
}

nonisolated private func cleanPayment(_ value: Any?) -> BillPayment? {
    guard let o = value as? JSON, !str(o["itemId"]).isEmpty,
          str(o["occurrence"]).range(of: #"^\d{4}-\d{2}$"#, options: .regularExpression) != nil,
          CalendarDay.isValid(str(o["paidOn"])) else { return nil }
    return BillPayment(id: nonEmpty(str(o["id"]), newId), itemId: str(o["itemId"]), occurrence: str(o["occurrence"]),
                   paidOn: str(o["paidOn"]), amount: max(0, num(o["amount"])))
}

nonisolated private func cleanBudget(_ value: Any?) -> Budget? {
    guard let o = value as? JSON, !str(o["salaryId"]).isEmpty else { return nil }
    let items = ((o["items"] as? [Any]) ?? []).compactMap(cleanItem)
    let setAside = num(o["setAside"], -1)
    return Budget(
        id: nonEmpty(str(o["id"]), newId),
        salaryId: str(o["salaryId"]),
        name: str(o["name"], "Budget"),
        items: items,
        goals: ((o["goals"] as? [Any]) ?? []).compactMap(cleanGoal),
        customCategories: ((o["customCategories"] as? [Any]) ?? []).compactMap { $0 as? String },
        mode: BudgetMode(rawValue: str(o["mode"])) ?? .dueDate,
        setAside: setAside >= 0 ? setAside : nil,
        trackPayments: bool(o["trackPayments"], false),
        // Payments for deleted items are dropped.
        payments: ((o["payments"] as? [Any]) ?? []).compactMap(cleanPayment).filter { p in items.contains { $0.id == p.itemId } },
        hiddenSuggestions: ((o["hiddenSuggestions"] as? [Any]) ?? []).compactMap { $0 as? String }.filter { id in items.contains { $0.id == id } },
        createdAt: nonEmpty(str(o["createdAt"]), nowISO),
        updatedAt: nonEmpty(str(o["updatedAt"]), nowISO))
}

/// Reads an export file. Throws a readable error if it is not one of ours.
nonisolated func parseExport(_ data: Data, tax: TaxYearData) throws -> ExportFile {
    guard let raw = try? JSONSerialization.jsonObject(with: data) else { throw ImportError.notJSON }
    guard let o = raw as? JSON, str(o["app"]) == "budget-planner" else { throw ImportError.notOurs }
    guard num(o["schemaVersion"]) <= Double(currentSchemaVersion) else { throw ImportError.tooNew }

    var salaries: [SavedSalary] = ((o["salaries"] as? [Any]) ?? []).compactMap { v in
        guard let s = v as? JSON else { return nil }
        return SavedSalary(id: nonEmpty(str(s["id"]), newId), name: str(s["name"], "Salary"),
                           inputs: cleanSalaryInputs(s["inputs"], tax: tax),
                           createdAt: nonEmpty(str(s["createdAt"]), nowISO), updatedAt: nonEmpty(str(s["updatedAt"]), nowISO))
    }
    let salaryIds = Set(salaries.map(\.id))
    // Earlier versions kept the payday on each budget. A salary without one takes it from its
    // first budget that has one.
    let rawBudgets = (o["budgets"] as? [Any]) ?? []
    for index in salaries.indices where salaries[index].inputs.nextPayday.isEmpty {
        let old = rawBudgets.lazy.compactMap { $0 as? JSON }
            .first { str($0["salaryId"]) == salaries[index].id && CalendarDay.isValid(str($0["nextPayday"])) }
        if let old { salaries[index].inputs.nextPayday = str(old["nextPayday"]) }
    }
    let loans: [SavedLoan] = ((o["loans"] as? [Any]) ?? []).compactMap { v in
        guard let l = v as? JSON else { return nil }
        return SavedLoan(id: nonEmpty(str(l["id"]), newId), name: str(l["name"], "Loan"),
                         inputs: cleanLoanInputs(l["inputs"]),
                         createdAt: nonEmpty(str(l["createdAt"]), nowISO), updatedAt: nonEmpty(str(l["updatedAt"]), nowISO))
    }
    return ExportFile(
        exportedAt: str(o["exportedAt"]),
        salaries: salaries,
        budgets: ((o["budgets"] as? [Any]) ?? []).compactMap(cleanBudget).filter { salaryIds.contains($0.salaryId) },
        loans: loans)
}
