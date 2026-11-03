// ═══════════════════════════════════════════════════════════════════
// check:single-drone-flow: a single drone has one case per site that saw it
// ───────────────────────────────────────────────────────────────────
// Lucas, 2026-11-03: "Just make the drone swarm flow match into the sole
// event flow". A single Shahed crossing Amager Koblingsstation only noted
// the second site on the airport's case and sent an automatic message to
// twelve national agencies; Energinet never got a case of its own.
//
// Then: a threat is detected while a sensor has it in range and not
// otherwise, so the airport's case must not follow the drone across
// Amager, and an impact at Amalienborg, where no sensor stands, is not
// an impact the network observed.
//
// The rules live in src/solo_site_cases.js and are run here directly.
// The wiring in main.js is held by its source.
// ═══════════════════════════════════════════════════════════════════
import { readFileSync } from 'node:fs';
import { caseSeeing, currentCase, endOfTrackClose, leftCoverageNote, siteLossStep } from '../src/solo_site_cases.js';

let failures = 0;
const check = (label, ok, why) => {
  if (ok) { console.log(`  ok   ${label}`); return; }
  failures++; console.log(`  FAIL ${label}`); if (why) console.log(`       ${why}`);
};
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');

console.log('\n[a case ends where its own site lost the drone]');
const step = (o) => siteLossStep({ ownSees: false, pursued: false, now: 0, lossSinceMs: null, graceMs: 30000, ...o });
check('its own site still sees it: nothing to do', step({ ownSees: true }) === 'none');
check('its own site lost it: the countdown starts', step({}) === 'start');
check('inside the grace it waits, even with another site seeing the drone', step({ now: 29999, lossSinceMs: 0 }) === 'wait');
check('the grace runs out: it closes', step({ now: 30000, lossSinceMs: 0 }) === 'close');
check('back in its own range: the countdown clears and the case goes on', step({ ownSees: true, now: 20000, lossSinceMs: 0 }) === 'clear');
check('a unit chasing it holds it open', step({ pursued: true, now: 90000, lossSinceMs: 0 }) === 'clear' && step({ pursued: true }) === 'none');

console.log('\n[the projection lives on the case tracking it]');
const air = { id: 'A', siteId: 'cph', status: 'active' };
const amk = { id: 'B', siteId: 'amk', status: 'active' };
check('the open case whose site saw it last', currentCase([air, amk], { cph: 100, amk: 200 }) === amk);
check('a closed case never carries it', currentCase([{ ...air }, { ...amk, status: 'closed' }], { cph: 100, amk: 200 })?.id === 'A');
check('nothing open, nothing carries it', currentCase([{ ...air, status: 'closed' }], { cph: 100 }) === null);

console.log('\n[the end of a track is recorded only where a sensor saw it]');
check('a point inside a site with an open case: that case', caseSeeing([air, amk], ['amk']) === amk);
check('a point no sensor covers (Amalienborg): no case at all', caseSeeing([air, amk], []) === null);
check('a site whose case has closed does not take it', caseSeeing([air, { ...amk, status: 'closed' }], ['amk']) === null);
const end = (o) => endOfTrackClose({ endedHere: true, outcome: 'neutralized', siteName: 'Amager Koblingsstation', ...o });
check('shot down inside the site: neutralised, as a swarm site case reads',
  end({}).autoOutcome === 'neutralized' && end({}).note === 'The tracked airframe at Amager Koblingsstation is down. Event closed.');
check('an impact inside the site: target impact', end({ outcome: 'target impact' }).autoOutcome === 'target impact');
check('the drone had left the site: left coverage, whatever ended the track',
  end({ endedHere: false }).autoOutcome === 'left coverage'
  && end({ endedHere: false }).note === leftCoverageNote('Amager Koblingsstation'));
check('no em or en dash in any note', ![end({}), end({ outcome: 'target impact' }), end({ outcome: 'lost contact' }), end({ endedHere: false })]
  .some((r) => /[—–]/.test(r.note)));

