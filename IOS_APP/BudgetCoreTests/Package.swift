// swift-tools-version: 6.0
//
// Runs the app's calculation code (BudgetCalculator/BudgetCalculator/Core, linked in through
// Sources/BudgetCore) on the Mac, against the same fixtures and tax file as the web tests.
//
//   cd IOS_APP/BudgetCoreTests && swift test
//
import PackageDescription

let package = Package(
    name: "BudgetCoreTests",
    platforms: [.macOS(.v15)],
    targets: [
        .target(name: "BudgetCore", path: "Sources/BudgetCore", swiftSettings: [.swiftLanguageMode(.v5)]),
        .testTarget(name: "BudgetCoreTests", dependencies: ["BudgetCore"], path: "Tests/BudgetCoreTests"),
    ]
)
