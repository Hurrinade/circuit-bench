import RoomPlan
import SwiftUI

/// The scans on this phone and their upload to Circuit Bench.
@MainActor @Observable
final class ScanStore {
    private(set) var scans: [URL] = []
    private(set) var connection = Connection.saved()
    private(set) var isUploading = false
    /// Shown until the next successful upload.
    private(set) var problem: String?
    /// File names already in the connected account.
    private(set) var uploaded = Set(UserDefaults.standard.stringArray(forKey: "uploaded") ?? []) {
        didSet { UserDefaults.standard.set(Array(uploaded), forKey: "uploaded") }
    }

    init() { reload() }

    /// Newest first. File names start with the date, so they sort by time.
    func reload() {
        let files = try? FileManager.default.contentsOfDirectory(at: .documentsDirectory, includingPropertiesForKeys: nil)
        scans = (files ?? [])
            .filter { $0.pathExtension == "json" }
            .sorted { $0.lastPathComponent > $1.lastPathComponent }
    }

    /// Writes RoomPlan's own encoding unchanged, then uploads it. The web app does the conversion.
    /// Scans live in Documents, so the Files app shows them too.
    func save(_ room: CapturedRoom) throws {
        let formatter = DateFormatter()
        formatter.locale = Locale(identifier: "en_US_POSIX")
        formatter.dateFormat = "yyyy-MM-dd HH.mm.ss"
        let url = URL.documentsDirectory.appending(path: "\(formatter.string(from: .now)) room.json")
        try JSONEncoder().encode(room).write(to: url, options: .atomic)
        reload()
        Task { await uploadPending() }
    }

    /// Removes the phone's copy. A copy in Circuit Bench stays there.
    func delete(at offsets: IndexSet) {
        do {
            for index in offsets { try FileManager.default.removeItem(at: scans[index]) }
        } catch {
            problem = error.localizedDescription
        }
        reload()
    }

    /// Checks the new key before replacing a working connection.
    func connect(_ next: Connection) async {
        do {
            try await next.check()
            try Connection.save(next)
            connection = next
            // This may be another account, so offer it every scan. Known ones are not added twice.
            uploaded = []
            problem = nil
            await uploadPending()
        } catch {
            problem = error.localizedDescription
        }
    }

    /// Runs on launch, on return to the app, after a save and on pull to refresh.
    func uploadPending() async {
        reload()
        guard !isUploading else { return }
        isUploading = true
        defer { isUploading = false }
        // Look again each time. A scan can be saved, or another account connected, during an upload.
        while let connection, let scan = scans.first(where: { !uploaded.contains($0.lastPathComponent) }) {
            do {
                try await connection.upload(scan)
                guard connection == self.connection else { continue }
                uploaded.insert(scan.lastPathComponent)
                problem = nil
            } catch {
                guard connection == self.connection else { continue }
                problem = error.localizedDescription
                if case Connection.Failure.disconnected = error {
                    try? Connection.save(nil)
                    self.connection = nil
                }
                return
            }
        }
    }
}
