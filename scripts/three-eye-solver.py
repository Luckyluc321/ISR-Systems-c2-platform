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
#   and roofs, same runway, taxiway and apron rules). Nothing outside is
#   ever chosen while an inside candidate still covers anything. Odense
#   used the band on 2026-12-11 and Lucas sent both nodes back inside
#   the same day: a node outside the fence is not the airport's to place.
#
#   AT THE FENCE (since 2026-12-11, --depth). Lucas, on the first
#   layouts: the edges are the point, push the nodes out to the
#   perimeter. With --depth <m> a ground candidate inside the fence must
#   lie within that many metres of it (and still 25 m in). Roofs stay
#   allowed anywhere inside: a building is a place to stand wherever it
#   is. The band is thin, so a cover costs a few more nodes than a free
#   layout; the per-node lines print each node's fence distance so the
#   result can be read against the rule. Where the fence runs closer to
#   a runway than the runway distance (Odense, 176 to 250 m), the band
#   there is simply empty and the cover comes from the rest of the fence.
#
#   ON THE FENCE LINE (since 2026-12-11, --fence-step). The 25 m grid
#   can miss a legal band only a few metres wide: over Odense's west
#   wedge the fence runs 176 to 181 m from the 06/24 centreline, so with
#   the 150 m runway distance and the 25 m inset the band there is 1 to
#   6 m wide and a grid point lands in it by luck. With --fence-step <m>
#   the solver also offers ground candidates exactly 25 m inside every
#   fence edge, one every that many metres, under the same movement-area
#   rules. Nothing else changes, so a site solved without it (Billund,
#   Aarhus) keeps its layout.
#
#   SEEDS (since 2026-12-11, --seed). Nodes placed first and never
#   moved: the control tower as the core, a runway end Lucas wants a
#   second node at. A seed snaps to the nearest legal candidate within
#   SEED_SNAP_M that keeps the 505 m separation from the seeds before it.
#
# Usage:
#   python3 scripts/three-eye-solver.py sites/aarhus_harbour.yaml
#   python3 scripts/three-eye-solver.py ring.json      ([[lon, lat], ...])
#   python3 scripts/three-eye-solver.py sites/billund.yaml --exclude exclude.json --roofs roofs.json --depth 75
#   python3 scripts/three-eye-solver.py sites/odense.yaml --exclude exclude.json --roofs roofs.json --depth 75 --fence-step 10 --seed seeds.json
#   python3 scripts/three-eye-solver.py sites/odense.yaml --exclude exclude.json --verify nodes.json
#     seeds.json, nodes.json: [[lat, lon], ...]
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
from itertools import combinations

import numpy as np
from matplotlib.path import Path

RADIUS_M, NEED, SEPARATION_M, SAMPLE_M, CANDIDATE_M, EDGE_INSET_M = 1000.0, 3, 505.0, 17.0, 25.0, 25.0
# A roof is taken when it covers at least this share of the best candidate's gain. Every value is tried,
# and the solution that still covers the whole site with the most roofs wins (fewest nodes on a tie).
# A roof taken too eagerly can leave a far corner without its third eye, which is what 0.8 alone did at
# Billund's east end on 2026-12-11.
ROOF_TOLERANCES = (0.8, 0.9, 0.95, 1.0)
SNAP_M = 300.0  # a ground node moves onto a roof this close when nothing else changes
REPAIR_ROUNDS = 8  # repairs tried on a cover the greedy left short
REPAIR_TOP = 40    # reaching candidates, best gain first, searched exhaustively for a separated set
SEED_SNAP_M = 150.0  # a seed moves onto the nearest legal candidate this close
RESTARTS = 20  # randomised greedy runs tried when no deterministic run reaches a full cover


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


