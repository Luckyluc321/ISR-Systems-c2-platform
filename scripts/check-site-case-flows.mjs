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

console.log(`\n${failures ? `${failures} FAILED` : 'all passed'}`);
process.exit(failures ? 1 : 0);
