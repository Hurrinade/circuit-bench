import RoomPlan
import SwiftUI

@main
struct RoomScannerApp: App {
    var body: some Scene {
        WindowGroup { ScanList() }
    }
}

/// Saved scans and their upload state. Tap one to share its JSON, swipe to delete it from the phone.
struct ScanList: View {
    @State private var store = ScanStore()
    @State private var scanner: RoomScanner?
    /// Read from a QR code and waiting for confirmation. Any website or code can open the link.
    @State private var offered: Connection?
    @Environment(\.scenePhase) private var scenePhase

    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(store.scans, id: \.self) { url in
                        ShareLink(item: url) {
                            HStack {
                                Text(url.deletingPathExtension().lastPathComponent)
                                Spacer()
                                if store.connection != nil {
                                    let done = store.uploaded.contains(url.lastPathComponent)
                                    Image(systemName: done ? "checkmark.icloud" : "icloud.and.arrow.up")
                                        .accessibilityLabel(done ? "In Circuit Bench" : "Waiting to upload")
                                }
                            }
                        }
                    }
                    .onDelete(perform: store.delete)
                } footer: {
                    Text(store.problem ?? store.connection.map { "Connected to \($0.site.host() ?? "Circuit Bench")" }
                         ?? "To upload scans, choose Connect iPhone in Circuit Bench and point the Camera app at the code.")
                }
            }
            .refreshable { await store.uploadPending() }
            .overlay {
                if !RoomCaptureSession.isSupported {
                    ContentUnavailableView("LiDAR required", systemImage: "iphone.slash", description: Text("Use an iPhone Pro, 12 or newer."))
                }
            }
            .navigationTitle("Room Scanner")
            .safeAreaInset(edge: .bottom) {
                Button { scanner = RoomScanner() } label: {
                    Text("Scan room").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .disabled(!RoomCaptureSession.isSupported)
                .padding()
            }
            .fullScreenCover(item: $scanner) { ScanScreen(scanner: $0, onSave: store.save) }
            .onOpenURL { offered = Connection(link: $0) }
            .alert("Connect to Circuit Bench?", isPresented: .init(get: { offered != nil }, set: { if !$0 { offered = nil } }), presenting: offered) { connection in
                Button("Connect") { Task { await store.connect(connection) } }
                Button("Cancel", role: .cancel) {}
            } message: { connection in
                Text("Scans on this iPhone, including new ones, will upload to \(connection.site.host() ?? "").")
            }
            .onChange(of: scenePhase, initial: true) {
                if scenePhase == .active { Task { await store.uploadPending() } }
            }
        }
    }
}
