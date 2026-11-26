import Foundation
import ImageIO
import XCTest
@testable import ScanCore

final class ScanConverterTests: XCTestCase {
    func testConvertsTexturedUSDZToSelfContainedMetricGLB() throws {
        let input = try XCTUnwrap(Bundle.module.url(forResource: "metric-rock", withExtension: "usdz", subdirectory: "Fixtures"))
        let output = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString).appendingPathExtension("glb")
        defer { try? FileManager.default.removeItem(at: output) }

        // This USDZ uses centimeter coordinates and a translated node. The rock is 20 cm wide.
        try ScanConverter.exportGLB(from: input, to: output, referenceSizeMeters: SIMD3(0.2, 0.2, 0))
        let glb = try Data(contentsOf: output)
        XCTAssertEqual(word(glb, 0), 0x46546C67)
        XCTAssertEqual(word(glb, 4), 2)
        XCTAssertEqual(Int(word(glb, 8)), glb.count)
        let jsonLength = Int(word(glb, 12))
        XCTAssertEqual(word(glb, 16), 0x4E4F534A)
        let document = try XCTUnwrap(try JSONSerialization.jsonObject(with: glb[20..<(20 + jsonLength)]) as? [String: Any])
        let accessors = try XCTUnwrap(document["accessors"] as? [[String: Any]])
        let views = try XCTUnwrap(document["bufferViews"] as? [[String: Int]])
        let binaryStart = 28 + jsonLength
        XCTAssertEqual(word(glb, binaryStart - 4), 0x004E4942)
        XCTAssertEqual(Int(word(glb, binaryStart - 8)), glb.count - binaryStart)
        XCTAssertEqual(accessors[3]["count"] as? Int, 6)
        let minimum = try XCTUnwrap(accessors[0]["min"] as? [Double])
        let maximum = try XCTUnwrap(accessors[0]["max"] as? [Double])
        XCTAssertEqual(minimum[0], -0.1, accuracy: 0.0001)
        XCTAssertEqual(maximum[0], 0.1, accuracy: 0.0001)
        XCTAssertEqual(minimum[1], 0, accuracy: 0.0001)
        XCTAssertEqual(maximum[1], 0.2, accuracy: 0.0001)
        let uv = try XCTUnwrap(accessors[2]["bufferView"] as? Int)
        let uvStart = binaryStart + (try XCTUnwrap(views[uv]["byteOffset"]))
        XCTAssertEqual(Float(bitPattern: word(glb, uvStart)), 0)
        XCTAssertEqual(Float(bitPattern: word(glb, uvStart + 4)), 1)

        let images = try XCTUnwrap(document["images"] as? [[String: Any]])
        XCTAssertEqual(images.count, 1)
        let textureView = try XCTUnwrap(images[0]["bufferView"] as? Int)
        let start = binaryStart + (try XCTUnwrap(views[textureView]["byteOffset"]))
        let end = start + (try XCTUnwrap(views[textureView]["byteLength"]))
        let image = try XCTUnwrap(CGImageSourceCreateWithData(Data(glb[start..<end]) as CFData, nil))
        XCTAssertEqual(try XCTUnwrap(CGImageSourceCreateImageAtIndex(image, 0, nil)).width, 2)
    }

    func testRejectsIndicesPastVertexCount() {
        var writer = GLBWriter()
        let mesh = ScanMesh(
            positions: [SIMD3(0, 0, 0)], normals: [], textureCoordinates: [],
            surfaces: [ScanSurface(indices: [0, 1, 2], material: ScanMaterial())]
        )
        XCTAssertThrowsError(try writer.encode([mesh])) { error in
            XCTAssertEqual(error as? ScanConversionError, .invalidGeometry)
        }
    }

    private func word(_ data: Data, _ offset: Int) -> UInt32 {
        data.withUnsafeBytes { UInt32(littleEndian: $0.loadUnaligned(fromByteOffset: offset, as: UInt32.self)) }
    }
}
