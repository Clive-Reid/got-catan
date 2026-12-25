/**
 * Mathematical Hex Board Topology for All 3 Adaptive Map Scales:
 * - 'standard_19' (4 Players): 19 hexes (radius 2), 54 vertices, 72 edges, 30 coastal edges, 9 harbors
 * - 'extended_30' (5-6 Players, official 3-4-5-6-5-4-3 layout): 30 hexes, 80 vertices, 109 edges, 38 coastal edges, 11 harbors
 * - 'grand_37'    (7-8 Players, radius-3 4-5-6-7-6-5-4 layout): 37 hexes, 96 vertices, 132 edges, 42 coastal edges, 12 harbors
 *
 * All boards use pointy-top hexagons centered at (0, 0) on the 3D XZ tabletop plane,
 * ordered in clockwise inward spirals so token placement and 3D rendering align seamlessly.
 */

import {
  AxialCoord,
  BoardTopology,
  EdgeTopologyNode,
  HarborSlotTopology,
  HarborType,
  HexTopologyNode,
  MAP_PRESET_CONFIGS,
  MapPresetId,
  Vec2XZ,
  VertexTopologyNode,
  WesterosPortId,
} from './types';
import { getPortIdForHarborType } from './gotLore';

export const HEX_RADIUS = 2.2;

const SQRT3 = Math.sqrt(3);

export const HEX_CORNER_ANGLES_RAD: readonly number[] = [
  -Math.PI / 2,
  -Math.PI / 6,
  Math.PI / 6,
  Math.PI / 2,
  (5 * Math.PI) / 6,
  (7 * Math.PI) / 6,
] as const;

/**
 * 19 radius-2 axial hexes ordered in standard Catan clockwise inward spiral (12 outer -> 6 inner -> 1 center).
 */
export const SPIRAL_AXIAL_COORDS: readonly AxialCoord[] = [
  // Outer ring (12)
  { q: 0, r: -2 },
  { q: 1, r: -2 },
  { q: 2, r: -2 },
  { q: 2, r: -1 },
  { q: 2, r: 0 },
  { q: 1, r: 1 },
  { q: 0, r: 2 },
  { q: -1, r: 2 },
  { q: -2, r: 2 },
  { q: -2, r: 1 },
  { q: -2, r: 0 },
  { q: -1, r: -1 },
  // Inner ring (6)
  { q: 0, r: -1 },
  { q: 1, r: -1 },
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
  // Center (1)
  { q: 0, r: 0 },
] as const;

/**
 * 30 axial hexes in official Catan 5-6 Player Extension 3-4-5-6-5-4-3 symmetrical layout
 * (-3 <= q <= 2, -3 <= r <= 3, -3 <= q + r <= 2), ordered in a 3-layer clockwise inward spiral (16 -> 10 -> 4).
 */
export const EXTENDED_30_SPIRAL_AXIAL_COORDS: readonly AxialCoord[] = [
  // Outer ring (16 hexes clockwise from NW corner)
  { q: 0, r: -3 },
  { q: 1, r: -3 },
  { q: 2, r: -3 },
  { q: 2, r: -2 },
  { q: 2, r: -1 },
  { q: 2, r: 0 },
  { q: 1, r: 1 },
  { q: 0, r: 2 },
  { q: -1, r: 3 },
  { q: -2, r: 3 },
  { q: -3, r: 3 },
  { q: -3, r: 2 },
  { q: -3, r: 1 },
  { q: -3, r: 0 },
  { q: -2, r: -1 },
  { q: -1, r: -2 },
  // Middle ring (10 hexes clockwise)
  { q: 0, r: -2 },
  { q: 1, r: -2 },
  { q: 1, r: -1 },
  { q: 1, r: 0 },
  { q: 0, r: 1 },
  { q: -1, r: 2 },
  { q: -2, r: 2 },
  { q: -2, r: 1 },
  { q: -2, r: 0 },
  { q: -1, r: -1 },
  // Inner core (4 hexes clockwise)
  { q: 0, r: -1 },
  { q: 0, r: 0 },
  { q: -1, r: 1 },
  { q: -1, r: 0 },
] as const;

