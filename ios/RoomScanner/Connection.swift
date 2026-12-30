import Foundation
import Security

/// Access to one Circuit Bench account, read from the QR code in the web app. The key can only add scans.
/// The backlog note in convex/scans.ts explains why this is a QR code and not passkey sign-in.
struct Connection: Codable, Equatable {
    let site: URL
    let key: String

    /// Reads `circuitbench-scanner://connect?site=https://…&key=…`.
    init?(link: URL) {
        guard link.scheme == "circuitbench-scanner", link.host() == "connect",
              let items = URLComponents(url: link, resolvingAgainstBaseURL: false)?.queryItems,
              let key = items.first(where: { $0.name == "key" })?.value, !key.isEmpty,
              let site = items.first(where: { $0.name == "site" })?.value.flatMap(URL.init(string:)),
              site.scheme == "https", site.host() != nil else { return nil }
        self.site = site
        self.key = key
    }

    enum Failure: LocalizedError {
        case disconnected, rejected(Int)
        var errorDescription: String? {
            switch self {
            case .disconnected: "This iPhone is no longer connected. Scan a new code in Circuit Bench."
            case .rejected(let status): "Circuit Bench did not accept the scan (\(status))."
            }
        }
    }

    func check() async throws { try await post("scanner/connect", query: [], body: Data()) }

    /// Repeating an upload is harmless. The server keeps one copy per room.
    func upload(_ scan: URL) async throws {
        let name = scan.deletingPathExtension().lastPathComponent
        try await post("scanner/scans", query: [URLQueryItem(name: "name", value: name)], body: Data(contentsOf: scan))
    }

    private func post(_ path: String, query: [URLQueryItem], body: Data) async throws {
        var request = URLRequest(url: site.appending(path: path).appending(queryItems: query))
        request.httpMethod = "POST"
        request.setValue("Bearer \(key)", forHTTPHeaderField: "Authorization")
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        let (_, response) = try await URLSession.shared.upload(for: request, from: body)
        let status = (response as? HTTPURLResponse)?.statusCode ?? 0
        if status == 401 { throw Failure.disconnected }
        guard (200..<300).contains(status) else { throw Failure.rejected(status) }
    }

    // MARK: Keychain

    private static let item: [CFString: Any] = [kSecClass: kSecClassGenericPassword, kSecAttrService: "circuit-bench"]

    static func saved() -> Connection? {
        var result: CFTypeRef?
        let query = item.merging([kSecReturnData: true]) { $1 }
        guard SecItemCopyMatching(query as CFDictionary, &result) == errSecSuccess, let data = result as? Data else { return nil }
        return try? JSONDecoder().decode(Connection.self, from: data)
    }

    /// Replaces the saved connection. Nil forgets it.
    static func save(_ connection: Connection?) throws {
        SecItemDelete(item as CFDictionary)
        guard let connection else { return }
        let values: [CFString: Any] = [
            kSecValueData: try JSONEncoder().encode(connection),
            kSecAttrAccessible: kSecAttrAccessibleWhenUnlockedThisDeviceOnly,
        ]
        let status = SecItemAdd(item.merging(values) { $1 } as CFDictionary, nil)
        guard status == errSecSuccess else { throw NSError(domain: NSOSStatusErrorDomain, code: Int(status)) }
    }
}
