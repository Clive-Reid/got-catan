import Foundation

// ============================================================================
// Mathematical Hex Board Topology for Standard (19), Extended (30), and Grand (37)
// Exact 1:1 coordinate, vertex ID, edge ID, and harbor parity with src/shared/hexTopology.ts
// ============================================================================

public let HEX_RADIUS: Double = 2.2

public enum HexRing: String, Codable, Hashable, Sendable {
    case outer
    case middle
    case inner
    case center
}

public struct HexTopologyNode: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let index: Int
    public let ring: HexRing
    public let spiralOrder: Int
    public let q: Int
    public let r: Int
    public let center: Vec2XZ
    /// 6 corner vertex IDs ordered around the hex: N, NE, SE, S, SW, NW
    public let vertexIds: [String]
    /// 6 perimeter edge IDs where edgeIds[i] connects vertexIds[i] -> vertexIds[(i + 1) % 6]
    public let edgeIds: [String]
    /// Neighboring hex IDs that share an edge with this hex
    public let adjacentHexIds: [String]

    public init(
        id: String,
        index: Int,
        ring: HexRing,
        spiralOrder: Int,
        q: Int,
        r: Int,
        center: Vec2XZ,
        vertexIds: [String],
        edgeIds: [String],
        adjacentHexIds: [String]
    ) {
        self.id = id
        self.index = index
        self.ring = ring
        self.spiralOrder = spiralOrder
        self.q = q
        self.r = r
        self.center = center
        self.vertexIds = vertexIds
        self.edgeIds = edgeIds
        self.adjacentHexIds = adjacentHexIds
    }
}

public struct VertexTopologyNode: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let index: Int
    public let pos: Vec2XZ
    public let adjacentHexIds: [String]
    public let adjacentVertexIds: [String]
    public let incidentEdgeIds: [String]
    public let isCoastal: Bool
    public let harborId: String?

    public init(
        id: String,
        index: Int,
        pos: Vec2XZ,
        adjacentHexIds: [String],
        adjacentVertexIds: [String],
        incidentEdgeIds: [String],
        isCoastal: Bool,
        harborId: String?
    ) {
        self.id = id
        self.index = index
        self.pos = pos
        self.adjacentHexIds = adjacentHexIds
        self.adjacentVertexIds = adjacentVertexIds
        self.incidentEdgeIds = incidentEdgeIds
        self.isCoastal = isCoastal
        self.harborId = harborId
    }
}

public struct EdgeTopologyNode: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let index: Int
    public let vertexIds: [String]
    public let adjacentHexIds: [String]
    public let midpoint: Vec2XZ
    public let direction: Vec2XZ
    public let length: Double
    /// Y-axis rotation in radians aligning a local +X road segment onto this edge.
    public let angleY: Double
    public let isCoastal: Bool

    public init(
        id: String,
        index: Int,
        vertexIds: [String],
        adjacentHexIds: [String],
        midpoint: Vec2XZ,
        direction: Vec2XZ,
        length: Double,
        angleY: Double,
        isCoastal: Bool
    ) {
        self.id = id
        self.index = index
        self.vertexIds = vertexIds
        self.adjacentHexIds = adjacentHexIds
        self.midpoint = midpoint
        self.direction = direction
        self.length = length
        self.angleY = angleY
        self.isCoastal = isCoastal
    }
}

public struct HarborSlotTopology: Codable, Hashable, Sendable, Identifiable {
    public let id: String
    public let index: Int
    public let coastalEdgeId: String
    public let adjacentHexId: String
    public let vertexIds: [String]
    public let edgeMidpoint: Vec2XZ
    public let outwardNormal: Vec2XZ
    public let oceanPos: Vec2XZ
    public let angleY: Double
    public let defaultType: HarborType
    public let defaultPortId: WesterosPortId

    public init(
        id: String,
        index: Int,
        coastalEdgeId: String,
        adjacentHexId: String,
        vertexIds: [String],
        edgeMidpoint: Vec2XZ,
        outwardNormal: Vec2XZ,
        oceanPos: Vec2XZ,
        angleY: Double,
        defaultType: HarborType,
        defaultPortId: WesterosPortId
    ) {
        self.id = id
        self.index = index
        self.coastalEdgeId = coastalEdgeId
        self.adjacentHexId = adjacentHexId
        self.vertexIds = vertexIds
        self.edgeMidpoint = edgeMidpoint
        self.outwardNormal = outwardNormal
        self.oceanPos = oceanPos
        self.angleY = angleY
        self.defaultType = defaultType
        self.defaultPortId = defaultPortId
    }
}