def solve(ring, exclude=None, roofs=None, roof_tolerance=1.0, outside_m=0.0, depth_m=0.0, strategy='greedy', fixed=None,
          seeds=None, rng=None, fence_step=0.0):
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
    cands, is_inside, cand_fence = g[keep], inside_g[keep], fence_d[keep]
    if fence_step > 0:
        # Fence-line candidates: a ground point exactly EDGE_INSET_M inside every fence edge, one every
        # fence_step metres, each side of the edge offered and the one inside the fence kept. Same
        # movement-area rules as the grid.
        closed = np.vstack([poly_xy, poly_xy[:1]])
        offs = []
        for a, b in zip(closed[:-1], closed[1:]):
            length = math.dist(a, b)
            if length < 1e-6:
                continue
            u = (b - a) / length
            normal = np.array([-u[1], u[0]]) * EDGE_INSET_M
            for s in np.arange(0.0, length, fence_step):
                offs.append(a + u * s + normal)
                offs.append(a + u * s - normal)
        offs = np.array(offs)
        off_fence = _dist_to_ring(offs, poly_xy)
        off_keep = poly.contains_points(offs) & (off_fence >= EDGE_INSET_M - 0.5) & clear_of_movement_area(offs)
        cands = np.vstack([cands, offs[off_keep]])
        is_inside = np.concatenate([is_inside, np.ones(int(off_keep.sum()), bool)])
        cand_fence = np.concatenate([cand_fence, off_fence[off_keep]])
    is_roof = np.zeros(len(cands), bool)
    roof_names = [''] * len(cands)
    if roofs:
        pts = (roofs or {}).get('points', [])
        rxy = to_xy([p['coords'] for p in pts])
        r_in = poly.contains_points(rxy)
        r_keep = clear_of_runways(rxy) & (r_in | ((_dist_to_ring(rxy, poly_xy) <= outside_m) if outside_m > 0 else False))
        cands = np.vstack([cands, rxy[r_keep]])
        is_inside = np.concatenate([is_inside, r_in[r_keep]])
        cand_fence = np.concatenate([cand_fence, _dist_to_ring(rxy[r_keep], poly_xy)])
        is_roof = np.concatenate([is_roof, np.ones(int(r_keep.sum()), bool)])
        roof_names += [p['name'] for p, ok in zip(pts, r_keep) if ok]
    # The fence band: ground candidates no deeper than --depth, and every roof inside (a building is a
    # place to stand wherever it is). Nothing when no depth is asked for.
    in_band = is_inside & ((cand_fence <= depth_m) | is_roof) if depth_m > 0 else np.zeros(len(cands), bool)
    r2 = RADIUS_M ** 2
    cov = np.zeros(len(samples), int)
    chosen = []

    def adopt(latlon, snap_m=0.0):
        """Make the given points candidates: an offered roof or grid point within 3 m is reused, and with
        snap_m the nearest legal candidate that close is taken instead ("a node about here"). Anything
        else is appended as a ground point with its own fence distance and band flag. Returns indices."""
        nonlocal cands, is_inside, cand_fence, is_roof, roof_names, in_band
        idx = []
        for lat, lon in latlon:
            p = to_xy([[lon, lat]])[0]
            dd = d2(p, cands)
            ok = dd <= max(3.0, snap_m) ** 2
            if snap_m > 0:
                # A snapped seed keeps the separation from the seeds and nodes already placed.
                for j in idx + list(chosen):
                    ok &= d2(cands[j], cands) >= SEPARATION_M ** 2
            hits = np.where(ok)[0]
            if len(hits):
                idx.append(int(hits[np.argmin(dd[hits])]))
                continue
            f = _dist_to_ring(p[None], poly_xy)[0]
            inside = bool(poly.contains_points(p[None])[0])
            cands = np.vstack([cands, p[None]])
            is_inside = np.concatenate([is_inside, [inside]])
            cand_fence = np.concatenate([cand_fence, [f]])
            is_roof = np.concatenate([is_roof, [False]])
            roof_names.append('')
            in_band = np.concatenate([in_band, [inside and depth_m > 0 and f <= depth_m]])
            idx.append(len(cands) - 1)
        return idx

    # Seeds: nodes placed before anything else and never moved or removed (a tower the airport itself
    # offered, a runway end Lucas wants eyes on). A seed snaps to the nearest legal candidate within
    # SEED_SNAP_M, so "about here on the fence" lands on a spot that keeps every rule; one with no legal
    # spot that close is kept as given and shows its distances in the report like every other node.
    seed_idx = adopt(seeds, SEED_SNAP_M) if seeds else []
    for i in seed_idx:
        chosen.append(i)
        cov += d2(cands[i], samples) <= r2

    def pick(active, need, chosen, focus=None):
        """One step: the candidate to add, or None when nothing allowed still covers anything.
        'greedy' takes the candidate that covers the most samples still short of an eye. 'scarce' first
        finds the needy sample with the least slack (allowed candidates reaching it, minus the eyes it
        still lacks) and takes the best candidate among those that reach it: the plain greedy spends the
        easy middle first and can leave a tip or a thin band with every reaching candidate inside 505 m
        of a node already placed (Billund stalled at 99.0 percent that way on 2026-12-11). A focus sample
        narrows the pool to candidates reaching it, for the repair below. The roof rule applies to
        whichever pool is left."""
        allowed = active.copy()
        for i in chosen:
            allowed &= d2(cands[i], cands) >= SEPARATION_M ** 2
        idx = np.where(allowed)[0]
        needy = np.where(need > 0)[0]
        if len(idx) == 0 or len(needy) == 0:
            return None
        sub = samples[needy]
        gains = np.zeros(len(cands), int)
        counts = np.zeros(len(needy), int)
        for i in idx:
            m = d2(cands[i], sub) <= r2
            gains[i] = int(m.sum())
            counts += m
        if gains.max() == 0:
            return None
        if rng is not None:
            # Randomised restart: the ranking is jittered so a different, equally legal layout is tried
            # when every deterministic order walks into the same blocked corner.
            gains = np.where(gains > 0, np.maximum(1, (gains * rng.uniform(0.7, 1.0, len(gains))).astype(int)), 0)
        pool = idx
        if focus is not None:
            pool = idx[d2(samples[focus], cands[idx]) <= r2]
        elif strategy == 'scarce':
            slack = np.where(counts > 0, counts - need[needy], np.iinfo(int).max)
            s = int(np.argmin(slack))
            pool = idx[d2(sub[s], cands[idx]) <= r2]
        if len(pool) == 0 or gains[pool].max() == 0:
            return None
        best = pool[np.argmax(gains[pool])]
        roof_pool = pool[is_roof[pool]]
        if len(roof_pool):
            best_roof = roof_pool[np.argmax(gains[roof_pool])]
            if gains[best_roof] > 0 and gains[best_roof] >= roof_tolerance * gains[best]:
                best = best_roof
        return int(best)

    # Phases: the fence band first when a depth is given, then anywhere inside, then the outside band.
    # A later phase only ever adds nodes the earlier one could not.
    phases = ([in_band] if depth_m > 0 else []) + [is_inside] + ([np.ones(len(cands), bool)] if outside_m > 0 else [])

    def run_phases(chosen, cov, focus=None):
        """Greedy through the phases from a given state. A focus sample is served by the first pick that
        can reach it in any phase; a phase that cannot reach it still places its other nodes."""
        for active in phases:
            while True:
                need = np.clip(NEED - cov, 0, None)
                if need.sum() == 0:
                    return chosen, cov
                best = pick(active, need, chosen, focus) if focus is not None else None
                if best is not None:
                    focus = None
                else:
                    best = pick(active, need, chosen)
                if best is None:
                    break
                chosen.append(best)
                cov = cov + (d2(cands[best], samples) <= r2)
        return chosen, cov

    if fixed is not None:
        # Verify mode: the given nodes are the layout, nothing is placed.
        chosen = adopt(fixed)
        cov = np.zeros(len(samples), int)
        for i in chosen:
            cov += d2(cands[i], samples) <= r2
    else:
        chosen, cov = run_phases(chosen, cov)

    def shortfall(cv):
        return int((cv < NEED).sum())

    # Repair: a greedy can leave a corner where every candidate that reaches it stands inside 505 m of
    # a node already placed (Odense's north-east end, 2026-12-11: 232 candidates reach the gap, all
    # blocked). A corner is a packing problem, so it is solved as one: take out one, two or all of
    # the nodes near the gap, put back the mutually separated set of reaching candidates that covers
    # the most of what is short (exhaustive over the best REPAIR_TOP by gain), let the greedy refill,
    # and keep the trial that leaves the fewest samples short. A few rounds at most; a cover that
    # cannot be repaired is reported as a gap, never papered over.
    reach_cache = {}
    given_up = []  # gaps no trial could improve; the rounds move on to the next gap instead of stopping
    for _round in range(REPAIR_ROUNDS if fixed is None else 0):
        short = np.where(cov < NEED)[0]
        for g in given_up:
            short = short[d2(samples[g], samples[short]) > r2]
        if len(short) == 0:
            break
        worst = int(short[np.argmin(cov[short])])
        if worst not in reach_cache:
            reach_cache[worst] = d2(samples[worst], cands) <= r2
        reach = reach_cache[worst]
        near = sorted((i for i in chosen if i not in seed_idx and math.dist(cands[i], samples[worst]) < RADIUS_M + SEPARATION_M),
                      key=lambda i: math.dist(cands[i], samples[worst]))
        outs = [[i] for i in near] + [[a, b] for ai, a in enumerate(near) for b in near[ai + 1:]]
        if len(near) > 2:
            outs.append(list(near))
        # And a restart: only the seeds stay, the gap is packed first, the greedy refills everything else.
        movable = [i for i in chosen if i not in seed_idx]
        if movable and movable != near:
            outs.append(movable)
        best_trial = None
        for rem in outs:
            keep = [i for i in chosen if i not in rem]
            cv = cov.copy()
            for i in rem:
                cv -= d2(cands[i], samples) <= r2
            want = int(NEED - cv[worst])
            allowed = reach.copy()
            for i in keep:
                allowed &= d2(cands[i], cands) >= SEPARATION_M ** 2
            short_now = np.where(cv < NEED)[0]
            combo = None
            for active in phases:
                pool = np.where(allowed & active)[0]
                if len(pool) < want:
                    continue
                gains = np.array([int((d2(cands[i], samples[short_now]) <= r2).sum()) for i in pool])
                top = pool[np.argsort(-gains)[:REPAIR_TOP]]
                top_gain = dict(zip(top.tolist(), gains[np.argsort(-gains)[:REPAIR_TOP]].tolist()))
                best_score = -1
                for group in combinations(top.tolist(), want):
                    if all(math.dist(cands[a], cands[b]) >= SEPARATION_M for a, b in combinations(group, 2)):
                        score = sum(top_gain[i] for i in group)
                        if score > best_score:
                            best_score, combo = score, list(group)
                if combo is not None:
                    break
            if combo is None:
                continue
            for i in combo:
                cv = cv + (d2(cands[i], samples) <= r2)
            for refill in ('greedy', 'scarce'):
                strategy_saved, strategy = strategy, refill
                trial, trial_cov = run_phases(keep + combo, cv)
                strategy = strategy_saved
                key = (shortfall(trial_cov), len(trial))
                if best_trial is None or key < best_trial[0]:
                    best_trial = (key, trial, trial_cov)
        if best_trial is None or best_trial[0][0] >= shortfall(cov):
            given_up.append(worst)
            continue
        _key, chosen, cov = best_trial
    # Snap pass: a ground node moves onto a nearby roof when every sample keeps its eyes and the
    # separation holds. Repeats until nothing moves. Only on a full cover, so it never trades cover away.
    if roofs and fixed is None and (cov >= NEED).all():
        roof_idx = np.where(is_roof)[0]
        moved = True
        while moved:
            moved = False
            for slot, i in enumerate(chosen):
                if is_roof[i] or i in seed_idx:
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
    share['closest_pair_m'] = round(min((math.dist(cands[a], cands[b]) for a, b in combinations(chosen, 2)), default=0.0))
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
            'seed': i in seed_idx,
            'inside': bool(is_inside[i]),
            'band': bool(in_band[i]) if depth_m > 0 else True,
            'fence_m': round(float(_dist_to_ring(p, poly_xy)[0])),
            'runway_m': round(float(min(_dist_to_polyline(p, line_xy)[0] for _n, line_xy, _k in runways))) if runways else None,
        })
    # Where a cover fell short: how many samples, where they sit, and how many candidates of any phase
    # reach the worst of them when separation is ignored. Zero means a desert (no legal spot within
    # 1000 m), anything else means the separation blocked it.
    gap = None
    short = np.where(cov < NEED)[0]
    if len(short):
        worst_i = short[np.argmin(cov[short])]
        ctr = samples[short].mean(0)
        reach = np.where(d2(samples[worst_i], cands) <= r2)[0]
        # How many mutually separated nodes the reaching candidates could hold at most (up to three),
        # every placed node ignored: below three the rules themselves leave this point short.
        rx = cands[reach]
        apart = ((rx[:, None, :] - rx[None]) ** 2).sum(2) >= SEPARATION_M ** 2
        packable = min(len(reach), 1)
        if len(reach) >= 2 and apart.any():
            packable = 2
            ii, jj = np.where(np.triu(apart, 1))
            for a, b in zip(ii, jj):
                if (apart[a] & apart[b]).any():
                    packable = 3
                    break
        gap = {
            'samples': int(len(short)),
            'centre': [round(ctr[1] / k, 5), round(ctr[0] / (k * c), 5)],
            'worst': [round(samples[worst_i][1] / k, 5), round(samples[worst_i][0] / (k * c), 5)],
            'worst_eyes': int(cov[worst_i]),
            'reaching': int(len(reach)),
            'packable': int(packable),
        }
    return nodes, share, int(cov.min()), clearance, detail, gap


