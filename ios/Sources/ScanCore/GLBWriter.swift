import Foundation
import simd

struct ScanMesh {
    var positions: [SIMD3<Float>]
    var normals: [SIMD3<Float>]
    var textureCoordinates: [SIMD2<Float>]
    var surfaces: [ScanSurface]
}

struct ScanSurface {
    var indices: [UInt32]
    var material: ScanMaterial
}

struct ScanMaterial: Hashable {
    var color = SIMD4<Float>(repeating: 1)
    var texture: Data?
}

public enum ScanConversionError: LocalizedError {
    case emptyModel
    case invalidGeometry
    case unsupportedGeometry
    case unreadableTexture
    case fileTooLarge

    public var errorDescription: String? {
        switch self {
        case .emptyModel: return "No rock mesh was found in this USDZ."
        case .invalidGeometry: return "The model contains invalid mesh data."
        case .unsupportedGeometry: return "The model contains a surface that could not be converted to triangles."
        case .unreadableTexture: return "The model’s color texture could not be read."
        case .fileTooLarge: return "This scan is too large to export as a GLB."
        }
    }
}

struct GLBWriter {
    private var binary = Data()
    private var bufferViews: [[String: Any]] = []
    private var accessors: [[String: Any]] = []
    private var materials: [[String: Any]] = []
    private var materialIndices: [ScanMaterial: Int] = [:]
    private var images: [[String: Any]] = []

    mutating func encode(_ meshes: [ScanMesh]) throws -> Data {
        guard !meshes.isEmpty else { throw ScanConversionError.emptyModel }

        var minPosition = SIMD3<Float>(repeating: .infinity)
        var maxPosition = SIMD3<Float>(repeating: -.infinity)
        for mesh in meshes {
            for position in mesh.positions {
                guard position.x.isFinite, position.y.isFinite, position.z.isFinite else {
                    throw ScanConversionError.invalidGeometry
                }
                minPosition = simd_min(minPosition, position)
                maxPosition = simd_max(maxPosition, position)
            }
        }
        guard minPosition.x.isFinite else { throw ScanConversionError.emptyModel }
        let center = (maxPosition + minPosition) / 2
        let origin = SIMD3(center.x, minPosition.y, center.z)

        var primitives: [[String: Any]] = []
        for mesh in meshes {
            let count = mesh.positions.count
            guard count > 0, !mesh.surfaces.isEmpty else { continue }

            let positions = mesh.positions.map { $0 - origin }
            let minimum = positions.reduce(positions[0], simd_min)
            let maximum = positions.reduce(positions[0], simd_max)
            var positionAccessor: [String: Any] = [
                "min": [minimum.x, minimum.y, minimum.z],
                "max": [maximum.x, maximum.y, maximum.z]
            ]
            positionAccessor["bufferView"] = addView(float3Data(positions), target: 34962)
            var attributes = ["POSITION": addAccessor(type: "VEC3", count: count, component: 5126, positionAccessor)]

            if mesh.normals.count == count {
                let view = addView(float3Data(mesh.normals), target: 34962)
                attributes["NORMAL"] = addAccessor(type: "VEC3", count: count, component: 5126, ["bufferView": view])
            }
            if mesh.textureCoordinates.count == count {
                var coordinates = Data()
                coordinates.reserveCapacity(count * 8)
                for uv in mesh.textureCoordinates {
                    coordinates.appendWord(uv.x.bitPattern)
                    coordinates.appendWord(uv.y.bitPattern)
                }
                let view = addView(coordinates, target: 34962)
                attributes["TEXCOORD_0"] = addAccessor(type: "VEC2", count: count, component: 5126, ["bufferView": view])
            }

            for surface in mesh.surfaces {
                guard !surface.indices.isEmpty, surface.indices.count.isMultiple(of: 3),
                      surface.indices.allSatisfy({ $0 < count }) else {
                    throw ScanConversionError.invalidGeometry
                }
                if surface.material.texture != nil, attributes["TEXCOORD_0"] == nil {
                    throw ScanConversionError.unreadableTexture
                }
                var indices = Data()
                indices.reserveCapacity(surface.indices.count * 4)
                for index in surface.indices { indices.appendWord(index) }
                let view = addView(indices, target: 34963)
                let indexAccessor = addAccessor(type: "SCALAR", count: surface.indices.count, component: 5125, ["bufferView": view])
                primitives.append([
                    "attributes": attributes, "indices": indexAccessor, "mode": 4,
                    "material": addMaterial(surface.material)
                ])
            }
        }
        guard !primitives.isEmpty else { throw ScanConversionError.emptyModel }
        binary.alignToWord(padding: 0)
        var document: [String: Any] = [
            "asset": ["version": "2.0", "generator": "ReefScape Scanner"],
            "scene": 0, "scenes": [["nodes": [0]]],
            "nodes": [["mesh": 0]], "meshes": [["primitives": primitives]],
            "buffers": [["byteLength": binary.count]], "bufferViews": bufferViews,
            "accessors": accessors, "materials": materials
        ]
        if !images.isEmpty {
            document["images"] = images
            document["textures"] = images.indices.map { ["source": $0] }
        }

        var json = try JSONSerialization.data(withJSONObject: document, options: [.sortedKeys])
        json.alignToWord(padding: 32)
        let length = 28 + json.count + binary.count
        guard length <= UInt32.max else { throw ScanConversionError.fileTooLarge }
        var file = Data()
        file.reserveCapacity(length)
        file.appendWord(0x4654_6C67)
        file.appendWord(2)
        file.appendWord(UInt32(length))
        file.appendWord(UInt32(json.count))
        file.appendWord(0x4E4F_534A)
        file.append(json)
        file.appendWord(UInt32(binary.count))
        file.appendWord(0x004E_4942)
        file.append(binary)
        return file
    }

