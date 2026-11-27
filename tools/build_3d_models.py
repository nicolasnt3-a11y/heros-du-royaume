"""Générateur léger de modèles 3D PBR au format glTF 2.0 binaire (.glb) pour Les Gardiens du Cristal.

Produit des modèles optimisés (faible poids, normales propres, matériaux PBR métallique/rugosité/émissif)
dans public/assets/models/*.glb. Exécution < 1 seconde en Python pur (aucune dépendance externe).
"""
import json
import math
import struct
from pathlib import Path

OUT = Path(__file__).resolve().parent.parent / "public" / "assets" / "models"
OUT.mkdir(parents=True, exist_ok=True)


class MeshBuilder:
    def __init__(self):
        self.primitives = []  # list of (mat_idx, positions, normals, indices)
        self.materials = []
        self._mat_cache = {}

    def mat(self, color, rough=0.8, metal=0.0, emissive=None):
        key = (tuple(round(c, 3) for c in color), round(rough, 2), round(metal, 2),
               tuple(round(c, 3) for c in emissive) if emissive else None)
        if key in self._mat_cache:
            return self._mat_cache[key]
        m = {
            "pbrMetallicRoughness": {
                "baseColorFactor": [color[0], color[1], color[2], color[3] if len(color) > 3 else 1.0],
                "roughnessFactor": rough,
                "metallicFactor": metal,
            }
        }
        if emissive:
            m["emissiveFactor"] = list(emissive)
        idx = len(self.materials)
        self.materials.append(m)
        self._mat_cache[key] = idx
        return idx

    def _add_raw(self, mat_idx, pos, nrm, idx):
        self.primitives.append((mat_idx, pos, nrm, idx))

    def box(self, cx, cy, cz, sx, sy, sz, mat_idx, ry=0.0, rx=0.0, rz=0.0):
        hx, hy, hz = sx / 2, sy / 2, sz / 2
        faces = [
            ((0, 0, 1), [(-hx, -hy, hz), (hx, -hy, hz), (hx, hy, hz), (-hx, hy, hz)]),
            ((0, 0, -1), [(hx, -hy, -hz), (-hx, -hy, -hz), (-hx, hy, -hz), (hx, hy, -hz)]),
            ((1, 0, 0), [(hx, -hy, hz), (hx, -hy, -hz), (hx, hy, -hz), (hx, hy, hz)]),
            ((-1, 0, 0), [(-hx, -hy, -hz), (-hx, -hy, hz), (-hx, hy, hz), (-hx, hy, -hz)]),
            ((0, 1, 0), [(-hx, hy, hz), (hx, hy, hz), (hx, hy, -hz), (-hx, hy, -hz)]),
            ((0, -1, 0), [(-hx, -hy, -hz), (hx, -hy, -hz), (hx, -hy, hz), (-hx, -hy, hz)]),
        ]
        pos, nrm, idx = [], [], []
        for n, verts in faces:
            base = len(pos)
            rn = _rot(n, rx, ry, rz)
            for v in verts:
                rv = _rot(v, rx, ry, rz)
                pos.append((rv[0] + cx, rv[1] + cy, rv[2] + cz))
                nrm.append(rn)
            idx.extend([base, base + 1, base + 2, base, base + 2, base + 3])
        self._add_raw(mat_idx, pos, nrm, idx)

    def cylinder(self, cx, cy, cz, rb, rt, h, seg, mat_idx, rx=0.0, ry=0.0, rz=0.0):
        pos, nrm, idx = [], [], []
        hy = h / 2
        slope = (rb - rt) / h if h else 0.0
        for i in range(seg + 1):
            a = (i / seg) * math.tau
            ca, sa = math.cos(a), math.sin(a)
            nl = math.hypot(1.0, slope)
            n = _rot((ca / nl, slope / nl, sa / nl), rx, ry, rz)
            vb = _rot((ca * rb, -hy, sa * rb), rx, ry, rz)
            vt = _rot((ca * rt, hy, sa * rt), rx, ry, rz)
            pos.append((vb[0] + cx, vb[1] + cy, vb[2] + cz))
            nrm.append(n)
            pos.append((vt[0] + cx, vt[1] + cy, vt[2] + cz))
            nrm.append(n)
        for i in range(seg):
            b = i * 2
            idx.extend([b, b + 2, b + 1, b + 1, b + 2, b + 3])
        # top cap
        if rt > 1e-4:
            tc = len(pos)
            tn = _rot((0, 1, 0), rx, ry, rz)
            vt = _rot((0, hy, 0), rx, ry, rz)
            pos.append((vt[0] + cx, vt[1] + cy, vt[2] + cz))
            nrm.append(tn)
            for i in range(seg + 1):
                a = (i / seg) * math.tau
                v = _rot((math.cos(a) * rt, hy, math.sin(a) * rt), rx, ry, rz)
                pos.append((v[0] + cx, v[1] + cy, v[2] + cz))
                nrm.append(tn)
            for i in range(seg):
                idx.extend([tc, tc + 1 + i + 1, tc + 1 + i])
        self._add_raw(mat_idx, pos, nrm, idx)

    def sphere(self, cx, cy, cz, rx_s, ry_s, rz_s, rings, segs, mat_idx, jitter=0.0, seed=1):
        pos, nrm, idx = [], [], []
        for r in range(rings + 1):
            v = r / rings
            phi = v * math.pi
            sp, cp = math.sin(phi), math.cos(phi)
            for s in range(segs + 1):
                u = s / segs
                th = u * math.tau
                ct, st = math.cos(th), math.sin(th)
                nx, ny, nz = sp * ct, cp, sp * st
                j = 1.0
                if jitter and 0 < r < rings:
                    j += jitter * math.sin(seed * 13.7 + r * 3.1 + (s % segs) * 2.3)
                pos.append((cx + nx * rx_s * j, cy + ny * ry_s * j, cz + nz * rz_s * j))
                nl = math.sqrt((nx / rx_s) ** 2 + (ny / ry_s) ** 2 + (nz / rz_s) ** 2) or 1.0
                nrm.append(((nx / rx_s) / nl, (ny / ry_s) / nl, (nz / rz_s) / nl))
        row = segs + 1
        for r in range(rings):
            for s in range(segs):
                a = r * row + s
                b = a + row
                idx.extend([a, b, a + 1, a + 1, b, b + 1])
        self._add_raw(mat_idx, pos, nrm, idx)

    def write_glb(self, path: Path):
        # Merge primitives by material index for compact draw calls
        by_mat = {}
        for mat_idx, pos, nrm, idx in self.primitives:
            if mat_idx not in by_mat:
                by_mat[mat_idx] = ([], [], [])
            gp, gn, gi = by_mat[mat_idx]
            off = len(gp)
            gp.extend(pos)
            gn.extend(nrm)
            gi.extend([i + off for i in idx])

        bin_chunks = bytearray()
        buffer_views = []
        accessors = []
        gltf_prims = []

        def pad4():
            while len(bin_chunks) % 4:
                bin_chunks.append(0)

        def add_view(data: bytes, target: int):
            pad4()
            off = len(bin_chunks)
            bin_chunks.extend(data)
            bv = {"buffer": 0, "byteOffset": off, "byteLength": len(data), "target": target}
            idx = len(buffer_views)
            buffer_views.append(bv)
            return idx

        for mat_idx, (gp, gn, gi) in by_mat.items():
            # Positions
            p_bytes = b"".join(struct.pack("<3f", *v) for v in gp)
            p_min = [min(v[i] for v in gp) for i in range(3)]
            p_max = [max(v[i] for v in gp) for i in range(3)]
            p_bv = add_view(p_bytes, 34962)
            p_acc = len(accessors)
            accessors.append({
                "bufferView": p_bv, "componentType": 5126, "count": len(gp),
                "type": "VEC3", "min": p_min, "max": p_max,
            })

            # Normals
            n_bytes = b"".join(struct.pack("<3f", *v) for v in gn)
            n_bv = add_view(n_bytes, 34962)
            n_acc = len(accessors)
            accessors.append({
                "bufferView": n_bv, "componentType": 5126, "count": len(gn), "type": "VEC3",
            })

            # Indices (uint16)
            i_bytes = b"".join(struct.pack("<H", i) for i in gi)
            i_bv = add_view(i_bytes, 34963)
            i_acc = len(accessors)
            accessors.append({
                "bufferView": i_bv, "componentType": 5123, "count": len(gi), "type": "SCALAR",
            })

            gltf_prims.append({
                "attributes": {"POSITION": p_acc, "NORMAL": n_acc},
                "indices": i_acc,
                "material": mat_idx,
            })

        pad4()
        gltf = {
            "asset": {"version": "2.0", "generator": "LesGardiensDuCristal-3D"},
            "scene": 0,
            "scenes": [{"nodes": [0]}],
            "nodes": [{"mesh": 0}],
            "meshes": [{"primitives": gltf_prims}],
            "materials": self.materials,
            "bufferViews": buffer_views,
            "accessors": accessors,
            "buffers": [{"byteLength": len(bin_chunks)}],
        }
        jbytes = json.dumps(gltf, separators=(",", ":")).encode("utf-8")
        while len(jbytes) % 4:
            jbytes += b" "

        total = 12 + 8 + len(jbytes) + 8 + len(bin_chunks)
        header = struct.pack("<3I", 0x46546C67, 2, total)
        jchunk = struct.pack("<2I", len(jbytes), 0x4E4F534A) + jbytes
        bchunk = struct.pack("<2I", len(bin_chunks), 0x004E4942) + bytes(bin_chunks)
        path.write_bytes(header + jchunk + bchunk)
        return total


