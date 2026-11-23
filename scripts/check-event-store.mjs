#!/usr/bin/env node
// ═══════════════════════════════════════════════════════════════════
// check:event-store — a case survives a reload, and each reader gets
// the version it is cleared for
// ───────────────────────────────────────────────────────────────────
// Lucas, 2026-11-23: "we have the infra for properly storing the
// events, but also information related to the event ... including the
// right information based on the reader." Rules held here:
//   1. the record round-trips: Maps, Sets, nested versions kept; engine
//      state, functions and Cesium handles left out and reported;
//   2. the reader projection is the platform's own chapter policy
//      (visibility.js) applied to every role-held item, with the real
//      roles, destinations and ownership tables;
//   3. the store seam saves closed cases whoever is signed in, restores
//      them through addEvent, and never reuses a stored id;
//   4. the wiring in main.js and the id reservation in events.js exist,
//      the gate runs in CI, and nothing evicts a record on its own.
// ═══════════════════════════════════════════════════════════════════
import { readFileSync } from 'node:fs';

let failures = 0;
const check = (label, ok, why) => {
  if (ok) { console.log(`  ok   ${label}`); return; }
  failures++; console.log(`  FAIL ${label}`); if (why) console.log(`       ${why}`);
};
const read = (p) => readFileSync(new URL(`../${p}`, import.meta.url), 'utf8');

const R = await import('../src/event_record.js');
const V = await import('../src/visibility.js');
const Roles = await import('../src/roles.js');
const A = await import('../src/archetypes.js');
const O = await import('../src/agency_ownership.js');
const E = await import('../src/events.js');
const S = await import('../src/event_store.js');

A.assignArchetypes(Roles.RECEIVERS);
O.refreshAgencyOwnership();

const today = (() => { const n = new Date(); return `${n.getUTCFullYear()}${String(n.getUTCMonth() + 1).padStart(2, '0')}${String(n.getUTCDate()).padStart(2, '0')}`; })();
const pet = Roles.RECEIVERS.find((r) => r.id === 'pet');
const politi = Roles.RECEIVERS.find((r) => r.id === 'politi-kbh');
const brs = Roles.RECEIVERS.find((r) => r.id === 'brs');
const tenant = E.tenantForSite('cph');

class Handle { constructor() { this.x = 1; } }
const fixture = () => ({
  id: `DET-${today}-9042`, siteId: 'cph', tenantId: tenant, status: 'closed', classification: 'hostile', threat: 'high',
  droneType: 'DJI Mavic 3', platform: 'quadcopter', confidence: 0.91, source: 'sim',
  startTime: '2026-11-23T10:00:00Z', endTime: '2026-11-23T10:04:00Z', duration: 240, outcome: 'left coverage',
  entry: { lat: 55.61, lon: 12.65, timestamp: '2026-11-23T10:00:00Z' }, exit: { lat: 55.64, lon: 12.62, timestamp: '2026-11-23T10:04:00Z', leftCoverageOf: 'CPH Airport' },
  memberTracks: [{ memberId: 'm0', status: 'tracked', inCoverage: new Set(['N01']) }],
  notes: [{ timestamp: '2026-11-23T10:01:00Z', author: 'M. Sørensen', text: 'Operator note', type: 'note' }],
  escalations: [
    { _schemaVersion: 1, id: `ESC-${today}-0001`, destinationId: 'cph-t2-politi', initiatedBy: 'M. Sørensen', initiatedByRoleId: 'op-cph-airports', initiatedAt: '2026-11-23T10:01:10Z',
      payload: 'full', message: 'Police: five drones over the apron', status: 'acknowledged', statusHistory: [{ timestamp: '2026-11-23T10:01:10Z', status: 'sent' }],
      response: { text: 'Patrol dispatched', respondedBy: 'K. Hansen', receivedAt: '2026-11-23T10:02:00Z' }, assessmentPackage: null },
    { _schemaVersion: 1, id: `ESC-${today}-0002`, destinationId: 'cph-t2-pet', initiatedBy: 'M. Sørensen', initiatedByRoleId: 'op-cph-airports', initiatedAt: '2026-11-23T10:01:20Z',
      payload: 'full', message: 'PET: emitters look like a coordinated set', status: 'acknowledged', statusHistory: [{ timestamp: '2026-11-23T10:01:20Z', status: 'sent' }],
      response: { text: 'Pattern matches a known cell', respondedBy: 'K. Larsen', receivedAt: '2026-11-23T10:02:30Z' },
      assessmentPackage: { _schemaVersion: 1, operatorAssessment: 'Attribution wanted', requesterRoleId: 'op-cph-airports', priority: 'urgent' } },
  ],
  counterDispatches: [
    { dispatchId: 'D1', assetName: 'PET surveillance van', kind: 'ground', state: 'on-scene', ownerRoleId: 'pet', curLat: 55.62, curLon: 12.64 },
    { dispatchId: 'D2', assetName: 'Politi patrol', kind: 'ground', state: 'on-scene', ownerRoleId: 'politi-kbh', curLat: 55.63, curLon: 12.63 },
  ],
  dispatchOutcomes: { D1: { outcomeLabel: 'Observed', notes: 'PET internal note' }, D2: { outcomeLabel: 'Secured', notes: 'Patrol note' } },
  interactions: [{ id: 'I1', timestamp: '2026-11-23T10:03:00Z', flow: 'cascade', from_role_id: 'pet', to_role_id: 'politi-kbh', payload: { text: 'PET to Politi' } }],
  participants: new Map([['politi-kbh', { mode: 'actor' }], ['pet', { mode: 'actor' }]]),
  narrativeCache: { body: 'Five drones crossed the apron.', recommendation: 'Hold traffic.' },
  narrativeLenses: { [A.ARCHETYPES.KINETIC]: { body: 'kinetic lens' }, [A.ARCHETYPES.INTEL]: { body: 'intel lens' } },
  postIncidentReport: {
    id: `PIR-DET-${today}-9042`, summary: 'Five drones crossed the apron.',
    escalations: [{ id: `ESC-${today}-0002`, destinationId: 'cph-t2-pet', status: 'acknowledged', responded: true }],
    acknowledgments: [
      { destinationId: 'cph-t2-pet', destinationName: 'PET', respondedBy: 'K. Larsen', receivedAt: '2026-11-23T10:02:30Z', text: 'Pattern matches a known cell' },
      { destinationId: 'cph-t2-politi', destinationName: 'Politi', respondedBy: 'K. Hansen', receivedAt: '2026-11-23T10:02:00Z', text: 'Patrol dispatched' },
    ],
  },
  catalog: E._makeEmptyCatalog(),
  _droneCovState: new Map([['cph', true]]),
  _preprocessed: { signals: [] },
  render: () => 1,
  cesiumHandle: new Handle(),
});

