import CoreGraphics
import Foundation
import ImageIO
import SceneKit
import UniformTypeIdentifiers
import simd

#if os(iOS)
import UIKit
#elseif os(macOS)
import AppKit
#endif

public enum ScanConverter {
    /// The reference size is the full extent returned by RealityKit's reconstruction, in meters.
    public static func exportGLB(from input: URL, to output: URL, referenceSizeMeters: SIMD3<Float>) throws {
        let scene = try SCNScene(url: input, options: [.convertToYUp: true, .createNormalsIfAbsent: true])
        var meshes: [ScanMesh] = []
        var nodes = [scene.rootNode]
        var textures: [URL: Data] = [:]
        while let node = nodes.popLast() {
            nodes.append(contentsOf: node.childNodes.reversed())
            guard let geometry = node.geometry,
                  let positionSource = geometry.sources(for: .vertex).first,
                  !geometry.elements.isEmpty else { continue }

            let world = node.simdWorldTransform
            let linear = simd_float3x3(world.columns.0.xyz, world.columns.1.xyz, world.columns.2.xyz)
            let determinant = simd_determinant(linear)
            guard determinant.isFinite, determinant != 0 else { throw ScanConversionError.invalidGeometry }
            let positions = try vectors(in: positionSource, components: 3).map { value in
                (world * SIMD4(value.x, value.y, value.z, 1)).xyz
            }
            let normals: [SIMD3<Float>]
            if let source = geometry.sources(for: .normal).first {
                let normalTransform = simd_transpose(simd_inverse(linear))
                normals = try vectors(in: source, components: 3).map {
                    let value = normalTransform * $0
                    let length = simd_length(value)
                    return length.isFinite && length > 0 ? value / length : SIMD3(0, 1, 0)
                }
            } else {
                normals = []
            }
            let uvSources = geometry.sources(for: .texcoord)

            // SceneKit gives each material a UV channel and transform. Keep those coordinates
            // with the primitive that uses them, including when several surfaces share a mesh.
            for (index, element) in geometry.elements.enumerated() where element.primitiveCount > 0 {
                var indices = try triangles(in: element)
                if determinant < 0 {
                    for triangle in stride(from: 0, to: indices.count, by: 3) {
                        indices.swapAt(triangle + 1, triangle + 2)
                    }
                }
                let diffuse = geometry.materials.isEmpty ? nil : geometry.materials[index % geometry.materials.count].diffuse
                let material = try readMaterial(diffuse, input: input, textures: &textures)
                var coordinates: [SIMD2<Float>] = []
                if let diffuse, material.texture != nil, uvSources.indices.contains(diffuse.mappingChannel) {
                    let transform = simd_float4x4(diffuse.contentsTransform)
                    coordinates = try vectors(in: uvSources[diffuse.mappingChannel], components: 2).map { value in
                        // SceneKit's USD importer already gives top-left-origin UVs, as required by glTF.
                        let transformed = transform * SIMD4(value.x, value.y, 0, 1)
                        return SIMD2(transformed.x, transformed.y)
                    }
                }
                if let last = meshes.indices.last, meshes[last].positions == positions,
                   meshes[last].normals == normals, meshes[last].textureCoordinates == coordinates {
                    meshes[last].surfaces.append(ScanSurface(indices: indices, material: material))
                } else {
                    meshes.append(ScanMesh(
                        positions: positions, normals: normals, textureCoordinates: coordinates,
                        surfaces: [ScanSurface(indices: indices, material: material)]
                    ))
                }
            }
        }

        var minimum = SIMD3<Float>(repeating: .infinity)
        var maximum = SIMD3<Float>(repeating: -.infinity)
        for mesh in meshes {
            for point in mesh.positions {
                minimum = simd_min(minimum, point)
                maximum = simd_max(maximum, point)
            }
        }
        guard minimum.x.isFinite else { throw ScanConversionError.emptyModel }
        let size = simd_length(maximum - minimum)
        let metricSize = simd_length(referenceSizeMeters)
        guard size.isFinite, size > 0, metricSize.isFinite, metricSize > 0 else {
            throw ScanConversionError.invalidGeometry
        }
        let metersPerUnit = metricSize / size
        for index in meshes.indices {
            meshes[index].positions = meshes[index].positions.map { $0 * metersPerUnit }
        }

        var writer = GLBWriter()
        try writer.encode(meshes).write(to: output, options: .atomic)
    }

