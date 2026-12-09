//
//  Amortization.swift
//  BudgetCalculator
//
//  Port of client/src/app/_core/_calc/amortization.ts.
//

import Foundation

nonisolated struct LoanInputs: Codable, Hashable, Sendable {
    enum TermUnit: String, Codable, CaseIterable, Sendable { case years, months }

    /// Purchase price. When 0, `loanAmount` is used directly.
    var price: Double = 0
    var downPayment = DeductionAmount(mode: .percent, value: 0)
    /// Used when there is no price.
    var loanAmount: Double = 0
    /// Annual percentage rate, percent.
    var apr: Double = 0
    var term: Double = 5
    var termUnit: TermUnit = .years
    /// ISO date of the first payment.
    var startDate: String = ""
    var extraMonthly: Double = 0
    /// Mortgage costs paid with the loan payment (escrow).
    var propertyTaxYearly: Double = 0
    var insuranceYearly: Double = 0
    /// Private mortgage insurance, percent of the original loan per year; stops at 78% loan-to-value.
    var pmiRate: Double = 0
    var hoaMonthly: Double = 0
}

nonisolated struct Payment: Identifiable, Hashable, Sendable {
    var number: Int
    /// ISO date.
    var date: String
    var interest: Double
    var principal: Double
    var extra: Double
    var pmi: Double
    /// Balance after this payment.
    var balance: Double
    var id: Int { number }
}

nonisolated struct YearGroup: Identifiable, Sendable {
    var year: Int
    var interest: Double
    var principal: Double
    var endBalance: Double
    var payments: [Payment]
    var id: Int { year }
}

nonisolated struct LoanResult: Sendable {
    var principal: Double
    var downPayment: Double
    var months: Int
    /// Scheduled principal and interest, before any extra payment.
    var monthlyPrincipalAndInterest: Double
    var monthlyPropertyTax: Double
    var monthlyInsurance: Double
    /// PMI in the first month (0 if none).
    var monthlyPmi: Double
    var monthlyHoa: Double
    /// Everything due in the first month, including the extra payment.
    var totalMonthly: Double
    var totalInterest: Double
    var totalPmi: Double
    var totalPaid: Double
    var payoffDate: String
    var payments: [Payment]
    var years: [YearGroup]
    /// What paying no extra would cost, for comparison.
    var withoutExtraMonths: Int
    var withoutExtraInterest: Double
}

nonisolated func loanPrincipal(_ inputs: LoanInputs) -> (principal: Double, downPayment: Double) {
    if inputs.price > 0 {
        let raw = inputs.downPayment.mode == .percent
            ? inputs.price * max(0, inputs.downPayment.value) / 100
            : max(0, inputs.downPayment.value)
        let down = min(raw, inputs.price)
        return (inputs.price - down, down)
    }
    return (max(0, inputs.loanAmount), 0)
}

nonisolated func termInMonths(_ inputs: LoanInputs) -> Int {
    let months = inputs.termUnit == .years ? inputs.term * 12 : inputs.term
    return max(0, Int(months.rounded()))
}

/// Fixed monthly principal-and-interest payment, rounded to cents. A 0% loan splits evenly.
nonisolated func monthlyPayment(principal: Double, apr: Double, months: Int) -> Double {
    guard principal > 0, months > 0 else { return 0 }
    let r = apr / 100 / 12
    if r == 0 { return round2(principal / Double(months)) }
    let growth = pow(1 + r, Double(months))
    return round2(principal * r * growth / (growth - 1))
}

nonisolated private func addMonths(_ iso: String, _ count: Int) -> String {
    let p = iso.split(separator: "-").compactMap { Int($0) }
    guard p.count == 3 else { return iso }
    let first = CalendarDay.make(p[0], p[1] + count, 1)
    let (y, m, _) = CalendarDay.parts(first)
    return CalendarDay.iso(CalendarDay.make(y, m, min(p[2], CalendarDay.lastDay(year: y, month: m))))
}