    private mutating func addView(_ data: Data, target: Int? = nil) -> Int {
        binary.alignToWord(padding: 0)
        var view = ["buffer": 0, "byteOffset": binary.count, "byteLength": data.count]
        view["target"] = target
        binary.append(data)
        bufferViews.append(view)
        return bufferViews.count - 1
    }

    private mutating func addAccessor(type: String, count: Int, component: Int, _ info: [String: Any]) -> Int {
        var accessor = info
        accessor["type"] = type
        accessor["count"] = count
        accessor["componentType"] = component
        accessors.append(accessor)
        return accessors.count - 1
    }

    private mutating func addMaterial(_ material: ScanMaterial) -> Int {
        if let index = materialIndices[material] { return index }

        let color = material.color
        var pbr: [String: Any] = [
            "baseColorFactor": [color.x, color.y, color.z, color.w],
            "metallicFactor": 0, "roughnessFactor": 1
        ]
        if let texture = material.texture {
            let view = addView(texture)
            pbr["baseColorTexture"] = ["index": images.count]
            images.append(["bufferView": view, "mimeType": "image/png"])
        }
        let index = materials.count
        materials.append(["pbrMetallicRoughness": pbr])
        materialIndices[material] = index
        return index
    }

    private func float3Data(_ values: [SIMD3<Float>]) -> Data {
        var data = Data()
        data.reserveCapacity(values.count * 12)
        for value in values {
            data.appendWord(value.x.bitPattern)
            data.appendWord(value.y.bitPattern)
            data.appendWord(value.z.bitPattern)
        }
        return data
    }
}

private extension Data {
    mutating func appendWord(_ value: UInt32) {
        var word = value.littleEndian
        Swift.withUnsafeBytes(of: &word) { append(contentsOf: $0) }
    }

    mutating func alignToWord(padding: UInt8) {
        let remainder = count % 4
        if remainder != 0 { append(contentsOf: repeatElement(padding, count: 4 - remainder)) }
    }
}