console.log('\n[1] the record round-trips');
{
  const dropped = [];
  const rec = R.toRecord(fixture(), { onDrop: (p, k) => dropped.push(`${p}:${k}`) });
  check('engine state (_ fields) is not in the record', !('_droneCovState' in rec) && !('_preprocessed' in rec));
  check('nested versions stay (escalation _schemaVersion)', rec.escalations[0]._schemaVersion === 1 && rec.catalog._schemaVersion === 1);
  check('functions and Cesium handles are left out and reported', !('render' in rec) && !('cesiumHandle' in rec)
    && dropped.includes('render:function') && dropped.some((d) => d.startsWith('cesiumHandle:')));
  check('a Map and a Set are encoded', Array.isArray(rec.participants.$map) && Array.isArray(rec.memberTracks[0].inCoverage.$set));
  check('the record is plain JSON', JSON.stringify(rec).length > 0 && JSON.parse(JSON.stringify(rec)).id === rec.id);
  check('the record is stamped', rec.recordMeta.schemaVersion === R.EVENT_RECORD_SCHEMA_VERSION && typeof rec.recordMeta.savedAt === 'string');
  const back = R.fromRecord(JSON.parse(JSON.stringify(rec)));
  check('decoding restores the Map and the Set, and drops the stamp',
    back.participants instanceof Map && back.participants.get('pet').mode === 'actor' && back.memberTracks[0].inCoverage instanceof Set && !('recordMeta' in back));
  check('nothing else changed on the way round', back.escalations[1].assessmentPackage.operatorAssessment === 'Attribution wanted' && back.exit.leftCoverageOf === 'CPH Airport');
}

console.log('\n[2] each reader gets the version it is cleared for (real roles, destinations and ownership)');
const deps = S.PROJECTION_DEPS;
const rec = R.toRecord(fixture());
const admin = { kind: 'admin', roleId: 'admin-isr', isAdminBypass: true };
const opCph = { kind: 'operator', roleId: 'op-cph-airports', tenantId: tenant, siteIds: ['cph'] };
const opOther = { kind: 'operator', roleId: 'op-other', tenantId: 'another-tenant', siteIds: ['x'] };
const asReceiver = (r) => ({ kind: 'receiver', roleId: r.id, destinationIds: r.destinationIds || [] });
check('fixture holds: PET is a compartmented archetype, Copenhagen police is not',
  pet?.archetype === A.ARCHETYPES.INTEL && politi?.archetype && politi.archetype !== A.ARCHETYPES.INTEL && politi.archetype !== A.ARCHETYPES.FORENSIC,
  `pet=${pet?.archetype} politi=${politi?.archetype}`);