if __name__ == '__main__':
    args = sys.argv[1:]
    exclude, roofs, outside_m, depth_m, fixed, seeds, fence_step = None, None, 0.0, 0.0, None, None, 0.0
    if '--fence-step' in args:
        # Also offer ground candidates 25 m inside the fence, one every this many metres.
        i = args.index('--fence-step')
        fence_step = float(args[i + 1])
        del args[i:i + 2]
    if '--verify' in args:
        # Check a written layout ([[lat, lon], ...]) against the same rules instead of solving.
        i = args.index('--verify')
        fixed = json.load(open(args[i + 1]))
        del args[i:i + 2]
    if '--seed' in args:
        # Nodes placed first and kept ([[lat, lon], ...]): the core on the tower, a runway end.
        i = args.index('--seed')
        seeds = json.load(open(args[i + 1]))
        del args[i:i + 2]
    if '--depth' in args:
        i = args.index('--depth')
        depth_m = float(args[i + 1])
        del args[i:i + 2]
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
    if fixed is not None:
        nodes, share, worst, clearance, detail, gap = solve(ring, exclude, roofs, 1.0, outside_m, depth_m, 'greedy', fixed,
                                                           fence_step=fence_step)
        print(f'VERIFY {len(nodes)} written nodes')
    elif roofs or depth_m > 0 or outside_m > 0:
        # Every roof tolerance (one when there are no roofs) by both strategies; the best full cover wins.
        tolerances = ROOF_TOLERANCES if roofs else (1.0,)
        runs = [((t, s), solve(ring, exclude, roofs, t, outside_m, depth_m, s, None, seeds, fence_step=fence_step))
                for t in tolerances for s in ('greedy', 'scarce')]
        full = [(ts, r) for ts, r in runs if r[2] >= NEED]
        if not full:
            # Deterministic orders all stalled: jittered restarts, reproducible by their seed number.
            for n in range(RESTARTS):
                for s in ('greedy', 'scarce'):
                    r = solve(ring, exclude, roofs, tolerances[0], outside_m, depth_m, s, None, seeds, np.random.default_rng(n),
                              fence_step)
                    if r[2] >= NEED:
                        full.append(((f'{tolerances[0]} restart {n}', s), r))
                if full:
                    break

        def rank(run):
            # Full covers only. Fewest nodes outside the fence, then fewest ground nodes deeper than the
            # band, then fewest nodes, then most roofs: a roof is a preference, a node outside the fence
            # or deep inside it or an extra node is hardware, an agreement, or the rule bent.
            d = run[1][4]
            return (sum(1 for x in d if not x['inside']), sum(1 for x in d if not x['band']), len(run[1][0]),
                    -sum(1 for x in d if x['roof']))

        choice = min(full, key=rank) if full else runs[-1]
        (tolerance, strategy), (nodes, share, worst, clearance, detail, gap) = choice
        print('runs (roof tolerance/strategy): ' + ', '.join(
            f'{t}/{s}: {len(r[0])} nodes {r[1][3]}%, {sum(1 for d in r[4] if d["roof"])} roofs, '
            f'{sum(1 for d in r[4] if not d["band"])} deep, {sum(1 for d in r[4] if not d["inside"])} outside' for (t, s), r in runs)
              + f' | using {tolerance}/{strategy}' + ('' if full else ' (NO full cover, see the gap)'))
    else:
        nodes, share, worst, clearance, detail, gap = solve(ring, exclude, roofs, 1.0, outside_m, depth_m, 'greedy', None, seeds,
                                                           fence_step=fence_step)
    print(f'{len(nodes)} nodes | 3+ eyes {share[3]}% | 2+ {share[2]}% | 1+ {share[1]}% | worst point {worst} eyes'
          f' | closest pair {share["closest_pair_m"]} m')
    print(json.dumps(nodes))
    if gap:
        print(f'GAP: {gap["samples"]} samples short, centred {gap["centre"][0]}, {gap["centre"][1]}; worst {gap["worst"][0]}, {gap["worst"][1]} '
              f'has {gap["worst_eyes"]} eyes and {gap["reaching"]} candidates within 1000 m ignoring separation, '
              f'which can hold {gap["packable"]} separated nodes at most'
              + (' (the rules leave this point short, not the search)' if gap['packable'] < NEED else ''))
    if clearance:
        nearest = sorted(clearance.items(), key=lambda kv: kv[1])
        print('nearest node to each excluded line (m): ' + ', '.join(f'{n} {d}' for n, d in nearest[:6]))
    if roofs or outside_m > 0 or depth_m > 0:
        deep = sum(1 for d in detail if not d['band'])
        print(f'{sum(1 for d in detail if d["roof"])} of {len(nodes)} nodes on a roof, {sum(1 for d in detail if not d["inside"])} outside the fence'
              + (f', {deep} ground nodes deeper than {depth_m:.0f} m' if depth_m > 0 else ''))
        for n, d in zip(nodes, detail):
            where = f'roof: {d["roof"]}' if d['roof'] else 'ground'
            side = 'inside' if d['inside'] else 'OUTSIDE'
            depth = '' if d['band'] else '  DEEP'
            seed = '  SEED' if d['seed'] else ''
            print(f'  {n[0]:.5f}, {n[1]:.5f}  {where}  {side}, fence {d["fence_m"]} m, runway {d["runway_m"]} m{depth}{seed}')
