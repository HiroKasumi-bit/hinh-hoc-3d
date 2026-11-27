import type { Line3D, Plane3D, Point3D, Polyhedron3D, Segment3D, Vec3 } from '../types/geometry';
import { formatNum } from './geometry2d';
import { safeEval } from './parser';

// ==================== VIETNAMESE OXYZ <-> THREE.JS COORDINATE BRIDGE ====================
// Vietnamese SGK Toán 12: Oz points UP, Ox forward-left, Oy right.
// Right-handed mapping to Three.js (Y-up):
//   e_x = (0, 0, 1), e_y = (1, 0, 0), e_z = (0, 1, 0)
// Check right-hand rule: e_x × e_y = (0,0,1) × (1,0,0) = (0,1,0) = e_z. EXACT!

export function mathToScene([x, y, z]: Vec3): [number, number, number] {
  return [y, z, x];
}

export function sceneToMath([sx, sy, sz]: [number, number, number]): Vec3 {
  return [sz, sx, sy];
}

// ==================== 3D VECTOR ALGEBRA ====================

export function add3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

export function sub3(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

export function scale3(v: Vec3, s: number): Vec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}

export function dot3(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

export function cross3(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

export function len3(v: Vec3): number {
  return Math.hypot(v[0], v[1], v[2]);
}

export function normalize3(v: Vec3): Vec3 {
  const l = len3(v);
  if (l < 1e-12) return [0, 0, 0];
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function dist3(a: Vec3, b: Vec3): number {
  return len3(sub3(b, a));
}

export function midpoint3(a: Vec3, b: Vec3): Vec3 {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2];
}

export function ratioPoint3(a: Vec3, b: Vec3, k: number): Vec3 {
  return [
    a[0] + k * (b[0] - a[0]),
    a[1] + k * (b[1] - a[1]),
    a[2] + k * (b[2] - a[2]),
  ];
}

export function centroid3(pts: Vec3[]): Vec3 {
  if (pts.length === 0) return [0, 0, 0];
  let x = 0, y = 0, z = 0;
  for (const p of pts) {
    x += p[0];
    y += p[1];
    z += p[2];
  }
  return [x / pts.length, y / pts.length, z / pts.length];
}

// ==================== PLANES, LINES, PROJECTIONS & DISTANCES ====================

export interface PlaneEq {
  a: number;
  b: number;
  c: number;
  d: number;
}

export function planeFrom3Points(p1: Vec3, p2: Vec3, p3: Vec3): PlaneEq | null {
  const n = cross3(sub3(p2, p1), sub3(p3, p1));
  const l = len3(n);
  if (l < 1e-10) return null;
  const a = n[0] / l;
  const b = n[1] / l;
  const c = n[2] / l;
  const d = -(a * p1[0] + b * p1[1] + c * p1[2]);
  return { a, b, c, d };
}

export function distPointToPlane(p: Vec3, pl: PlaneEq): number {
  const denom = Math.hypot(pl.a, pl.b, pl.c);
  if (denom < 1e-12) return 0;
  return Math.abs(pl.a * p[0] + pl.b * p[1] + pl.c * p[2] + pl.d) / denom;
}

export function footPointOnPlane(p: Vec3, pl: PlaneEq): Vec3 {
  const denom = pl.a * pl.a + pl.b * pl.b + pl.c * pl.c;
  if (denom < 1e-12) return p;
  const t = (pl.a * p[0] + pl.b * p[1] + pl.c * p[2] + pl.d) / denom;
  return [p[0] - pl.a * t, p[1] - pl.b * t, p[2] - pl.c * t];
}

export function reflectPointAcrossPlane(p: Vec3, pl: PlaneEq): Vec3 {
  const h = footPointOnPlane(p, pl);
  return [2 * h[0] - p[0], 2 * h[1] - p[1], 2 * h[2] - p[2]];
}

export function footPointOnLine3D(p: Vec3, linePoint: Vec3, lineDir: Vec3): Vec3 {
  const d2 = dot3(lineDir, lineDir);
  if (d2 < 1e-12) return linePoint;
  const t = dot3(sub3(p, linePoint), lineDir) / d2;
  return add3(linePoint, scale3(lineDir, t));
}

export function distPointToLine3D(p: Vec3, linePoint: Vec3, lineDir: Vec3): number {
  const h = footPointOnLine3D(p, linePoint, lineDir);
  return dist3(p, h);
}

export function intersectLinePlane(linePoint: Vec3, lineDir: Vec3, pl: PlaneEq): Vec3 | null {
  const denom = pl.a * lineDir[0] + pl.b * lineDir[1] + pl.c * lineDir[2];
  if (Math.abs(denom) < 1e-10) return null;
  const t = -(pl.a * linePoint[0] + pl.b * linePoint[1] + pl.c * linePoint[2] + pl.d) / denom;
  return add3(linePoint, scale3(lineDir, t));
}

export function intersectTwoPlanes(p1: PlaneEq, p2: PlaneEq): { point: Vec3; dir: Vec3 } | null {
  const n1: Vec3 = [p1.a, p1.b, p1.c];
  const n2: Vec3 = [p2.a, p2.b, p2.c];
  const dir = cross3(n1, n2);
  const dLen = len3(dir);
  if (dLen < 1e-10) return null;

  // Find a point on both planes by setting the coordinate with largest |dir| component to 0
  const ax = Math.abs(dir[0]);
  const ay = Math.abs(dir[1]);
  const az = Math.abs(dir[2]);
  let pt: Vec3;
  if (az >= ax && az >= ay) {
    const det = p1.a * p2.b - p2.a * p1.b;
    const x = (p1.b * p2.d - p2.b * p1.d) / det;
    const y = (p2.a * p1.d - p1.a * p2.d) / det;
    pt = [x, y, 0];
  } else if (ay >= ax && ay >= az) {
    const det = p1.a * p2.c - p2.a * p1.c;
    const x = (p1.c * p2.d - p2.c * p1.d) / det;
    const z = (p2.a * p1.d - p1.a * p2.d) / det;
    pt = [x, 0, z];
  } else {
    const det = p1.b * p2.c - p2.b * p1.c;
    const y = (p1.c * p2.d - p2.c * p1.d) / det;
    const z = (p2.b * p1.d - p1.b * p2.d) / det;
    pt = [0, y, z];
  }
  return { point: pt, dir: scale3(dir, 1 / dLen) };
}

/**
 * Shortest distance between two 3D lines (skew or parallel) AND the exact endpoints
 * H1 on line 1, H2 on line 2 of the common perpendicular segment (đoạn vuông góc chung!).
 */
export function skewLinesDistance(
  p1: Vec3,
  u: Vec3,
  p2: Vec3,
  v: Vec3
): { distance: number; h1: Vec3; h2: Vec3; isParallel: boolean } {
  const w0 = sub3(p1, p2);
  const a = dot3(u, u);
  const b = dot3(u, v);
  const c = dot3(v, v);
  const d = dot3(u, w0);
  const e = dot3(v, w0);
  const denom = a * c - b * b;

  if (Math.abs(denom) < 1e-10) {
    // Parallel lines
    const h2 = footPointOnLine3D(p1, p2, v);
    return { distance: dist3(p1, h2), h1: p1, h2, isParallel: true };
  }

  const sc = (b * e - c * d) / denom;
  const tc = (a * e - b * d) / denom;
  const h1 = add3(p1, scale3(u, sc));
  const h2 = add3(p2, scale3(v, tc));
  return { distance: dist3(h1, h2), h1, h2, isParallel: false };
}

// ==================== ANGLES (Lớp 11 & Lớp 12) ====================

/** Angle between two lines (0° to 90°) */
export function angleLineLineDeg(u: Vec3, v: Vec3): number {
  const lu = len3(u);
  const lv = len3(v);
  if (lu < 1e-12 || lv < 1e-12) return 0;
  const cos = Math.min(1, Math.abs(dot3(u, v)) / (lu * lv));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Angle ∠ABC at vertex B (0° to 180°) */
export function angle3Points3DDeg(a: Vec3, vertex: Vec3, c: Vec3): number {
  const u = sub3(a, vertex);
  const v = sub3(c, vertex);
  const lu = len3(u);
  const lv = len3(v);
  if (lu < 1e-12 || lv < 1e-12) return 0;
  const cos = Math.max(-1, Math.min(1, dot3(u, v) / (lu * lv)));
  return (Math.acos(cos) * 180) / Math.PI;
}

/** Angle between a line and a plane (0° to 90°): sin(φ) = |u·n| / (|u||n|) */
export function angleLinePlaneDeg(lineDir: Vec3, pl: PlaneEq): number {
  const n: Vec3 = [pl.a, pl.b, pl.c];
  const lu = len3(lineDir);
  const ln = len3(n);
  if (lu < 1e-12 || ln < 1e-12) return 0;
  const sinVal = Math.min(1, Math.abs(dot3(lineDir, n)) / (lu * ln));
  return (Math.asin(sinVal) * 180) / Math.PI;
}

/** Angle between two planes (0° to 90°): cos(φ) = |n1·n2| / (|n1||n2|) */
export function anglePlanePlaneDeg(p1: PlaneEq, p2: PlaneEq): number {
  const n1: Vec3 = [p1.a, p1.b, p1.c];
  const n2: Vec3 = [p2.a, p2.b, p2.c];
  const l1 = len3(n1);
  const l2 = len3(n2);
  if (l1 < 1e-12 || l2 < 1e-12) return 0;
  const cosVal = Math.min(1, Math.abs(dot3(n1, n2)) / (l1 * l2));
  return (Math.acos(cosVal) * 180) / Math.PI;
}

/** Orthonormal basis (u, v) lying inside plane (a,b,c,d) */
export function planeBasis(pl: PlaneEq): { origin: Vec3; u: Vec3; v: Vec3; n: Vec3 } {
  const n = normalize3([pl.a, pl.b, pl.c]);
  const denom = pl.a * pl.a + pl.b * pl.b + pl.c * pl.c || 1;
  const origin: Vec3 = [(-pl.d * pl.a) / denom, (-pl.d * pl.b) / denom, (-pl.d * pl.c) / denom];
  const helper: Vec3 = Math.abs(n[2]) < 0.9 ? [0, 0, 1] : [1, 0, 0];
  const u = normalize3(cross3(helper, n));
  const v = normalize3(cross3(n, u));
  return { origin, u, v, n };
}

/** Sphere-plane intersection circle (Lớp 12 Oxyz) */
export function intersectSpherePlane(
  center: Vec3,
  radius: number,
  pl: PlaneEq
): { circleCenter: Vec3; circleRadius: number; distance: number; basis: { u: Vec3; v: Vec3; n: Vec3 } } | null {
  const d = distPointToPlane(center, pl);
  if (d > radius + 1e-6) return null;
  const circleCenter = footPointOnPlane(center, pl);
  const circleRadius = Math.sqrt(Math.max(0, radius * radius - d * d));
  const { u, v, n } = planeBasis(pl);
  return { circleCenter, circleRadius, distance: d, basis: { u, v, n } };
}

// ==================== POLYHEDRON CROSS-SECTION SLICER (Thiết diện Lớp 11!) ====================

export interface CrossSectionResult {
  vertices: Vec3[];
  area: number;
  perimeter: number;
  centroid: Vec3;
  normal: Vec3;
}

/**
 * Slices a convex polyhedron by a plane (P): ax + by + cz + d = 0.
 * Returns counter-clockwise sorted cross-section polygon vertices, area, and perimeter.
 */
export function slicePolyhedronByPlane(
  poly: Polyhedron3D,
  ptMap: Map<string, Vec3>,
  pl: PlaneEq
): CrossSectionResult | null {
  const nLen = Math.hypot(pl.a, pl.b, pl.c);
  if (nLen < 1e-10) return null;
  const na = pl.a / nLen;
  const nb = pl.b / nLen;
  const nc = pl.c / nLen;
  const nd = pl.d / nLen;

  const signedDist = (p: Vec3) => na * p[0] + nb * p[1] + nc * p[2] + nd;

  // Collect all unique edges of the polyhedron
  const edgeSet = new Set<string>();
  const edges: Array<[Vec3, Vec3]> = [];
  for (const face of poly.faces) {
    for (let i = 0; i < face.length; i++) {
      const id1 = face[i];
      const id2 = face[(i + 1) % face.length];
      const key = id1 < id2 ? `${id1}|${id2}` : `${id2}|${id1}`;
      if (edgeSet.has(key)) continue;
      edgeSet.add(key);
      const v1 = ptMap.get(id1);
      const v2 = ptMap.get(id2);
      if (v1 && v2) edges.push([v1, v2]);
    }
  }

  const rawPoints: Vec3[] = [];
  const eps = 1e-5;

  for (const [v1, v2] of edges) {
    const s1 = signedDist(v1);
    const s2 = signedDist(v2);

    if (Math.abs(s1) <= eps) rawPoints.push(v1);
    if (Math.abs(s2) <= eps) rawPoints.push(v2);

    if ((s1 > eps && s2 < -eps) || (s1 < -eps && s2 > eps)) {
      const t = s1 / (s1 - s2);
      rawPoints.push([
        v1[0] + t * (v2[0] - v1[0]),
        v1[1] + t * (v2[1] - v1[1]),
        v1[2] + t * (v2[2] - v1[2]),
      ]);
    }
  }

  // Deduplicate points within tolerance
  const unique: Vec3[] = [];
  for (const pt of rawPoints) {
    if (!unique.some((q) => dist3(pt, q) < 1e-4)) {
      unique.push(pt);
    }
  }

  if (unique.length < 3) return null;

  const center = centroid3(unique);
  const { u, v, n } = planeBasis({ a: na, b: nb, c: nc, d: nd });

  // Sort cyclically around centroid in the plane's (u, v) coordinates
  unique.sort((pA, pB) => {
    const dA = sub3(pA, center);
    const dB = sub3(pB, center);
    const angA = Math.atan2(dot3(dA, v), dot3(dA, u));
    const angB = Math.atan2(dot3(dB, v), dot3(dB, u));
    return angA - angB;
  });

  // Compute area and perimeter
  let areaSum = 0;
  let perimeter = 0;
  for (let i = 0; i < unique.length; i++) {
    const cur = unique[i];
    const next = unique[(i + 1) % unique.length];
    perimeter += dist3(cur, next);
    areaSum += len3(cross3(sub3(cur, center), sub3(next, center))) * 0.5;
  }

  return {
    vertices: unique,
    area: areaSum,
    perimeter,
    centroid: center,
    normal: n,
  };
}

// ==================== AUTO HIDDEN-EDGE VISIBILITY (Nét đứt cạnh khuất!) ====================

export interface PolyhedronEdgeInfo {
  id1: string;
  id2: string;
  p1: Vec3;
  p2: Vec3;
  isHidden: boolean;
}

/**
 * Computes outward face normals for a convex polyhedron and determines which edges are hidden
 * from `cameraMathPos` (i.e. both adjacent faces face away from the camera).
 */
export function computePolyhedronEdgeVisibility(
  poly: Polyhedron3D,
  ptMap: Map<string, Vec3>,
  cameraMathPos: Vec3
): PolyhedronEdgeInfo[] {
  const polyVerts = poly.vertexIds.map((id) => ptMap.get(id)).filter((v): v is Vec3 => Boolean(v));
  const polyCenter = centroid3(polyVerts);

  // Determine front-facing status of each face using outward-corrected normals
  const faceFront: boolean[] = poly.faces.map((face) => {
    const pts = face.map((id) => ptMap.get(id)).filter((v): v is Vec3 => Boolean(v));
    if (pts.length < 3) return true;
    const fc = centroid3(pts);
    let n = cross3(sub3(pts[1], pts[0]), sub3(pts[2], pts[0]));
    // Ensure normal points outward away from polyhedron center
    if (dot3(n, sub3(fc, polyCenter)) < 0) {
      n = scale3(n, -1);
    }
    const toCam = sub3(cameraMathPos, fc);
    return dot3(n, toCam) > 1e-4;
  });

  // Map each unique edge to its adjacent face indices
  const edgeMap = new Map<string, { id1: string; id2: string; faceIndices: number[] }>();
  poly.faces.forEach((face, fi) => {
    for (let i = 0; i < face.length; i++) {
      const a = face[i];
      const b = face[(i + 1) % face.length];
      const key = a < b ? `${a}|${b}` : `${b}|${a}`;
      const existing = edgeMap.get(key);
      if (existing) {
        if (!existing.faceIndices.includes(fi)) existing.faceIndices.push(fi);
      } else {
        edgeMap.set(key, { id1: a, id2: b, faceIndices: [fi] });
      }
    }
  });

  const result: PolyhedronEdgeInfo[] = [];
  for (const { id1, id2, faceIndices } of edgeMap.values()) {
    const p1 = ptMap.get(id1);
    const p2 = ptMap.get(id2);
    if (!p1 || !p2) continue;
    // Hidden iff ALL adjacent faces are back-facing
    const isHidden = poly.autoDashed && faceIndices.length > 0 && faceIndices.every((fi) => !faceFront[fi]);
    result.push({ id1, id2, p1, p2, isHidden });
  }
  return result;
}

export interface PolyhedronTriangle {
  v0: Vec3;
  v1: Vec3;
  v2: Vec3;
}

export function collectPolyhedronTriangles(
  polyhedra: Polyhedron3D[],
  ptMap: Map<string, Vec3>,
  hiddenPolyIds?: Set<string>
): PolyhedronTriangle[] {
  const tris: PolyhedronTriangle[] = [];
  for (const poly of polyhedra) {
    if (!poly.visible || hiddenPolyIds?.has(poly.id)) continue;
    for (const face of poly.faces) {
      const pts = face.map((id) => ptMap.get(id)).filter((v): v is Vec3 => Boolean(v));
      if (pts.length < 3) continue;
      for (let i = 1; i < pts.length - 1; i++) {
        tris.push({ v0: pts[0], v1: pts[i], v2: pts[i + 1] });
      }
    }
  }
  return tris;
}

function rayHitsTriangleStrictlyBefore(
  cameraPos: Vec3,
  rayDir: Vec3,
  v0: Vec3,
  v1: Vec3,
  v2: Vec3
): boolean {
  const e1 = sub3(v1, v0);
  const e2 = sub3(v2, v0);
  const pvec = cross3(rayDir, e2);
  const det = dot3(e1, pvec);
  if (Math.abs(det) < 1e-10) return false;
  const invDet = 1 / det;
  const tvec = sub3(cameraPos, v0);
  const u = dot3(tvec, pvec) * invDet;
  if (u < -1e-4 || u > 1 + 1e-4) return false;
  const qvec = cross3(tvec, e1);
  const v = dot3(rayDir, qvec) * invDet;
  if (v < -1e-4 || u + v > 1 + 1e-4) return false;
  const t = dot3(e2, qvec) * invDet;
  return t > 1e-3 && t < 0.996;
}

export function isPointOccludedByTriangles(
  point: Vec3,
  cameraMathPos: Vec3,
  triangles: PolyhedronTriangle[]
): boolean {
  if (triangles.length === 0) return false;
  const rayDir = sub3(point, cameraMathPos);
  for (let i = 0; i < triangles.length; i++) {
    const tri = triangles[i];
    if (rayHitsTriangleStrictlyBefore(cameraMathPos, rayDir, tri.v0, tri.v1, tri.v2)) {
      return true;
    }
  }
  return false;
}

export interface SegmentVisibilityRun {
  p1: Vec3;
  p2: Vec3;
  isHidden: boolean;
}

/**
 * Splits a 3D segment [p1, p2] into visible (solid) and occluded (dashed) sub-runs
 * against all visible polyhedra from `cameraMathPos` using Möller–Trumbore ray-triangle occlusion.
 */
export function computeSegmentVisibilityRuns(
  p1: Vec3,
  p2: Vec3,
  cameraMathPos: Vec3,
  triangles: PolyhedronTriangle[]
): SegmentVisibilityRun[] {
  if (triangles.length === 0 || dist3(p1, p2) < 1e-6) {
    return [{ p1, p2, isHidden: false }];
  }

  const lerpPt = (t: number): Vec3 => [
    p1[0] + (p2[0] - p1[0]) * t,
    p1[1] + (p2[1] - p1[1]) * t,
    p1[2] + (p2[2] - p1[2]) * t,
  ];

  // Fast path: 5 interior probes handle fully hidden (AC, BD, OS) or fully visible segments in O(5 * #tris)
  const probeTs = [0.1, 0.3, 0.5, 0.7, 0.9];
  const probeHidden = probeTs.map((t) => isPointOccludedByTriangles(lerpPt(t), cameraMathPos, triangles));
  if (probeHidden.every(Boolean)) {
    return [{ p1, p2, isHidden: true }];
  }
  if (probeHidden.every((h) => !h)) {
    return [{ p1, p2, isHidden: false }];
  }

  // Mixed visibility (partially hidden behind a polyhedron): sample 24 intervals + 4-step binary boundary refinement
  const N = 24;
  const states: boolean[] = [];
  for (let i = 0; i < N; i++) {
    states.push(isPointOccludedByTriangles(lerpPt((i + 0.5) / N), cameraMathPos, triangles));
  }

  const runs: SegmentVisibilityRun[] = [];
  let runStartT = 0;
  let curHidden = states[0];

  for (let i = 1; i < N; i++) {
    if (states[i] !== curHidden) {
      let lo = (i - 0.5) / N;
      let hi = (i + 0.5) / N;
      for (let step = 0; step < 4; step++) {
        const mid = (lo + hi) / 2;
        if (isPointOccludedByTriangles(lerpPt(mid), cameraMathPos, triangles) === curHidden) {
          lo = mid;
        } else {
          hi = mid;
        }
      }
      const boundaryT = (lo + hi) / 2;
      runs.push({ p1: lerpPt(runStartT), p2: lerpPt(boundaryT), isHidden: curHidden });
      runStartT = boundaryT;
      curHidden = states[i];
    }
  }
  runs.push({ p1: lerpPt(runStartT), p2, isHidden: curHidden });
  return runs;
}

/** Volume of a convex polyhedron via signed tetrahedra from centroid */
export function polyhedronVolume(poly: Polyhedron3D, ptMap: Map<string, Vec3>): number {
  const verts = poly.vertexIds.map((id) => ptMap.get(id)).filter((v): v is Vec3 => Boolean(v));
  const center = centroid3(verts);
  let total = 0;
  for (const face of poly.faces) {
    const pts = face.map((id) => ptMap.get(id)).filter((v): v is Vec3 => Boolean(v));
    if (pts.length < 3) continue;
    const p0 = pts[0];
    for (let i = 1; i < pts.length - 1; i++) {
      const v1 = sub3(p0, center);
      const v2 = sub3(pts[i], center);
      const v3 = sub3(pts[i + 1], center);
      total += Math.abs(dot3(v1, cross3(v2, v3))) / 6;
    }
  }
  return total;
}

/** Surface area of a polyhedron */
export function polyhedronSurfaceArea(poly: Polyhedron3D, ptMap: Map<string, Vec3>): number {
  let area = 0;
  for (const face of poly.faces) {
    const pts = face.map((id) => ptMap.get(id)).filter((v): v is Vec3 => Boolean(v));
    if (pts.length < 3) continue;
    const p0 = pts[0];
    for (let i = 1; i < pts.length - 1; i++) {
      area += len3(cross3(sub3(pts[i], p0), sub3(pts[i + 1], p0))) * 0.5;
    }
  }
  return area;
}

/** Resolve all 3D points (including slider expressions and computed geometry) */
export function resolvePoints3D(
  points: Point3D[],
  planes: Plane3D[],
  sliderScope: Record<string, number>
): Map<string, Vec3> {
  const map = new Map<string, Vec3>();
  for (const p of points) {
    if (p.exprCoords) {
      const ex = safeEval(p.exprCoords[0], sliderScope);
      const ey = safeEval(p.exprCoords[1], sliderScope);
      const ez = safeEval(p.exprCoords[2], sliderScope);
      map.set(p.id, [
        Number.isFinite(ex) ? ex : p.x,
        Number.isFinite(ey) ? ey : p.y,
        Number.isFinite(ez) ? ez : p.z,
      ]);
    } else {
      map.set(p.id, [p.x, p.y, p.z]);
    }
  }

  const planeMap = new Map(planes.map((pl) => [pl.id, pl]));

  for (let pass = 0; pass < 3; pass++) {
    for (const p of points) {
      if (!p.computed) continue;
      const refs = p.computed.refs;
      switch (p.computed.kind) {
        case 'midpoint': {
          const a = map.get(refs[0]);
          const b = map.get(refs[1]);
          if (a && b) map.set(p.id, midpoint3(a, b));
          break;
        }
        case 'ratio': {
          const a = map.get(refs[0]);
          const b = map.get(refs[1]);
          const k = p.computed.ratio ?? 0.5;
          if (a && b) map.set(p.id, ratioPoint3(a, b, k));
          break;
        }
        case 'centroid': {
          const pts = refs.map((id) => map.get(id)).filter((v): v is Vec3 => Boolean(v));
          if (pts.length >= 2) map.set(p.id, centroid3(pts));
          break;
        }
        case 'footPlane': {
          const pt = map.get(refs[0]);
          const pl = planeMap.get(refs[1]);
          if (pt && pl) {
            const eq = resolvePlaneEq(pl, map);
            if (eq) map.set(p.id, footPointOnPlane(pt, eq));
          }
          break;
        }
        case 'reflectPlane': {
          const pt = map.get(refs[0]);
          const pl = planeMap.get(refs[1]);
          if (pt && pl) {
            const eq = resolvePlaneEq(pl, map);
            if (eq) map.set(p.id, reflectPointAcrossPlane(pt, eq));
          }
          break;
        }
        case 'footLine': {
          const pt = map.get(refs[0]);
          const a = map.get(refs[1]);
          const b = map.get(refs[2]);
          if (pt && a && b) {
            map.set(p.id, footPointOnLine3D(pt, a, sub3(b, a)));
          }
          break;
        }
        case 'intersectLinePlane': {
          const a = map.get(refs[0]);
          const b = map.get(refs[1]);
          const pl = planeMap.get(refs[2]);
          if (a && b && pl) {
            const eq = resolvePlaneEq(pl, map);
            if (eq) {
              const q = intersectLinePlane(a, sub3(b, a), eq);
              if (q) map.set(p.id, q);
            }
          }
          break;
        }
        case 'intersectLines': {
          const a1 = map.get(refs[0]);
          const a2 = map.get(refs[1]);
          const b1 = map.get(refs[2]);
          const b2 = map.get(refs[3]);
          if (a1 && a2 && b1 && b2) {
            const q = intersectTwoLinear3D(a1, a2, false, b1, b2, false, 0.25);
            if (q) map.set(p.id, q);
          }
          break;
        }
      }
    }
  }
  return map;
}

export function resolvePlaneEq(pl: Plane3D, ptMap: Map<string, Vec3>): PlaneEq | null {
  if (pl.pointIds && pl.pointIds.length === 3) {
    const a = ptMap.get(pl.pointIds[0]);
    const b = ptMap.get(pl.pointIds[1]);
    const c = ptMap.get(pl.pointIds[2]);
    if (a && b && c) return planeFrom3Points(a, b, c);
  }
  if (Math.hypot(pl.a, pl.b, pl.c) < 1e-10) return null;
  return { a: pl.a, b: pl.b, c: pl.c, d: pl.d };
}

export function formatPlaneEq(eq: PlaneEq): string {
  let { a, b, c, d } = eq;
  const maxAbs = Math.max(Math.abs(a), Math.abs(b), Math.abs(c));
  const isNearInt = (v: number) => Math.abs(v - Math.round(v)) < 1e-3;
  if (maxAbs > 1e-9 && !(isNearInt(a) && isNearInt(b) && isNearInt(c) && isNearInt(d))) {
    // Try finding clean smallest non-zero divisor so planes from 3 points show nice equations like x + y + z - 3 = 0
    const nonZeros = [Math.abs(a), Math.abs(b), Math.abs(c)].filter((v) => v > 1e-5);
    const minNZ = Math.min(...nonZeros);
    const sA = a / minNZ;
    const sB = b / minNZ;
    const sC = c / minNZ;
    const sD = d / minNZ;
    if (isNearInt(sA) && isNearInt(sB) && isNearInt(sC) && Math.abs(sA) <= 12 && Math.abs(sB) <= 12 && Math.abs(sC) <= 12) {
      a = sA;
      b = sB;
      c = sC;
      d = sD;
    } else {
      a /= maxAbs;
      b /= maxAbs;
      c /= maxAbs;
      d /= maxAbs;
    }
  }
  if (a < -1e-6 || (Math.abs(a) < 1e-6 && b < -1e-6) || (Math.abs(a) < 1e-6 && Math.abs(b) < 1e-6 && c < -1e-6)) {
    a = -a;
    b = -b;
    c = -c;
    d = -d;
  }

  const parts: string[] = [];
  const pushTerm = (coef: number, label: string) => {
    if (Math.abs(coef) < 1e-5) return;
    const sign = coef > 0 ? (parts.length ? ' + ' : '') : parts.length ? ' - ' : '-';
    const abs = Math.abs(coef);
    parts.push(`${sign}${Math.abs(abs - 1) < 1e-4 ? label : `${formatNum(abs)}${label}`}`);
  };
  pushTerm(a, 'x');
  pushTerm(b, 'y');
  pushTerm(c, 'z');
  if (Math.abs(d) > 1e-5) {
    parts.push(`${d > 0 ? ' + ' : ' - '}${formatNum(Math.abs(d))}`);
  }
  return `${parts.join('') || '0'} = 0`;
}

export function formatVec3(v: Vec3): string {
  return `(${formatNum(v[0])}; ${formatNum(v[1])}; ${formatNum(v[2])})`;
}

export interface ScreenPointCandidate {
  id: string;
  screenX: number;
  screenY: number;
  worldPos: Vec3;
}

export function pickMagneticPoint3D(params: {
  candidates: ScreenPointCandidate[];
  pointerX: number;
  pointerY: number;
  rawGroundPos?: Vec3 | null;
  priorityCloseId?: string | null;
  isTouch?: boolean;
}): string | null {
  const { candidates, pointerX, pointerY, rawGroundPos, priorityCloseId, isTouch = false } = params;
  const normalScreenR = isTouch ? 34 : 24;
  const priorityScreenR = isTouch ? 46 : 36;

  if (priorityCloseId) {
    const closeCand = candidates.find((c) => c.id === priorityCloseId);
    if (closeCand) {
      const dPx = Math.hypot(closeCand.screenX - pointerX, closeCand.screenY - pointerY);
      const dWorld = rawGroundPos ? dist3(closeCand.worldPos, rawGroundPos) : Infinity;
      if (dPx <= priorityScreenR || dWorld <= 0.72) {
        return closeCand.id;
      }
    }
  }

  let bestScreenId: string | null = null;
  let bestScreenDist = normalScreenR;
  for (const c of candidates) {
    const dPx = Math.hypot(c.screenX - pointerX, c.screenY - pointerY);
    if (dPx <= bestScreenDist) {
      bestScreenDist = dPx;
      bestScreenId = c.id;
    }
  }
  if (bestScreenId) return bestScreenId;

  if (rawGroundPos) {
    let bestWorldId: string | null = null;
    let bestWorldDist = 0.52;
    for (const c of candidates) {
      const dWorld = dist3(c.worldPos, rawGroundPos);
      if (dWorld <= bestWorldDist) {
        bestWorldDist = dWorld;
        bestWorldId = c.id;
      }
    }
    return bestWorldId;
  }

  return null;
}

/**
 * Intersect a Three.js world-space ray with the horizontal plane at math height `planeMathZ`
 * (which corresponds to `y_scene = planeMathZ` in our mathToScene([x,y,z]) = [y,z,x] mapping).
 */
export function intersectRayHorizontalPlaneZ(
  rayOriginScene: Vec3,
  rayDirScene: Vec3,
  planeMathZ: number
): [number, number] | null {
  const denom = rayDirScene[1];
  if (Math.abs(denom) < 0.04) return null;
  const t = (planeMathZ - rayOriginScene[1]) / denom;
  if (!Number.isFinite(t) || t <= 0 || t > 120) return null;
  const hitScene: Vec3 = [
    rayOriginScene[0] + rayDirScene[0] * t,
    planeMathZ,
    rayOriginScene[2] + rayDirScene[2] * t,
  ];
  const m = sceneToMath(hitScene);
  if (!Number.isFinite(m[0]) || !Number.isFinite(m[1])) return null;
  return [m[0], m[1]];
}

export function clampAndSnapXY(x: number, y: number, snapToGrid: boolean): [number, number] {
  const clamp = (v: number) => Math.max(-14, Math.min(14, v));
  const cx = clamp(x);
  const cy = clamp(y);
  if (snapToGrid) {
    return [Math.round(cx * 2) / 2, Math.round(cy * 2) / 2];
  }
  return [Number(cx.toFixed(2)), Number(cy.toFixed(2))];
}

/**
 * Exact intersection of two 3D segments or infinite lines.
 * Returns the intersection point if they are coplanar (within `tol`) and intersect within segment bounds.
 */
export function intersectTwoLinear3D(
  a1: Vec3,
  a2: Vec3,
  isSegA: boolean,
  b1: Vec3,
  b2: Vec3,
  isSegB: boolean,
  tol = 0.08
): Vec3 | null {
  const u = sub3(a2, a1);
  const v = sub3(b2, b1);
  const u2 = dot3(u, u);
  const v2 = dot3(v, v);
  if (u2 < 1e-10 || v2 < 1e-10) return null;

  const res = skewLinesDistance(a1, u, b1, v);
  if (res.isParallel || res.distance > tol) return null;

  const s = dot3(sub3(res.h1, a1), u) / u2;
  const t = dot3(sub3(res.h2, b1), v) / v2;
  if (isSegA && (s < -0.02 || s > 1.02)) return null;
  if (isSegB && (t < -0.02 || t > 1.02)) return null;

  const pt = midpoint3(res.h1, res.h2);
  if (!Number.isFinite(pt[0]) || !Number.isFinite(pt[1]) || !Number.isFinite(pt[2])) return null;
  return pt;
}

export interface Intersection3DCandidate {
  key: string;
  pos: Vec3;
  label: string;
  pointRefQuad?: [string, string, string, string];
}

export interface LinearEdge3D {
  key: string;
  label: string;
  p1: Vec3;
  p2: Vec3;
  isSeg: boolean;
  p1Id?: string;
  p2Id?: string;
}

/**
 * Collect all visible 3D linear elements (segments, polyhedron edges, and infinite lines),
 * deduplicating shared point pairs between segments and polyhedron edges.
 */
export function collectScene3DLinearEdges(
  scene: {
    points: Point3D[];
    segments: Segment3D[];
    lines: Line3D[];
    polyhedra: Polyhedron3D[];
  },
  ptMap: Map<string, Vec3>
): LinearEdge3D[] {
  const ptNameById = new Map(scene.points.map((p) => [p.id, p.name]));
  const items: LinearEdge3D[] = [];
  const seenSegPairs = new Set<string>();

  for (const seg of scene.segments) {
    if (!seg.visible) continue;
    const p1 = ptMap.get(seg.p1Id);
    const p2 = ptMap.get(seg.p2Id);
    if (!p1 || !p2) continue;
    const pairKey = seg.p1Id < seg.p2Id ? `${seg.p1Id}|${seg.p2Id}` : `${seg.p2Id}|${seg.p1Id}`;
    seenSegPairs.add(pairKey);
    items.push({
      key: `seg:${seg.id}`,
      label: seg.name || `${ptNameById.get(seg.p1Id) ?? ''}${ptNameById.get(seg.p2Id) ?? ''}`,
      p1,
      p2,
      isSeg: true,
      p1Id: seg.p1Id,
      p2Id: seg.p2Id,
    });
  }

  for (const poly of scene.polyhedra) {
    if (!poly.visible) continue;
    for (const face of poly.faces) {
      for (let i = 0; i < face.length; i++) {
        const id1 = face[i];
        const id2 = face[(i + 1) % face.length];
        const pairKey = id1 < id2 ? `${id1}|${id2}` : `${id2}|${id1}`;
        if (seenSegPairs.has(pairKey)) continue;
        seenSegPairs.add(pairKey);
        const p1 = ptMap.get(id1);
        const p2 = ptMap.get(id2);
        if (!p1 || !p2) continue;
        items.push({
          key: `edge:${pairKey}`,
          label: `${ptNameById.get(id1) ?? ''}${ptNameById.get(id2) ?? ''}`,
          p1,
          p2,
          isSeg: true,
          p1Id: id1,
          p2Id: id2,
        });
      }
    }
  }

  for (const line of scene.lines) {
    if (!line.visible) continue;
    if (line.p1Id && line.p2Id) {
      const p1 = ptMap.get(line.p1Id);
      const p2 = ptMap.get(line.p2Id);
      if (p1 && p2) {
        items.push({
          key: `line:${line.id}`,
          label: line.name,
          p1,
          p2,
          isSeg: false,
          p1Id: line.p1Id,
          p2Id: line.p2Id,
        });
      }
    } else if (len3(line.dir) > 1e-6) {
      items.push({
        key: `line:${line.id}`,
        label: line.name,
        p1: line.point,
        p2: add3(line.point, line.dir),
        isSeg: false,
      });
    }
  }

  return items;
}

/**
 * Find all geometric intersections between visible 3D segments, lines, and polyhedron edges.
 */
export function findScene3DIntersections(
  scene: {
    points: Point3D[];
    segments: Segment3D[];
    lines: Line3D[];
    polyhedra: Polyhedron3D[];
  },
  ptMap: Map<string, Vec3>
): Intersection3DCandidate[] {
  const items = collectScene3DLinearEdges(scene, ptMap);

  const results: Intersection3DCandidate[] = [];
  for (let i = 0; i < items.length; i++) {
    const a = items[i];
    for (let j = i + 1; j < items.length; j++) {
      const b = items[j];
      // Skip pairs that already share an endpoint vertex (they meet at that vertex)
      if (
        (a.p1Id && (a.p1Id === b.p1Id || a.p1Id === b.p2Id)) ||
        (a.p2Id && (a.p2Id === b.p1Id || a.p2Id === b.p2Id))
      ) {
        continue;
      }
      const pos = intersectTwoLinear3D(a.p1, a.p2, a.isSeg, b.p1, b.p2, b.isSeg, 0.08);
      if (!pos) continue;
      if (Math.abs(pos[0]) > 25 || Math.abs(pos[1]) > 25 || Math.abs(pos[2]) > 25) continue;
      // Deduplicate nearly coinciding intersection points
      if (results.some((r) => dist3(r.pos, pos) < 0.05)) continue;
      results.push({
        key: `${a.key}__${b.key}`,
        pos,
        label: `${a.label} ∩ ${b.label}`,
        pointRefQuad:
          a.p1Id && a.p2Id && b.p1Id && b.p2Id ? [a.p1Id, a.p2Id, b.p1Id, b.p2Id] : undefined,
      });
    }
  }
  return results;
}

export interface EdgeSnap3DCandidate {
  edgeKey: string;
  label: string;
  pos: Vec3;
  t: number;
  snappedRatioLabel?: string;
  p1Id?: string;
  p2Id?: string;
  isSeg: boolean;
}

export function snapRatioClean3D(t: number): { t: number; ratioLabel?: string } {
  if (Math.abs(t - 0.5) <= 0.035) return { t: 0.5, ratioLabel: 'Trung điểm · 1/2' };
  if (Math.abs(t - 1 / 3) <= 0.025) return { t: 1 / 3, ratioLabel: '1/3' };
  if (Math.abs(t - 2 / 3) <= 0.025) return { t: 2 / 3, ratioLabel: '2/3' };
  return { t: Number(t.toFixed(3)) };
}

/**
 * Closest point on a 3D segment or infinite line to a camera ray (both in Vietnamese math coordinates).
 */
export function projectRayOntoSegment3D(
  rayOriginMath: Vec3,
  rayDirMath: Vec3,
  p1: Vec3,
  p2: Vec3,
  isSeg: boolean,
  clampRange?: [number, number]
): { pos: Vec3; t: number; rayDist: number } | null {
  const v = sub3(p2, p1);
  const v2 = dot3(v, v);
  const r2 = dot3(rayDirMath, rayDirMath);
  if (v2 < 1e-10 || r2 < 1e-10) return null;

  const res = skewLinesDistance(rayOriginMath, rayDirMath, p1, v);
  if (res.isParallel) return null;

  const rayT = dot3(sub3(res.h1, rayOriginMath), rayDirMath) / r2;
  if (!Number.isFinite(rayT) || rayT <= 0.1) return null;

  const tRaw = dot3(sub3(res.h2, p1), v) / v2;
  if (!Number.isFinite(tRaw)) return null;

  if (clampRange) {
    const t = Math.max(clampRange[0], Math.min(clampRange[1], tRaw));
    const pos = ratioPoint3(p1, p2, t);
    return { pos, t, rayDist: res.distance };
  }

  if (isSeg) {
    if (tRaw < 0.03 || tRaw > 0.97) return null;
    return { pos: res.h2, t: tRaw, rayDist: res.distance };
  }

  if (Math.abs(res.h2[0]) > 25 || Math.abs(res.h2[1]) > 25 || Math.abs(res.h2[2]) > 25) {
    return null;
  }
  return { pos: res.h2, t: tRaw, rayDist: res.distance };
}

/**
 * Screen-space magnetic picker for any 3D segment, polyhedron edge (including occluded back edges like SA),
 * or infinite line directly from camera ray + pointer screen coordinates.
 */
export function pickMagneticEdge3D(params: {
  edges: LinearEdge3D[];
  rayOriginMath: Vec3;
  rayDirMath: Vec3;
  projectToScreen: (pos: Vec3) => [number, number] | null;
  pointerX: number;
  pointerY: number;
  isTouch?: boolean;
}): EdgeSnap3DCandidate | null {
  const { edges, rayOriginMath, rayDirMath, projectToScreen, pointerX, pointerY, isTouch = false } = params;
  const maxPx = isTouch ? 24 : 16;

  let bestEdge: LinearEdge3D | null = null;
  let bestPos: Vec3 | null = null;
  let bestT = 0;
  let bestPx = maxPx;
  let bestCamDist = Infinity;

  for (const edge of edges) {
    const proj = projectRayOntoSegment3D(rayOriginMath, rayDirMath, edge.p1, edge.p2, edge.isSeg);
    if (!proj) continue;
    const screen = projectToScreen(proj.pos);
    if (!screen) continue;
    const dPx = Math.hypot(screen[0] - pointerX, screen[1] - pointerY);
    if (dPx > maxPx) continue;
    const camDist = dist3(rayOriginMath, proj.pos);

    const significantlyCloserPx = dPx < bestPx - 4;
    const tiedPxCloserCam = Math.abs(dPx - bestPx) <= 4 && camDist < bestCamDist;
    if (!bestEdge || significantlyCloserPx || tiedPxCloserCam) {
      bestEdge = edge;
      bestPos = proj.pos;
      bestT = proj.t;
      bestPx = dPx;
      bestCamDist = camDist;
    }
  }

  if (!bestEdge || !bestPos) return null;
  if (bestEdge.isSeg) {
    const snapped = snapRatioClean3D(bestT);
    return {
      edgeKey: bestEdge.key,
      label: bestEdge.label,
      pos: ratioPoint3(bestEdge.p1, bestEdge.p2, snapped.t),
      t: snapped.t,
      snappedRatioLabel: snapped.ratioLabel,
      p1Id: bestEdge.p1Id,
      p2Id: bestEdge.p2Id,
      isSeg: true,
    };
  }
  return {
    edgeKey: bestEdge.key,
    label: bestEdge.label,
    pos: bestPos,
    t: Number(bestT.toFixed(3)),
    p1Id: bestEdge.p1Id,
    p2Id: bestEdge.p2Id,
    isSeg: false,
  };
}

export function pickMagneticIntersection3D(params: {
  candidates: Array<{ cand: Intersection3DCandidate; screenX: number; screenY: number }>;
  pointerX: number;
  pointerY: number;
  rawGroundPos?: Vec3 | null;
  isTouch?: boolean;
}): Intersection3DCandidate | null {
  const { candidates, pointerX, pointerY, rawGroundPos, isTouch = false } = params;
  const maxScreenR = isTouch ? 36 : 26;

  let best: Intersection3DCandidate | null = null;
  let bestPx = maxScreenR;
  for (const item of candidates) {
    const dPx = Math.hypot(item.screenX - pointerX, item.screenY - pointerY);
    if (dPx <= bestPx) {
      bestPx = dPx;
      best = item.cand;
    }
  }
  if (best) return best;

  if (rawGroundPos) {
    let bestWorldDist = 0.48;
    for (const item of candidates) {
      const dW = dist3(item.cand.pos, rawGroundPos);
      if (dW <= bestWorldDist) {
        bestWorldDist = dW;
        best = item.cand;
      }
    }
  }
  return best;
}