/// Month-by-month schedule. Interest is rounded to cents each month; the final payment takes
/// whatever principal is left, so the balance always ends at exactly 0.
nonisolated func buildSchedule(principal: Double, apr: Double, months: Int, startDate: String, extraMonthly: Double = 0,
                   pmi: (monthly: Double, stopBalance: Double)? = nil) -> [Payment] {
    let payment = monthlyPayment(principal: principal, apr: apr, months: months)
    let r = apr / 100 / 12
    var payments: [Payment] = []
    var balance = round2(principal)
    // A safety cap: a payment that does not cover interest would otherwise never end.
    let maxPayments = max(months, 1) * 2 + 12
    var n = 1

    while balance > 0 && n <= maxPayments {
        let interest = round2(balance * r)
        var scheduled = max(0, payment - interest)
        var extra = max(0, extraMonthly)
        if scheduled >= balance || n == months {
            scheduled = balance
            extra = 0
        } else if scheduled + extra > balance {
            extra = round2(balance - scheduled)
        }
        let pmiDue = pmi.map { balance > $0.stopBalance ? $0.monthly : 0 } ?? 0
        balance = round2(balance - scheduled - extra)
        payments.append(Payment(number: n, date: addMonths(startDate, n - 1), interest: interest,
                                principal: round2(scheduled), extra: extra, pmi: pmiDue, balance: balance))
        n += 1
    }
    return payments
}

nonisolated func groupByYear(_ payments: [Payment]) -> [YearGroup] {
    var groups: [YearGroup] = []
    for p in payments {
        let year = Int(p.date.prefix(4)) ?? 0
        if groups.last?.year != year {
            groups.append(YearGroup(year: year, interest: 0, principal: 0, endBalance: 0, payments: []))
        }
        groups[groups.count - 1].interest = round2(groups[groups.count - 1].interest + p.interest)
        groups[groups.count - 1].principal = round2(groups[groups.count - 1].principal + p.principal + p.extra)
        groups[groups.count - 1].endBalance = p.balance
        groups[groups.count - 1].payments.append(p)
    }
    return groups
}

nonisolated func calculateLoan(_ inputs: LoanInputs, today: Date = Date()) -> LoanResult {
    let (principal, down) = loanPrincipal(inputs)
    let months = termInMonths(inputs)
    let start = CalendarDay.isValid(inputs.startDate) ? inputs.startDate : CalendarDay.iso(today)
    let payment = monthlyPayment(principal: principal, apr: inputs.apr, months: months)
    let monthlyPmiAmount = inputs.price > 0 && inputs.pmiRate > 0 ? round2(principal * inputs.pmiRate / 100 / 12) : 0
    let pmi = monthlyPmiAmount > 0 ? (monthly: monthlyPmiAmount, stopBalance: inputs.price * 0.78) : nil

    let payments = buildSchedule(principal: principal, apr: inputs.apr, months: months, startDate: start,
                                 extraMonthly: inputs.extraMonthly, pmi: pmi)
    let base = inputs.extraMonthly > 0
        ? buildSchedule(principal: principal, apr: inputs.apr, months: months, startDate: start)
        : payments
    let sum = { (list: [Payment], pick: (Payment) -> Double) in round2(list.reduce(0) { $0 + pick($1) }) }

    let tax = round2(max(0, inputs.propertyTaxYearly) / 12)
    let insurance = round2(max(0, inputs.insuranceYearly) / 12)
    let hoa = max(0, inputs.hoaMonthly)
    let totalInterest = sum(payments) { $0.interest }
    let totalPmi = sum(payments) { $0.pmi }
    let firstPmi = payments.first?.pmi ?? 0

    return LoanResult(
        principal: principal,
        downPayment: down,
        months: months,
        monthlyPrincipalAndInterest: payment,
        monthlyPropertyTax: tax,
        monthlyInsurance: insurance,
        monthlyPmi: firstPmi,
        monthlyHoa: hoa,
        totalMonthly: round2(payment + max(0, inputs.extraMonthly) + tax + insurance + firstPmi + hoa),
        totalInterest: totalInterest,
        totalPmi: totalPmi,
        totalPaid: round2(principal + totalInterest + totalPmi + (tax + insurance + hoa) * Double(payments.count)),
        payoffDate: payments.last?.date ?? start,
        payments: payments,
        years: groupByYear(payments),
        withoutExtraMonths: base.count,
        withoutExtraInterest: sum(base) { $0.interest })
}
