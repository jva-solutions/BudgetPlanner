//
//  APIClient.swift
//  BudgetCalculator
//
//  Swift equivalent of Angular's HttpClient + httpParams.service.ts.
//

import Foundation

// MARK: - Errors

/// Angular's services have no error handling at all — every call is a bare
/// `.subscribe(_ => ...)` with only a success path, so a failed request silently does
/// nothing. Swift makes that the harder option: a `throws` function's errors have to be
/// caught or propagated, or the code doesn't compile.
///
/// An `enum` with associated values is Swift's tagged union — like a TS discriminated
/// union, but exhaustively checked by the compiler in a `switch`.
enum APIError: Error, LocalizedError {
    case invalidURL
    case notHTTP
    case httpStatus(code: Int, body: String)
    case decoding(Error)
    case transport(Error)

    /// `LocalizedError` gives the error a user-facing message, reachable via
    /// `error.localizedDescription`. The view model surfaces this directly.
    var errorDescription: String? {
        switch self {
        case .invalidURL:
            return "Could not build a valid request URL."
        case .notHTTP:
            return "The server sent a response that wasn't HTTP."
        case .httpStatus(let code, let body):
            // String interpolation is `\(...)` rather than `${...}`.
            return "Server returned \(code).\(body.isEmpty ? "" : " \(body)")"
        case .decoding(let underlying):
            return "Couldn't read the server's response. \(underlying.localizedDescription)"
        case .transport(let underlying):
            return "Couldn't reach the server. \(underlying.localizedDescription)"
        }
    }
}

// MARK: - Client

/// One shared HTTP client.
///
/// `final` means it can't be subclassed. It's the default worth reaching for: it lets
/// the compiler resolve method calls statically instead of through a vtable, and it
/// documents that inheritance wasn't part of the design.
final class APIClient {

    /// Angular gets `HttpClient` from `inject()`. Swift has no DI container built in,
    /// so a shared instance is the usual lightweight answer.
    static let shared = APIClient()

    private let session: URLSession
    private let decoder: JSONDecoder

    private init() {
        self.decoder = .budgetPlanner

        #if DEBUG
        // `#if DEBUG` is a COMPILE-TIME condition, not a runtime `if`. In a Release build
        // the code between these markers isn't disabled — it isn't compiled at all, and
        // doesn't exist in the binary. That's what makes the certificate override below
        // safe to keep in the source tree.
        //
        // `.shared` can't take a delegate, so we build our own session to attach one.
        self.session = URLSession(
            configuration: .default,
            delegate: DevCertificateTrustDelegate(),
            delegateQueue: nil
        )
        #else
        self.session = URLSession(configuration: .default)
        #endif
    }