    private static func vectors(in source: SCNGeometrySource, components: Int) throws -> [SIMD3<Float>] {
        let width = components * MemoryLayout<Float>.size
        guard source.usesFloatComponents, source.bytesPerComponent == MemoryLayout<Float>.size,
              source.componentsPerVector >= components, source.vectorCount > 0,
              source.dataOffset >= 0, source.dataStride >= width,
              source.dataOffset + (source.vectorCount - 1) * source.dataStride + width <= source.data.count else {
            throw ScanConversionError.invalidGeometry
        }
        return try source.data.withUnsafeBytes { bytes in
            try (0..<source.vectorCount).map { index in
                let offset = source.dataOffset + index * source.dataStride
                let x = bytes.loadUnaligned(fromByteOffset: offset, as: Float.self)
                let y = bytes.loadUnaligned(fromByteOffset: offset + 4, as: Float.self)
                let z = components == 3 ? bytes.loadUnaligned(fromByteOffset: offset + 8, as: Float.self) : 0
                guard x.isFinite, y.isFinite, z.isFinite else { throw ScanConversionError.invalidGeometry }
                return SIMD3(x, y, z)
            }
        }
    }

    private static func triangles(in element: SCNGeometryElement) throws -> [UInt32] {
        let width = element.bytesPerIndex
        guard [1, 2, 4].contains(width), element.data.count.isMultiple(of: width) else {
            throw ScanConversionError.invalidGeometry
        }
        let raw = element.data.withUnsafeBytes { bytes in
            (0..<(bytes.count / width)).map { (index: Int) -> UInt32 in
                let offset = index * width
                switch width {
                case 1: return UInt32(bytes[offset])
                case 2: return UInt32(UInt16(littleEndian: bytes.loadUnaligned(fromByteOffset: offset, as: UInt16.self)))
                default: return UInt32(littleEndian: bytes.loadUnaligned(fromByteOffset: offset, as: UInt32.self))
                }
            }
        }
        let count = element.primitiveCount
        switch element.primitiveType {
        case .triangles:
            guard raw.count == count * 3 else { throw ScanConversionError.invalidGeometry }
            return raw
        case .triangleStrip:
            guard raw.count == count + 2 else { throw ScanConversionError.invalidGeometry }
            var triangles: [UInt32] = []
            triangles.reserveCapacity(count * 3)
            for index in 0..<count {
                let a = raw[index]
                let b = raw[index + 1]
                if index.isMultiple(of: 2) {
                    triangles.append(contentsOf: [a, b, raw[index + 2]])
                } else {
                    triangles.append(contentsOf: [b, a, raw[index + 2]])
                }
            }
            return triangles
        case .polygon:
            guard raw.count >= count else { throw ScanConversionError.invalidGeometry }
            var triangles: [UInt32] = []
            var start = count
            for faceSize in raw.prefix(count) {
                let end = start + Int(faceSize)
                guard faceSize >= 3, end <= raw.count else { throw ScanConversionError.invalidGeometry }
                for index in (start + 1)..<(end - 1) {
                    triangles.append(contentsOf: [raw[start], raw[index], raw[index + 1]])
                }
                start = end
            }
            guard start == raw.count else { throw ScanConversionError.invalidGeometry }
            return triangles
        default:
            throw ScanConversionError.unsupportedGeometry
        }
    }