public struct BoardTopology: Codable, Hashable, Sendable {
    public let mapPreset: MapPresetId
    public let hexRadius: Double
    public let boardRadius: Double
    public let hexes: [HexTopologyNode]
    public let vertices: [VertexTopologyNode]
    public let edges: [EdgeTopologyNode]
    public let harborSlots: [HarborSlotTopology]
    public let coastalEdgeIds: [String]
    public let hexById: [String: HexTopologyNode]
    public let vertexById: [String: VertexTopologyNode]
    public let edgeById: [String: EdgeTopologyNode]
    public let harborSlotById: [String: HarborSlotTopology]

    public init(
        mapPreset: MapPresetId,
        hexRadius: Double,
        boardRadius: Double,
        hexes: [HexTopologyNode],
        vertices: [VertexTopologyNode],
        edges: [EdgeTopologyNode],
        harborSlots: [HarborSlotTopology],
        coastalEdgeIds: [String],
        hexById: [String: HexTopologyNode],
        vertexById: [String: VertexTopologyNode],
        edgeById: [String: EdgeTopologyNode],
        harborSlotById: [String: HarborSlotTopology]
    ) {
        self.mapPreset = mapPreset
        self.hexRadius = hexRadius
        self.boardRadius = boardRadius
        self.hexes = hexes
        self.vertices = vertices
        self.edges = edges
        self.harborSlots = harborSlots
        self.coastalEdgeIds = coastalEdgeIds
        self.hexById = hexById
        self.vertexById = vertexById
        self.edgeById = edgeById
        self.harborSlotById = harborSlotById
    }

    public static let standard19: BoardTopology = HexTopologyBuilder.build(preset: .standard19)
    public static let extended30: BoardTopology = HexTopologyBuilder.build(preset: .extended30)
    public static let grand37: BoardTopology = HexTopologyBuilder.build(preset: .grand37)

    public static func forPreset(_ preset: MapPresetId) -> BoardTopology {
        switch preset {
        case .standard19: return standard19
        case .extended30: return extended30
        case .grand37: return grand37
        }
    }
}

public enum HexTopologyBuilder {
    private static let sqrt3: Double = 3.0.squareRoot()

    public static let hexCornerAnglesRad: [Double] = [
        -.pi / 2.0,
        -.pi / 6.0,
        .pi / 6.0,
        .pi / 2.0,
        5.0 * .pi / 6.0,
        7.0 * .pi / 6.0,
    ]

    /// 19 radius-2 axial hexes in standard Catan clockwise inward spiral (12 -> 6 -> 1).
    public static let spiralAxialCoords19: [AxialCoord] = [
        // Outer ring (12)
        AxialCoord(q: 0, r: -2), AxialCoord(q: 1, r: -2), AxialCoord(q: 2, r: -2),
        AxialCoord(q: 2, r: -1), AxialCoord(q: 2, r: 0), AxialCoord(q: 1, r: 1),
        AxialCoord(q: 0, r: 2), AxialCoord(q: -1, r: 2), AxialCoord(q: -2, r: 2),
        AxialCoord(q: -2, r: 1), AxialCoord(q: -2, r: 0), AxialCoord(q: -1, r: -1),
        // Inner ring (6)
        AxialCoord(q: 0, r: -1), AxialCoord(q: 1, r: -1), AxialCoord(q: 1, r: 0),
        AxialCoord(q: 0, r: 1), AxialCoord(q: -1, r: 1), AxialCoord(q: -1, r: 0),
        // Center (1)
        AxialCoord(q: 0, r: 0),
    ]

    /// 30 axial hexes in official 5-6p 3-4-5-6-5-4-3 layout (16 -> 10 -> 4).
    public static let spiralAxialCoords30: [AxialCoord] = [
        // Outer ring (16)
        AxialCoord(q: 0, r: -3), AxialCoord(q: 1, r: -3), AxialCoord(q: 2, r: -3),
        AxialCoord(q: 2, r: -2), AxialCoord(q: 2, r: -1), AxialCoord(q: 2, r: 0),
        AxialCoord(q: 1, r: 1), AxialCoord(q: 0, r: 2), AxialCoord(q: -1, r: 3),
        AxialCoord(q: -2, r: 3), AxialCoord(q: -3, r: 3), AxialCoord(q: -3, r: 2),
        AxialCoord(q: -3, r: 1), AxialCoord(q: -3, r: 0), AxialCoord(q: -2, r: -1),
        AxialCoord(q: -1, r: -2),
        // Middle ring (10)
        AxialCoord(q: 0, r: -2), AxialCoord(q: 1, r: -2), AxialCoord(q: 1, r: -1),
        AxialCoord(q: 1, r: 0), AxialCoord(q: 0, r: 1), AxialCoord(q: -1, r: 2),
        AxialCoord(q: -2, r: 2), AxialCoord(q: -2, r: 1), AxialCoord(q: -2, r: 0),
        AxialCoord(q: -1, r: -1),
        // Inner core (4)
        AxialCoord(q: 0, r: -1), AxialCoord(q: 0, r: 0),
        AxialCoord(q: -1, r: 1), AxialCoord(q: -1, r: 0),
    ]

