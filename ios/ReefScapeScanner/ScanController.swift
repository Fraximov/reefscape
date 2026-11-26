import AVFoundation
import Observation
import RealityKit
import UIKit

@MainActor @Observable
final class ScanController {
    enum Work {
        case idle
        case modeling(Double?)
        case cancelling
        case exporting
    }

    var scans = ScanFiles.load()
    var selected: SavedScan?
    var error: String?
    var needsCameraSettings = false
    private(set) var checkingCamera = false
    private(set) var work = Work.idle

    var isBusy: Bool {
        if case .idle = work { return false }
        return true
    }

    var supportsCapture: Bool {
        #if targetEnvironment(simulator)
        false
        #else
        ObjectCaptureSession.isSupported && PhotogrammetrySession.isSupported
        #endif
    }

    func start() async {
        guard supportsCapture, !checkingCamera, !isBusy else { return }
        #if !targetEnvironment(simulator)
        guard capture == nil else { return }
        checkingCamera = true
        defer { checkingCamera = false }
        needsCameraSettings = false
        let status = AVCaptureDevice.authorizationStatus(for: .video)
        let authorized: Bool
        if status == .notDetermined {
            authorized = await AVCaptureDevice.requestAccess(for: .video)
        } else {
            authorized = status == .authorized
        }
        guard authorized else {
            needsCameraSettings = true
            error = "Allow camera access in Settings to scan a rock."
            return
        }
        let folder = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString, isDirectory: true)
        do {
            try FileManager.default.createDirectory(at: folder, withIntermediateDirectories: true)
            startCapture(in: folder)
        } catch {
            self.error = error.localizedDescription
        }
        #endif
    }

    func remove(_ scan: SavedScan) {
        do {
            try ScanFiles.remove(scan)
            scans.removeAll { $0.id == scan.id }
            if selected?.id == scan.id { selected = nil }
        } catch {
            self.error = error.localizedDescription
        }
    }

    func cancelModeling() {
        #if !targetEnvironment(simulator)
        guard case .modeling = work, let reconstruction else { return }
        work = .cancelling
        reconstruction.cancel()
        #endif
    }

    #if !targetEnvironment(simulator)
    private(set) var capture: ObjectCaptureSession?
    private(set) var captureState = ObjectCaptureSession.CaptureState.initializing
    private(set) var passComplete = false
    private(set) var completedPasses = 0
    private(set) var shots = 0
    private(set) var flipped = false
    private(set) var preparingFlip = false
    private(set) var cancellingCapture = false
    private(set) var captureHint: String?
    private var reconstruction: PhotogrammetrySession?
    private var stateTask: Task<Void, Never>?
    private var passTask: Task<Void, Never>?
    private var shotTask: Task<Void, Never>?

    var reachedLimit: Bool {
        guard let capture, capture.maximumNumberOfInputImages > 0 else { return false }
        return shots >= capture.maximumNumberOfInputImages
    }

    func detect() {
        guard let capture, case .ready = capture.state else { return }
        captureHint = capture.startDetecting() ? nil : "Point at the rock and the surface beneath it, then try again."
    }

    func resetDetection() {
        guard let capture, case .detecting = capture.state else { return }
        _ = capture.resetDetection()
    }

    func captureRock() {
        guard let capture, case .detecting = capture.state else { return }
        capture.startCapturing()
    }

    func nextPass() {
        guard let capture, case .capturing = capture.state, passComplete, !reachedLimit, !preparingFlip else { return }
        passComplete = false
        capture.beginNewScanPass()
    }

    func prepareFlip() {
        guard let capture, case .capturing = capture.state, passComplete, !reachedLimit else { return }
        capture.pause()
        preparingFlip = true
    }

    func flipRock() {
        guard let capture, preparingFlip else { return }
        capture.beginNewScanPassAfterFlip()
        if capture.isPaused { capture.resume() }
        preparingFlip = false
        passComplete = false
        flipped = true
    }

    func skipFlip() {
        guard let capture, preparingFlip else { return }
        capture.resume()
        preparingFlip = false
    }

    func finishCapture() {
        guard let capture, case .capturing = capture.state,
              !preparingFlip, completedPasses > 0 || reachedLimit else { return }
        capture.finish()
    }

    func cancelCapture() {
        guard let capture, !cancellingCapture else { return }
        cancellingCapture = true
        capture.cancel()
    }

    private func startCapture(in folder: URL) {
        let session = ObjectCaptureSession()
        let photos = folder.appendingPathComponent("Photos", isDirectory: true)
        let checkpoints = folder.appendingPathComponent("Checkpoints", isDirectory: true)
        var configuration = ObjectCaptureSession.Configuration()
        configuration.checkpointDirectory = checkpoints

        passComplete = false
        completedPasses = 0
        shots = 0
        flipped = false
        preparingFlip = false
        cancellingCapture = false
        captureHint = nil
        captureState = session.state
        capture = session

        let states = session.stateUpdates
        let passes = session.userCompletedScanPassUpdates
        let shotUpdates = session.numberOfShotsTakenUpdates
        stateTask = Task { [weak self] in
            for await state in states {
                guard !Task.isCancelled, let self else { return }
                captureState = state
                captureHint = nil
                switch state {
                case .completed:
                    endCapture()
                    if cancellingCapture {
                        try? FileManager.default.removeItem(at: folder)
                    } else {
                        await reconstruct(in: folder, photos: photos, checkpoints: checkpoints)
                    }
                    return
                case .failed(let error):
                    if !cancellingCapture { self.error = error.localizedDescription }
                    endCapture()
                    try? FileManager.default.removeItem(at: folder)
                    return
                default: break
                }
            }
        }
        passTask = Task { [weak self] in
            for await complete in passes {
                guard !Task.isCancelled, let self else { return }
                if complete && !passComplete { completedPasses += 1 }
                passComplete = complete
            }
        }
        shotTask = Task { [weak self] in
            for await count in shotUpdates {
                guard !Task.isCancelled, let self else { return }
                shots = count
            }
        }
        session.start(imagesDirectory: photos, configuration: configuration)
    }

    private func endCapture() {
        capture = nil
        stateTask = nil
        passTask?.cancel()
        passTask = nil
        shotTask?.cancel()
        shotTask = nil
    }

    private func reconstruct(in folder: URL, photos: URL, checkpoints: URL) async {
        work = .modeling(nil)
        defer {
            reconstruction = nil
            work = .idle
            try? FileManager.default.removeItem(at: folder)
        }

        do {
            var configuration = PhotogrammetrySession.Configuration()
            configuration.checkpointDirectory = checkpoints
            let session = try PhotogrammetrySession(input: photos, configuration: configuration)
            reconstruction = session
            let url = folder.appendingPathComponent("Rock.usdz")
            let fileRequest = PhotogrammetrySession.Request.modelFile(url: url, detail: .reduced)
            let output = session.outputs
            try session.process(requests: [.bounds, fileRequest])
            var metricSize: SIMD3<Float>?
            var model: URL?
            var requestError: Error?
            var stitchingIncomplete = false
            for try await event in output {
                switch event {
                case .requestProgress(let request, let fraction) where request == fileRequest:
                    if case .modeling = work, fraction.isFinite {
                        work = .modeling(min(max(0, fraction), 1))
                    }
                case .requestComplete(_, .bounds(let bounds)):
                    metricSize = bounds.extents
                case .requestComplete(_, .modelFile(let file)):
                    model = file
                case .requestError(_, let error):
                    requestError = error
                case .stitchingIncomplete:
                    stitchingIncomplete = true
                case .processingCancelled:
                    return
                case .processingComplete:
                    if case .cancelling = work { return }
                    if let requestError { throw requestError }
                    guard let model, let metricSize else { throw ScanFailure.missingModel }
                    work = .exporting
                    let needsReview = stitchingIncomplete
                    let saved = try await Task.detached(priority: .userInitiated) {
                        try await ScanFiles.export(model: model, photos: photos, metricSize: metricSize, stitchingIncomplete: needsReview)
                    }.value
                    scans.insert(saved, at: 0)
                    selected = saved
                    return
                default:
                    break
                }
            }
            throw ScanFailure.missingModel
        } catch {
            self.error = error.localizedDescription
        }
    }

    private enum ScanFailure: LocalizedError {
        case missingModel

        var errorDescription: String? { "Reconstruction ended before a complete rock model and its size were available." }
    }
    #endif
}
