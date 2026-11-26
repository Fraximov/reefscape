import CoreTransferable
import Foundation
import ImageIO
import QuickLookThumbnailing
import ScanCore
import UIKit
import UniformTypeIdentifiers

struct SavedScan: Codable, Identifiable, Sendable {
    let id: UUID
    let createdAt: Date
    let stitchingIncomplete: Bool
    var title: String { "Rock · \(createdAt.formatted(date: .abbreviated, time: .shortened))" }
    private var directory: URL { ScanFiles.directory.appendingPathComponent(id.uuidString, isDirectory: true) }
    var glbURL: URL {
        let timestamp = createdAt.ISO8601Format().replacingOccurrences(of: ":", with: "-")
        return directory.appendingPathComponent("ReefScape-Rock-\(timestamp).glb")
    }
    var thumbnailURL: URL { directory.appendingPathComponent("thumbnail.jpg") }
}

struct GLBFile: Transferable {
    let url: URL

    static var transferRepresentation: some TransferRepresentation {
        FileRepresentation(exportedContentType: UTType(exportedAs: "app.reefscape.scanner.glb")) {
            SentTransferredFile($0.url)
        }
    }
}

enum ScanFiles {
    static var directory: URL { URL.applicationSupportDirectory.appendingPathComponent("Rock Scans", isDirectory: true) }

    static func load() -> [SavedScan] {
        let folders = (try? FileManager.default.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil)) ?? []
        return folders.compactMap { folder -> SavedScan? in
            let info = folder.appendingPathComponent("scan.json")
            guard let data = try? Data(contentsOf: info),
                  let scan = try? JSONDecoder().decode(SavedScan.self, from: data),
                  folder.lastPathComponent == scan.id.uuidString,
                  FileManager.default.fileExists(atPath: scan.glbURL.path) else { return nil }
            return scan
        }.sorted { $0.createdAt > $1.createdAt }
    }

    static func export(model: URL, photos: URL, metricSize: SIMD3<Float>, stitchingIncomplete: Bool) async throws -> SavedScan {
        let scan = SavedScan(id: UUID(), createdAt: Date(), stitchingIncomplete: stitchingIncomplete)
        let folder = scan.glbURL.deletingLastPathComponent()
        let fm = FileManager.default
        try fm.createDirectory(at: folder, withIntermediateDirectories: true)
        do {
            try ScanConverter.exportGLB(from: model, to: scan.glbURL, referenceSizeMeters: metricSize)
            if let image = await thumbnail(model: model, photos: photos) {
                try image.write(to: scan.thumbnailURL, options: .atomic)
            }
            try JSONEncoder().encode(scan).write(to: folder.appendingPathComponent("scan.json"), options: .atomic)
            return scan
        } catch {
            try? fm.removeItem(at: folder)
            throw error
        }
    }

    static func remove(_ scan: SavedScan) throws {
        try FileManager.default.removeItem(at: scan.glbURL.deletingLastPathComponent())
    }

    private static func thumbnail(model: URL, photos: URL) async -> Data? {
        let request = QLThumbnailGenerator.Request(fileAt: model, size: CGSize(width: 384, height: 384),
                                                   scale: 1, representationTypes: .thumbnail)
        if let result = try? await QLThumbnailGenerator.shared.generateBestRepresentation(for: request),
           let data = UIImage(cgImage: result.cgImage).jpegData(compressionQuality: 0.82) {
            return data
        }

        let images = (try? FileManager.default.contentsOfDirectory(
            at: photos, includingPropertiesForKeys: nil, options: [.skipsHiddenFiles]
        )) ?? []
        for photo in images.sorted(by: { $0.lastPathComponent < $1.lastPathComponent }) {
            guard let source = CGImageSourceCreateWithURL(photo as CFURL, nil),
                  let frame = CGImageSourceCreateThumbnailAtIndex(source, 0, [
                    kCGImageSourceThumbnailMaxPixelSize: 384,
                    kCGImageSourceCreateThumbnailWithTransform: true,
                    kCGImageSourceCreateThumbnailFromImageAlways: true
                  ] as CFDictionary) else { continue }
            return UIImage(cgImage: frame).jpegData(compressionQuality: 0.82)
        }
        return nil
    }
}
