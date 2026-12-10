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
#
# Usage:
#   python3 scripts/three-eye-solver.py sites/aarhus_harbour.yaml
#   python3 scripts/three-eye-solver.py ring.json      ([[lon, lat], ...])
#   python3 scripts/three-eye-solver.py sites/aarhus_airport.yaml --exclude runways.json
#     runways.json: {"lines": [{"name": "runway 10R/28L", "coords": [[lon, lat], ...], "keep_m": 150}, ...]}
#
# Prints the nodes as [lat, lon] and the share of the site at 1, 2 and
# 3+ eyes, plus the nearest excluded line to any node when an exclusion
# file is given. Needs numpy and matplotlib. Not part of the build.
# ═══════════════════════════════════════════════════════════════════
import json, math, re, sys
import numpy as np
from matplotlib.path import Path

RADIUS_M, NEED, SEPARATION_M, SAMPLE_M, CANDIDATE_M, EDGE_INSET_M = 1000.0, 3, 505.0, 17.0, 25.0, 25.0


def _dist_to_polyline(pts_xy, line_xy):
    """Metres from each point to the nearest segment of one polyline."""
    a = line_xy[:-1]
    b = line_xy[1:]
    ab = b - a
    t = ((pts_xy[:, None, :] - a[None]) * ab[None]).sum(2) / np.maximum((ab ** 2).sum(1), 1e-9)[None]
    t = np.clip(t, 0, 1)
    nearest = a[None] + t[..., None] * ab[None]
    return np.sqrt(((pts_xy[:, None, :] - nearest) ** 2).sum(2)).min(1)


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


def solve(ring, exclude=None):
    lat0 = sum(p[1] for p in ring) / len(ring)
    k = 111320.0
    c = math.cos(math.radians(lat0))
    poly_xy = np.array([[p[0] * k * c, p[1] * k] for p in ring])
    poly = Path(poly_xy)
    lines = [(ln['name'], np.array([[p[0] * k * c, p[1] * k] for p in ln['coords']]), float(ln['keep_m']))
             for ln in (exclude or {}).get('lines', [])]

    def grid(step):
        xs = np.arange(poly_xy[:, 0].min(), poly_xy[:, 0].max() + step, step)
        ys = np.arange(poly_xy[:, 1].min(), poly_xy[:, 1].max() + step, step)
        g = np.array([(x, y) for x in xs for y in ys])
        return g[poly.contains_points(g)]

    samples, cands = grid(SAMPLE_M), grid(CANDIDATE_M)
    # Distance from each candidate to the nearest boundary edge.
    a = poly_xy; b = np.roll(poly_xy, -1, axis=0); ab = b - a
    t = ((cands[:, None, :] - a[None]) * ab[None]).sum(2) / np.maximum((ab ** 2).sum(1), 1e-9)[None]
    t = np.clip(t, 0, 1)
    nearest = a[None] + t[..., None] * ab[None]
    edge_d = np.sqrt(((cands[:, None, :] - nearest) ** 2).sum(2)).min(1)
    cands = cands[edge_d >= EDGE_INSET_M]
    # Clear of every excluded polyline by its own distance (runways, taxiways).
    for _name, line_xy, keep_m in lines:
        cands = cands[_dist_to_polyline(cands, line_xy) >= keep_m]
    d2 = lambda a, b: ((b - a) ** 2).sum(1)
    cov = np.zeros(len(samples), int)
    chosen = []
    while True:
        need = np.clip(NEED - cov, 0, None)
        if need.sum() == 0:
            break
        allowed = np.ones(len(cands), bool)
        for i in chosen:
            allowed &= d2(cands[i], cands) >= SEPARATION_M ** 2
        best, gain = None, 0
        for i in np.where(allowed)[0]:
            g = (need[d2(cands[i], samples) <= RADIUS_M ** 2] > 0).sum()
            if g > gain:
                best, gain = i, g
        if best is None:
            break
        chosen.append(best)
        cov += d2(cands[best], samples) <= RADIUS_M ** 2
    nodes = [[round(cands[i][1] / k, 5), round(cands[i][0] / (k * c), 5)] for i in chosen]
    share = {n: round(100 * (cov >= n).mean(), 1) for n in (1, 2, 3)}
    clearance = {}
    if chosen and lines:
        chosen_xy = cands[chosen]
        for name, line_xy, _keep_m in lines:
            clearance[name] = round(float(_dist_to_polyline(chosen_xy, line_xy).min()))
    return nodes, share, int(cov.min()), clearance


if __name__ == '__main__':
    args = sys.argv[1:]
    exclude = None
    if '--exclude' in args:
        i = args.index('--exclude')
        exclude = json.load(open(args[i + 1]))
        del args[i:i + 2]
    nodes, share, worst, clearance = solve(load_ring(args[0]), exclude)
    print(f'{len(nodes)} nodes | 3+ eyes {share[3]}% | 2+ {share[2]}% | 1+ {share[1]}% | worst point {worst} eyes')
    print(json.dumps(nodes))
    if clearance:
        nearest = sorted(clearance.items(), key=lambda kv: kv[1])
        print('nearest node to each excluded line (m): ' + ', '.join(f'{n} {d}' for n, d in nearest))
