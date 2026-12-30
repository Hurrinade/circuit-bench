import AVFoundation
import RoomPlan
import SwiftUI

/// Runs one RoomPlan capture. Create a new one for every scan.
@MainActor @Observable
final class RoomScanner: NSObject, Identifiable, RoomCaptureViewDelegate {
    enum Phase {
        case scanning, processing
        case review(CapturedRoom)
        case failed(String)
    }

    private(set) var phase = Phase.scanning
    @ObservationIgnored let view = RoomCaptureView(frame: .zero)

    override init() {
        super.init()
        view.delegate = self
    }

    func start() async {
        guard await AVCaptureDevice.requestAccess(for: .video) else {
            phase = .failed("Allow camera access in Settings → Apps → Room Scanner.")
            return
        }
        // The screen may have closed while the permission prompt was up.
        guard view.delegate != nil else { return }
        UIApplication.shared.isIdleTimerDisabled = true
        view.captureSession.run(configuration: .init())
    }

    /// Ends the capture. RoomPlan then builds the final model and calls `didPresent`.
    func finish() {
        phase = .processing
        view.captureSession.stop()
    }

    /// Stops without producing a result. Safe to call after `finish`.
    func close() {
        view.delegate = nil
        view.captureSession.stop()
        UIApplication.shared.isIdleTimerDisabled = false
    }

    // MARK: RoomCaptureViewDelegate

    /// Also called when RoomPlan ends the scan itself, for example when the phone overheats.
    /// Always process, because a partial scan may still be usable.
    nonisolated func captureView(shouldPresent data: CapturedRoomData, error: (any Error)?) -> Bool {
        let message = error?.localizedDescription
        Task { @MainActor in
            // Do not overwrite a result that has already arrived.
            switch phase {
            case .scanning, .processing: phase = message.map(Phase.failed) ?? .processing
            case .review, .failed: break
            }
        }
        return true
    }

    nonisolated func captureView(didPresent room: CapturedRoom, error: (any Error)?) {
        let message = error?.localizedDescription
        Task { @MainActor in
            phase = room.walls.isEmpty ? .failed(message ?? "No walls found. Scan again and move slowly along each wall.") : .review(room)
        }
    }

    // The delegate protocol inherits NSCoding, but the scanner is never archived.
    nonisolated func encode(with coder: NSCoder) {}
    nonisolated required init?(coder: NSCoder) { fatalError("RoomScanner is not archived") }
}

struct ScanScreen: View {
    let scanner: RoomScanner
    let onSave: (CapturedRoom) throws -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var saveProblem: String?

    var body: some View {
        CaptureView(view: scanner.view)
            .ignoresSafeArea()
            .overlay {
                switch scanner.phase {
                case .processing: ProgressView("Building room")
                case .failed(let message): ContentUnavailableView("Scan failed", systemImage: "exclamationmark.triangle", description: Text(message)).background(.black)
                case .scanning, .review: EmptyView()
                }
            }
            .safeAreaInset(edge: .top) {
                HStack {
                    Button(role: .cancel) { dismiss() } label: { Text(cancelTitle) }
                        .buttonStyle(.bordered)
                    Spacer()
                    switch scanner.phase {
                    case .scanning: Button("Done", action: scanner.finish).buttonStyle(.borderedProminent)
                    case .review(let room): Button("Save") { save(room) }.buttonStyle(.borderedProminent)
                    case .processing, .failed: EmptyView()
                    }
                }
                .padding(.horizontal)
            }
            .safeAreaInset(edge: .bottom) {
                if case .review(let room) = scanner.phase {
                    Text("Walls \(room.walls.count)   Doors \(room.doors.count)   Windows \(room.windows.count)   Openings \(room.openings.count)")
                        .font(.callout.monospacedDigit())
                        .padding()
                }
            }
            .alert("Could not save scan", isPresented: .constant(saveProblem != nil)) {
                Button("OK") { saveProblem = nil }
            } message: { Text(saveProblem ?? "") }
            .task { await scanner.start() }
            .onDisappear(perform: scanner.close)
    }

    private var cancelTitle: String {
        switch scanner.phase {
        case .scanning, .processing: "Cancel"
        case .review: "Discard"
        case .failed: "Close"
        }
    }

    private func save(_ room: CapturedRoom) {
        do {
            try onSave(room)
            dismiss()
        } catch {
            saveProblem = error.localizedDescription
        }
    }
}

/// Hosts Apple's scanning view, which draws the camera, wall outlines and finished model.
private struct CaptureView: UIViewRepresentable {
    let view: RoomCaptureView
    func makeUIView(context: Context) -> RoomCaptureView { view }
    func updateUIView(_ view: RoomCaptureView, context: Context) {}
}
