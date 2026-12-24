// Turns a description of a place (tiles + simple solids) into batched meshes.
import {
  BufferGeometry, Color, DoubleSide, Float32BufferAttribute, Group, Mesh, MeshLambertMaterial, Raycaster, Vector2, Vector3,
} from '../vendor/three.min.js';
import { texture } from './textures.js';

export const BASE = -2.2; // underside of the floating land
const WATER = new Set(['water', 'river', 'lotusLake']);
const GLOWS_AT_NIGHT = { gold: 0.45, roofGold: 0.4, silver: 0.3, jewelLeaf: 0.8, jewelCard: 0.6, pearl: 0.12, turquoise: 0.3, coral: 0.12 };
const CORNERS = [[-0.5, -0.5], [0.5, -0.5], [0.5, 0.5], [-0.5, 0.5]];

const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

export class World {
  constructor() {
    this.group = new Group();
    this.tiles = new Map();
    this.buckets = new Map();
    this.solids = []; // clickable boxes: { min, max, place }
    this.waters = [];
    this.materials = [];
    this.uCam = { value: new Vector2(0, 1) }; // direction towards the camera, on the ground
    this.uFlat = { value: 0 }; // 1 sinks every mountain, whichever way the map is turned
    this.ring = false;
    this.along = null; // [sway, bend]: the mountains follow a road, x = sway * sin(z * bend), instead of a circle
  }

  key(x, z) { return `${x},${z}`; }
  tile(x, z) { return this.tiles.get(this.key(x, z)); }
  setTile(x, z, t) { this.tiles.set(this.key(x, z), { x, z, ...t }); }
  heightAt(x, z) {
    const t = this.tile(Math.round(x), Math.round(z));
    if (!t) return 0;
    return t.c ? (t.c[0] + t.c[1] + t.c[2] + t.c[3]) / 4 : t.h;
  }

  // --- geometry -----------------------------------------------------------
  // lit: brightness of each corner, for soft baked shading.
  tri(tex, pts, uvs, out, lit = [1, 1, 1]) {
    let [a, b, c] = pts, [ua, ub, uc] = uvs, [la, lb, lc] = lit;
    let n = cross(sub(b, a), sub(c, a));
    const len = Math.hypot(...n);
    if (len < 1e-7) return;
    if (dot(n, out) < 0) { [b, c] = [c, b]; [ub, uc] = [uc, ub]; [lb, lc] = [lc, lb]; n = n.map((v) => -v); }
    n = n.map((v) => v / len);
    const id = `${tex}|${this.ring ? 1 : 0}`;
    let k = this.buckets.get(id);
    if (!k) this.buckets.set(id, (k = { tex, ring: this.ring, p: [], n: [], u: [], c: [] }));
    k.p.push(...a, ...b, ...c);
    k.n.push(...n, ...n, ...n);
    k.u.push(...ua, ...ub, ...uc);
    k.c.push(la, la, la, lb, lb, lb, lc, lc, lc);
  }

  quad(tex, a, b, c, d, ua, ub, uc, ud, out, [la, lb, lc, ld] = [1, 1, 1, 1]) {
    this.tri(tex, [a, b, c], [ua, ub, uc], out, [la, lb, lc]);
    this.tri(tex, [a, c, d], [ua, uc, ud], out, [la, lc, ld]);
  }