def _rot(v, rx, ry, rz):
    x, y, z = v
    if rx:
        c, s = math.cos(rx), math.sin(rx)
        y, z = y * c - z * s, y * s + z * c
    if ry:
        c, s = math.cos(ry), math.sin(ry)
        x, z = x * c + z * s, -x * s + z * c
    if rz:
        c, s = math.cos(rz), math.sin(rz)
        x, y = x * c - y * s, x * s + y * c
    return (x, y, z)


def build_all():
    built = []

    # 1. Oak tree
    m = MeshBuilder()
    bark = m.mat((0.36, 0.23, 0.13), 0.92)
    leaf1 = m.mat((0.18, 0.48, 0.19), 0.78)
    leaf2 = m.mat((0.24, 0.58, 0.21), 0.75)
    m.cylinder(0, 0.75, 0, 0.24, 0.15, 1.5, 8, bark)
    m.sphere(0, 1.85, 0, 0.85, 0.72, 0.85, 7, 10, leaf1, jitter=0.1, seed=2)
    m.sphere(-0.45, 1.65, 0.25, 0.55, 0.48, 0.55, 6, 8, leaf2, jitter=0.08, seed=5)
    m.sphere(0.42, 1.7, -0.22, 0.58, 0.5, 0.58, 6, 8, leaf2, jitter=0.08, seed=7)
    m.sphere(0.05, 2.35, 0.05, 0.52, 0.42, 0.52, 6, 8, leaf2, jitter=0.06, seed=9)
    built.append(("tree_oak.glb", m.write_glb(OUT / "tree_oak.glb")))

    # 2. Pine tree
    m = MeshBuilder()
    bark = m.mat((0.30, 0.19, 0.11), 0.92)
    pine = m.mat((0.11, 0.34, 0.18), 0.8)
    pine2 = m.mat((0.15, 0.42, 0.22), 0.78)
    m.cylinder(0, 0.5, 0, 0.18, 0.13, 1.0, 7, bark)
    m.cylinder(0, 1.25, 0, 0.85, 0.15, 1.1, 8, pine)
    m.cylinder(0, 1.9, 0, 0.68, 0.10, 0.95, 8, pine2)
    m.cylinder(0, 2.5, 0, 0.46, 0.01, 0.85, 8, pine)
    built.append(("tree_pine.glb", m.write_glb(OUT / "tree_pine.glb")))

    # 3. Palm tree
    m = MeshBuilder()
    bark = m.mat((0.48, 0.34, 0.19), 0.9)
    frond = m.mat((0.20, 0.58, 0.22), 0.72)
    m.cylinder(0, 0.6, 0, 0.17, 0.14, 1.2, 7, bark, rz=0.1)
    m.cylinder(-0.1, 1.6, 0, 0.14, 0.10, 1.1, 7, bark, rz=0.18)
    for i in range(6):
        a = (i / 6) * math.tau
        fx, fz = -0.22 + math.cos(a) * 0.52, math.sin(a) * 0.52
        m.box(fx, 2.15, fz, 1.05, 0.08, 0.32, frond, ry=-a, rz=-0.38)
    built.append(("tree_palm.glb", m.write_glb(OUT / "tree_palm.glb")))

    # 4. Rock
    m = MeshBuilder()
    stone = m.mat((0.46, 0.47, 0.50), 0.9)
    m.sphere(0, 0.34, 0, 0.56, 0.40, 0.50, 5, 7, stone, jitter=0.18, seed=11)
    m.sphere(0.32, 0.22, 0.22, 0.30, 0.24, 0.28, 4, 6, stone, jitter=0.15, seed=14)
    built.append(("rock.glb", m.write_glb(OUT / "rock.glb")))

    # 5. Bush
    m = MeshBuilder()
    leaf = m.mat((0.22, 0.54, 0.22), 0.8)
    berry = m.mat((0.92, 0.28, 0.35), 0.5)
    m.sphere(0, 0.3, 0, 0.42, 0.32, 0.42, 5, 7, leaf, jitter=0.12, seed=3)
    m.sphere(0.24, 0.24, 0.14, 0.28, 0.24, 0.28, 5, 6, leaf, jitter=0.1, seed=4)
    for bx, by, bz in [(0.2, 0.42, 0.25), (-0.22, 0.38, 0.2), (0.05, 0.52, -0.18)]:
        m.sphere(bx, by, bz, 0.06, 0.06, 0.06, 4, 5, berry)
    built.append(("bush.glb", m.write_glb(OUT / "bush.glb")))

    # 6. Medieval House (Red terracotta roof)
    m = MeshBuilder()
    wall = m.mat((0.88, 0.82, 0.70), 0.85)
    wood = m.mat((0.36, 0.22, 0.12), 0.88)
    roof = m.mat((0.68, 0.22, 0.16), 0.72)
    win = m.mat((1.0, 0.88, 0.52), 0.2, 0.1, emissive=(0.85, 0.65, 0.2))
    stone = m.mat((0.44, 0.43, 0.46), 0.9)
    m.box(0, 0.18, 0, 2.5, 0.36, 2.1, stone)
    m.box(0, 1.05, 0, 2.35, 1.45, 1.95, wall)
    # timber framing
    for sx in (-1.18, 0, 1.18):
        m.box(sx, 1.05, 0.98, 0.12, 1.48, 0.06, wood)
        m.box(sx, 1.05, -0.98, 0.12, 1.48, 0.06, wood)
    m.box(0, 1.75, 0.98, 2.42, 0.12, 0.08, wood)
    # pitched roof (2 angled planes)
    m.box(0, 2.25, 0.56, 2.75, 0.16, 1.55, roof, rx=0.62)
    m.box(0, 2.25, -0.56, 2.75, 0.16, 1.55, roof, rx=-0.62)
    m.box(0, 2.68, 0, 2.78, 0.16, 0.22, wood)
    # door & glowing windows
    m.box(0, 0.72, 0.99, 0.58, 0.95, 0.08, wood)
    m.box(-0.72, 1.12, 0.99, 0.42, 0.42, 0.06, win)
    m.box(0.72, 1.12, 0.99, 0.42, 0.42, 0.06, win)
    # chimney
    m.box(0.78, 2.55, -0.42, 0.38, 0.95, 0.38, stone)
    built.append(("house_red.glb", m.write_glb(OUT / "house_red.glb")))

    # 7. Stone House (Slate roof)
    m = MeshBuilder()
    wall = m.mat((0.55, 0.55, 0.59), 0.9)
    wood = m.mat((0.32, 0.20, 0.12), 0.88)
    roof = m.mat((0.24, 0.28, 0.38), 0.74)
    win = m.mat((0.95, 0.82, 0.45), 0.2, 0.1, emissive=(0.8, 0.55, 0.15))
    m.box(0, 1.0, 0, 2.4, 2.0, 2.0, wall)
    m.box(0, 2.35, 0.56, 2.75, 0.16, 1.55, roof, rx=0.62)
    m.box(0, 2.35, -0.56, 2.75, 0.16, 1.55, roof, rx=-0.62)
    m.box(0, 0.72, 1.02, 0.62, 1.0, 0.08, wood)
    m.box(-0.72, 1.2, 1.02, 0.42, 0.44, 0.06, win)
    m.box(0.72, 1.2, 1.02, 0.42, 0.44, 0.06, win)
    built.append(("house_grey.glb", m.write_glb(OUT / "house_grey.glb")))

    # 8. Magic Crystal
    m = MeshBuilder()
    crys = m.mat((0.35, 0.85, 1.0), 0.15, 0.25, emissive=(0.25, 0.75, 1.0))
    m.cylinder(0, 0.65, 0, 0.26, 0.01, 1.3, 6, crys)
    m.cylinder(0.24, 0.42, 0.12, 0.16, 0.01, 0.85, 6, crys, rz=-0.28)
    m.cylinder(-0.22, 0.38, -0.14, 0.15, 0.01, 0.75, 6, crys, rz=0.32, rx=0.2)
    built.append(("crystal.glb", m.write_glb(OUT / "crystal.glb")))

    # 9. Treasure Chest
    m = MeshBuilder()
    wood = m.mat((0.46, 0.26, 0.11), 0.75)
    gold = m.mat((0.96, 0.78, 0.22), 0.25, 0.85, emissive=(0.15, 0.1, 0.0))
    m.box(0, 0.28, 0, 0.78, 0.46, 0.52, wood)
    m.box(0, 0.56, 0, 0.80, 0.18, 0.54, wood)
    m.box(0, 0.44, 0.27, 0.14, 0.16, 0.06, gold)
    m.box(-0.34, 0.36, 0, 0.08, 0.56, 0.56, gold)
    m.box(0.34, 0.36, 0, 0.08, 0.56, 0.56, gold)
    built.append(("chest.glb", m.write_glb(OUT / "chest.glb")))

    # 10. Street Lantern
    m = MeshBuilder()
    iron = m.mat((0.18, 0.18, 0.22), 0.45, 0.75)
    glow = m.mat((1.0, 0.90, 0.55), 0.15, 0.0, emissive=(1.0, 0.82, 0.35))
    m.cylinder(0, 0.9, 0, 0.07, 0.05, 1.8, 6, iron)
    m.box(0.18, 1.72, 0, 0.42, 0.06, 0.06, iron)
    m.box(0.36, 1.54, 0, 0.20, 0.26, 0.20, glow)
    m.cylinder(0.36, 1.72, 0, 0.18, 0.02, 0.14, 4, iron)
    built.append(("lantern.glb", m.write_glb(OUT / "lantern.glb")))

    # 11. Slime enemy
    m = MeshBuilder()
    body = m.mat((0.35, 0.82, 0.45), 0.22, 0.05)
    eye = m.mat((0.08, 0.06, 0.10), 0.2)
    m.sphere(0, 0.34, 0, 0.48, 0.38, 0.48, 7, 10, body)
    m.sphere(-0.16, 0.42, 0.36, 0.07, 0.08, 0.07, 5, 6, eye)
    m.sphere(0.16, 0.42, 0.36, 0.07, 0.08, 0.07, 5, 6, eye)
    built.append(("slime.glb", m.write_glb(OUT / "slime.glb")))

    # 12. Mushroom enemy
    m = MeshBuilder()
    stem = m.mat((0.92, 0.86, 0.74), 0.8)
    cap = m.mat((0.76, 0.22, 0.20), 0.65)
    spot = m.mat((0.98, 0.96, 0.90), 0.6)
    eye = m.mat((0.08, 0.06, 0.10), 0.2)
    m.cylinder(0, 0.34, 0, 0.24, 0.20, 0.68, 8, stem)
    m.sphere(0, 0.72, 0, 0.56, 0.32, 0.56, 7, 10, cap)
    for sx, sy, sz in [(0.28, 0.88, 0.2), (-0.3, 0.84, 0.18), (0.0, 0.98, -0.22)]:
        m.sphere(sx, sy, sz, 0.1, 0.06, 0.1, 4, 5, spot)
    m.sphere(-0.09, 0.42, 0.21, 0.05, 0.06, 0.05, 4, 5, eye)
    m.sphere(0.09, 0.42, 0.21, 0.05, 0.06, 0.05, 4, 5, eye)
    built.append(("mushroom.glb", m.write_glb(OUT / "mushroom.glb")))

    # 13. Bat enemy
    m = MeshBuilder()
    fur = m.mat((0.28, 0.20, 0.36), 0.75)
    eye = m.mat((1.0, 0.85, 0.25), 0.2, 0.0, emissive=(0.9, 0.7, 0.1))
    m.sphere(0, 0.5, 0, 0.24, 0.22, 0.26, 6, 8, fur)
    m.box(-0.55, 0.54, 0, 0.72, 0.05, 0.34, fur, rz=0.22)
    m.box(0.55, 0.54, 0, 0.72, 0.05, 0.34, fur, rz=-0.22)
    m.sphere(-0.08, 0.55, 0.22, 0.045, 0.045, 0.045, 4, 5, eye)
    m.sphere(0.08, 0.55, 0.22, 0.045, 0.045, 0.045, 4, 5, eye)
    built.append(("bat.glb", m.write_glb(OUT / "bat.glb")))

    # 14. Quadruped (wolf/fox/bear/boar/sheep/etc.)
    m = MeshBuilder()
    coat = m.mat((0.72, 0.66, 0.60), 0.85)
    dark = m.mat((0.12, 0.10, 0.14), 0.5)
    m.box(0, 0.48, 0, 0.44, 0.36, 0.76, coat)
    m.box(0, 0.64, 0.46, 0.34, 0.30, 0.36, coat)
    m.box(0, 0.58, 0.68, 0.18, 0.14, 0.18, dark)
    for lx in (-0.15, 0.15):
        for lz in (-0.26, 0.26):
            m.box(lx, 0.18, lz, 0.12, 0.36, 0.12, coat)
    m.box(-0.12, 0.84, 0.42, 0.09, 0.16, 0.08, coat)
    m.box(0.12, 0.84, 0.42, 0.09, 0.16, 0.08, coat)
    m.box(0, 0.56, -0.46, 0.10, 0.10, 0.26, coat, rx=0.4)
    built.append(("quadruped.glb", m.write_glb(OUT / "quadruped.glb")))

    # 15. Boss Toad (Koning Pad)
    m = MeshBuilder()
    skin = m.mat((0.26, 0.58, 0.28), 0.55)
    belly = m.mat((0.86, 0.84, 0.58), 0.7)
    gold = m.mat((1.0, 0.82, 0.20), 0.25, 0.85, emissive=(0.2, 0.14, 0.0))
    eye = m.mat((1.0, 0.92, 0.30), 0.2, 0.0, emissive=(0.8, 0.6, 0.1))
    m.sphere(0, 0.62, 0, 0.95, 0.68, 1.05, 8, 12, skin)
    m.sphere(0, 0.42, 0.45, 0.68, 0.42, 0.55, 6, 8, belly)
    m.sphere(-0.42, 1.12, 0.45, 0.22, 0.22, 0.22, 6, 8, eye)
    m.sphere(0.42, 1.12, 0.45, 0.22, 0.22, 0.22, 6, 8, eye)
    m.cylinder(0, 1.38, 0.12, 0.34, 0.42, 0.28, 6, gold)
    built.append(("toad.glb", m.write_glb(OUT / "toad.glb")))

    # 16. Boss Dragon (Grigri)
    m = MeshBuilder()
    scale_m = m.mat((0.28, 0.18, 0.42), 0.48, 0.18)
    wing_m = m.mat((0.46, 0.22, 0.56), 0.62)
    horn = m.mat((0.92, 0.84, 0.62), 0.45)
    eye = m.mat((1.0, 0.72, 0.20), 0.15, 0.0, emissive=(1.0, 0.55, 0.1))
    m.sphere(0, 0.9, 0, 0.72, 0.62, 1.15, 8, 10, scale_m)
    m.cylinder(0, 1.45, 0.85, 0.34, 0.24, 0.85, 7, scale_m, rx=0.45)
    m.box(0, 1.82, 1.25, 0.58, 0.46, 0.72, scale_m)
    m.cylinder(-0.22, 2.15, 1.08, 0.08, 0.01, 0.45, 6, horn, rx=-0.35, rz=0.2)
    m.cylinder(0.22, 2.15, 1.08, 0.08, 0.01, 0.45, 6, horn, rx=-0.35, rz=-0.2)
    m.sphere(-0.20, 1.92, 1.54, 0.08, 0.08, 0.08, 5, 6, eye)
    m.sphere(0.20, 1.92, 1.54, 0.08, 0.08, 0.08, 5, 6, eye)
    m.box(-1.35, 1.35, -0.05, 1.85, 0.08, 0.95, wing_m, rz=0.35)
    m.box(1.35, 1.35, -0.05, 1.85, 0.08, 0.95, wing_m, rz=-0.35)
    m.cylinder(0, 0.72, -1.55, 0.26, 0.05, 1.65, 7, scale_m, rx=1.4)
    built.append(("dragon.glb", m.write_glb(OUT / "dragon.glb")))

    total = sum(sz for _, sz in built)
    for name, sz in built:
        print(f"  {name:18s} {sz:>6} bytes")
    print(f"TOTAL: {len(built)} GLB models = {total / 1024:.1f} KB")


if __name__ == "__main__":
    build_all()