console.log('\n[who]');
check('a single multi-site drone, not a swarm, not a missile',
  /function _singleDroneSiteFlow\(event, state\) \{\s*return !!event\?\.multiSiteTrack\s*&& !\(state\?\.swarmBillboards && state\.swarmBillboards\.length > 0\)\s*&& event\.platform !== 'missile';/.test(main));
check("a case records it was opened by a single drone's site flow, never a swarm's",
  /soloSiteCaseOf: _singleDroneSiteFlow\(primary, droneState\.get\(primary\.id\)\) \? primary\.id : null,/.test(main));

console.log('\n[main.js: each case holds only its own site]');
check("the coverage check no longer writes a single drone's last known position from any site",
  /if \(!_singleDroneSiteFlow\(event, state\)\) \{\s*mutateEvent\(event\.id, \{\s*lastKnownPosition:/.test(main));
check("the site flow writes it to each open case from that case's own site only",
  /if \(c\.status !== 'active' \|\| c\.detected === false \|\| !seeing\.has\(c\.siteId\)\) continue;\s*mutateEvent\(c\.id, \{\s*lastKnownPosition:/.test(main)
  && /siteId: c\.siteId, timestamp:/.test(main));
check("the first case closes on its own site's loss, held open while pursued",
  /const step = siteLossStep\(\{\s*ownSees: seeing\.has\(event\.siteId\),\s*pursued: _trackPursued\(event\),/.test(main)
  && /closeEvent\(event\.id, exitPoint, \{ autoOutcome: 'left coverage' \}\);\s*addNote\(event\.id, leftCoverageNote\(/.test(main));
check('its countdown and its close read the same grace', /graceMs: event\.temporaryLoss\?\.graceMs \|\| _LOSS_GRACE_FLOOR_MS,/.test(main)
  && (main.match(/temporaryLoss: _temporaryLossFor\(event\)/g) || []).length === 2);
check('a return to its site opens a new related case, never a reopened one',
  /delete seen\[event\.siteId\];/.test(main)
  && /\(sid !== event\.siteId \|\| event\.status !== 'active'\) && now - seen\[sid\] < SOLO_SITE_EXIT_GRACE_MS/.test(main));
check('nothing is written to the first case after it closed: duration and confidence',
  /\.\.\.\(\(event\.status === 'active' \|\| !_singleDroneSiteFlow\(event, state\)\)\s*\? \{ duration: Math\.round\(p\.tSec\) \} : \{\}\),/.test(main)
  && /if \(_fcOn && leadInCov && !state\.closedAt\s*&& \(event\.status === 'active' \|\| !_singleDroneSiteFlow\(event, state\)\)\) \{/.test(main));
check('the track ends once out of every range with none of its cases open, and never closes a case twice',
  /if \(_singleDroneSiteFlow\(event, state\)\) \{\s*if \(inAnyCoverage === false && noChase && !_soloCases\(event\)\.some\(c => c\.status === 'active'\)\) \{\s*state\.closedAt = monoNow\(\);/.test(main)
  && /\} else if \(inAnyCoverage === false && noChase && !linkedActive\) \{/.test(main));
check('the projection lives on the case currently tracking it',
  /const _projEv = _soloProj \? \(currentCase\(_soloCases\(event\), state\._soloSiteSeenMs\) \|\| event\) : event;/.test(main));

console.log('\n[main.js: the end of the track]');
check('it runs for a single drone even after its first case has closed',
  /\(event\.status === 'active' \|\| _soloEnd\) && !event\.awaitingNeutralization/.test(main));
check('an impact is recorded only on the case whose site saw it, and the cascade goes from that case',
  /const _impEv = _soloEnd \? caseSeeing\(_soloCases\(event\), _soloSitesSeeing\(state, p\)\) : event;\s*const _didImpact = !!_tplDone\?\.terminalImpact && !!_impEv;\s*if \(_didImpact && p\.lat != null && p\.lon != null\) \{\s*\/\/ Every write below lands on the case that saw it\.\s*const event = _impEv;/.test(main));
check('every case still open ends with what its own site saw, the first one included',
  /_closeSoloSiteCases\(event, \{ endedAt: p, outcome: _didImpact \? 'target impact' : 'lost contact', withFirst: true \}\);/.test(main));
check('the unobserved-case sweeper leaves a case alone while its drone flies, and closes it at once after',
  /if \(ev\.soloSiteCaseOf\) \{\s*if \(isTrackLive\(ev\.soloSiteCaseOf\)\) continue;/.test(main)
  && main.indexOf('if (ev.soloSiteCaseOf) {') < main.indexOf('if (now - lastObs < _SWEEP_GRACE_MS) continue;'));
check('closing touches only the cases this drone opened', /if \(le && le\.soloSiteCaseOf === primary\.id\) out\.push\(le\);/.test(main));

console.log('\n[kept from before]');
check('the reacquisition bookkeeping and evasion alert stay; only the automatic national message goes',
  /_fireReacquisition\(event, bestSid, \{ escalate: !_singleDroneSiteFlow\(event, state\) \}\);/.test(main)
  && /function _fireReacquisition\(event, siteId, \{ escalate = true \} = \{\}\)/.test(main)
  && /const autoDests = escalate\s*\?/.test(main));
check('the evasion alert calls a drone a track', /\$\{event\.platform === 'missile' \? 'Missile' : 'Track'\} diverged from its projected path/.test(main));
check('a crossed site closes 30 s after the drone was last seen there, on the sim clock',
  /const SOLO_SITE_EXIT_GRACE_MS = 30000;/.test(main) && /const now = monoNow\(\);\s*if \(!state\._soloSiteSeenMs\)/.test(main));
check('LAST is the last detection, not the first', /const last = \(e\.endTime \|\| e\.lastKnownPosition\?\.timestamp \|\| e\.startTime\)\.slice\(11, 19\) \+ 'Z';/.test(main));
check('a live ledger card shows the clock time it started (never stale), a closed one how long ago',
  /const timeStr = isActive \? `\$\{\(e\.startTime \|\| ''\)\.slice\(11, 19\)\}Z` : relativeTime\(e\.startTime\);/.test(main));

console.log(failures ? `\n${failures} failing` : '\nall passing');
process.exit(failures ? 1 : 0);
