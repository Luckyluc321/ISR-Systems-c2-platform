#!/usr/bin/env python3
# ═══════════════════════════════════════════════════════════════════
# Three-eye sensor placement for a site boundary
# ───────────────────────────────────────────────────────────────────
# The policy every shipped site is measured against (odense.yaml,
# cph.yaml, esbjerg.yaml): every point inside the boundary is within
# 1000 m of at least three nodes. Until 2026-10-22 it was computed ad
# hoc each time and only described in the YAML comments; this is that
# description as code, first used for aarhus_harbour.yaml.
#
#   Greedy set cover over a 17 m sample grid inside the boundary.
#   Candidates on a 25 m grid, INSIDE THE BOUNDARY only: a bounding-box
#   grid once put four of six Odense nodes on land the airport does not
#   control.
#   500 m MINIMUM SEPARATION. Without it the solver stacks nodes 60 m
#   apart, which satisfies three eyes on paper and gives no baseline
#   for fusing a bearing. Enforced at 505 m so the platform's own
#   spherical distance (main.js haversineM) also reads 500 or more.
#   25 m INSIDE THE FENCE. A traced boundary can leave a sliver a few
#   metres wide where two edges run side by side; a node there is
#   technically inside and practically on the quay edge or in the water.
#
#   CLEAR OF THE RUNWAYS (airports, since 2026-12-10). An optional
#   exclusion file removes candidates within a stated distance of a
#   polyline: runway centrelines at 150 m, taxiway centrelines at 50 m
#   for Aarhus Airport. Before this the solver knew nothing about the
#   movement area and put Odense's N05 on the 06/24 centreline.
#   Since 2026-12-11 the same file can carry AREAS (apron polygons with
#   a margin), and the distances are the file's, not the solver's:
#   Billund and Odense use 300 m from a runway centreline and 60 m from
#   a taxiway, Lucas's call after the first pass ("a security risk for
#   them to get anywhere near the landing strip").
#
#   ROOFS FIRST (since 2026-12-11). The nodes are flat boxes whose
#   camera cannot tilt up, so a node must stand on something. An
#   optional roofs file adds one candidate per usable building (the
#   point of the footprint farthest from its edge). At every greedy
#   step the best roof wins when it covers at least a tolerance share
#   of what the best candidate of all would cover; every tolerance in
#   ROOF_TOLERANCES is tried and the full cover with the most roofs is
#   kept. Then a snap pass walks the ground nodes and moves each onto
#   a roof within SNAP_M when the whole site keeps its three eyes and
#   the 505 m separation holds. Roofs keep the runway distance
#   (security) and are exempt from the taxiway and apron rules: the
#   building already stands there.
#
#   OUTSIDE THE FENCE ONLY TO FINISH (since 2026-12-11, --outside).
#   Odense's fence runs 176 to 250 m from the 06/24 centreline over
#   most of its length, so with a 300 m runway distance almost nothing
#   inside the fence is allowed and three eyes cannot be reached from
#   inside. With --outside <m> the greedy first spends every inside
#   candidate it can; only if the site still lacks its third eye does it
#   add a band of candidates that far outside the fence (ground points
#   and roofs, same runway, taxiway and apron rules). Billund never
#   needs the band; Odense does. Nothing outside is ever chosen while
#   an inside candidate still covers anything.
#
# Usage:
#   python3 scripts/three-eye-solver.py sites/aarhus_harbour.yaml
#   python3 scripts/three-eye-solver.py ring.json      ([[lon, lat], ...])
#   python3 scripts/three-eye-solver.py sites/billund.yaml --exclude exclude.json --roofs roofs.json --outside 250
#     exclude.json: {"lines": [{"name": "runway 09/27", "coords": [[lon, lat], ...], "keep_m": 300}, ...],
#                    "areas": [{"name": "apron", "ring": [[lon, lat], ...], "keep_m": 20}, ...]}
#     roofs.json:   {"points": [{"name": "cargo hangar", "coords": [lon, lat]}, ...]}
#
# Prints the nodes as [lat, lon] and the share of the site at 1, 2 and
# 3+ eyes, plus the nearest excluded line to any node when an exclusion
# file is given, and one line per node (roof or ground, inside or
# outside, distance to the fence and to the nearest runway) when a
# roofs or outside option is given. Needs numpy and matplotlib. Not
# part of the build.
# ═══════════════════════════════════════════════════════════════════
import json
import math
import re
import sys

import numpy as np
from matplotlib.path import Path

RADIUS_M, NEED, SEPARATION_M, SAMPLE_M, CANDIDATE_M, EDGE_INSET_M = 1000.0, 3, 505.0, 17.0, 25.0, 25.0
# A roof is taken when it covers at least this share of the best candidate's gain. Every value is tried,
# and the solution that still covers the whole site with the most roofs wins (fewest nodes on a tie).
# A roof taken too eagerly can leave a far corner without its third eye, which is what 0.8 alone did at
# Billund's east end on 2026-12-11.
ROOF_TOLERANCES = (0.8, 0.9, 0.95, 1.0)
SNAP_M = 300.0  # a ground node moves onto a roof this close when nothing else changes


