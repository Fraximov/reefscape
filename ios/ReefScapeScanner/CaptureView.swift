#if !targetEnvironment(simulator)
import RealityKit
import SwiftUI

@MainActor
struct CaptureView: View {
    let controller: ScanController
    let session: ObjectCaptureSession
    @State private var confirmCancel = false

    var body: some View {
        ObjectCaptureView(session: session)
            .ignoresSafeArea()
            .safeAreaInset(edge: .top) {
                HStack {
                    Text("Rock capture").font(.headline)
                    Spacer()
                    Button("Cancel") { confirmCancel = true }
                        .disabled(controller.cancellingCapture)
                }
                .padding(14)
                .background(.regularMaterial)
            }
            .safeAreaInset(edge: .bottom) {
                VStack(alignment: .leading, spacing: 12) {
                    controls
                    if let hint = controller.captureHint {
                        Text(hint).font(.footnote).foregroundStyle(.secondary)
                    }
                }
                .frame(maxWidth: 520, alignment: .leading)
                .padding(16)
                .frame(maxWidth: .infinity)
                .background(.regularMaterial)
            }
            .confirmationDialog("Discard this capture?", isPresented: $confirmCancel, titleVisibility: .visible) {
                Button("Discard capture", role: .destructive) { controller.cancelCapture() }
            }
            .modifier(KeepScreenAwake())
    }

    @ViewBuilder
    private var controls: some View {
        if controller.cancellingCapture {
            ProgressView("Closing the camera…")
        } else if controller.preparingFlip {
            instruction("Turn the rock over", "Set the rock down with its underside facing up. Then center it in the camera again.")
            primary("Rock is flipped", action: controller.flipRock)
            Button("Keep current side") { controller.skipFlip() }
                .buttonStyle(.bordered)
        } else {
            switch controller.captureState {
            case .initializing:
                ProgressView("Starting camera…")
            case .ready:
                instruction(controller.flipped ? "Frame the underside" : "Frame the rock",
                            "Center the rock and keep the surface below it in view.")
                primary("Detect rock", action: controller.detect)
            case .detecting:
                instruction("Check the outline", "Adjust the box so it fully encloses the rock.")
                primary("Begin capture", action: controller.captureRock)
                Button("Reset outline") { controller.resetDetection() }
                    .buttonStyle(.bordered)
            case .capturing:
                if controller.reachedLimit {
                    instruction("Capture limit reached", "Build the model from the images already captured.")
                } else if controller.passComplete {
                    instruction("Circle complete", "Capture from a different height or flip the rock to scan its underside.")
                    Button("Scan from another height", action: controller.nextPass).buttonStyle(.bordered)
                    Button("Scan underside", action: controller.prepareFlip).buttonStyle(.bordered)
                } else {
                    instruction(controller.flipped ? "Circle the underside" : "Circle the rock",
                                "Move slowly around the rock until the capture ring fills.")
                    Text("\(controller.shots) photos captured")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
                if controller.completedPasses > 0 || controller.reachedLimit {
                    primary("Build rock model", action: controller.finishCapture)
                }
            case .finishing, .completed:
                ProgressView("Saving capture…")
            case .failed:
                ProgressView("Closing the camera…")
            @unknown default:
                ProgressView("Preparing capture…")
            }
        }
    }

    private func instruction(_ title: String, _ detail: String) -> some View {
        VStack(alignment: .leading, spacing: 4) {
            Text(title).font(.headline)
            Text(detail).font(.subheadline).foregroundStyle(.secondary)
        }
        .accessibilityElement(children: .combine)
    }

    private func primary(_ title: String, action: @escaping () -> Void) -> some View {
        Button(action: action) {
            Text(title).fontWeight(.semibold).frame(maxWidth: .infinity, minHeight: 30)
        }
        .buttonStyle(.borderedProminent)
    }
}
#endif