/**
 * 37 radius-3 axial hexes (4-5-6-7-6-5-4 rows) ordered in a 4-layer clockwise inward spiral (18 -> 12 -> 6 -> 1).
 */
export const GRAND_37_SPIRAL_AXIAL_COORDS: readonly AxialCoord[] = [
  // Outer ring (18 hexes clockwise)
  { q: 0, r: -3 },
  { q: 1, r: -3 },
  { q: 2, r: -3 },
  { q: 3, r: -3 },
  { q: 3, r: -2 },
  { q: 3, r: -1 },
  { q: 3, r: 0 },
  { q: 2, r: 1 },
  { q: 1, r: 2 },
  { q: 0, r: 3 },
  { q: -1, r: 3 },
  { q: -2, r: 3 },
  { q: -3, r: 3 },
  { q: -3, r: 2 },
  { q: -3, r: 1 },
  { q: -3, r: 0 },
  { q: -2, r: -1 },
  { q: -1, r: -2 },
  // Middle-inner rings reuse the exact 19-hex radius-2 spiral!
  ...SPIRAL_AXIAL_COORDS,
] as const;

/**
 * Disjoint coastal harbor perimeter edge indices for each map scale (minimum gap >= 3 coastal edges, zero shared vertices).
 */
export const HARBOR_PERIMETER_EDGE_INDICES_BY_PRESET: Record<
  MapPresetId,
  readonly number[]
> = {
  // 9 harbors on 30 coastal edges (gaps: 3,4,3,3,4,3,3,4,3)
  standard_19: [0, 3, 7, 10, 13, 17, 20, 23, 27],
  // 11 harbors on 38 coastal edges (gaps: 3,4,3,4,3,4,3,4,3,4,3)
  extended_30: [0, 3, 7, 10, 14, 17, 21, 24, 28, 31, 35],
  // 12 harbors on 42 coastal edges (gaps: 3,4,3,4,3,4,3,4,3,4,3,4)
  grand_37: [0, 3, 7, 10, 14, 17, 21, 24, 28, 31, 35, 38],
};

export const HARBOR_PERIMETER_EDGE_INDICES =
  HARBOR_PERIMETER_EDGE_INDICES_BY_PRESET.standard_19;

export function axialToWorldXZ(
  q: number,
  r: number,
  hexRadius: number = HEX_RADIUS
): Vec2XZ {
  return {
    x: roundCoord(SQRT3 * hexRadius * (q + r / 2)),
    z: roundCoord(1.5 * hexRadius * r),
  };
}

export function getHexCornerPosition(
  center: Vec2XZ,
  cornerIndex: number,
  hexRadius: number = HEX_RADIUS
): Vec2XZ {
  const angle = HEX_CORNER_ANGLES_RAD[((cornerIndex % 6) + 6) % 6];
  return {
    x: roundCoord(center.x + hexRadius * Math.cos(angle)),
    z: roundCoord(center.z + hexRadius * Math.sin(angle)),
  };
}

export function axialDistance(a: AxialCoord, b: AxialCoord): number {
  const dq = a.q - b.q;
  const dr = a.r - b.r;
  const ds = -a.q - a.r - (-b.q - b.r);
  return (Math.abs(dq) + Math.abs(dr) + Math.abs(ds)) / 2;
}

function roundCoord(val: number): number {
  return Math.round(val * 1e6) / 1e6;
}

function coordKey(pos: Vec2XZ): string {
  const kx = Math.round(pos.x * 1000);
  const kz = Math.round(pos.z * 1000);
  return `${kx}:${kz}`;
}

function pushUnique(list: string[], id: string): void {
  if (!list.includes(id)) {
    list.push(id);
  }
}

function getSpiralCoordsForPreset(preset: MapPresetId): readonly AxialCoord[] {
  switch (preset) {
    case 'extended_30':
      return EXTENDED_30_SPIRAL_AXIAL_COORDS;
    case 'grand_37':
      return GRAND_37_SPIRAL_AXIAL_COORDS;
    case 'standard_19':
    default:
      return SPIRAL_AXIAL_COORDS;
  }
}