    /// One generic GET. Replaces every `httpClient.get<T>(...)` call in the Angular services.
    ///
    /// Reading the signature piece by piece:
    ///
    ///   `<T: Decodable>`   a generic type parameter, constrained to things that can be
    ///                      decoded from JSON. Same shape as TS's `<T>`, but the `: Decodable`
    ///                      constraint is enforced rather than a hint.
    ///   `async`            this function can suspend partway through and resume later.
    ///   `throws`           it can fail, and callers must handle that.
    ///   `-> T`             it returns the decoded value directly — not a wrapper, not a stream.
    ///
    /// The return type is inferred from the call site:
    ///
    ///     let rows: [AmortizationGroupedResults] = try await client.get(...)
    ///
    /// **This is the biggest conceptual shift from Angular.** `HttpClient.get()` returns an
    /// Observable: a stream you subscribe to, which may emit any number of times, and which
    /// doesn't even fire the request until someone subscribes. An `async` function is a
    /// plain function that happens to pause — it runs once, returns once, and reads top to
    /// bottom. There is no `.subscribe`, no `.pipe`, nothing to unsubscribe from, and no
    /// callback nesting. `await` marks the points where other work can run while this waits.
    func get<T: Decodable>(_ path: String, query: [String: String?] = [:]) async throws -> T {

        // MARK: Build the URL
        //
        // This is the direct analogue of httpParams.service.ts: skip nil values, stringify
        // the rest. `URLComponents` handles percent-encoding, so a description containing
        // a space or an ampersand can't corrupt the query string.
        guard var components = URLComponents(
            url: APIEnvironment.baseURL.appending(path: path),
            resolvingAgainstBaseURL: false
        ) else {
            throw APIError.invalidURL
        }

        // `compactMap` maps AND drops nils in one pass — TS's `.map(...).filter(Boolean)`,
        // except the result type loses the optionality, so downstream code sees plain values.
        let items = query.compactMap { key, value -> URLQueryItem? in
            guard let value else { return nil }
            return URLQueryItem(name: key, value: value)
        }
        // Leave the query off entirely when empty, rather than emitting a bare "?".
        components.queryItems = items.isEmpty ? nil : items.sorted { $0.name < $1.name }

        guard let url = components.url else { throw APIError.invalidURL }

        // MARK: Send it
        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.setValue("application/json", forHTTPHeaderField: "Accept")

        let data: Data
        let response: URLResponse
        do {
            // The `await`. Execution suspends here and the thread goes off to do other
            // work; when the response lands, execution resumes on the next line with both
            // values in hand.
            //
            // `(data, response)` destructures the returned tuple, like JS array destructuring.
            (data, response) = try await session.data(for: request)
        } catch {
            // `catch` with no pattern binds the error to an implicit constant named `error`.
            throw APIError.transport(error)
        }

        // MARK: Check the status
        guard let http = response as? HTTPURLResponse else {
            throw APIError.notHTTP
        }
        guard (200..<300).contains(http.statusCode) else {
            let body = String(data: data, encoding: .utf8) ?? ""
            throw APIError.httpStatus(code: http.statusCode, body: body)
        }

        // MARK: Decode
        do {
            return try decoder.decode(T.self, from: data)
        } catch {
            // Worth wrapping rather than rethrowing: decoding errors are the most common
            // failure when a C# DTO changes, and `DecodingError` carries the exact key path
            // that didn't match. Keeping the original error preserves that detail.
            throw APIError.decoding(error)
        }
    }
}

// MARK: - Development certificate trust

#if DEBUG

/// Accepts the ASP.NET development certificate — **debug builds only**.
///
/// The problem: `dotnet run` serves HTTPS using a self-signed certificate that only the
/// Mac's keychain trusts. The simulator has its own keychain and doesn't, so every request
/// to `https://localhost:5062` fails the TLS handshake before it ever reaches the server.
///
/// The fix: answer the server-trust challenge ourselves for localhost, and only localhost.
/// Everything else falls through to `.performDefaultHandling`, which is normal, full
/// certificate validation.
///
/// Two things keep this from being a security hole:
///   1. The host check — this cannot weaken a request to any real server.
///   2. `#if DEBUG` — the whole type is absent from a Release binary, so there is nothing
///      to accidentally ship. If you ever build for Release, the app will correctly refuse
///      to talk to a self-signed endpoint.
///
/// `NSObject` inheritance is required: `URLSessionDelegate` is an Objective-C protocol, and
/// the runtime checks which methods a delegate implements.
private final class DevCertificateTrustDelegate: NSObject, URLSessionDelegate {

    func urlSession(
        _ session: URLSession,
        didReceive challenge: URLAuthenticationChallenge
    ) async -> (URLSession.AuthChallengeDisposition, URLCredential?) {

        // `guard` is Swift's early-exit. It reads better than a nested `if` because the
        // happy path stays unindented, and the compiler requires the `else` branch to
        // leave the scope — so you can't fall through by mistake.
        guard challenge.protectionSpace.authenticationMethod == NSURLAuthenticationMethodServerTrust,
              APIEnvironment.isLocalDevelopment,
              challenge.protectionSpace.host == "localhost",
              let serverTrust = challenge.protectionSpace.serverTrust
        else {
            return (.performDefaultHandling, nil)
        }

        return (.useCredential, URLCredential(trust: serverTrust))
    }
}

#endif
