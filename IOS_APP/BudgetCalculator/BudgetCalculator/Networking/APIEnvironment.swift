//
//  APIEnvironment.swift
//  BudgetCalculator
//
//  Swift equivalent of client/src/environment.ts.
//

import Foundation

// Angular:
//     export const ENVIRONMENT = { apiUrl: 'https://localhost:5062' }
//
// Swift has no free-floating globals by convention, so constants get grouped under a
// type. An `enum` with no cases is the idiomatic container for this: unlike a `struct`,
// it has no initializer, so nobody can accidentally write `APIEnvironment()` and get a
// meaningless empty instance. It exists purely as a namespace.
enum APIEnvironment {

    /// Matches `applicationUrl` in api/BudgetPlanner.API/Properties/launchSettings.json.
    ///
    /// `static` means it belongs to the type, not to an instance — same keyword, same
    /// meaning as in C#. `let` makes it a constant.
    ///
    /// About the `!`: `URL(string:)` returns `URL?` because most strings aren't valid
    /// URLs. Force-unwrapping with `!` says "I guarantee this succeeds, crash if not."
    /// That's normally a bad habit, but here the input is a literal that can't change at
    /// runtime — if it were malformed, the app would crash on the very first launch of
    /// the very first build, which is as loud and early as a failure gets. Never do this
    /// with a string that came from a user, a file, or the network.
    /// `nonisolated` because the TLS delegate below reads this from a background thread —
    /// see the note on `isLocalDevelopment`. An immutable `let` of a `Sendable` type is
    /// always safe to share, so there's nothing to guard.
    nonisolated static let baseURL = URL(string: "https://localhost:5062")!

    /// The simulator shares the Mac's network stack, so `localhost` reaches the .NET
    /// process directly. A physical device does not — that would need the Mac's LAN IP.
    ///
    /// About `nonisolated`: this project builds with `SWIFT_DEFAULT_ACTOR_ISOLATION =
    /// MainActor`, so by default everything — including this computed property — is tied to
    /// the main actor and can only be touched from main-thread code. That's a good default
    /// for UI, but `URLSession`'s certificate delegate is called on a background thread, so
    /// reading this from there would be a data race.
    ///
    /// `nonisolated` opts this one property out. It's safe here for a specific reason: it
    /// reads nothing but an immutable `let` of a `Sendable` type, so there is no mutable
    /// state to race on. Swift 6 mode makes that a hard error rather than a warning, which
    /// is why the annotation is worth getting right now rather than later.
    nonisolated static var isLocalDevelopment: Bool {
        baseURL.host() == "localhost" || baseURL.host() == "127.0.0.1"
    }
}
