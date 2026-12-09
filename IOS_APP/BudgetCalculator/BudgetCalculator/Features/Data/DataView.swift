//
//  DataView.swift
//  BudgetCalculator
//
//  Swift equivalent of data.component: privacy, backup and restore, delete everything.
//  There is deliberately no donation link here: App Store rules (guideline 3.1.1) don't allow
//  pointing to outside payments from inside the app.
//

import SwiftUI
import UniformTypeIdentifiers

struct DataView: View {
    @Environment(AppStore.self) private var store

    @State private var exporting = false
    @State private var importing = false
    @State private var importMode: AppStore.ImportMode = .merge
    @State private var confirmReplace = false
    @State private var pendingImport: Data?
    @State private var confirmDeleteAll = false
    @State private var message: String?

    var body: some View {
        NavigationStack {
            Form {
                Section("Privacy") {
                    Text("Everything stays on this device. Your salaries, budgets and loans are saved in the app's own storage, encrypted while the phone is locked. There are no accounts, no ads, no tracking, and the app never connects to a server.")
                    Text("Deleting the app deletes your data. Export a backup to keep it or move it to another device, or to the web version.")
                }

                Section {
                    LabeledContent("On this device", value: "\(count(store.salaries.count, "salary", "salaries")) · \(count(store.budgets.count, "budget", "budgets")) · \(count(store.loans.count, "loan", "loans"))")
                    Button("Export backup", systemImage: "square.and.arrow.up") { exporting = true }
                    Picker("When restoring", selection: $importMode) {
                        Text("Add to what's here").tag(AppStore.ImportMode.merge)
                        Text("Replace everything").tag(AppStore.ImportMode.replace)
                    }
                    Button("Restore from backup", systemImage: "square.and.arrow.down") { importing = true }
                    if let message { Text(message).font(.footnote) }
                } header: {
                    Text("Back up and restore")
                } footer: {
                    Text("Backups are JSON files and work with the web version too.")
                }

                Section {
                    Button("Delete all data on this device", systemImage: "trash", role: .destructive) { confirmDeleteAll = true }
                }

                Section("Not financial or tax advice") {
                    Text("Results are estimates for planning. They use published tax tables and leave out things such as local taxes, credits, itemized deductions and state payroll programs; each result lists what it leaves out. Your actual paycheck and tax bill can differ.")
                        .font(.footnote)
                }

                Section("About") {
                    Link("Source code on GitHub", destination: URL(string: "https://github.com/jva-solutions/BudgetPlanner")!)
                    LabeledContent("Tax tables", value: String(store.tax.year))
                }
            }
            .navigationTitle("Your data")
            .fileExporter(isPresented: $exporting, document: BackupDocument(data: (try? store.exportData()) ?? Data()),
                          contentType: .json, defaultFilename: "budget-planner-backup-\(CalendarDay.iso(Date()))") { result in
                if case .failure(let error) = result { message = error.localizedDescription }
            }
            .fileImporter(isPresented: $importing, allowedContentTypes: [.json]) { result in
                switch result {
                case .success(let url):
                    let access = url.startAccessingSecurityScopedResource()
                    defer { if access { url.stopAccessingSecurityScopedResource() } }
                    guard let data = try? Data(contentsOf: url) else { message = "The file could not be read."; return }
                    if importMode == .replace { pendingImport = data; confirmReplace = true } else { restore(data) }
                case .failure(let error):
                    message = error.localizedDescription
                }
            }
            .confirmationDialog("Replace everything?", isPresented: $confirmReplace, titleVisibility: .visible) {
                Button("Replace", role: .destructive) { if let data = pendingImport { restore(data) } }
            } message: {
                Text("All salaries, budgets and loans on this device will be replaced by the file.")
            }
            .confirmationDialog("Delete all your data?", isPresented: $confirmDeleteAll, titleVisibility: .visible) {
                Button("Delete everything", role: .destructive) {
                    store.deleteAll()
                    message = "All data deleted from this device."
                }
            } message: {
                Text("Export a backup first if you might want it back.")
            }
        }
    }

    private func count(_ n: Int, _ one: String, _ many: String) -> String { "\(n) \(n == 1 ? one : many)" }

    private func restore(_ data: Data) {
        do {
            let counts = try store.importData(data, mode: importMode)
            message = "Imported \(count(counts.salaries, "salary", "salaries")), \(count(counts.budgets, "budget", "budgets")) and \(count(counts.loans, "loan", "loans"))."
        } catch {
            message = error.localizedDescription
        }
    }
}

/// Wraps the backup bytes so `.fileExporter` can save them through the Files app.
struct BackupDocument: FileDocument {
    static let readableContentTypes: [UTType] = [.json]
    var data: Data

    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws { data = configuration.file.regularFileContents ?? Data() }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}