function getRingLabel(
  preset: MapPresetId,
  index: number
): 'outer' | 'middle' | 'inner' | 'center' {
  if (preset === 'standard_19') {
    return index < 12 ? 'outer' : index < 18 ? 'inner' : 'center';
  }
  if (preset === 'extended_30') {
    return index < 16 ? 'outer' : index < 26 ? 'middle' : 'inner';
  }
  // grand_37: 18 outer -> 12 middle -> 6 inner -> 1 center
  if (index < 18) return 'outer';
  if (index < 30) return 'middle';
  if (index < 36) return 'inner';
  return 'center';
}

export function buildBoardTopology(
  presetOrRadius: MapPresetId | number = 'standard_19',
  customHexRadius: number = HEX_RADIUS
): BoardTopology {
  const mapPreset: MapPresetId =
    typeof presetOrRadius === 'string' ? presetOrRadius : 'standard_19';
  const hexRadius: number =
    typeof presetOrRadius === 'number' ? presetOrRadius : customHexRadius;

  const spiralCoords = getSpiralCoordsForPreset(mapPreset);
  const rawCenters = spiralCoords.map((c) => axialToWorldXZ(c.q, c.r, hexRadius));

  // Center the island centroid cleanly at world (0, 0) (shifts extended_30 by +0.5 hex width so all 7 rows sit dead-center!)
  let sumX = 0;
  let sumZ = 0;
  for (const rc of rawCenters) {
    sumX += rc.x;
    sumZ += rc.z;
  }
  const offsetX = sumX / (rawCenters.length || 1);
  const offsetZ = sumZ / (rawCenters.length || 1);

  const vertexKeyToId = new Map<string, string>();
  const vertices: VertexTopologyNode[] = [];

  const edgeKeyToId = new Map<string, string>();
  const edges: EdgeTopologyNode[] = [];

  const hexes: HexTopologyNode[] = [];

  const getOrCreateVertex = (pos: Vec2XZ): VertexTopologyNode => {
    const key = coordKey(pos);
    const existingId = vertexKeyToId.get(key);
    if (existingId !== undefined) {
      const idx = Number(existingId.slice(2));
      return vertices[idx];
    }
    const index = vertices.length;
    const id = `v_${index}`;
    const node: VertexTopologyNode = {
      id,
      index,
      pos: { x: roundCoord(pos.x), z: roundCoord(pos.z) },
      adjacentHexIds: [],
      adjacentVertexIds: [],
      incidentEdgeIds: [],
      isCoastal: false,
      harborId: null,
    };
    vertexKeyToId.set(key, id);
    vertices.push(node);
    return node;
  };

  const getOrCreateEdge = (
    vA: VertexTopologyNode,
    vB: VertexTopologyNode
  ): EdgeTopologyNode => {
    const [first, second] = vA.index < vB.index ? [vA, vB] : [vB, vA];
    const key = `${first.id}--${second.id}`;
    const existingId = edgeKeyToId.get(key);
    if (existingId !== undefined) {
      const idx = Number(existingId.slice(2));
      return edges[idx];
    }
    const index = edges.length;
    const id = `e_${index}`;
    const dx = second.pos.x - first.pos.x;
    const dz = second.pos.z - first.pos.z;
    const length = Math.hypot(dx, dz);
    const direction: Vec2XZ = {
      x: roundCoord(dx / (length || 1)),
      z: roundCoord(dz / (length || 1)),
    };
    const midpoint: Vec2XZ = {
      x: roundCoord((first.pos.x + second.pos.x) / 2),
      z: roundCoord((first.pos.z + second.pos.z) / 2),
    };
    const angleY = roundCoord(Math.atan2(-dz, dx));

    const edge: EdgeTopologyNode = {
      id,
      index,
      vertexIds: [first.id, second.id],
      adjacentHexIds: [],
      midpoint,
      direction,
      length: roundCoord(length),
      angleY,
      isCoastal: false,
    };
    edgeKeyToId.set(key, id);
    edges.push(edge);

    pushUnique(first.adjacentVertexIds, second.id);
    pushUnique(second.adjacentVertexIds, first.id);
    pushUnique(first.incidentEdgeIds, id);
    pushUnique(second.incidentEdgeIds, id);

    return edge;
  };

  spiralCoords.forEach((coord, index) => {
    const id = `hex_${index}`;
    const ring = getRingLabel(mapPreset, index);
    const center: Vec2XZ = {
      x: roundCoord(rawCenters[index].x - offsetX),
      z: roundCoord(rawCenters[index].z - offsetZ),
    };

    const hexVertices: VertexTopologyNode[] = [];
    for (let k = 0; k < 6; k++) {
      const cornerPos = getHexCornerPosition(center, k, hexRadius);
      const vNode = getOrCreateVertex(cornerPos);
      pushUnique(vNode.adjacentHexIds, id);
      hexVertices.push(vNode);
    }

    const hexEdges: EdgeTopologyNode[] = [];
    for (let k = 0; k < 6; k++) {
      const v1 = hexVertices[k];
      const v2 = hexVertices[(k + 1) % 6];
      const eNode = getOrCreateEdge(v1, v2);
      pushUnique(eNode.adjacentHexIds, id);
      hexEdges.push(eNode);
    }

    hexes.push({
      id,
      index,
      ring,
      spiralOrder: index,
      q: coord.q,
      r: coord.r,
      center,
      vertexIds: [
        hexVertices[0].id,
        hexVertices[1].id,
        hexVertices[2].id,
        hexVertices[3].id,
        hexVertices[4].id,
        hexVertices[5].id,
      ],
      edgeIds: [
        hexEdges[0].id,
        hexEdges[1].id,
        hexEdges[2].id,
        hexEdges[3].id,
        hexEdges[4].id,
        hexEdges[5].id,
      ],
      adjacentHexIds: [],
    });
  });

  const hexById: Record<string, HexTopologyNode> = {};
  for (const h of hexes) {
    hexById[h.id] = h;
  }

  let maxVertexDist = 0;
  const vertexById: Record<string, VertexTopologyNode> = {};
  for (const v of vertices) {
    v.isCoastal = v.adjacentHexIds.length < 3;
    vertexById[v.id] = v;
    const d = Math.hypot(v.pos.x, v.pos.z);
    if (d > maxVertexDist) maxVertexDist = d;
  }

  const edgeById: Record<string, EdgeTopologyNode> = {};
  for (const e of edges) {
    e.isCoastal = e.adjacentHexIds.length === 1;
    edgeById[e.id] = e;
    if (e.adjacentHexIds.length === 2) {
      const [hA, hB] = e.adjacentHexIds;
      pushUnique(hexById[hA].adjacentHexIds, hB);
      pushUnique(hexById[hB].adjacentHexIds, hA);
    }
  }

  // Order all outer coastal edges into a single continuous clockwise perimeter loop
  const rawCoastalEdges = edges.filter((e) => e.isCoastal);
  const coastalEdgesByVertex = new Map<string, EdgeTopologyNode[]>();
  for (const ce of rawCoastalEdges) {
    for (const vid of ce.vertexIds) {
      const arr = coastalEdgesByVertex.get(vid) ?? [];
      arr.push(ce);
      coastalEdgesByVertex.set(vid, arr);
    }
  }

  const hex0 = hexes[0];
  const startV0 = hex0.vertexIds[0];
  const startV1 = hex0.vertexIds[1];
  const firstCoastalEdge =
    rawCoastalEdges.find(
      (ce) =>
        (ce.vertexIds[0] === startV0 && ce.vertexIds[1] === startV1) ||
        (ce.vertexIds[0] === startV1 && ce.vertexIds[1] === startV0)
    ) ?? rawCoastalEdges[0];

  const orderedCoastalEdges: EdgeTopologyNode[] = [firstCoastalEdge];
  const visitedCoastalEdgeIds = new Set<string>([firstCoastalEdge.id]);
  let currentVertexId = startV1;

  while (orderedCoastalEdges.length < rawCoastalEdges.length) {
    const candidates = coastalEdgesByVertex.get(currentVertexId) ?? [];
    const nextEdge = candidates.find((c) => !visitedCoastalEdgeIds.has(c.id));
    if (!nextEdge) break;
    orderedCoastalEdges.push(nextEdge);
    visitedCoastalEdgeIds.add(nextEdge.id);
    currentVertexId =
      nextEdge.vertexIds[0] === currentVertexId
        ? nextEdge.vertexIds[1]
        : nextEdge.vertexIds[0];
  }

  const coastalEdgeIds = orderedCoastalEdges.map((e) => e.id);

  // Place coastal harbors evenly along the island perimeter
  const harborEdgeIndices = HARBOR_PERIMETER_EDGE_INDICES_BY_PRESET[mapPreset];
  const presetHarborTypes = MAP_PRESET_CONFIGS[mapPreset].harborTypes;
  let genericCount = 0;

  const harborSlots: HarborSlotTopology[] = harborEdgeIndices.map(
    (perimeterIdx, harborIdx) => {
      const coastalEdge = orderedCoastalEdges[perimeterIdx];
      const adjacentHexId = coastalEdge.adjacentHexIds[0];
      const adjHex = hexById[adjacentHexId];

      const nxRaw = coastalEdge.midpoint.x - adjHex.center.x;
      const nzRaw = coastalEdge.midpoint.z - adjHex.center.z;
      const nLen = Math.hypot(nxRaw, nzRaw) || 1;
      const outwardNormal: Vec2XZ = {
        x: roundCoord(nxRaw / nLen),
        z: roundCoord(nzRaw / nLen),
      };

      const oceanOffset = hexRadius * 0.88;
      const oceanPos: Vec2XZ = {
        x: roundCoord(coastalEdge.midpoint.x + outwardNormal.x * oceanOffset),
        z: roundCoord(coastalEdge.midpoint.z + outwardNormal.z * oceanOffset),
      };

      const inwardX = -outwardNormal.x;
      const inwardZ = -outwardNormal.z;
      const angleY = roundCoord(Math.atan2(inwardX, inwardZ));

      const id = `harbor_${harborIdx}`;
      const defaultType: HarborType =
        presetHarborTypes[harborIdx % presetHarborTypes.length];
      const defaultPortId: WesterosPortId = getPortIdForHarborType(
        defaultType,
        defaultType === 'generic' ? genericCount++ : 0
      );

      vertexById[coastalEdge.vertexIds[0]].harborId = id;
      vertexById[coastalEdge.vertexIds[1]].harborId = id;

      return {
        id,
        index: harborIdx,
        coastalEdgeId: coastalEdge.id,
        adjacentHexId,
        vertexIds: [coastalEdge.vertexIds[0], coastalEdge.vertexIds[1]],
        edgeMidpoint: coastalEdge.midpoint,
        outwardNormal,
        oceanPos,
        angleY,
        defaultType,
        defaultPortId,
      };
    }
  );

  const harborSlotById: Record<string, HarborSlotTopology> = {};
  for (const h of harborSlots) {
    harborSlotById[h.id] = h;
  }

  return {
    mapPreset,
    hexRadius,
    boardRadius: roundCoord(maxVertexDist),
    hexes,
    vertices,
    edges,
    harborSlots,
    coastalEdgeIds,
    hexById,
    vertexById,
    edgeById,
    harborSlotById,
  };
}

export const BOARD_TOPOLOGIES: Record<MapPresetId, BoardTopology> = {
  standard_19: buildBoardTopology('standard_19', HEX_RADIUS),
  extended_30: buildBoardTopology('extended_30', HEX_RADIUS),
  grand_37: buildBoardTopology('grand_37', HEX_RADIUS),
};

export const BOARD_TOPOLOGY: BoardTopology = BOARD_TOPOLOGIES.standard_19;