    /// 37 radius-3 axial hexes (4-5-6-7-6-5-4) ordered 18 -> 12 -> 6 -> 1.
    public static let spiralAxialCoords37: [AxialCoord] = [
        AxialCoord(q: 0, r: -3), AxialCoord(q: 1, r: -3), AxialCoord(q: 2, r: -3),
        AxialCoord(q: 3, r: -3), AxialCoord(q: 3, r: -2), AxialCoord(q: 3, r: -1),
        AxialCoord(q: 3, r: 0), AxialCoord(q: 2, r: 1), AxialCoord(q: 1, r: 2),
        AxialCoord(q: 0, r: 3), AxialCoord(q: -1, r: 3), AxialCoord(q: -2, r: 3),
        AxialCoord(q: -3, r: 3), AxialCoord(q: -3, r: 2), AxialCoord(q: -3, r: 1),
        AxialCoord(q: -3, r: 0), AxialCoord(q: -2, r: -1), AxialCoord(q: -1, r: -2),
    ] + spiralAxialCoords19

    public static let harborPerimeterEdgeIndices: [MapPresetId: [Int]] = [
        .standard19: [0, 3, 7, 10, 13, 17, 20, 23, 27],
        .extended30: [0, 3, 7, 10, 14, 17, 21, 24, 28, 31, 35],
        .grand37: [0, 3, 7, 10, 14, 17, 21, 24, 28, 31, 35, 38],
    ]

    public static func worldPos(q: Int, r: Int, hexRadius: Double = HEX_RADIUS) -> Vec2XZ {
        let qd = Double(q)
        let rd = Double(r)
        return Vec2XZ(
            x: roundCoord(sqrt3 * hexRadius * (qd + rd / 2.0)),
            z: roundCoord(1.5 * hexRadius * rd)
        )
    }

    public static func axialToWorldXZ(q: Int, r: Int, hexRadius: Double = HEX_RADIUS) -> Vec2XZ {
        worldPos(q: q, r: r, hexRadius: hexRadius)
    }

    public static func hexCornerPosition(center: Vec2XZ, cornerIndex: Int, hexRadius: Double = HEX_RADIUS) -> Vec2XZ {
        let idx = ((cornerIndex % 6) + 6) % 6
        let angle = hexCornerAnglesRad[idx]
        return Vec2XZ(
            x: roundCoord(center.x + hexRadius * cos(angle)),
            z: roundCoord(center.z + hexRadius * sin(angle))
        )
    }

    public static func axialDistance(_ a: AxialCoord, _ b: AxialCoord) -> Int {
        let dq = a.q - b.q
        let dr = a.r - b.r
        let ds = (-a.q - a.r) - (-b.q - b.r)
        return (abs(dq) + abs(dr) + abs(ds)) / 2
    }

    private static func roundCoord(_ val: Double) -> Double {
        (val * 1_000_000.0).rounded() / 1_000_000.0
    }

    private static func coordKey(_ pos: Vec2XZ) -> String {
        let kx = Int((pos.x * 1000.0).rounded())
        let kz = Int((pos.z * 1000.0).rounded())
        return "\(kx):\(kz)"
    }

    private static func appendUnique(_ list: inout [String], _ item: String) {
        if !list.contains(item) {
            list.append(item)
        }
    }

    private static func spiralCoords(for preset: MapPresetId) -> [AxialCoord] {
        switch preset {
        case .standard19: return spiralAxialCoords19
        case .extended30: return spiralAxialCoords30
        case .grand37: return spiralAxialCoords37
        }
    }

