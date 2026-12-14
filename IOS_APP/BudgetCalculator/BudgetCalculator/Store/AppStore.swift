//
//  AppStore.swift
//  BudgetCalculator
//
//  Swift equivalent of _core/_services/appData.service.ts. Everything the user saves lives in
//  one JSON file in the app's Application Support folder, in the same format as a backup, so
//  saving and exporting are the same thing. Nothing is sent anywhere.
//

import Foundation
import Observation

@Observable
final class AppStore {

    /// Bundled tax tables. Add a year by bundling its JSON and adding it here.
    let tax: TaxYearData
    private(set) var salaries: [SavedSalary] = []
    private(set) var budgets: [Budget] = []
    private(set) var loans: [SavedLoan] = []
    /// Shown to the user if the saved file could not be read or written.
    var storageError: String?

    private let fileURL: URL
    /// Set when the saved file exists but could not be read or copied aside. Saving would then
    /// overwrite the user's data with an empty list, so saves are refused until the next launch.
    private var savesBlocked = false

    init(fileURL: URL? = nil) {
        let url = Bundle.main.url(forResource: "tax-2026", withExtension: "json")!
        // A missing or broken bundled file is a build mistake, not a user problem, so crash loudly.
        tax = try! TaxYearData.load(from: Data(contentsOf: url))
        self.fileURL = fileURL ?? URL.applicationSupportDirectory.appending(path: "budget-planner.json")
        load()
    }

    // MARK: - Results

    /// Results are recalculated from the saved inputs, so they always use the bundled tax tables.
    func result(for salary: SavedSalary) -> SalaryResult? {
        try? calculateSalary(salary.inputs, data: tax)
    }

    func salary(id: String?) -> SavedSalary? { salaries.first { $0.id == id } }
    func budgets(for salaryId: String?) -> [Budget] { budgets.filter { $0.salaryId == salaryId } }

    // MARK: - Salaries

    @discardableResult
    func addSalary(name: String, inputs: SalaryInputs) -> SavedSalary {
        let record = SavedSalary(id: newId(), name: clean(name, "Salary"), inputs: inputs, createdAt: nowISO(), updatedAt: nowISO())
        salaries.insert(record, at: 0)
        save()
        return record
    }

    func updateSalary(id: String, name: String? = nil, inputs: SalaryInputs? = nil) {
        guard let index = salaries.firstIndex(where: { $0.id == id }) else { return }
        if let name { salaries[index].name = clean(name, salaries[index].name) }
        if let inputs { salaries[index].inputs = inputs }
        salaries[index].updatedAt = nowISO()
        save()
    }

    @discardableResult
    func duplicateSalary(_ salary: SavedSalary) -> SavedSalary {
        addSalary(name: "\(salary.name) (copy)", inputs: salary.inputs)
    }

    /// Deletes the salary and every budget built on it.
    func deleteSalary(id: String) {
        salaries.removeAll { $0.id == id }
        budgets.removeAll { $0.salaryId == id }
        save()
    }

    // MARK: - Budgets

    /// A copy keeps the mode and money set aside but not the payments, which belong to the original.
    @discardableResult
    func addBudget(salaryId: String, name: String, copying source: Budget? = nil, mode: BudgetMode? = nil) -> Budget {
        var items = source?.items ?? []
        var goals = source?.goals ?? []
        for i in items.indices { items[i].id = newId() }
        for i in goals.indices { goals[i].id = newId() }
        let record = Budget(id: newId(), salaryId: salaryId, name: clean(name, "Budget"), items: items, goals: goals,
                            customCategories: source?.customCategories ?? [],
                            mode: mode ?? source?.mode ?? .dueDate, setAside: source?.setAside,
                            trackPayments: source?.trackPayments ?? false,
                            createdAt: nowISO(), updatedAt: nowISO())
        budgets.insert(record, at: 0)
        save()
        return record
    }

    /// Applies a change to one budget and saves it. The closure gets an `inout` copy, much like
    /// the web's `updateBudget(id, b => { ... })`.
    func updateBudget(id: String, _ change: (inout Budget) -> Void) {
        guard let index = budgets.firstIndex(where: { $0.id == id }) else { return }
        change(&budgets[index])
        budgets[index].updatedAt = nowISO()
        save()
    }

    func upsertItem(_ item: BudgetItem, in budgetId: String) {
        updateBudget(id: budgetId) { b in
            if let i = b.items.firstIndex(where: { $0.id == item.id }) { b.items[i] = item } else { b.items.append(item) }
            if !defaultCategories.contains(item.category) && !b.customCategories.contains(item.category) {
                b.customCategories.append(item.category)
            }
        }
    }

    /// Deletes the item, its payments and its hidden suggestion.
    func deleteItem(id itemId: String, in budgetId: String) {
        updateBudget(id: budgetId) { b in
            b.items.removeAll { $0.id == itemId }
            b.payments.removeAll { $0.itemId == itemId }
            b.hiddenSuggestions.removeAll { $0 == itemId }
        }
    }