check('fixture holds: the destinations resolve to their owners', O.ownerRoleIdForDestination('cph-t2-pet') === 'pet' && O.ownerRoleIdForDestination('cph-t2-politi') === 'politi-kbh',
  `${O.ownerRoleIdForDestination('cph-t2-pet')} ${O.ownerRoleIdForDestination('cph-t2-politi')}`);
check('the projection refuses to run without the platform rules', (() => { try { R.projectForReader(rec, admin, {}); return false; } catch (_) { return true; } })());
{
  const a = R.projectForReader(rec, admin, deps);
  const { recordMeta: _m, ...aBody } = a; const { recordMeta: _n, ...rBody } = rec;
  check('admin: the whole record', JSON.stringify(aBody) === JSON.stringify(rBody) && a.recordMeta.redactions.length === 0);
}
{
  const o = R.projectForReader(rec, opCph, deps);
  check('operator of another tenant: nothing', R.projectForReader(rec, opOther, deps) === null);
  check('own operator: its notes, its escalations and the police reply in full',
    o.notes.length === 1 && o.escalations[0].message && o.escalations[0].response?.text === 'Patrol dispatched');
  const petEsc = o.escalations.find((r) => r.destinationId === 'cph-t2-pet');
  check('own operator: the escalation it SENT to PET stays in full (it holds it)', petEsc.message && petEsc.assessmentPackage?.operatorAssessment === 'Attribution wanted');
  const d1 = o.counterDispatches.find((d) => d.dispatchId === 'D1');
  check('own operator: the PET asset is presence only, no position (same as the report chapter today)',
    d1.redacted === 'tenant-boundary' && d1.assetName && d1.state && d1.curLat === undefined && o.dispatchOutcomes.D1.notes === undefined && o.dispatchOutcomes.D1.outcomeLabel === 'Observed');
  check('own operator: the PET to police interaction is presence only', o.interactions[0].redacted === 'tenant-boundary' && o.interactions[0].payload === undefined && o.interactions[0].from_role_id === 'pet');
  check('own operator: the police asset and reply text stay in full', o.counterDispatches.find((d) => d.dispatchId === 'D2').curLat === 55.63
    && o.postIncidentReport.acknowledgments.find((x) => x.destinationId === 'cph-t2-politi').text === 'Patrol dispatched');
  check("own operator: PET's reply text in the report is withheld", o.postIncidentReport.acknowledgments.find((x) => x.destinationId === 'cph-t2-pet').text === undefined);
  check('own operator: the redactions are listed on the record', o.recordMeta.redactions.includes('counterDispatches') && o.recordMeta.redactions.includes('interactions'));
}
{
  const p = R.projectForReader(rec, asReceiver(politi), deps);
  check('police: on the case, own escalation in full with message and reply', p && p.escalations.find((r) => r.destinationId === 'cph-t2-politi').message === 'Police: five drones over the apron');
  const petEsc = p.escalations.find((r) => r.destinationId === 'cph-t2-pet');
  check("police: PET's escalation is presence only (who, when, status, responded), no message, no assessment, no reply",
    petEsc && petEsc.redacted === 'tenant-boundary' && petEsc.status === 'acknowledged' && petEsc.responded === true
    && petEsc.message === undefined && petEsc.assessmentPackage === undefined && petEsc.response === undefined && petEsc.initiatedAt);
  check('police: the operator notes do not travel, the count does', p.notes.length === 0 && p.notesWithheld === 1 && p.recordMeta.redactions.includes('notes'));
  check('police: shared facts of the case travel (track, exit, narrative, sensors, participants)',
    p.exit.lat === 55.64 && p.narrativeCache.body && p.memberTracks.length === 1 && p.participants.$map.length === 2);
  check('police: only the lens written for its archetype', Object.keys(p.narrativeLenses).every((k) => k === politi.archetype || (politi.secondaryArchetypes || []).includes(k))
    && !(A.ARCHETYPES.INTEL in p.narrativeLenses));
  check('police: its own asset in full, the PET asset presence only', p.counterDispatches.find((d) => d.dispatchId === 'D2').curLat === 55.63 && p.counterDispatches.find((d) => d.dispatchId === 'D1').curLat === undefined);
  check('police: it is a party to the PET interaction, so it reads it in full', p.interactions[0].payload?.text === 'PET to Politi');
}
{
  const q = R.projectForReader(rec, asReceiver(pet), deps);
  check('PET: its own escalation in full, including the assessment written for it', q.escalations.find((r) => r.destinationId === 'cph-t2-pet').assessmentPackage?.operatorAssessment === 'Attribution wanted');
  check("PET: the police escalation in full (police is not compartmented, the platform's default is open)", q.escalations.find((r) => r.destinationId === 'cph-t2-politi').message === 'Police: five drones over the apron');
  check('PET: only the intel lens', Object.keys(q.narrativeLenses).join() === A.ARCHETYPES.INTEL);
}
check('a receiver not on the case: nothing', R.projectForReader(rec, asReceiver(brs), deps) === null);
check('the projection never writes to the stored record', JSON.stringify(rec) === JSON.stringify(R.toRecord(fixture(), { now: rec.recordMeta.savedAt })));