def _dist_to_polyline(pts_xy, line_xy):
    """Metres from each point to the nearest segment of one polyline."""
    a = line_xy[:-1]
    b = line_xy[1:]
    ab = b - a
    t = ((pts_xy[:, None, :] - a[None]) * ab[None]).sum(2) / np.maximum((ab ** 2).sum(1), 1e-9)[None]
    t = np.clip(t, 0, 1)
    nearest = a[None] + t[..., None] * ab[None]
    return np.sqrt(((pts_xy[:, None, :] - nearest) ** 2).sum(2)).min(1)


def _dist_to_ring(pts_xy, ring_xy):
    """Metres from each point to the nearest edge of a closed ring."""
    return _dist_to_polyline(pts_xy, np.vstack([ring_xy, ring_xy[:1]]))


def load_ring(path):
    text = open(path).read()
    if path.endswith('.json'):
        return json.loads(text)
    block = text.split('\nboundary:\n', 1)[1]
    ring = []
    for line in block.split('\n'):
        m = re.match(r'\s*-\s*\[\s*([-\d.]+)\s*,\s*([-\d.]+)\s*\]', line)
        if not m:
            break
        ring.append([float(m.group(1)), float(m.group(2))])
    return ring


def solve(ring, exclude=None, roofs=None, roof_tolerance=1.0, outside_m=0.0):
    lat0 = sum(p[1] for p in ring) / len(ring)
    k = 111320.0
    c = math.cos(math.radians(lat0))

    def to_xy(pts):
        return np.array([[p[0] * k * c, p[1] * k] for p in pts])

    def d2(a, b):
        return ((b - a) ** 2).sum(1)

    poly_xy = to_xy(ring)
    poly = Path(poly_xy)
    lines = [(ln['name'], to_xy(ln['coords']), float(ln['keep_m'])) for ln in (exclude or {}).get('lines', [])]
    areas = [(ar['name'], to_xy(ar['ring']), float(ar.get('keep_m', 0))) for ar in (exclude or {}).get('areas', [])]
    runways = [(name, line_xy, keep_m) for name, line_xy, keep_m in lines if name.startswith('runway')]

    def grid(step, pad=0.0):
        xs = np.arange(poly_xy[:, 0].min() - pad, poly_xy[:, 0].max() + pad + step, step)
        ys = np.arange(poly_xy[:, 1].min() - pad, poly_xy[:, 1].max() + pad + step, step)
        return np.array([(x, y) for x in xs for y in ys])

    def clear_of_movement_area(pts):
        """Ground points: off every runway and taxiway by its distance, off every apron and its margin."""
        ok = np.ones(len(pts), bool)
        for _name, line_xy, keep_m in lines:
            ok &= _dist_to_polyline(pts, line_xy) >= keep_m
        for _name, ring_xy, keep_m in areas:
            ok &= ~Path(ring_xy).contains_points(pts) & (_dist_to_ring(pts, ring_xy) >= keep_m)
        return ok

    def clear_of_runways(pts):
        ok = np.ones(len(pts), bool)
        for _name, line_xy, keep_m in runways:
            ok &= _dist_to_polyline(pts, line_xy) >= keep_m
        return ok

    g = grid(SAMPLE_M)
    samples = g[poly.contains_points(g)]
    g = grid(CANDIDATE_M, pad=outside_m)
    inside_g = poly.contains_points(g)
    fence_d = _dist_to_ring(g, poly_xy)
    # Inside: 25 m from the fence and clear of the movement area. Outside: within the band, same rules.
    keep_in = inside_g & (fence_d >= EDGE_INSET_M)
    keep_out = ~inside_g & (fence_d <= outside_m) if outside_m > 0 else np.zeros(len(g), bool)
    keep = (keep_in | keep_out) & clear_of_movement_area(g)
    cands, is_inside = g[keep], inside_g[keep]
    is_roof = np.zeros(len(cands), bool)
    roof_names = [''] * len(cands)
    if roofs:
        pts = (roofs or {}).get('points', [])
        rxy = to_xy([p['coords'] for p in pts])
        r_in = poly.contains_points(rxy)
        r_keep = clear_of_runways(rxy) & (r_in | ((_dist_to_ring(rxy, poly_xy) <= outside_m) if outside_m > 0 else False))
        cands = np.vstack([cands, rxy[r_keep]])
        is_inside = np.concatenate([is_inside, r_in[r_keep]])
        is_roof = np.concatenate([is_roof, np.ones(int(r_keep.sum()), bool)])
        roof_names += [p['name'] for p, ok in zip(pts, r_keep) if ok]
    r2 = RADIUS_M ** 2
    cov = np.zeros(len(samples), int)
    chosen = []
    phases = [is_inside] + ([np.ones(len(cands), bool)] if outside_m > 0 else [])
    for active in phases:
        while True:
            need = np.clip(NEED - cov, 0, None)
            if need.sum() == 0:
                break
            allowed = active.copy()
            for i in chosen:
                allowed &= d2(cands[i], cands) >= SEPARATION_M ** 2
            best, gain, best_roof, roof_gain = None, 0, None, 0
            for i in np.where(allowed)[0]:
                gi = (need[d2(cands[i], samples) <= r2] > 0).sum()
                if gi > gain:
                    best, gain = i, gi
                if is_roof[i] and gi > roof_gain:
                    best_roof, roof_gain = i, gi
            if best is None:
                break
            if best_roof is not None and roof_gain >= roof_tolerance * gain:
                best = best_roof
            chosen.append(best)
            cov += d2(cands[best], samples) <= r2
    # Snap pass: a ground node moves onto a nearby roof when every sample keeps its eyes and the
    # separation holds. Repeats until nothing moves. Only on a full cover, so it never trades cover away.
    if roofs and (cov >= NEED).all():
        roof_idx = np.where(is_roof)[0]
        moved = True
        while moved:
            moved = False
            for slot, i in enumerate(chosen):
                if is_roof[i]:
                    continue
                dists = np.sqrt(d2(cands[i], cands[roof_idx]))
                for j in roof_idx[np.argsort(dists)]:
                    if math.dist(cands[i], cands[j]) > SNAP_M:
                        break
                    if j in chosen:
                        continue
                    if any(d2(cands[j], cands[o][None])[0] < SEPARATION_M ** 2 for o in chosen if o != i):
                        continue
                    new_cov = cov - (d2(cands[i], samples) <= r2) + (d2(cands[j], samples) <= r2)
                    if (new_cov >= NEED).all():
                        chosen[slot] = j
                        cov = new_cov
                        moved = True
                        break
    nodes = [[round(cands[i][1] / k, 5), round(cands[i][0] / (k * c), 5)] for i in chosen]
    share = {n: round(100 * (cov >= n).mean(), 1) for n in (1, 2, 3)}
    clearance = {}
    if chosen and lines:
        chosen_xy = cands[chosen]
        for name, line_xy, _keep_m in lines:
            clearance[name] = round(float(_dist_to_polyline(chosen_xy, line_xy).min()))
    detail = []
    for i in chosen:
        p = cands[i][None]
        detail.append({
            'roof': roof_names[i] if is_roof[i] else None,
            'inside': bool(is_inside[i]),
            'fence_m': round(float(_dist_to_ring(p, poly_xy)[0])),
            'runway_m': round(float(min(_dist_to_polyline(p, line_xy)[0] for _n, line_xy, _k in runways))) if runways else None,
        })
    return nodes, share, int(cov.min()), clearance, detail