    /// Stops "even it out" from suggesting this item, or with `hidden` false, lets it again.
    func hideSuggestion(itemId: String, in budgetId: String, hidden: Bool = true) {
        updateBudget(id: budgetId) { b in
            b.hiddenSuggestions.removeAll { $0 == itemId }
            if hidden { b.hiddenSuggestions.append(itemId) }
        }
    }

    /// Saves a payment, replacing any other payment for the same bill.
    func savePayment(_ payment: BillPayment, in budgetId: String) {
        updateBudget(id: budgetId) { b in
            b.payments.removeAll { $0.id == payment.id || ($0.itemId == payment.itemId && $0.occurrence == payment.occurrence) }
            b.payments.append(payment)
        }
    }

    func deletePayment(id paymentId: String, in budgetId: String) {
        updateBudget(id: budgetId) { $0.payments.removeAll { $0.id == paymentId } }
    }

    func upsertGoal(_ goal: SavingsGoal, in budgetId: String) {
        updateBudget(id: budgetId) { b in
            if let i = b.goals.firstIndex(where: { $0.id == goal.id }) { b.goals[i] = goal } else { b.goals.append(goal) }
        }
    }

    func deleteBudget(id: String) {
        budgets.removeAll { $0.id == id }
        save()
    }

    // MARK: - Loans

    @discardableResult
    func addLoan(name: String, inputs: LoanInputs) -> SavedLoan {
        let record = SavedLoan(id: newId(), name: clean(name, "Loan"), inputs: inputs, createdAt: nowISO(), updatedAt: nowISO())
        loans.insert(record, at: 0)
        save()
        return record
    }

    func updateLoan(id: String, name: String? = nil, inputs: LoanInputs? = nil) {
        guard let index = loans.firstIndex(where: { $0.id == id }) else { return }
        if let name { loans[index].name = clean(name, loans[index].name) }
        if let inputs { loans[index].inputs = inputs }
        loans[index].updatedAt = nowISO()
        save()
    }

    func deleteLoan(id: String) {
        loans.removeAll { $0.id == id }
        save()
    }

    // MARK: - Backup

    func exportFile() -> ExportFile {
        ExportFile(exportedAt: nowISO(), salaries: salaries, budgets: budgets, loans: loans)
    }

    func exportData() throws -> Data {
        let encoder = JSONEncoder()
        encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
        return try encoder.encode(exportFile())
    }

    enum ImportMode { case merge, replace }

    /// Loads a backup (from this app or the web app). `merge` keeps current data and overwrites
    /// records with the same id; `replace` wipes everything first.
    @discardableResult
    func importData(_ data: Data, mode: ImportMode) throws -> (salaries: Int, budgets: Int, loans: Int) {
        let file = try parseExport(data, tax: tax)
        if mode == .replace {
            salaries = []; budgets = []; loans = []
        }
        func merge<T: Identifiable>(_ current: [T], _ incoming: [T]) -> [T] where T.ID == String {
            let ids = Set(incoming.map(\.id))
            return incoming + current.filter { !ids.contains($0.id) }
        }
        salaries = merge(salaries, file.salaries)
        budgets = merge(budgets, file.budgets)
        loans = merge(loans, file.loans)
        save()
        return (file.salaries.count, file.budgets.count, file.loans.count)
    }

    func deleteAll() {
        salaries = []; budgets = []; loans = []
        save()
    }

    // MARK: - File

    private func load() {
        guard FileManager.default.fileExists(atPath: fileURL.path(percentEncoded: false)) else { return }
        do {
            let file = try parseExport(Data(contentsOf: fileURL), tax: tax)
            salaries = file.salaries
            budgets = file.budgets
            loans = file.loans
        } catch {
            // Keep the unreadable file before anything is saved over it.
            let kept = fileURL.deletingLastPathComponent()
                .appending(path: "budget-planner-unreadable-\(Int(Date().timeIntervalSince1970)).json")
            if (try? FileManager.default.copyItem(at: fileURL, to: kept)) != nil {
                storageError = "Saved data could not be read: \(error.localizedDescription). A copy was kept as \(kept.lastPathComponent)."
            } else {
                savesBlocked = true
                storageError = "Saved data could not be read: \(error.localizedDescription). Changes won't be saved until the app is reopened, so nothing is overwritten."
            }
        }
    }

    private func save() {
        guard !savesBlocked else { return }
        do {
            try FileManager.default.createDirectory(at: fileURL.deletingLastPathComponent(), withIntermediateDirectories: true)
            // `.completeFileProtection`: the file is encrypted whenever the phone is locked.
            try exportData().write(to: fileURL, options: [.atomic, .completeFileProtection])
            storageError = nil
        } catch {
            storageError = "Could not save: \(error.localizedDescription)"
        }
    }

    private func clean(_ name: String, _ fallback: String) -> String {
        let trimmed = name.trimmingCharacters(in: .whitespacesAndNewlines)
        return trimmed.isEmpty ? fallback : trimmed
    }
}
