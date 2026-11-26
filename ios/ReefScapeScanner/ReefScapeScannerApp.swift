import SwiftUI
import UIKit

@main
@MainActor
struct ReefScapeScannerApp: App {
    var body: some Scene {
        WindowGroup {
            ScannerView()
                .preferredColorScheme(.dark)
                .tint(Color(red: 0.36, green: 0.88, blue: 0.80))
        }
    }
}

@MainActor
struct ScannerView: View {
    @State private var controller = ScanController()
    @State private var deleteConfirmation = false
    @Environment(\.openURL) private var openURL

    private let studioURL = URL(string: "https://reefscape-studio.good-pig-9925.chatgpt.site")!
    private let background = Color(red: 0.04, green: 0.09, blue: 0.13)
    private let panel = Color(red: 0.07, green: 0.16, blue: 0.21)

    var body: some View {
        ZStack {
            background.ignoresSafeArea()
            #if !targetEnvironment(simulator)
            if let session = controller.capture {
                CaptureView(controller: controller, session: session)
            } else {
                library
            }
            #else
            library
            #endif
        }
        .animation(.easeInOut(duration: 0.2), value: controller.isBusy)
        .alert("ReefScape Scanner", isPresented: Binding(
            get: { controller.error != nil },
            set: { if !$0 { controller.error = nil } }
        )) {
            if controller.needsCameraSettings {
                Button("Open Settings") {
                    if let url = URL(string: UIApplication.openSettingsURLString) { openURL(url) }
                }
            }
            Button("OK", role: .cancel) {}
        } message: {
            Text(controller.error ?? "")
        }
    }

    private var library: some View {
        NavigationStack {
            Group {
                if controller.isBusy {
                    workView
                } else {
                    ScrollView {
                        VStack(alignment: .leading, spacing: 24) {
                            introduction
                            savedScans
                        }
                        .frame(maxWidth: 540)
                        .padding(24)
                        .frame(maxWidth: .infinity)
                    }
                }
            }
            .background(background)
            .navigationTitle("ReefScape Scanner")
            .navigationBarTitleDisplayMode(.inline)
            .toolbarBackground(background, for: .navigationBar)
            .toolbarBackground(.visible, for: .navigationBar)
            .sheet(item: $controller.selected) { scan in
                result(for: scan)
            }
        }
    }

    private var introduction: some View {
        VStack(alignment: .leading, spacing: 14) {
            Image(systemName: "viewfinder")
                .font(.system(size: 32, weight: .light))
                .foregroundStyle(.tint)
                .accessibilityHidden(true)
            Text("Scan a rock").font(.largeTitle.bold())
            Text("Set the rock on a stable surface in even light, with room to walk around it. The camera will guide you through a full circle.")
                .foregroundStyle(.secondary)
                .fixedSize(horizontal: false, vertical: true)
            Button {
                Task { await controller.start() }
            } label: {
                Label(controller.checkingCamera ? "Checking camera access…" : "Start scan", systemImage: "camera.viewfinder")
                    .fontWeight(.semibold)
                    .frame(maxWidth: .infinity, minHeight: 38)
            }
            .buttonStyle(.borderedProminent)
            .disabled(!controller.supportsCapture || controller.checkingCamera)
            if !controller.supportsCapture {
                Text("Capture requires a supported LiDAR iPhone or iPad.")
                    .foregroundStyle(.secondary)
                    .font(.footnote)
            }
        }
        .padding(20)
        .background(panel, in: RoundedRectangle(cornerRadius: 22))
    }

    private var savedScans: some View {
        VStack(alignment: .leading, spacing: 12) {
            Text("Saved scans").font(.title3.bold()).accessibilityAddTraits(.isHeader)
            if controller.scans.isEmpty {
                Text("Completed scans will appear here.")
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
            }
            ForEach(controller.scans) { scan in
                Button {
                    controller.selected = scan
                } label: {
                    HStack(spacing: 14) {
                        thumbnail(for: scan)
                            .frame(width: 54, height: 54)
                            .clipShape(RoundedRectangle(cornerRadius: 12))
                        Text(scan.title)
                            .font(.subheadline.weight(.semibold))
                            .foregroundStyle(.primary)
                            .multilineTextAlignment(.leading)
                        Spacer()
                        Image(systemName: "chevron.right")
                            .font(.footnote.weight(.semibold))
                            .foregroundStyle(.secondary)
                            .accessibilityHidden(true)
                    }
                    .padding(10)
                    .background(panel, in: RoundedRectangle(cornerRadius: 16))
                }
                .buttonStyle(.plain)
            }
        }
    }