    private static func ringLabel(preset: MapPresetId, index: Int) -> HexRing {
        switch preset {
        case .standard19:
            return index < 12 ? .outer : (index < 18 ? .inner : .center)
        case .extended30:
            return index < 16 ? .outer : (index < 26 ? .middle : .inner)
        case .grand37:
            if index < 18 { return .outer }
            if index < 30 { return .middle }
            if index < 36 { return .inner }
            return .center
        }
    }

    private struct MutableVertex {
        let id: String
        let index: Int
        let pos: Vec2XZ
        var adjacentHexIds: [String] = []
        var adjacentVertexIds: [String] = []
        var incidentEdgeIds: [String] = []
        var isCoastal: Bool = false
        var harborId: String? = nil
    }

    private struct MutableEdge {
        let id: String
        let index: Int
        let vertexIds: [String]
        var adjacentHexIds: [String] = []
        let midpoint: Vec2XZ
        let direction: Vec2XZ
        let length: Double
        let angleY: Double
        var isCoastal: Bool = false
    }

    private struct MutableHex {
        let id: String
        let index: Int
        let ring: HexRing
        let spiralOrder: Int
        let q: Int
        let r: Int
        let center: Vec2XZ
        let vertexIds: [String]
        let edgeIds: [String]
        var adjacentHexIds: [String] = []
    }