console.log('\n[3] the store seam');
{
  const mem = new S.MemoryEventStore();
  S._setEventStoreForTests(mem);
  const ev = fixture();
  const saved = await S.saveEvent(ev);
  check('saveEvent stores the full record whoever is signed in', saved && (await mem.get(ev.id)).notes.length === 1);
  const forPolice = await S.listEvents(asReceiver(politi));
  check('listEvents(actor) projects for the reader', forPolice.length === 1 && forPolice[0].notes.length === 0 && forPolice[0].escalations.find((r) => r.destinationId === 'cph-t2-pet').redacted === 'tenant-boundary');
  check('getEvent(id, actor) projects too, and a reader off the case gets null', (await S.getEvent(ev.id, asReceiver(pet))).notes.length === 0 && (await S.getEvent(ev.id, asReceiver(brs))) === null);
  check('only a closed case is persisted', S.PERSIST_WHEN({ status: 'closed' }) && !S.PERSIST_WHEN({ status: 'active' }) && !S.PERSIST_WHEN(null));
  const before = E.EVENTS.length;
  const n = await S.restoreStoredEvents(admin);
  const restored = E.EVENTS.find((e) => e.id === ev.id);
  check('restoreStoredEvents merges through addEvent (tenant, participants Map, notes kept for admin)',
    n === 1 && E.EVENTS.length === before + 1 && restored && restored.tenantId === tenant && restored.participants instanceof Map && restored.notes.length === 1);
  check('a second restore adds nothing', (await S.restoreStoredEvents(admin)) === 0);
  const next = E.nextEventId();
  check(`a new case never reuses a stored id of today (next is ${next})`, next === `DET-${today}-9043`);
  check('the store can be wiped only explicitly', (await S.clearEventStore()) === true && (await mem.all()).length === 0);
  check('the Azure store is a placeholder that refuses to run without a sign-in token',
    await (async () => { try { await new S.AzureEventStore({ apiUrl: 'https://example.invalid', getToken: S.getSessionToken }).all(); return false; } catch (err) { return /no sign-in token/.test(err.message); } })());
  check('createEventStore: browser by default, azure needs its URL', S.createEventStore({ env: () => '' }).kind === 'browser'
    && S.createEventStore({ env: (k) => (k === 'VITE_EVENT_STORE' ? 'azure' : 'https://api.example') }).kind === 'azure');
}

console.log('\n[4] wiring');
const main = read('src/main.js');
const events = read('src/events.js');
const store = read('src/event_store.js');
check('main.js imports the seam', /import \{ attachEventStore, restoreStoredEvents, clearEventStore \} from '\.\/event_store\.js';/.test(main));
check('stored cases are restored before the first render, after the precedent index, and a failure never stops boot',
  /const restored = await restoreStoredEvents\(\);[\s\S]{0,400}attachEventStore\(\);/.test(main)
  && main.indexOf('await restoreStoredEvents()') > main.indexOf('await hydratePrecedentIndex()')
  && main.indexOf('await restoreStoredEvents()') < main.indexOf('// Initial render'));
check('the explicit data clear wipes the stored history too', /scope === 'all' \|\| scope === 'events'/.test(main) && /await clearEventStore\(\)/.test(main));
check('the store reads cases through the engine door itself; main.js gained no engine read', /getEventForEngine/.test(store)
  && !/restoreStoredEvents\([^)]*getEventForEngine/.test(main));
check('events.js reserves restored ids and the closed-case guard is intact',
  /export function reserveEventIdSuffix\(id\)/.test(events) && /if \(e\.status === 'closed'\) return;\s*e\.status = 'closed';/.test(events));
check('nothing evicts a record on its own (no delete of single records, clear only from the explicit wipe)',
  !/\.delete\(/.test(store.replace(/_pending\.delete|_m\.delete|_saved\.delete/g, '')) && (store.match(/async clear\(\)/g) || []).length === 3);
check('the gate runs in CI', /check:event-store/.test(read('.github/workflows/build.yml')) && /check:event-store/.test(read('package.json')));
check('docs/event-history-store.md describes what is built', /event_record\.js/.test(read('docs/event-history-store.md')) && /event_store\.js/.test(read('docs/event-history-store.md')));

console.log(`\n${failures ? `${failures} FAILED` : 'all passed'}`);
process.exit(failures ? 1 : 0);