    private var workView: some View {
        VStack(alignment: .leading, spacing: 18) {
            switch controller.work {
            case .idle:
                EmptyView()
            case .modeling(let fraction):
                Text("Rebuilding the rock").font(.title.bold())
                Text("Keep ReefScape Scanner open while your device reconstructs the model.")
                    .foregroundStyle(.secondary)
                if let fraction {
                    ProgressView(value: fraction)
                        .accessibilityLabel("Reconstruction progress")
                } else {
                    ProgressView().accessibilityLabel("Preparing reconstruction")
                }
                Button("Cancel reconstruction", role: .cancel) { controller.cancelModeling() }
                    .buttonStyle(.bordered)
            case .cancelling:
                ProgressView("Cancelling reconstruction…")
            case .exporting:
                ProgressView("Preparing the GLB and thumbnail…")
            }
        }
        .frame(maxWidth: 450, alignment: .leading)
        .padding(28)
        .frame(maxWidth: .infinity, maxHeight: .infinity)
        .modifier(KeepScreenAwake())
    }

    private func result(for scan: SavedScan) -> some View {
        NavigationStack {
            ScrollView {
                VStack(alignment: .leading, spacing: 18) {
                    thumbnail(for: scan)
                        .frame(height: 230)
                        .clipShape(RoundedRectangle(cornerRadius: 22))
                    Text(scan.title).font(.title2.bold())
                    if scan.stitchingIncomplete {
                        Label("Some capture passes could not be combined. Check the model in ReefScape for missing surfaces.", systemImage: "exclamationmark.triangle")
                            .font(.subheadline)
                            .foregroundStyle(.yellow)
                    }
                    Text("Save the GLB to Files or AirDrop it to your computer. In ReefScape, choose Rock library → Import and confirm the rock’s real-world size.")
                        .foregroundStyle(.secondary)
                        .fixedSize(horizontal: false, vertical: true)
                    ShareLink(item: GLBFile(url: scan.glbURL), preview: SharePreview(scan.glbURL.lastPathComponent)) {
                        Label("Share GLB", systemImage: "square.and.arrow.up")
                            .fontWeight(.semibold)
                            .frame(maxWidth: .infinity, minHeight: 38)
                    }
                    .buttonStyle(.borderedProminent)
                    Link(destination: studioURL) {
                        Label("Open ReefScape Studio", systemImage: "safari")
                            .frame(maxWidth: .infinity, minHeight: 34)
                    }
                    .buttonStyle(.bordered)
                }
                .frame(maxWidth: 540)
                .padding(24)
                .frame(maxWidth: .infinity)
            }
            .background(background)
            .navigationTitle("Scan ready")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .topBarLeading) {
                    Button(role: .destructive) {
                        deleteConfirmation = true
                    } label: {
                        Label("Delete scan", systemImage: "trash")
                    }
                    .tint(.red)
                }
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Done") { controller.selected = nil }
                }
            }
            .confirmationDialog("Delete this scan?", isPresented: $deleteConfirmation, titleVisibility: .visible) {
                Button("Delete scan", role: .destructive) { controller.remove(scan) }
            }
        }
    }

    private func thumbnail(for scan: SavedScan) -> some View {
        GeometryReader { size in
            if let image = UIImage(contentsOfFile: scan.thumbnailURL.path) {
                Image(uiImage: image)
                    .resizable()
                    .scaledToFill()
                    .frame(width: size.size.width, height: size.size.height)
                    .clipped()
            } else {
                ZStack {
                    panel
                    Image(systemName: "cube.transparent").font(.title).foregroundStyle(.tint)
                }
            }
        }
        .accessibilityHidden(true)
    }
}

@MainActor
struct KeepScreenAwake: ViewModifier {
    @State private var previousValue = false

    func body(content: Content) -> some View {
        content
            .onAppear {
                previousValue = UIApplication.shared.isIdleTimerDisabled
                UIApplication.shared.isIdleTimerDisabled = true
            }
            .onDisappear {
                UIApplication.shared.isIdleTimerDisabled = previousValue
            }
    }
}