    public static func build(preset: MapPresetId = .standard19, hexRadius: Double = HEX_RADIUS) -> BoardTopology {
        let coords = spiralCoords(for: preset)
        let rawCenters = coords.map { worldPos(q: $0.q, r: $0.r, hexRadius: hexRadius) }

        var sumX = 0.0
        var sumZ = 0.0
        for rc in rawCenters {
            sumX += rc.x
            sumZ += rc.z
        }
        let denom = Double(max(rawCenters.count, 1))
        let offsetX = sumX / denom
        let offsetZ = sumZ / denom

        var vertexKeyToIndex: [String: Int] = [:]
        var mVertices: [MutableVertex] = []

        var edgeKeyToIndex: [String: Int] = [:]
        var mEdges: [MutableEdge] = []

        var mHexes: [MutableHex] = []

        func getOrCreateVertex(_ pos: Vec2XZ) -> Int {
            let key = coordKey(pos)
            if let existing = vertexKeyToIndex[key] {
                return existing
            }
            let idx = mVertices.count
            let id = "v_\(idx)"
            mVertices.append(
                MutableVertex(
                    id: id,
                    index: idx,
                    pos: Vec2XZ(x: roundCoord(pos.x), z: roundCoord(pos.z))
                )
            )
            vertexKeyToIndex[key] = idx
            return idx
        }

        func getOrCreateEdge(_ idxA: Int, _ idxB: Int) -> Int {
            let firstIdx = min(idxA, idxB)
            let secondIdx = max(idxA, idxB)
            let first = mVertices[firstIdx]
            let second = mVertices[secondIdx]
            let key = "\(first.id)--\(second.id)"
            if let existing = edgeKeyToIndex[key] {
                return existing
            }
            let idx = mEdges.count
            let id = "e_\(idx)"
            let dx = second.pos.x - first.pos.x
            let dz = second.pos.z - first.pos.z
            let length = hypot(dx, dz)
            let safeLen = length > 0 ? length : 1.0
            let direction = Vec2XZ(x: roundCoord(dx / safeLen), z: roundCoord(dz / safeLen))
            let midpoint = Vec2XZ(
                x: roundCoord((first.pos.x + second.pos.x) / 2.0),
                z: roundCoord((first.pos.z + second.pos.z) / 2.0)
            )
            let angleY = roundCoord(atan2(-dz, dx))

            mEdges.append(
                MutableEdge(
                    id: id,
                    index: idx,
                    vertexIds: [first.id, second.id],
                    midpoint: midpoint,
                    direction: direction,
                    length: roundCoord(length),
                    angleY: angleY
                )
            )
            edgeKeyToIndex[key] = idx

            appendUnique(&mVertices[firstIdx].adjacentVertexIds, second.id)
            appendUnique(&mVertices[secondIdx].adjacentVertexIds, first.id)
            appendUnique(&mVertices[firstIdx].incidentEdgeIds, id)
            appendUnique(&mVertices[secondIdx].incidentEdgeIds, id)
            return idx
        }

        for (index, coord) in coords.enumerated() {
            let id = "hex_\(index)"
            let ring = ringLabel(preset: preset, index: index)
            let center = Vec2XZ(
                x: roundCoord(rawCenters[index].x - offsetX),
                z: roundCoord(rawCenters[index].z - offsetZ)
            )

            var hexVertexIndices: [Int] = []
            hexVertexIndices.reserveCapacity(6)
            for k in 0..<6 {
                let corner = hexCornerPosition(center: center, cornerIndex: k, hexRadius: hexRadius)
                let vIdx = getOrCreateVertex(corner)
                appendUnique(&mVertices[vIdx].adjacentHexIds, id)
                hexVertexIndices.append(vIdx)
            }

            var hexEdgeIds: [String] = []
            hexEdgeIds.reserveCapacity(6)
            for k in 0..<6 {
                let eIdx = getOrCreateEdge(hexVertexIndices[k], hexVertexIndices[(k + 1) % 6])
                appendUnique(&mEdges[eIdx].adjacentHexIds, id)
                hexEdgeIds.append(mEdges[eIdx].id)
            }

            mHexes.append(
                MutableHex(
                    id: id,
                    index: index,
                    ring: ring,
                    spiralOrder: index,
                    q: coord.q,
                    r: coord.r,
                    center: center,
                    vertexIds: hexVertexIndices.map { mVertices[$0].id },
                    edgeIds: hexEdgeIds
                )
            )
        }

        var hexIdToIndex: [String: Int] = [:]
        for (i, h) in mHexes.enumerated() {
            hexIdToIndex[h.id] = i
        }

        var maxVertexDist = 0.0
        for i in 0..<mVertices.count {
            mVertices[i].isCoastal = mVertices[i].adjacentHexIds.count < 3
            let d = hypot(mVertices[i].pos.x, mVertices[i].pos.z)
            if d > maxVertexDist { maxVertexDist = d }
        }

        for i in 0..<mEdges.count {
            mEdges[i].isCoastal = mEdges[i].adjacentHexIds.count == 1
            if mEdges[i].adjacentHexIds.count == 2 {
                let hA = mEdges[i].adjacentHexIds[0]
                let hB = mEdges[i].adjacentHexIds[1]
                if let idxA = hexIdToIndex[hA], let idxB = hexIdToIndex[hB] {
                    appendUnique(&mHexes[idxA].adjacentHexIds, hB)
                    appendUnique(&mHexes[idxB].adjacentHexIds, hA)
                }
            }
        }

        // Order all outer coastal edges into a single continuous clockwise perimeter loop
        let rawCoastalEdgeIndices = mEdges.indices.filter { mEdges[$0].isCoastal }
        var coastalEdgesByVertex: [String: [Int]] = [:]
        for eIdx in rawCoastalEdgeIndices {
            for vid in mEdges[eIdx].vertexIds {
                coastalEdgesByVertex[vid, default: []].append(eIdx)
            }
        }

        let hex0 = mHexes[0]
        let startV0 = hex0.vertexIds[0]
        let startV1 = hex0.vertexIds[1]
        let firstCoastalEdgeIdx = rawCoastalEdgeIndices.first { eIdx in
            let vids = mEdges[eIdx].vertexIds
            return (vids[0] == startV0 && vids[1] == startV1) || (vids[0] == startV1 && vids[1] == startV0)
        } ?? rawCoastalEdgeIndices[0]

        var orderedCoastalEdgeIndices: [Int] = [firstCoastalEdgeIdx]
        var visitedCoastalEdgeIds: Set<String> = [mEdges[firstCoastalEdgeIdx].id]
        var currentVertexId = startV1

        while orderedCoastalEdgeIndices.count < rawCoastalEdgeIndices.count {
            let candidates = coastalEdgesByVertex[currentVertexId] ?? []
            guard let nextIdx = candidates.first(where: { !visitedCoastalEdgeIds.contains(mEdges[$0].id) }) else {
                break
            }
            orderedCoastalEdgeIndices.append(nextIdx)
            visitedCoastalEdgeIds.insert(mEdges[nextIdx].id)
            let vids = mEdges[nextIdx].vertexIds
            currentVertexId = vids[0] == currentVertexId ? vids[1] : vids[0]
        }

        let coastalEdgeIds = orderedCoastalEdgeIndices.map { mEdges[$0].id }

        // Place coastal harbors evenly along the perimeter
        let perimeterIndices = harborPerimeterEdgeIndices[preset] ?? []
        let presetHarborTypes = preset.config.harborTypes
        var genericCount = 0
        var harborSlots: [HarborSlotTopology] = []
        harborSlots.reserveCapacity(perimeterIndices.count)

        var vertexIdToIndex: [String: Int] = [:]
        for (i, v) in mVertices.enumerated() {
            vertexIdToIndex[v.id] = i
        }

        for (harborIdx, perimeterIdx) in perimeterIndices.enumerated() {
            let coastalEdge = mEdges[orderedCoastalEdgeIndices[perimeterIdx]]
            let adjacentHexId = coastalEdge.adjacentHexIds[0]
            let adjHex = mHexes[hexIdToIndex[adjacentHexId]!]

            let nxRaw = coastalEdge.midpoint.x - adjHex.center.x
            let nzRaw = coastalEdge.midpoint.z - adjHex.center.z
            let nLen = hypot(nxRaw, nzRaw)
            let safeNLen = nLen > 0 ? nLen : 1.0
            let outwardNormal = Vec2XZ(
                x: roundCoord(nxRaw / safeNLen),
                z: roundCoord(nzRaw / safeNLen)
            )

            let oceanOffset = hexRadius * 0.88
            let oceanPos = Vec2XZ(
                x: roundCoord(coastalEdge.midpoint.x + outwardNormal.x * oceanOffset),
                z: roundCoord(coastalEdge.midpoint.z + outwardNormal.z * oceanOffset)
            )
            let angleY = roundCoord(atan2(-outwardNormal.x, -outwardNormal.z))

            let id = "harbor_\(harborIdx)"
            let defaultType = presetHarborTypes[harborIdx % presetHarborTypes.count]
            let ordinal = defaultType == .generic ? genericCount : 0
            if defaultType == .generic { genericCount += 1 }
            let defaultPortId = GotLore.portId(for: defaultType, genericOrdinal: ordinal)

            if let v0Idx = vertexIdToIndex[coastalEdge.vertexIds[0]] {
                mVertices[v0Idx].harborId = id
            }
            if let v1Idx = vertexIdToIndex[coastalEdge.vertexIds[1]] {
                mVertices[v1Idx].harborId = id
            }

            harborSlots.append(
                HarborSlotTopology(
                    id: id,
                    index: harborIdx,
                    coastalEdgeId: coastalEdge.id,
                    adjacentHexId: adjacentHexId,
                    vertexIds: coastalEdge.vertexIds,
                    edgeMidpoint: coastalEdge.midpoint,
                    outwardNormal: outwardNormal,
                    oceanPos: oceanPos,
                    angleY: angleY,
                    defaultType: defaultType,
                    defaultPortId: defaultPortId
                )
            )
        }

        let finalHexes = mHexes.map {
            HexTopologyNode(
                id: $0.id,
                index: $0.index,
                ring: $0.ring,
                spiralOrder: $0.spiralOrder,
                q: $0.q,
                r: $0.r,
                center: $0.center,
                vertexIds: $0.vertexIds,
                edgeIds: $0.edgeIds,
                adjacentHexIds: $0.adjacentHexIds
            )
        }

        let finalVertices = mVertices.map {
            VertexTopologyNode(
                id: $0.id,
                index: $0.index,
                pos: $0.pos,
                adjacentHexIds: $0.adjacentHexIds,
                adjacentVertexIds: $0.adjacentVertexIds,
                incidentEdgeIds: $0.incidentEdgeIds,
                isCoastal: $0.isCoastal,
                harborId: $0.harborId
            )
        }

        let finalEdges = mEdges.map {
            EdgeTopologyNode(
                id: $0.id,
                index: $0.index,
                vertexIds: $0.vertexIds,
                adjacentHexIds: $0.adjacentHexIds,
                midpoint: $0.midpoint,
                direction: $0.direction,
                length: $0.length,
                angleY: $0.angleY,
                isCoastal: $0.isCoastal
            )
        }

        let hexById = Dictionary(uniqueKeysWithValues: finalHexes.map { ($0.id, $0) })
        let vertexById = Dictionary(uniqueKeysWithValues: finalVertices.map { ($0.id, $0) })
        let edgeById = Dictionary(uniqueKeysWithValues: finalEdges.map { ($0.id, $0) })
        let harborSlotById = Dictionary(uniqueKeysWithValues: harborSlots.map { ($0.id, $0) })

        return BoardTopology(
            mapPreset: preset,
            hexRadius: hexRadius,
            boardRadius: roundCoord(maxVertexDist),
            hexes: finalHexes,
            vertices: finalVertices,
            edges: finalEdges,
            harborSlots: harborSlots,
            coastalEdgeIds: coastalEdgeIds,
            hexById: hexById,
            vertexById: vertexById,
            edgeById: edgeById,
            harborSlotById: harborSlotById
        )
    }
}
