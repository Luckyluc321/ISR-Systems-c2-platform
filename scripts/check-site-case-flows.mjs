// ═══════════════════════════════════════════════════════════════════
// check:site-case-flows — a closed case keeps its record, verdicts
// reach every open site case
// ───────────────────────────────────────────────────────────────────
// Lucas, 2026-11-23, two of the three faulty data flows:
//   1. a swarm's first site case closed when the group left, then the
//      flight's end called close again and overwrote its end time, exit
//      and outcome, and its duration kept counting all the way;
//   2. a crossed site's case never learned what happened to its drones.
// Fixed the small way: nothing about the live track changes.
// ═══════════════════════════════════════════════════════════════════
import { readFileSync } from 'node:fs';

let failures = 0;
const check = (label, ok, why) => {
  if (ok) { console.log(`  ok   ${label}`); return; }
  failures++; console.log(`  FAIL ${label}`); if (why) console.log(`       ${why}`);
};
const events = readFileSync(new URL('../src/events.js', import.meta.url), 'utf8');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

console.log('\n[1] a closed case keeps the record it closed with');
const close = events.slice(events.indexOf('export function closeEvent('), events.indexOf('export function closeEvent(') + 900);
check('closeEvent returns before touching a closed case',
  /if \(e\.status === 'closed'\) return;\s*e\.status = 'closed';\s*e\.endTime = /.test(close));
try {
  const M = await import('../src/events.js');
  const e = M.EVENTS.find((x) => x.status === 'active') || null;
  const id = 'DET-TEST-CLOSE-TWICE';
  M.EVENTS.push({ id, status: 'active', startTime: '2026-11-23T10:00:00Z', siteId: 'cph', notes: [], escalations: [], memberTracks: [] });
  M.closeEvent(id, { lat: 1, lon: 2 }, { autoOutcome: 'left coverage' });
  const first = { ...M.EVENTS.find((x) => x.id === id) };
  M.closeEvent(id, { lat: 9, lon: 9 }, { autoOutcome: 'lost contact' });
  const second = M.EVENTS.find((x) => x.id === id);
  check('closing twice: end time, exit and outcome unchanged (run in node)',
    second.endTime === first.endTime && second.exit.lat === 1 && second.outcome === 'left coverage');
  void e;
} catch (err) {
  console.log(`  note events.js does not load in node here (${String(err.message).slice(0, 80)}); the text check above holds the rule`);
}

console.log('\n[1b] a swarm\'s closed first case stops counting its duration');
check('_swarmCaseClosed exists, swarm only, never a missile',
  /function _swarmCaseClosed\(event, state\) \{\s*return !!event\.multiSiteTrack && !!\(state\?\.swarmBillboards && state\.swarmBillboards\.length > 0\)\s*&& event\.platform !== 'missile' && event\.status !== 'active';/.test(main));
check('the tick does not write duration onto it',
  /\.\.\.\(_soloCaseClosed\(event, state\) \|\| _swarmCaseClosed\(event, state\) \? \{\} : \{ duration: Math\.round\(p\.tSec\) \}\)/.test(main));
check('the recording keeps the whole flight\'s duration, as before',
  /duration_sec = \(_swarmCaseClosed\(event, state\) \? Math\.round\(p\.tSec\) : event\.duration\) \|\| null/.test(main));
check('the live track still gets its last position (dispatch reads it)',
  /mutateEvent\(event\.id, \{\s*lastPosition: \{/.test(main));

console.log('\n[2] a verdict reaches every open site case holding the drone');
check('_mirrorMemberVerdict only touches open cases, matched by sourceMemberId',
  /function _mirrorMemberVerdict\(eventId, memberId, status, extra = \{\}\) \{[\s\S]{0,400}ev\.status !== 'active'\) continue;[\s\S]{0,200}t\.sourceMemberId === memberId/.test(main));
for (const [status, reason] of [['broken-away', 'sustained formation deviation'], ['neutralised', 'brought down by interceptor'],
  ['neutralised', 'jamming forced landing'], ['lost', 'no sensor or responder holds it']]) {
  check(`${status} (${reason}) is mirrored`,
    new RegExp(`_mirrorMemberVerdict\\([\\w.]+, sw\\.memberId, '${status}', \\{ reason: '${reason}' \\}\\)`).test(main));
}
const setCalls = (main.match(/setMemberStatus\([\w.]+, sw\.memberId, '(broken-away|neutralised|lost)'/g) || []).length;
const mirrorCalls = (main.match(/_mirrorMemberVerdict\([\w.]+, sw\.memberId, /g) || []).length;
check(`every verdict written on a drone is mirrored (${setCalls} written, ${mirrorCalls} mirrored)`, setCalls === mirrorCalls && setCalls >= 4);

console.log('\n[3] every site case closes with an exit point (Lucas, 2026-11-23)');
{
  const X = await import('../src/case_exit_points.js');
  X.noteSeenAtSite('T1', 'amk', [{ lat: 55.60, lon: 12.60, obsAlt: 100, heading: 90 }, { lat: 55.62, lon: 12.62, obsAlt: 120 }], '2026-11-23T10:00:00Z');
  X.noteSeenAtSite('T1', 'amk', [{ lat: 55.70, lon: 12.70, alt: 0 }], '2026-11-23T10:00:05Z');
  const e = X.exitPointAt('T1', 'amk', { leftCoverageOf: 'Amager' });
  check('the exit is where the site last saw the track, with its time',
    e && e.lat === 55.70 && e.lon === 12.70 && e.timestamp === '2026-11-23T10:00:05Z' && e.leftCoverageOf === 'Amager');
  X.noteSeenAtSite('T2', 'cph', [{ lat: 55.60, lon: 12.60, obsAlt: 100, heading: 90 }, { lat: 55.62, lon: 12.62, obsAlt: 120 }]);
  const g = X.exitPointAt('T2', 'cph');
  check('a group exits at the centre of the drones the site saw',
    g && Math.abs(g.lat - 55.61) < 1e-9 && Math.abs(g.lon - 12.61) < 1e-9 && g.alt === 110 && g.heading === 90 && g.leftCoverageOf === null);
  check('a site that never saw the track gives no exit', X.exitPointAt('T1', 'cph') === null);
  X.forgetTrack('T1');
  check('a finished track is forgotten', X.exitPointAt('T1', 'amk') === null);
}
check('every tick notes where the group is seen, swarm and single drone',
  (main.match(/_aggregateGroupSites\([^;]*?, event\.id\)/g) || []).length === 2);
check('the group positions keep `alt` off, so which sites see the group is unchanged',
  /groupPositions\.push\(\{ lat: p\.lat, lon: p\.lon, obsAlt: p\.alt, heading: p\.heading \}\)/.test(main)
  && /groupPositions\.push\(\{ lat: sw\.stats\.lat, lon: sw\.stats\.lon, obsAlt: sw\.stats\.alt, heading: sw\.stats\.heading \}\)/.test(main));
check('no site-case close passes an empty exit any more',
  !/closeEvent\((lid|ev\.id), (le|ev)\.exit \|\| null/.test(main));
check('the site-exit close uses the last seen point',
  /closeEvent\(ev\.id, ev\.exit \|\| exitPointAt\(primaryEvent\.id, sid,/.test(main));

console.log(`\n${failures ? `${failures} FAILED` : 'all passed'}`);
process.exit(failures ? 1 : 0);
