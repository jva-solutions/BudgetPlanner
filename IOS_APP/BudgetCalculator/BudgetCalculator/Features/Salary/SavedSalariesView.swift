//
//  SavedSalariesView.swift
//  BudgetCalculator
//
//  The "Saved salaries" card from the web, as a sheet: open, rename, duplicate, delete, and
//  compare two.
//

import SwiftUI

struct SavedSalariesView: View {
    @Environment(AppStore.self) private var store
    @Environment(\.dismiss) private var dismiss
    let onOpen: (SavedSalary) -> Void

    @State private var renaming: SavedSalary?
    @State private var newName = ""
    @State private var deleting: SavedSalary?
    @State private var compareIds: [String] = []

    var body: some View {
        NavigationStack {
            List {
                if store.salaries.isEmpty {
                    ContentUnavailableView("Nothing saved yet", systemImage: "tray",
                                           description: Text("Saved salaries stay on this device and power your budgets."))
                }
                Section {
                    ForEach(store.salaries) { saved in
                        row(saved)
                    }
                } footer: {
                    if store.salaries.count >= 2 { Text("Tap the circles to pick two salaries to compare.") }
                }
                if compareIds.count == 2,
                   let a = store.salary(id: compareIds[0]), let b = store.salary(id: compareIds[1]),
                   let ra = store.result(for: a), let rb = store.result(for: b) {
                    CompareSection(a: (a.name, ra), b: (b.name, rb))
                }
            }
            .navigationTitle("Saved salaries")
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("Done") { dismiss() } } }
            .alert("Rename salary", isPresented: Binding(get: { renaming != nil }, set: { if !$0 { renaming = nil } })) {
                TextField("Name", text: $newName)
                Button("Cancel", role: .cancel) {}
                Button("Save") { if let r = renaming { store.updateSalary(id: r.id, name: newName) } }
            }
            .confirmationDialog("Delete \"\(deleting?.name ?? "")\"?", isPresented: Binding(get: { deleting != nil }, set: { if !$0 { deleting = nil } }),
                                titleVisibility: .visible) {
                Button("Delete", role: .destructive) {
                    if let d = deleting {
                        store.deleteSalary(id: d.id)
                        compareIds.removeAll { $0 == d.id }
                    }
                }
            } message: {
                let count = store.budgets(for: deleting?.id).count
                Text(count > 0 ? "This also deletes \(count) budget\(count == 1 ? "" : "s") built on it." : "This cannot be undone.")
            }
        }
    }

    private func row(_ saved: SavedSalary) -> some View {
        HStack {
            Button {
                if compareIds.contains(saved.id) { compareIds.removeAll { $0 == saved.id } }
                else { compareIds = Array((compareIds + [saved.id]).suffix(2)) }
            } label: {
                Image(systemName: compareIds.contains(saved.id) ? "checkmark.circle.fill" : "circle")
            }
            .buttonStyle(.borderless)
            .accessibilityLabel(compareIds.contains(saved.id) ? "Remove \(saved.name) from comparison" : "Compare \(saved.name)")

            Button {
                onOpen(saved)
                dismiss()
            } label: {
                VStack(alignment: .leading) {
                    Text(saved.name).foregroundStyle(.primary)
                    if let r = store.result(for: saved) {
                        Text("\(r.netPerPaycheck.asCurrency) take-home per check").font(.caption).foregroundStyle(.secondary)
                    }
                }
            }
            .tint(.primary)
        }
        .swipeActions {
            Button("Delete", systemImage: "trash", role: .destructive) { deleting = saved }
            Button("Duplicate", systemImage: "plus.square.on.square") { store.duplicateSalary(saved) }
            Button("Rename", systemImage: "pencil") { newName = saved.name; renaming = saved }.tint(.blue)
        }
        .contextMenu {
            Button("Rename", systemImage: "pencil") { newName = saved.name; renaming = saved }
            Button("Duplicate", systemImage: "plus.square.on.square") { store.duplicateSalary(saved) }
            Button("Delete", systemImage: "trash", role: .destructive) { deleting = saved }
        }
    }
}

private struct CompareSection: View {
    let a: (name: String, result: SalaryResult)
    let b: (name: String, result: SalaryResult)

    var body: some View {
        Section("\(a.name) vs \(b.name)") {
            compareRow("Gross pay (year)") { $0.grossYearly }
            compareRow("Total tax (year)") { $0.totalTax }
            compareRow("Take-home (year)") { $0.netYearly }
            compareRow("Take-home (month)") { $0.netYearly / 12 }
            compareRow("Take-home (paycheck)") { $0.netPerPaycheck }
        }
    }

    private func compareRow(_ label: String, _ pick: (SalaryResult) -> Double) -> some View {
        let va = pick(a.result), vb = pick(b.result), diff = vb - va
        return VStack(alignment: .leading, spacing: 2) {
            Text(label).font(.subheadline.weight(.semibold))
            HStack {
                Text(va.asCurrency)
                Spacer()
                Text(vb.asCurrency)
                Spacer()
                Text((diff > 0 ? "+" : "") + diff.asCurrency).foregroundStyle(diff >= 0 ? Brand.green : .red)
            }
            .font(.footnote.monospacedDigit())
        }
        .accessibilityElement(children: .combine)
    }
}
