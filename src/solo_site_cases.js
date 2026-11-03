// ═══════════════════════════════════════════════════════════════════
// A single drone's cases: one per site, each holding what that site saw
// ───────────────────────────────────────────────────────────────────
// Lucas, 2026-11-03: "Just make the drone swarm flow match into the sole
// event flow". A threat is detected while a sensor has it in range and
// not otherwise, so a case is one site's view of it.
//
// The first case used to follow the drone across every site until it
// had left all coverage. The airport's case took Amager's detections,
// and a Geran-3 striking Amalienborg, where no sensor stands, was
// recorded as an observed impact with an emergency cascade sent from
// the airport's case.
//
// Now, for every case a single drone opens, the first one included:
//  - it ends when its own site's sensors have lost the drone for the
//    loss grace, unless a unit is still chasing it;
//  - a return after that opens a new related case, never a reopened one;
//  - the track's projected path lives on the case currently tracking it;
//  - the end of the track (an impact, a kill, the route's last point) is
//    recorded only on a case whose own site saw it, and on none when no
//    sensor did.
//
// Pure: no platform globals, so check:single-drone-flow runs these
// without a browser. main.js does the wiring.
// ═══════════════════════════════════════════════════════════════════

/**
 * One tick of a case's own-site loss: the rule the all-coverage close
 * applies to a whole track, applied per site. A loss starts a countdown,
 * renewed contact or an active pursuit cancels it, and an expired one
 * closes the case.
 *
 * Returns 'none' | 'clear' | 'start' | 'wait' | 'close'.
 */
export function siteLossStep({ ownSees, pursued, now, lossSinceMs, graceMs }) {
  if (ownSees || pursued) return lossSinceMs == null ? 'none' : 'clear';
  if (lossSinceMs == null) return 'start';
  return now - lossSinceMs >= graceMs ? 'close' : 'wait';
}

/**
 * The open case whose own site saw the drone most recently, or null.
 * cases: [{ id, siteId, status }]. seenMs: { [siteId]: last seen, ms }.
 */
export function currentCase(cases, seenMs) {
  let best = null;
  let bestMs = -Infinity;
  for (const c of cases || []) {
    if (!c || c.status !== 'active') continue;
    const ms = seenMs?.[c.siteId];
    if (ms == null || ms <= bestMs) continue;
    best = c;
    bestMs = ms;
  }
  return best;
}

/**
 * The open case whose own site's sensors cover a point, or null.
 * sitesSeeing: the ids of the sites whose sensors cover it.
 */
export function caseSeeing(cases, sitesSeeing) {
  const seeing = new Set(sitesSeeing || []);
  return (cases || []).find((c) => c && c.status === 'active' && seeing.has(c.siteId)) || null;
}

/** The note a case closes with when the drone has left its site. */
export function leftCoverageNote(siteName) {
  return `The track left ${siteName} sensor coverage. Event closed.`;
}

/**
 * How a case closes when the drone's track ends, from what its own site
 * saw: the end inside its coverage, closed with the end's outcome, or
 * nothing since the drone left.
 */
export function endOfTrackClose({ endedHere, outcome, siteName }) {
  if (!endedHere || !outcome) return { autoOutcome: 'left coverage', note: leftCoverageNote(siteName) };
  if (outcome === 'neutralized') return { autoOutcome: outcome, note: `The tracked airframe at ${siteName} is down. Event closed.` };
  if (outcome === 'target impact') return { autoOutcome: outcome, note: `Impact observed inside ${siteName} sensor coverage. Event closed.` };
  return { autoOutcome: outcome, note: `Contact lost inside ${siteName} sensor coverage. Event closed.` };
}