if __name__ == '__main__':
    args = sys.argv[1:]
    exclude, roofs, outside_m = None, None, 0.0
    if '--exclude' in args:
        i = args.index('--exclude')
        exclude = json.load(open(args[i + 1]))
        del args[i:i + 2]
    if '--roofs' in args:
        i = args.index('--roofs')
        roofs = json.load(open(args[i + 1]))
        del args[i:i + 2]
    if '--outside' in args:
        i = args.index('--outside')
        outside_m = float(args[i + 1])
        del args[i:i + 2]
    ring = load_ring(args[0])
    if roofs:
        runs = [(t, solve(ring, exclude, roofs, t, outside_m)) for t in ROOF_TOLERANCES]
        full = [(t, r) for t, r in runs if r[2] >= NEED]

        def rank(tr):
            # Full covers only. Fewest nodes outside the fence first, then fewest nodes, then most roofs:
            # a roof is a preference, a node outside the fence or an extra node is hardware and an agreement.
            d = tr[1][4]
            return (sum(1 for x in d if not x['inside']), len(tr[1][0]), -sum(1 for x in d if x['roof']))

        pick = min(full, key=rank) if full else runs[-1]
        tolerance, (nodes, share, worst, clearance, detail) = pick
        print('roof tolerance ' + ', '.join(f'{t}: {len(r[0])} nodes {r[1][3]}% at 3+ eyes, {sum(1 for d in r[4] if d["roof"])} roofs, '
                                            f'{sum(1 for d in r[4] if not d["inside"])} outside' for t, r in runs)
              + f' | using {tolerance}' + ('' if full else ' (NO full cover, see worst point)'))
    else:
        nodes, share, worst, clearance, detail = solve(ring, exclude, roofs, 1.0, outside_m)
    print(f'{len(nodes)} nodes | 3+ eyes {share[3]}% | 2+ {share[2]}% | 1+ {share[1]}% | worst point {worst} eyes')
    print(json.dumps(nodes))
    if clearance:
        nearest = sorted(clearance.items(), key=lambda kv: kv[1])
        print('nearest node to each excluded line (m): ' + ', '.join(f'{n} {d}' for n, d in nearest[:6]))
    if roofs or outside_m > 0:
        print(f'{sum(1 for d in detail if d["roof"])} of {len(nodes)} nodes on a roof, {sum(1 for d in detail if not d["inside"])} outside the fence')
        for n, d in zip(nodes, detail):
            where = f'roof: {d["roof"]}' if d['roof'] else 'ground'
            side = 'inside' if d['inside'] else 'OUTSIDE'
            print(f'  {n[0]:.5f}, {n[1]:.5f}  {where}  {side}, fence {d["fence_m"]} m, runway {d["runway_m"]} m')