  /** Box or truncated pyramid standing at height y. */
  frustum(cx, y, cz, w0, d0, w1, d1, h, side, top = side) {
    const us = texture(side).units, ut = top ? texture(top).units : 1;
    const lo = CORNERS.map(([x, z]) => [cx + x * w0, y, cz + z * d0]);
    const hi = CORNERS.map(([x, z]) => [cx + x * w1, y + h, cz + z * d1]);
    const normals = [[0, 0, -1], [1, 0, 0], [0, 0, 1], [-1, 0, 0]];
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const wl = (i % 2 ? d0 : w0) / us, wh = (i % 2 ? d1 : w1) / us;
      const slant = Math.hypot(h, (i % 2 ? w0 - w1 : d0 - d1) / 2) / us;
      const m = Math.max(wl, wh) / 2;
      const n = normals[i];
      const out = [n[0], h === 0 ? 1 : 0.2, n[2]];
      this.quad(side, lo[i], lo[j], hi[j], hi[i],
        [m - wl / 2, 0], [m + wl / 2, 0], [m + wh / 2, slant], [m - wh / 2, slant], out, [0.74, 0.74, 1.04, 1.04]);
    }
    if (top && w1 > 0.01) {
      const uv = hi.map((p) => [p[0] / ut, -p[2] / ut]);
      this.quad(top, ...hi, ...uv, [0, 1, 0]);
    }
  }

  box(cx, y, cz, w, h, d, side, top = side) { this.frustum(cx, y, cz, w, d, w, d, h, side, top); }

  /** Overhanging Himalayan roof: a flared eave, then a steeper cap. */
  roof(cx, y, cz, w, d, tex, h = 0.6, over = 0.3) {
    this.frustum(cx, y, cz, w + over * 1.7, d + over * 1.7, w + over * 2, d + over * 2, 0.07, 'gold', null);
    this.frustum(cx, y + 0.07, cz, w + over * 2, d + over * 2, w * 0.72, d * 0.72, h * 0.4, tex, null);
    this.frustum(cx, y + 0.07 + h * 0.4, cz, w * 0.72, d * 0.72, w * 0.16, d * 0.16, h * 0.6, tex, 'gold');
  }

  /** Solid of revolution. profile = [[radius, height], ...] from bottom to top. */
  lathe(cx, y, cz, profile, tex, n = 8, turn = 0) {
    const u = texture(tex).units;
    n = Math.max(n, 6) + 4;
    const y9 = Math.max(...profile.map((p) => p[1])), y1st = Math.min(...profile.map((p) => p[1]));
    const lit = (v) => 0.72 + 0.32 * ((v - y1st) / (y9 - y1st || 1));
    for (let s = 0; s < profile.length - 1; s++) {
      const [r0, y0] = profile[s], [r1, y1] = profile[s + 1];
      for (let i = 0; i < n; i++) {
        const a = ((i + turn) / n) * Math.PI * 2, b = ((i + 1 + turn) / n) * Math.PI * 2;
        const pt = (r, h, t) => [cx + Math.sin(t) * r, y + h, cz + Math.cos(t) * r];
        const arc = (Math.max(r0, r1) * Math.PI * 2) / n / u;
        const m = (a + b) / 2;
        this.quad(tex, pt(r0, y0, a), pt(r0, y0, b), pt(r1, y1, b), pt(r1, y1, a),
          [i * arc, y0 / u], [(i + 1) * arc, y0 / u], [(i + 1) * arc, y1 / u], [i * arc, y1 / u],
          [Math.sin(m) * (y1 - y0), r0 - r1, Math.cos(m) * (y1 - y0)], [lit(y0), lit(y0), lit(y1), lit(y1)]);
      }
    }
  }

  /** Flat card with a cut-out texture, seen from both sides. dir turns it, lean tips it back. */
  card(tex, x, y, z, w, h, dir, lean = 0, lit = 1) {
    const cx = (Math.cos(dir) * w) / 2, cz = (Math.sin(dir) * w) / 2, lx = -Math.sin(dir) * lean * h, lz = Math.cos(dir) * lean * h;
    this.quad(tex, [x - cx, y, z - cz], [x + cx, y, z + cz], [x + cx + lx, y + h, z + cz + lz], [x - cx + lx, y + h, z - cz + lz],
      [0, 0], [1, 0], [1, 1], [0, 1], [0, 1, 0.01], [lit * 0.82, lit * 0.82, lit * 1.08, lit * 1.08]);
  }

  solid(place, cx, y, cz, w, h, d, soft = false) {
    this.solids.push({ place, soft, min: [cx - w / 2, y, cz - d / 2], max: [cx + w / 2, y + h, cz + d / 2] });
  }

  // --- terrain ------------------------------------------------------------
  buildTerrain() {
    const pos = [], owner = [];
    const edges = [[0, 1, 0, -1], [1, 2, 1, 0], [2, 3, 0, 1], [3, 0, -1, 0]];
    for (const t of this.tiles.values()) {
      const c = t.c || [t.h, t.h, t.h, t.h];
      const p = CORNERS.map(([x, z], i) => [t.x + x, c[i], t.z + z]);
      const u = texture(t.top).units;
      const uv = p.map((q) => [q[0] / u, -q[2] / u]);
      this.ring = !!t.ring;
      // Darker where the ground meets something higher.
      const mean = (c[0] + c[1] + c[2] + c[3]) / 4;
      const lit = t.ring ? c.map((v) => 0.8 + Math.min(0.25, (v - 1) * 0.06)) : CORNERS.map(([sx, sz]) => {
        let k = 1.02;
        for (const [ox, oz] of [[sx * 2, 0], [0, sz * 2], [sx * 2, sz * 2]]) {
          const q = this.tile(t.x + ox, t.z + oz);
          if (q && (q.c ? 1.6 : q.h) > mean + 0.2) k -= 0.13;
        }
        return k;
      });
      // Split along the shorter diagonal so ridges read as ridges.
      if (Math.abs(c[0] - c[2]) <= Math.abs(c[1] - c[3])) this.quad(t.top, ...p, ...uv, [0, 1, 0], lit);
      else this.quad(t.top, p[1], p[2], p[3], p[0], uv[1], uv[2], uv[3], uv[0], [0, 1, 0], [lit[1], lit[2], lit[3], lit[0]]);
      for (const f of [[0, 2, 1], [0, 3, 2]]) { for (const i of f) pos.push(...p[i]); owner.push(t); }

      for (const [i, j, dx, dz] of edges) {
        const nb = this.tile(t.x + dx, t.z + dz);
        let li = BASE, lj = BASE;
        if (nb) {
          const nc = nb.c || [nb.h, nb.h, nb.h, nb.h];
          // The neighbour's matching corners, seen from the other side of the edge.
          const pair = { '0,-1': [3, 2], '1,0': [0, 3], '0,1': [1, 0], '-1,0': [2, 1] }[`${dx},${dz}`];
          li = Math.min(c[i], nc[pair[0]]);
          lj = Math.min(c[j], nc[pair[1]]);
          // The mountains can sink, so whatever stands beside them needs its full wall.
          if (!!nb.ring !== !!t.ring) li = lj = Math.min(0, li, lj);
        }
        if (c[i] - li < 0.001 && c[j] - lj < 0.001) continue;
        const wall = (tex, ti, tj, bi, bj) => {
          const us = texture(tex).units, s = (dx ? t.z : t.x) / us, e = s + 1 / us;
          const a = p[i], b = p[j];
          this.quad(tex, [a[0], bi, a[2]], [b[0], bj, b[2]], [b[0], tj, b[2]], [a[0], ti, a[2]],
            [s, (bi - ti) / us], [e, (bj - tj) / us], [e, 0], [s, 0], [dx, 0, dz], [0.62, 0.62, 1, 1]);
        };
        if (nb) wall(t.side, c[i], c[j], li, lj);
        else {
          // Outer rim of the diorama: earth above, bare rock below.
          wall(t.side, c[i], c[j], Math.min(0, c[i]), Math.min(0, c[j]));
          this.ring = false;
          wall('under', 0, 0, BASE, BASE);
          this.ring = !!t.ring;
        }
      }
    }
    this.ring = false;
    const g = new BufferGeometry();
    g.setAttribute('position', new Float32BufferAttribute(pos, 3));
    this.collider = new Mesh(g);
    this.owner = owner;
  }

  finish() {
    this.buildTerrain();
    for (const b of this.buckets.values()) {
      const g = new BufferGeometry();
      g.setAttribute('position', new Float32BufferAttribute(b.p, 3));
      g.setAttribute('normal', new Float32BufferAttribute(b.n, 3));
      g.setAttribute('uv', new Float32BufferAttribute(b.u, 2));
      g.setAttribute('color', new Float32BufferAttribute(b.c, 3));
      const tex = texture(b.tex);
      let map = tex.map;
      if (WATER.has(b.tex)) { map = tex.map.clone(); this.waters.push(map); }
      const m = new MeshLambertMaterial({ map, vertexColors: true, ...(tex.cut && { side: DoubleSide, alphaTest: 0.45 }) });
      const glow = tex.glow ? 1 : GLOWS_AT_NIGHT[b.tex];
      if (glow) { m.emissiveMap = tex.glow || tex.map; m.emissive = new Color(0xffffff); m.emissiveIntensity = 0; }
      m.userData.glow = glow || 0;
      if (b.ring) this.lowerTowardsCamera(m);
      this.materials.push(m);
      const mesh = new Mesh(g, m);
      mesh.receiveShadow = true;
      mesh.castShadow = !b.ring && !WATER.has(b.tex);
      this.group.add(mesh);
    }
    this.buckets.clear();
    return this;
  }

  // Mountains between the viewer and the land sink, like a stage set, and rise again as the map turns.
  lowerTowardsCamera(material) {
    material.onBeforeCompile = (shader) => {
      shader.uniforms.uCam = this.uCam;
      shader.uniforms.uFlat = this.uFlat;
      shader.vertexShader = `uniform vec2 uCam;\nuniform float uFlat;\n${shader.vertexShader}`.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        float facing = ${this.along ? `clamp((position.x - ${this.along[0].toFixed(3)} * sin(position.z * ${this.along[1].toFixed(3)})) / 3.0, -1.0, 1.0) * uCam.x * 1.3` : 'dot(normalize(position.xz + vec2(0.0001)), uCam)'};
        if (position.y > 0.6) transformed.y = 0.6 + (position.y - 0.6) * mix(1.0, ${this.along ? '0.42' : '0.2'}, max(uFlat, smoothstep(0.1, 0.8, facing)));`,
      );
    };
  }

  sunk(t) {
    if (!t.ring) return false;
    if (this.along) return (t.x - this.along[0] * Math.sin(t.z * this.along[1])) * this.uCam.value.x > 0.5;
    const r = Math.hypot(t.x, t.z) || 1;
    return (t.x * this.uCam.value.x + t.z * this.uCam.value.y) / r > 0.35;
  }

  /** What is under the pointer: { tile, place }. */
  pick(ndc, camera) {
    const rc = (this.rc ||= new Raycaster());
    rc.setFromCamera(ndc, camera);
    this.collider.updateMatrixWorld();
    const hits = rc.intersectObject(this.collider);
    const hit = hits.find((h) => !this.sunk(this.owner[h.faceIndex])) || hits[0];
    const o = rc.ray.origin.toArray(), d = rc.ray.direction.toArray();
    let best = hit ? hit.distance : Infinity, place = null, at = null;
    for (const s of this.solids) {
      let t0 = 0, t1 = best;
      for (let i = 0; i < 3; i++) {
        const inv = 1 / (d[i] || 1e-9);
        let a = (s.min[i] - o[i]) * inv, b = (s.max[i] - o[i]) * inv;
        if (a > b) [a, b] = [b, a];
        t0 = Math.max(t0, a);
        t1 = Math.min(t1, b);
      }
      if (t0 < t1) { best = t0; place = s.place; at = s; }
    }
    if (at) {
      const x = Math.round((at.min[0] + at.max[0]) / 2), z = Math.round((at.min[2] + at.max[2]) / 2);
      return { tile: this.tile(x, z), place };
    }
    if (!hit) return null;
    const tile = this.owner[hit.faceIndex];
    return { tile, place: tile.place };
  }

  setNight(k) { for (const m of this.materials) if (m.userData.glow) m.emissiveIntensity = m.userData.glow * k; }

  flow(time) { this.waters.forEach((w, i) => w.offset.set((time * 0.012 + i * 0.2) % 1, (time * 0.02) % 1)); }

  dispose() {
    for (const m of this.group.children) { m.geometry.dispose(); m.material.dispose(); }
    this.collider.geometry.dispose();
  }
}

export { Vector3 };