    private static func readMaterial(_ property: SCNMaterialProperty?, input: URL, textures: inout [URL: Data]) throws -> ScanMaterial {
        guard let value = property?.contents else { return ScanMaterial() }
        #if os(iOS)
        if let color = value as? UIColor { return ScanMaterial(color: linearColor(color.cgColor)) }
        if let image = value as? UIImage, let cgImage = image.cgImage { return ScanMaterial(texture: try png(cgImage)) }
        #elseif os(macOS)
        if let color = value as? NSColor,
           let converted = color.usingColorSpace(.extendedSRGB) { return ScanMaterial(color: linearColor(converted.cgColor)) }
        if let image = value as? NSImage,
           let cgImage = image.cgImage(forProposedRect: nil, context: nil, hints: nil) {
            return ScanMaterial(texture: try png(cgImage))
        }
        #endif
        if CFGetTypeID(value as CFTypeRef) == CGImage.typeID {
            return ScanMaterial(texture: try png(value as! CGImage))
        }
        if let url = value as? URL {
            if let texture = textures[url] { return ScanMaterial(texture: texture) }
            let source = try imageSource(from: url, in: input)
            guard let image = CGImageSourceCreateImageAtIndex(source, 0, nil) else { throw ScanConversionError.unreadableTexture }
            let texture = try png(image)
            textures[url] = texture
            return ScanMaterial(texture: texture)
        }
        if let data = value as? Data, let source = CGImageSourceCreateWithData(data as CFData, nil),
           let image = CGImageSourceCreateImageAtIndex(source, 0, nil) {
            return ScanMaterial(texture: try png(image))
        }
        throw ScanConversionError.unreadableTexture
    }

    private static func imageSource(from url: URL, in input: URL) throws -> CGImageSource {
        // SceneKit can represent an embedded USDZ texture as a byte range of the source file.
        guard url.isFileURL else { throw ScanConversionError.unreadableTexture }
        if url.query == nil, let source = CGImageSourceCreateWithURL(url as CFURL, nil) { return source }
        guard url.resolvingSymlinksInPath().path == input.resolvingSymlinksInPath().path,
              let items = URLComponents(url: url, resolvingAgainstBaseURL: false)?.queryItems,
              let offset = items.first(where: { $0.name == "offset" })?.value.flatMap(UInt64.init),
              let size = items.first(where: { $0.name == "size" })?.value.flatMap(Int.init), size > 0 else {
            throw ScanConversionError.unreadableTexture
        }
        let file = try FileHandle(forReadingFrom: input)
        defer { try? file.close() }
        let fileSize = try file.seekToEnd()
        guard offset <= fileSize, UInt64(size) <= fileSize - offset else { throw ScanConversionError.unreadableTexture }
        try file.seek(toOffset: offset)
        guard let data = try file.read(upToCount: size), data.count == size,
              let source = CGImageSourceCreateWithData(data as CFData, nil) else {
            throw ScanConversionError.unreadableTexture
        }
        return source
    }

    private static func png(_ image: CGImage) throws -> Data {
        let data = NSMutableData()
        guard let output = CGImageDestinationCreateWithData(data, UTType.png.identifier as CFString, 1, nil) else {
            throw ScanConversionError.unreadableTexture
        }
        CGImageDestinationAddImage(output, image, nil)
        guard CGImageDestinationFinalize(output) else { throw ScanConversionError.unreadableTexture }
        return data as Data
    }

    private static func linearColor(_ color: CGColor) -> SIMD4<Float> {
        guard let space = CGColorSpace(name: CGColorSpace.linearSRGB),
              let linear = color.converted(to: space, intent: .defaultIntent, options: nil),
              let components = linear.components, components.count == 4 else { return SIMD4(repeating: 1) }
        return simd_clamp(SIMD4(Float(components[0]), Float(components[1]), Float(components[2]), Float(components[3])),
                          SIMD4(repeating: 0), SIMD4(repeating: 1))
    }
}

private extension SIMD4 where Scalar == Float {
    var xyz: SIMD3<Float> { SIMD3(x, y, z) }
}
