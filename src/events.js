// Event data model — unified schema for live + historical events.
// One event = one full drone detection lifecycle (entry → track → exit or lost).
// Same shape for currently-active and closed events; `status` distinguishes them.
//
// CANONICAL SHAPE: every event carries `event.subject`, a DetectionSubject
// (see detection_subject.js) that is the fused NN output and the single
// source of truth for every downstream agent (Correlation, Narrative,
// Recommendation, Debrief). Flat fields (event.platform, event.classification,
// event.confidence, event.threat) remain as UI-facing backward-compat
// surfaces populated in parallel — swap consumers to event.subject at your
// own pace. New agents MUST read event.subject.
import { syncEventSubject, applyNnTickToSubject } from './detection_subject.js';
import { SITES } from './sites_registry.js';
import { defaultEscalationMessage } from './escalation_messages.js';
// destinations.js imports nothing from here, so this is a leaf
// dependency and not a cycle. Checked rather than assumed.
import { getDestination as _getDestinationForMessage } from './destinations.js';
import { registerEvent as _resyncPrecedent } from './precedent_index.js';

// Schema version stamps. Every escalation record + assessment package
// gets its version stamped at write time so future consumers can gate
// rehydration / adapter transforms / migrations on shape drift. Bump
// these when any field is added, removed, or renamed. Prior records
// carry their original version; consumers must handle any historical
// version they intend to read.
export const ESCALATION_SCHEMA_VERSION = 1;
export const ASSESSMENT_PACKAGE_SCHEMA_VERSION = 1;

// Shared data catalog schema version. Bumped when catalog sub-array
// shape changes (new type added, entry shape changes). Consumers gate
// migrations on this.
export const CATALOG_SCHEMA_VERSION = 1;

// Empty catalog factory. Exported so consumers can build a fresh one
// for rehydration paths. All 13 sub-arrays initialised so downstream
// code can push without checking existence.
export function _makeEmptyCatalog() {
  return {
    _schemaVersion:   CATALOG_SCHEMA_VERSION,
    subject:          null,   // CAT-SUBJECT: single object, one per event
    recording:        null,   // CAT-RECORDING: single object, one per event
    respHistory:      [],     // CAT-RESP-HISTORY: dispatch entries mirrored from event.counterDispatches
    attribution:      [],     // CAT-ATTR: attribution notes (contributor-tagged)
    patterns:         [],     // CAT-PATTERN: pattern additions from intel
    xlinks:           [],     // CAT-XLINK: cross-event links (symmetric)
    roe:              [],     // CAT-ROE: rules-of-engagement notes
    evidence:         [],     // CAT-EVIDENCE: physical evidence chain of custody
    coordDecisions:   [],     // CAT-COORD-DECISIONS: coordination command decisions
    casualties:       [],     // CAT-CASUALTIES: medical casualty records
    advisories:       [],     // CAT-ADVISORY: regulatory advisories issued
    publicAlerts:     [],     // CAT-PUBLIC-ALERT: public-safety broadcasts
    liaison:          [],     // CAT-LIAISON: international information-sharing records
  };
}

export const EVENTS = [
  // ── Recently closed hostile (was live, exited 10 min ago) ──
  {
    id: 'DET-20260729-0341',
    siteId: 'cph',
    classification: 'friendly',
    threat: null,
    droneType: 'DJI Matrice 350 RTK, CPH-OPS-02',
    platform: 'quadcopter',
    confidence: 0.87,
    confidenceTrend: 'Stable',
    status: 'closed',
    startTime: '2026-07-29T14:22:07Z',
    endTime: '2026-07-29T14:38:44Z',
    duration: 997,
    entry: { lat: 55.6010, lon: 12.6698, timestamp: '2026-07-29T14:22:07Z', heading: 285, sensorIds: ['N15', 'N18'] },
    exit:  { lat: 55.5995, lon: 12.6735, timestamp: '2026-07-29T14:38:44Z', heading: 90 },
    lastPosition: null,
    contributingSensors: [
      { id: 'N16', confidence: 0.91 },
      { id: 'N17', confidence: 0.82 },
      { id: 'N20', confidence: 0.74 },
      { id: 'N09', confidence: 0.68 },
      { id: 'N11', confidence: 0.00, offline: true },
    ],
    evidence: { rfCarrier: '2.412 GHz', rfBandwidth: '20 MHz OFDM', rfMatch: 'OcuSync 91%', modality: 'RF + acoustic', evidenceSize: '24.7 MB', note: 'Scheduled airside pavement survey. Filed with ATC, flown inside the approved window.' },
  },

  // ── RECENT (last hour) ──
  {
    id: 'DET-20260909-0338',
    siteId: 'cph',
    classification: 'friendly',
    threat: null,
    droneType: 'Skydio X10D, CPH-INSP-04',
    platform: 'quadcopter',
    confidence: 0.92,
    confidenceTrend: 'Stable',
    status: 'closed',
    startTime: '2026-09-09T13:47:12Z',
    endTime: '2026-09-09T13:59:44Z',
    duration: 752,
    entry: { lat: 55.6285, lon: 12.6470, timestamp: '2026-09-09T13:47:12Z', heading: 180, sensorIds: ['N02', 'N01'] },
    exit:  { lat: 55.6288, lon: 12.6466, timestamp: '2026-09-09T13:59:44Z', heading: 0 },
    lastPosition: { lat: 55.6288, lon: 12.6466, alt: 45, speed: 3.1, heading: 0 },
    contributingSensors: [
      { id: 'N02', confidence: 0.94 },
      { id: 'N01', confidence: 0.89 },
      { id: 'N06', confidence: 0.87 },
    ],
    evidence: { rfCarrier: '5.180 GHz', rfBandwidth: '40 MHz OFDM', rfMatch: 'Skydio SDK 96%', modality: 'RF + visual', evidenceSize: '188.2 MB', note: 'Registered inspection flight, scheduled 13:45 to 14:00Z.' },
  },
  {
    id: 'DET-20260724-0329',
    siteId: 'aarhus_harbour',
    classification: 'resolved',
    threat: null,
    droneType: 'False positive, bird flock',
    platform: null,
    confidence: 0.52,
    confidenceTrend: 'Rejected, insufficient corroboration',
    status: 'closed',
    startTime: '2026-07-24T12:14:03Z',
    endTime: '2026-07-24T12:14:41Z',
    duration: 38,
    entry: null,
    exit: null,
    lastPosition: null,
    contributingSensors: [
      { id: 'AAR-N02', confidence: 0.52 },
    ],
    evidence: { modality: 'Acoustic only', note: 'Single sensor detection, no RF signature, classifier flagged as biological (birds)' },
  },
  {
    id: 'DET-20260819-0311',
    siteId: 'cph',
    classification: 'friendly',
    threat: null,
    droneType: 'Autel Evo Max 4T, CPH-WILD-01',
    platform: 'quadcopter',
    confidence: 0.79,
    confidenceTrend: 'Sustained 0.78-0.81',
    status: 'closed',
    startTime: '2026-08-19T09:22:41Z',
    endTime: '2026-08-19T09:47:53Z',
    duration: 1512,
    entry: { lat: 55.5988, lon: 12.6742, timestamp: '2026-08-19T09:22:41Z', heading: 315, sensorIds: ['N18', 'N15'] },
    exit:  { lat: 55.5990, lon: 12.6750, timestamp: '2026-08-19T09:47:53Z', heading: 135 },
    lastPosition: null,
    contributingSensors: [
      { id: 'N18', confidence: 0.79 },
      { id: 'N15', confidence: 0.71 },
      { id: 'N22', confidence: 0.68 },
    ],
    evidence: { rfCarrier: '2.400 GHz', rfBandwidth: '10 MHz', rfMatch: 'Autel proprietary 84%', modality: 'RF + acoustic', evidenceSize: '52.4 MB', note: 'Bird control patrol along the eastern grass. Standing authorisation, operator on the airside register.' },
  },

  // ── YESTERDAY ──
  {
    id: 'DET-20260723-0417',
    siteId: 'aarhus_harbour',
    classification: 'hostile',
    threat: 'high',
    droneType: 'DJI Mavic 3 Pro',
    platform: 'quadcopter',
    confidence: 0.91,
    confidenceTrend: 'Steady climb 0.72→0.91',
    status: 'closed',
    startTime: '2026-07-23T22:14:07Z',
    endTime: '2026-07-23T22:15:37Z',
    duration: 90,
    entry: { lat: 56.1560, lon: 10.2400, timestamp: '2026-07-23T22:14:07Z', heading: 200, sensorIds: ['AAR-N01', 'AAR-N02'] },
    exit:  { lat: 56.1500, lon: 10.2520, timestamp: '2026-07-23T22:15:37Z', heading: 20 },
    lastPosition: null,
    contributingSensors: [
      { id: 'AAR-N01', confidence: 0.88 },
      { id: 'AAR-N02', confidence: 0.91 },
      { id: 'AAR-N03', confidence: 0.85 },
    ],
    evidence: { rfCarrier: '2.412 GHz', rfBandwidth: '20 MHz OFDM', rfMatch: 'OcuSync 3 94%', modality: 'RF + acoustic + visual', evidenceSize: '412.8 MB', note: 'Confirmed hostile. Evidence handed to Port Authority and Østjyllands Politi.' },
  },
  {
    id: 'DET-20260930-0402',
    siteId: 'cph',
    classification: 'friendly',
    threat: null,
    droneType: 'Skydio X10D, CPH-INSP-02',
    platform: 'quadcopter',
    confidence: 0.94,
    confidenceTrend: 'Stable',
    status: 'closed',
    startTime: '2026-09-30T14:12:00Z',
    endTime: '2026-09-30T14:47:22Z',
    duration: 2122,
    entry: { lat: 55.6288, lon: 12.6466, timestamp: '2026-09-30T14:12:00Z', heading: 180, sensorIds: ['N02'] },
    exit:  { lat: 55.6288, lon: 12.6466, timestamp: '2026-09-30T14:47:22Z', heading: 0 },
    lastPosition: null,
    contributingSensors: [
      { id: 'N02', confidence: 0.95 },
      { id: 'N01', confidence: 0.92 },
      { id: 'N06', confidence: 0.88 },
      { id: 'N05', confidence: 0.87 },
    ],
    evidence: { rfCarrier: '5.180 GHz', rfMatch: 'Skydio SDK 98%', modality: 'RF + visual', evidenceSize: '2.1 GB', note: 'Scheduled perimeter inspection. Full runway sweep.' },
  },
  {
    id: 'DET-20260723-0389',
    siteId: 'cph',
    classification: 'resolved',
    threat: null,
    droneType: 'False positive, kite string RF harmonic',
    platform: null,
    confidence: 0.44,
    confidenceTrend: 'Rejected, no kinematic consistency',
    status: 'closed',
    startTime: '2026-07-23T11:03:28Z',
    endTime: '2026-07-23T11:04:15Z',
    duration: 47,
    entry: null,
    exit: null,
    lastPosition: null,
    contributingSensors: [
      { id: 'N08', confidence: 0.44 },
    ],
    evidence: { modality: 'RF only', note: 'Weak stationary RF harmonic near E perimeter, no acoustic corroboration, static position, flagged as non drone.' },
  },
];

// ── Event creation (dynamic spawn for demo) ──
let _spawnCounter = 9000;
export function nextEventId() {
  _spawnCounter++;
  const now = new Date();
  const stamp = `${now.getUTCFullYear()}${String(now.getUTCMonth()+1).padStart(2,'0')}${String(now.getUTCDate()).padStart(2,'0')}`;
  return `DET-${stamp}-${String(_spawnCounter).padStart(4,'0')}`;
}

// A case restored from the event store keeps its id. The counter above
// restarts at 0 on every load, so without this a new case on the same
// day would take an id the store already holds (event_store.js,
// 2026-11-23). Ids from other days need nothing: their stamp differs.
export function reserveEventIdSuffix(id) {
  const m = /^DET-(\d{8})-(\d{4})$/.exec(String(id || ''));
  if (!m) return;
  const now = new Date();
  const today = `${now.getUTCFullYear()}${String(now.getUTCMonth()+1).padStart(2,'0')}${String(now.getUTCDate()).padStart(2,'0')}`;
  if (m[1] !== today) return;
  const n = Number(m[2]);
  if (n > _spawnCounter) _spawnCounter = n;
}

export function addEvent(event) {
  // PROVENANCE, applied on creation so every event has it and no
  // caller can forget. Defaults to 'sim': everything the platform
  // creates today comes from a scenario template and is simulated by
  // construction. Only a live track source may pass 'live'.
  //
  // Set here rather than at the call sites because events.js owns every
  // event field write, and because a default that lives in one place
  // cannot drift across three creation paths.
  if (!event.source) event.source = 'sim';
  // Phase 3 tenant stamp — immutable once written. Every downstream
  // read function filters visibility against this field. Derived from
  // the site manifest's tenant field via tenantForSite(). If the site
  // is unknown or has no tenant, tenantId is null and the event stays
  // invisible to any operator actor (default-deny).
  if (event.tenantId === undefined) {
    event.tenantId = tenantForSite(event.siteId);
  }
  event.notes = event.notes || [];
  event.escalations = event.escalations || [];
  // Phase 1 receiver contract fields (additive, defaults to empty).
  // event.participants: Map<role_id, {mode, addedAt, addedBy, addReason, promotedFromObserver, ackedAt, ackedBy}>
  //   Who is in the loop on this event and in what mode (actor/observer).
  // event.interactions: Array<{id, timestamp, flow, from_role_id, to_role_id, payload, ackStatus, ackedAt, ackedBy}>
  //   Every role-to-role interaction on this event. Audit trail for compliance.
  // event.routingHistory: Array<{role_id, notification_kind, deliveredAt, seenAt, ackedAt}>
  //   Per-recipient delivery journal. Populated by pushNotification.
  if (!(event.participants instanceof Map)) event.participants = new Map();
  event.interactions = event.interactions || [];
  event.routingHistory = event.routingHistory || [];
  // Agentic preprocessing fields (FIX-2 per architecture review 2026-08-30).
  // narrativeCache: Agent B output (body + recommendation + model_version
  //   + at + signalHash). Written by mistral.js onDone. Persisted to
  //   localStorage per FIX-1. Reads through main.js rehydrate helper.
  // _preprocessed: Trajectory Signal Extractor output (signals +
  //   signalHash + computedAt). Written by preprocessing.js on debrief
  //   open. Persisted to localStorage per FIX-3.
  // Explicit null (not undefined) so downstream readers can differentiate
  // "no narrative yet" from "field missing entirely."
  event.narrativeCache = event.narrativeCache || null;
  event._preprocessed = event._preprocessed || null;
  // Phase 4 · receiver-lens narratives keyed by archetype
  //   (kinetic / coordination / intel / forensic / medical / regulatory
  //    / public / liaison — see src/archetypes.js).
  //   Shape per archetype: { body, key_terms[], chapter_hooks{...},
  //     baseHash, model_version, computedAt, source: 'mistral'|'fallback' }
  //   Empty object at creation. Lenses populate lazily on case-file
  //   panel open. Invalidated when narrativeCache invalidates because
  //   the lens is a reframing of the base narrative — no base, no lens.
  event.narrativeLenses = event.narrativeLenses || {};
  // Phase 1 · Shared data catalog for the contributor-chapter model.
  // 13 typed sub-arrays hold single-copy facts that overlap across
  // chapters (subject bundle, detection recording, response history,
  // attribution notes, patterns, cross-links, ROE, evidence chain,
  // coordination decisions, casualties, advisories, public alerts,
  // international liaison records). Chapters cite by ID; sub-sections
  // read + write via IDs. Consumers land in Phases 2-4.
  // See src/archetypes.js + docs/cross-agency-flows.md Section 7.
  if (!event.catalog || typeof event.catalog !== 'object') {
    event.catalog = _makeEmptyCatalog();
  } else {
    // Backfill any missing sub-arrays (rehydrated events from earlier
    // schema versions might have a partial catalog).
    const base = _makeEmptyCatalog();
    for (const k of Object.keys(base)) {
      if (event.catalog[k] === undefined) event.catalog[k] = base[k];
    }
  }
  // Geo-context enrichment (opt-in). Only populated if the sovereign geo
  // routing module has been primed. Coord resolution priority:
  //   1. event.entry.{lat,lon}         (from threat template spawn)
  //   2. event.lastPosition.{lat,lon}  (updated by tick loop)
  //   3. SITES[event.siteId].coordinates.{lat,lon} (site centroid fallback)
  // Never blocks event creation. Additive metadata that debrief/narrative
  // /UI can display: "This incident is in Billund Kommune, Sydøstjyllands
  // Politikreds, Region Syddanmark". Non-authoritative — hand-configured
  // destinationsForSite() remains the source of truth for actual routing.
  if (event.geoContext === undefined) event.geoContext = null;
  // Domain scope (Phase A of the event-transmission-relevance work).
  // Every event carries the set of operational domains it's relevant to.
  // Destinations declare which domains they care about; destinationsForEvent
  // (destinations.js) applies the intersection so inland events don't
  // route to Kystvagten but a drone that crosses the coastline does.
  if (!Array.isArray(event.domainScope) || !event.domainScope.length) {
    event.domainScope = _computeInitialDomainScope(event);
  }
  try {
    const resolver = (typeof window !== 'undefined' && window.__isr_geo_routing) ? window.__isr_geo_routing : null;
    const stats = resolver?.stats?.();
    if (resolver && stats?.primed) {
      const siteCoords = SITES[event.siteId]?.coordinates;
      const lat = event.entry?.lat ?? event.lastPosition?.lat ?? siteCoords?.lat;
      const lon = event.entry?.lon ?? event.lastPosition?.lon ?? siteCoords?.lon;
      if (lat != null && lon != null) {
        const geo = resolver.forPoint(lat, lon);
        if (geo?.admins) event.geoContext = { ...geo.admins, receiverIds: geo.ids || [], resolvedAt: new Date().toISOString(), resolvedFrom: event.entry?.lat != null ? 'entry' : event.lastPosition?.lat != null ? 'lastPosition' : 'site-centroid' };
      }
    }
  } catch (err) { console.warn('[events] geoContext enrichment failed:', err.message); }
  syncEventSubject(event);   // canonical DetectionSubject attached here
  EVENTS.push(event);
  _notify(event.id);
}

// Per-tick NN detection ingest. This is the integration point that
// Advance B (NN output source adapter) calls as real hardware streams
// detections. Mutates event.subject in-place with fresh kinematics,
// updated per-modality confidence, and records class transitions.
export function ingestNnDetection(eventId, nnTick) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e) return;
  if (!e.subject) syncEventSubject(e);
  applyNnTickToSubject(e.subject, nnTick);
  e.lastUpdated = new Date().toISOString();
  _notify(eventId);
}

// opts.autoOutcome: machine-derived outcome for closes where the
// system, not the operator, knows how the event ended ("left coverage",
// "lost contact", "cancelled"). Only fills when no outcome is already
// recorded — an operator-confirmed or neutralisation outcome always
// wins. Without this, fled auto-closes registered outcome=null in the
// precedent index and read as "outcome unrecorded" in the historical
// pattern panel when the outcome was in fact known.
export function closeEvent(id, exitPoint, { autoOutcome = null } = {}) {
  // A held reclassification note is part of the record (releaseDeferredNotes).
  releaseDeferredNotes(id);
  const e = EVENTS.find(x => x.id === id);
  if (!e) return;
  // A closed case keeps the record it closed with. The flight's end
  // calls this again on the first site's case, which had closed when the
  // group left that site, and used to overwrite its end time, exit and
  // outcome with the whole flight's (Lucas, 2026-11-23).
  if (e.status === 'closed') return;
  e.status = 'closed';
  e.endTime = new Date().toISOString();
  if (autoOutcome && !e.outcome) e.outcome = autoOutcome;
  // Compute duration from real start/end times if the tick-loop didn't set it
  // (shadow / linked events have no independent tick loop, so their
  // event.duration stayed 0 = "00:00" in the panel).
  if (!e.duration || e.duration === 0) {
    try {
      const durSec = Math.max(0, Math.round(
        (new Date(e.endTime).getTime() - new Date(e.startTime).getTime()) / 1000
      ));
      e.duration = durSec;
    } catch (_) { /* leave as-is */ }
  }
  if (exitPoint) e.exit = exitPoint;
  // Post-Incident Report generation. Fires per-event at close so that
  // cross-linked shadow events each get their own site-scoped PIR the
  // moment their portion of the incident concludes. Receivers on that
  // site see the report inline; a persistent archive is exposed via
  // the receiver profile library. See docs/user-flows.md Flow 7 and
  // src/post_incident_report.js for the assembly logic. Detection-only:
  // pure state, no dispatch action triggered here.
  try {
    if (!e.postIncidentReport) {
      // getDestination is optionally injected by consumers that already
      // have destinations loaded. events.js can't import it directly
      // without creating a cycle, so we route through a window-scoped
      // resolver that main.js populates at boot. Absent resolver falls
      // back to raw destination IDs in the report, which is safe but
      // less readable.
      const resolver = (typeof window !== 'undefined' && window.__isr_getDestination) || null;
      const report = _pirGenerator ? _pirGenerator(e, { getDestination: resolver }) : null;
      if (report) e.postIncidentReport = report;
    }
  } catch (err) {
    console.warn('[pir] generation failed at close:', err.message);
  }
  _notify(id);
}

// Lazy binding for the PIR generator so events.js doesn't have to
// import post_incident_report.js directly (keeps the module free of
// downstream consumer coupling). main.js wires it at boot.
let _pirGenerator = null;
export function registerPostIncidentReportGenerator(fn) { _pirGenerator = fn; }

// Ensure every event has an escalations array + canonical subject.
// Boot-time sync guarantees the invariant "every event in EVENTS has
// event.subject populated" from the very first render, so downstream
// agents never see a subject-less event.
EVENTS.forEach(e => {
  e.escalations = e.escalations || [];
  syncEventSubject(e);
});
// domainScope for seed events is populated by refreshSeedDomainScopes()
// in main.js, called immediately after registerSiteDomains has been
// invoked for every site. Doing the backfill HERE would crash on
// TDZ (_computeInitialDomainScope reads _SITE_DEFAULT_DOMAINS which
// is declared further down in this file). Any downstream reader that
// hits a seed event before main.js boot completes falls through the
// null-domainScope guard in destinations.js:destinationsForEvent
// (returns the full unfiltered site list rather than throwing).

// ── Escalation (mock UX, real dispatchers replace later) ──
let _escalationCounter = 0;
// No default person. A caller that does not say who sent it records
// "Unknown account", never a real name (actor_signature.js).
export function escalateEvent(id, { destinationIds, payload, message, operator = 'Unknown account', operatorRoleId = null, assessmentPackage = null }) {
  const e = EVENTS.find(x => x.id === id);
  if (!e || !destinationIds || !destinationIds.length) return [];
  const now = new Date();
  // Dedupe destinations: skip any destinationId that already has a record
  // on this event (auto-rules + manual escalation could otherwise both
  // fire for the same agency). Also dedupe within the incoming batch.
  //
  // EXCEPTION: cross-agency cascades (assessmentPackage present) are
  // always allowed to create a fresh record even when the destination
  // is already targeted by a prior operator escalation. Reason: the
  // cascade carries its own "why we called you" context; folding it
  // into an existing operator record would drop that provenance and
  // the recipient would never see the sender's assessment. Each cascade
  // is a distinct comms event.
  const existingDestIds = new Set((e.escalations || []).map(r => r.destinationId));
  const seen = new Set();
  const uniqueDests = destinationIds.filter(d => {
    if (seen.has(d)) return false;
    if (existingDestIds.has(d) && !assessmentPackage) return false;
    seen.add(d);
    return true;
  });
  if (uniqueDests.length === 0) return [];
  const records = uniqueDests.map(destId => {
    _escalationCounter++;
    const rec = {
      // Schema version stamp on every escalation record so future
      // consumers (Azure blob rehydration, backend migrations, external
      // adapters) can detect + branch on shape drift. Bump this when
      // any field is added/removed/renamed on the record; leave prior
      // records untouched — they carry their original version.
      _schemaVersion: ESCALATION_SCHEMA_VERSION,
      id: `ESC-${now.getUTCFullYear()}${String(now.getUTCMonth()+1).padStart(2,'0')}${String(now.getUTCDate()).padStart(2,'0')}-${String(_escalationCounter).padStart(4,'0')}`,
      destinationId: destId,
      initiatedBy: operator,
      // Structured role id alongside freeform display string. Reports
      // needing per-agency aggregation (Politi Kbh cascaded N times,
      // avg time-to-ack, etc) can filter/group by initiatedByRoleId
      // without parsing a display string. Freeform initiatedBy kept
      // for UI continuity.
      initiatedByRoleId: operatorRoleId,
      initiatedAt: now.toISOString(),
      payload, // 'summary' | 'full' | 'live-link'
      // The operator's own words win. When the box was left empty the
      // recipient used to get a notification with no message at all, so
      // a duty manager had to reconstruct what was being asked of them
      // from an evidence pack. This fills that gap with a line written
      // for THAT recipient: the tower is asked to hold traffic,
      // intelligence is told what the emitters look like, the NOTAM
      // system gets an airspace advisory.
      message: (message || '').trim()
        || defaultEscalationMessage(
             _getDestinationForMessage(destId),
             e,
             SITES[e.siteId]?.name || e.siteId || 'the site'),
      status: 'sent',
      statusHistory: [{ timestamp: now.toISOString(), status: 'sent' }],
      response: null,
      // Delivery-axis vs. progress-axis are orthogonal. `status` above tracks
      // sent → delivered → read → acknowledged (arrival). `progressStatus`
      // tracks what the receiver is DOING with the case after acknowledgement:
      // in-progress | resolved | blocked. Both persist independently.
      progressStatus: null,
      blockedReason: null,
      progressHistory: [],
      // SLA overdue flag. Flipped by rules.js sla sweep when the record has
      // not reached 'acknowledged' within the tier's SLA window. Detection-only:
      // never triggers an auto-cascade — surfaces a visual badge + operator toast.
      overdue: false,
      overdueAt: null,
      // Reverse pointer from a request escalation to the dispatches
      // the recipient fired in response. Populated by the
      // receiver-dispatch handler when a receiver dispatches an asset
      // while their escalation carries an assessmentPackage.requesterRoleId
      // (i.e. they were cascaded to by someone). Reports asking
      // "requests I made that led to a dispatch" read this array
      // instead of reverse-scanning every event's counterDispatches.
      dispatchesTriggered: [],
      // Assessment package. Optional, attached when the escalation is a
      // cross-agency cascade or request-out. Frozen at cascade time and
      // preserved even if downstream event state changes, so recipient
      // profiles always see the exact "why we called you" record. See
      // scratchpad/receiver-data-flows.html for the shape rationale.
      //   operatorAssessment       freeform text from requester
      //   agenticAssessment        Mistral narrative + recommendation snapshot
      //   responseHistoryAtCascade snapshot of dispatches at cascade time
      //   cascadeReason            'tactical-urgency'|'attribution'|
      //                            'forensic-handoff'|'coordination'|'observer-loop'
      //   priority                 'critical' | 'urgent' | 'standard'
      //   requesterRoleId          the role id that initiated the cascade
      //   cascadedAt               ISO timestamp when the package was frozen
      assessmentPackage: assessmentPackage
        ? {
            // Schema version stamp on every frozen assessment package.
            // A package written today under v1 must still render if a
            // future v2 adds new fields; bump this when the shape
            // changes and gate consumers on _schemaVersion.
            _schemaVersion:           ASSESSMENT_PACKAGE_SCHEMA_VERSION,
            operatorAssessment:       (assessmentPackage.operatorAssessment || '').trim(),
            agenticAssessment:        assessmentPackage.agenticAssessment || null,
            responseHistoryAtCascade: assessmentPackage.responseHistoryAtCascade || [],
            cascadeReason:            assessmentPackage.cascadeReason || 'coordination',
            priority:                 assessmentPackage.priority || 'standard',
            requesterRoleId:          assessmentPackage.requesterRoleId || null,
            cascadedAt:               now.toISOString(),
          }
        : null,
    };
    return rec;
  });
  e.escalations.push(...records);
  // Log note for chain of custody
  e.notes = e.notes || [];
  e.notes.push({
    timestamp: now.toISOString(),
    author: operator,
    // The note records WHAT was sent, not a message that may differ per
    // recipient now. Quoting one of seven different messages here would
    // be worse than quoting none.
    text: `Escalated to ${uniqueDests.length} destination(s). Payload: ${payload}.`
      + (message && message.trim() ? ` Operator message: "${message.trim()}"` : ' Per-recipient default messages.'),
    type: 'escalation',
  });
  _notify(id);
  return records;
}

export function updateEscalationStatus(eventId, escalationId, status) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !e.escalations) return;
  const rec = e.escalations.find(r => r.id === escalationId);
  if (!rec) return;
  rec.status = status;
  rec.statusHistory.push({ timestamp: new Date().toISOString(), status });
  _notify(eventId);
}

// Withdraw a cascade after the fact. Situation changed (drone shot
// down before recipient acknowledged, requester decided assistance
// no longer needed). Sets status='withdrawn' and appends to
// statusHistory with a reason. Recipient's case-file renders the
// escalation with a WITHDRAWN chip so they know not to act on it.
// Detection-only stance preserved: original escalation record + all
// prior state is retained for the audit trail; withdrawal is an
// append, not a delete.
export function withdrawEscalation(eventId, escalationId, { by = 'unknown', reason = null } = {}) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !e.escalations) return null;
  const rec = e.escalations.find(r => r.id === escalationId);
  if (!rec) return null;
  if (rec.status === 'withdrawn') return rec;   // idempotent
  const now = new Date().toISOString();
  rec.status = 'withdrawn';
  rec.statusHistory.push({ timestamp: now, status: 'withdrawn', by, reason: reason || null });
  rec.withdrawnAt = now;
  rec.withdrawnBy = by;
  rec.withdrawReason = (reason || '').trim() || null;
  e.notes = e.notes || [];
  e.notes.push({
    timestamp: now,
    author: by,
    text: `Withdrew escalation to ${rec.destinationId}${reason ? '. Reason: "' + reason.trim() + '"' : '.'}`,
    type: 'escalation-withdraw',
  });
  _notify(eventId);
  return rec;
}

// Reject a cascade from the RECEIVER side. Different from
// withdrawEscalation (which is sender-side revocation before the
// recipient acts). Reject is what a recipient does when they can't
// or won't act on the cascade — wrong jurisdiction, no capacity,
// out-of-scope for their role, etc. Reason is mandatory.
//
// Optional backupRoleIds carries the receiver's suggestion for where
// to route instead ("we can't take this, try X"). Doesn't itself
// re-cascade; sender sees the suggestion in their case-file and can
// choose to cascade to the backup manually.
//
// Idempotent: repeat calls with the same escalationId are no-ops.
// Append-only: statusHistory records the rejection; original
// assessment + response history preserved for audit.
//
// Detection-only invariant preserved. No new escalation is created
// automatically from a rejection; sender always chooses whether to
// route to a backup.
export function rejectEscalation(eventId, escalationId, { by = 'unknown', byRoleId = null, reason, backupRoleIds = [] } = {}) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !e.escalations) return null;
  const rec = e.escalations.find(r => r.id === escalationId);
  if (!rec) return null;
  if (rec.status === 'rejected') return rec;   // idempotent
  const trimmed = (reason || '').trim();
  if (!trimmed) return null;                    // reason required
  const now = new Date().toISOString();
  rec.status = 'rejected';
  rec.statusHistory.push({
    timestamp: now,
    status: 'rejected',
    by,
    byRoleId: byRoleId || null,
    reason: trimmed,
    backupRoleIds: Array.isArray(backupRoleIds) ? backupRoleIds.slice() : [],
  });
  rec.rejectedAt = now;
  rec.rejectedBy = by;
  rec.rejectedByRoleId = byRoleId || null;
  rec.rejectedReason = trimmed;
  rec.rejectedBackupSuggestions = Array.isArray(backupRoleIds) ? backupRoleIds.slice() : [];
  e.notes = e.notes || [];
  const backupNote = rec.rejectedBackupSuggestions.length
    ? ` Suggested backup: ${rec.rejectedBackupSuggestions.join(', ')}.`
    : '';
  e.notes.push({
    timestamp: now,
    author: by,
    text: `Rejected escalation to ${rec.destinationId}. Reason: "${trimmed}".${backupNote}`,
    type: 'escalation-reject',
  });
  _notify(eventId);
  return rec;
}

// Post an update to an existing cascade. Situation evolved (new
// intel, new dispatch, priority changed) and the requester wants
// the recipient to see the update without creating a fresh
// escalation record. Appends to assessmentPackage.updates[] so the
// recipient's case-file can render the update below the original
// assessment. Timeline of updates is preserved append-only.
export function updateEscalationAssessment(eventId, escalationId, { text, by = 'unknown', priority = null } = {}) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !e.escalations) return null;
  const rec = e.escalations.find(r => r.id === escalationId);
  if (!rec) return null;
  const trimmed = (text || '').trim();
  if (!trimmed) return null;
  if (!rec.assessmentPackage) rec.assessmentPackage = {};
  if (!Array.isArray(rec.assessmentPackage.updates)) rec.assessmentPackage.updates = [];
  const now = new Date().toISOString();
  rec.assessmentPackage.updates.push({
    text: trimmed,
    priority: priority || rec.assessmentPackage.priority || null,
    by,
    at: now,
  });
  e.notes = e.notes || [];
  e.notes.push({
    timestamp: now,
    author: by,
    text: `Updated escalation to ${rec.destinationId}: "${trimmed}"`,
    type: 'escalation-update',
  });
  _notify(eventId);
  return rec;
}

// Structured status extension (post-ack progress axis).
// Values: 'in-progress' | 'resolved' | 'blocked'. blockedReason required when
// progressStatus is 'blocked' (freeform string). Auto-advanced when a receiver
// dispatches a physical response CTA; also settable via explicit "Update status"
// action for freeform state changes. Detection-only: nothing here feeds back
// into agent prompts or triggers auto-cascade.
export function updateEscalationProgress(eventId, escalationId, progressStatus, { reason = null, by = 'unknown' } = {}) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !e.escalations) return null;
  const rec = e.escalations.find(r => r.id === escalationId);
  if (!rec) return null;
  const allowed = ['in-progress', 'resolved', 'blocked'];
  if (!allowed.includes(progressStatus)) return null;
  rec.progressStatus = progressStatus;
  rec.blockedReason = progressStatus === 'blocked' ? (reason || '').trim() || 'no reason given' : null;
  if (!Array.isArray(rec.progressHistory)) rec.progressHistory = [];
  rec.progressHistory.push({
    timestamp: new Date().toISOString(),
    progressStatus,
    reason: rec.blockedReason,
    by,
  });
  _notify(eventId);
  return rec;
}

// SLA overdue flag. Idempotent. Called by rules.js sweep when a non-ack'd
// escalation crosses its tier SLA window. Emits a browser CustomEvent so
// main.js can surface a one-shot operator toast without importing rules.
export function setEscalationOverdue(eventId, escalationId) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !e.escalations) return null;
  const rec = e.escalations.find(r => r.id === escalationId);
  if (!rec || rec.overdue) return null;
  rec.overdue = true;
  rec.overdueAt = new Date().toISOString();
  e.notes = e.notes || [];
  e.notes.push({
    timestamp: rec.overdueAt,
    author: 'SLA sweep',
    text: `Escalation ${rec.id} to ${rec.destinationId} passed its SLA window without acknowledgement. No auto-cascade fired. Operator judgement required.`,
    type: 'sla-overdue',
  });
  _notify(eventId);
  try {
    if (typeof window !== 'undefined' && typeof CustomEvent === 'function') {
      window.dispatchEvent(new CustomEvent('escalation-overdue', {
        detail: { eventId, escalationId, destinationId: rec.destinationId },
      }));
    }
  } catch (_) { /* non-browser or CSP blocks event dispatch */ }
  return rec;
}

// Observer revoke. Removes a role from event.participants. Caller enforces
// authorization: original operator + admin can revoke anyone; a role can
// revoke observers they added themselves. Returns the removed entry (with
// roleId attached) or null when the participant was not present.
export function revokeParticipant(eventId, roleId, { revokedBy = 'unknown', reason = 'manual-revoke' } = {}) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !(e.participants instanceof Map)) return null;
  const entry = e.participants.get(roleId);
  if (!entry) return null;
  e.participants.delete(roleId);
  e.notes = e.notes || [];
  e.notes.push({
    timestamp: new Date().toISOString(),
    author: revokedBy,
    text: `Removed ${roleId} from event participants (${reason}).`,
    type: 'participant-revoke',
  });
  _notify(eventId);
  return { roleId, ...entry };
}

// Post-incident handoff chain. Each entry represents one ground-handoff
// destination. Root entries (chainParentId === null) come from Step 5
// dispatchPostIncident. Child entries come from a subsequent handoff by
// whoever holds the parent record. Close-event gate: every leaf (an entry
// with no child referencing it as parent) must be status 'resolved'.
let _chainCounter = 0;
function _nextChainId() {
  _chainCounter++;
  const now = new Date();
  return `PIC-${now.getUTCFullYear()}${String(now.getUTCMonth()+1).padStart(2,'0')}${String(now.getUTCDate()).padStart(2,'0')}-${String(_chainCounter).padStart(4,'0')}`;
}
export function addPostIncidentChainRoot(eventId, destId, dispatchedBy) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !destId) return null;
  if (!Array.isArray(e.postIncidentChain)) e.postIncidentChain = [];
  const now = new Date().toISOString();
  const entry = {
    id: _nextChainId(),
    destId,
    chainParentId: null,
    dispatchedBy,
    dispatchedAt: now,
    status: 'open',
    resolvedAt: null,
    resolvedBy: null,
  };
  e.postIncidentChain.push(entry);
  _notify(eventId);
  return entry;
}
export function handoffPostIncidentChain(eventId, parentChainId, newDestId, dispatchedBy) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !Array.isArray(e.postIncidentChain) || !newDestId || !parentChainId) return null;
  const parent = e.postIncidentChain.find(c => c.id === parentChainId);
  if (!parent) return null;
  const now = new Date().toISOString();
  const entry = {
    id: _nextChainId(),
    destId: newDestId,
    chainParentId: parentChainId,
    dispatchedBy,
    dispatchedAt: now,
    status: 'open',
    resolvedAt: null,
    resolvedBy: null,
  };
  e.postIncidentChain.push(entry);
  _notify(eventId);
  return entry;
}
export function resolvePostIncidentChainEntry(eventId, chainId, resolvedBy) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !Array.isArray(e.postIncidentChain)) return null;
  const entry = e.postIncidentChain.find(c => c.id === chainId);
  if (!entry || entry.status === 'resolved') return entry || null;
  entry.status = 'resolved';
  entry.resolvedAt = new Date().toISOString();
  entry.resolvedBy = resolvedBy;
  _notify(eventId);
  return entry;
}
export function postIncidentChainLeaves(event) {
  if (!event || !Array.isArray(event.postIncidentChain)) return [];
  const parentIds = new Set(event.postIncidentChain.map(c => c.chainParentId).filter(Boolean));
  return event.postIncidentChain.filter(c => !parentIds.has(c.id));
}
export function postIncidentChainAllLeavesResolved(event) {
  const leaves = postIncidentChainLeaves(event);
  if (!leaves.length) return false;
  return leaves.every(l => l.status === 'resolved');
}

export function respondToEscalation(eventId, escalationId, text, respondedBy, respondedByRoleId = null) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !e.escalations) return;
  const rec = e.escalations.find(r => r.id === escalationId);
  if (!rec || !text || !text.trim()) return;
  // Append to responses[] as the canonical source of truth so multiple
  // replies preserve the full thread. Audit flagged that the prior
  // single-slot rec.response overwrote earlier replies destructively.
  // rec.response is kept as a legacy alias pointing at the LATEST
  // entry so pre-existing consumers keep rendering the newest reply
  // without a coordinated rewrite; new consumers should read
  // rec.responses[] for the full thread.
  //
  // respondedByRoleId is the structured role id alongside the freeform
  // display string. Reports needing per-agency reply metrics filter
  // on the structured field; UI keeps rendering the display string.
  if (!Array.isArray(rec.responses)) rec.responses = [];
  const entry = {
    receivedAt: new Date().toISOString(),
    respondedBy,
    respondedByRoleId,
    text: text.trim(),
  };
  rec.responses.push(entry);
  rec.response = entry;
  if (rec.status !== 'acknowledged') {
    rec.status = 'acknowledged';
    rec.statusHistory.push({ timestamp: new Date().toISOString(), status: 'acknowledged' });
  }
  _notify(eventId);
}

// Events currently escalated to a given set of destination IDs (for receiver view)
export function eventsForDestinations(destIds) {
  const idSet = new Set(destIds);
  return EVENTS
    .filter(e => e.escalations && e.escalations.some(r => idSet.has(r.destinationId)))
    .sort(_byUrgencyThenRecency);
}

// ── Notes / reclassification ──
// Add an empty notes array to every event so the render pipeline can rely on it
EVENTS.forEach(e => { e.notes = e.notes || []; });

// Phase 3 backfill — seed EVENTS defined inline above predate the
// tenant model. Stamp tenantId on every seed event at module load
// using the same tenantForSite() resolution addEvent() uses for new
// events. Once every event has tenantId, the Phase 3 filter has a
// complete data set to work against. Manifests that don't declare a
// tenant leave the event with tenantId = null (invisible to operator
// actors, visible to admin bypass — same as any future orphan).
EVENTS.forEach(e => {
  if (e.tenantId === undefined) e.tenantId = tenantForSite(e.siteId);
});
// Phase 4 backfill — seed EVENTS also predate the receiver-lens layer.
// Stamp an empty narrativeLenses object so downstream readers can
// safely access event.narrativeLenses[archetype] without a null guard.
EVENTS.forEach(e => {
  if (!e.narrativeLenses) e.narrativeLenses = {};
});

// Seed a couple of demo notes so the section renders non-empty for demo events
const _seedNote = (id, ts, author, text) => {
  const e = EVENTS.find(x => x.id === id);
  if (e) e.notes.push({ timestamp: ts, author, text, type: 'note' });
};
_seedNote('DET-20260723-0417', '2026-07-23T22:15:52Z', 'L. Flindt', 'Reviewed camera feed at 22:15:40Z. Positive visual on DJI Mavic 3 Pro over the container terminal quay. Escalating to Politi.');
_seedNote('DET-20260724-0311', '2026-07-24T09:26:15Z', 'L. Flindt', 'Same loiter pattern as 2026-07-19 event (Autel). Suspected reconnaissance behavior. Filed with CPH security operations.');

// Seed a demo escalation record on the historical hostile so the log section renders
const _seedEscalation = (eventId, records) => {
  const e = EVENTS.find(x => x.id === eventId);
  if (e) e.escalations = records;
};
_seedEscalation('DET-20260723-0417', [
  { id: 'ESC-20260723-0001', destinationId: 'aar-t1-sec-ops', initiatedBy: 'L. Flindt', initiatedAt: '2026-07-23T22:14:50Z',
    payload: 'summary', message: 'Confirmed hostile, requesting internal response.',
    status: 'acknowledged',
    statusHistory: [
      { timestamp: '2026-07-23T22:14:50Z', status: 'sent' },
      { timestamp: '2026-07-23T22:14:52Z', status: 'delivered' },
      { timestamp: '2026-07-23T22:15:04Z', status: 'read' },
      { timestamp: '2026-07-23T22:15:21Z', status: 'acknowledged' },
    ],
    response: { receivedAt: '2026-07-23T22:15:21Z', respondedBy: 'M. Sørensen', text: 'On it, dispatching security patrol to the container terminal.' },
  },
  { id: 'ESC-20260723-0002', destinationId: 'aar-t2-politi', initiatedBy: 'L. Flindt', initiatedAt: '2026-07-23T22:16:12Z',
    payload: 'full', message: 'Hostile drone incursion confirmed with visual. Handing full evidence pack.',
    status: 'acknowledged',
    statusHistory: [
      { timestamp: '2026-07-23T22:16:12Z', status: 'sent' },
      { timestamp: '2026-07-23T22:16:14Z', status: 'delivered' },
      { timestamp: '2026-07-23T22:19:03Z', status: 'read' },
      { timestamp: '2026-07-23T22:24:47Z', status: 'acknowledged' },
    ],
    response: { receivedAt: '2026-07-23T22:24:47Z', respondedBy: 'Politi Vagtcentral', text: 'Received. Assigning case 2026-AAR-1147. Officers en route to port for statement.' },
  },
]);

export function addNote(id, text, author = 'Unknown account') {
  const e = EVENTS.find(x => x.id === id);
  if (!e || !text || !text.trim()) return;
  e.notes.push({
    // Was pinned to a demo reference date, so every note ever written
    // carried the same timestamp and the audit trail could not be read
    // in order. Real time, like every other stamp in this file.
    timestamp: new Date().toISOString(),
    author, text: text.trim(), type: 'note',
  });
  _notify(id);
}

export function reclassifyEvent(id, { classification, threat = null, reason = '', author = 'Unknown account' }) {
  const e = EVENTS.find(x => x.id === id);
  if (!e) return;
  const from = classification === e.classification && threat === e.threat
    ? null
    : `${e.classification}${e.threat ? '/' + e.threat : ''} to ${classification}${threat ? '/' + threat : ''}`;
  e.classification = classification;
  e.threat = threat;
  e.lastReclassifyReason = reason || 'operator_reclassify';
  syncEventSubject(e);   // rebuilds subject; class_change_log records the transition
  // Reclassifying an already-closed event must resync its precedent
  // record, or the history index (and the historical pattern panel's
  // hostile/friendly/dismissed split) keeps the stale classification
  // forever. registerEvent overwrites in place and respects annulment
  // tombstones; live events are rejected by its closed-only gate.
  if (e.status === 'closed') _resyncPrecedent(e);
  if (from) {
    const note = {
      // The moment it happened and who did it. Both were fixed values
      // until 2026-11-02 (a 24 July timestamp and "L. Flindt").
      timestamp: new Date().toISOString(),
      author,
      text: `Reclassified from ${from}${reason ? '. Reason: ' + reason : ''}`,
      type: 'reclassification',
    };
    // While the track is classifying the note would name the platform and
    // the class in the audit trail, ahead of every screen that still reads
    // "Unidentified track". It is held, with its true timestamp, and
    // released at identification (or at close). The classification itself
    // changes now, so the rules see the current value at identification.
    if (e.identified === false) (e.deferredNotes || (e.deferredNotes = [])).push(note);
    else e.notes.push(note);
  }
  _notify(id);
}

/** Move notes held while classifying into the audit trail. Returns how many. */
export function releaseDeferredNotes(id) {
  const e = EVENTS.find(x => x.id === id);
  if (!e || !Array.isArray(e.deferredNotes) || !e.deferredNotes.length) return 0;
  const n = e.deferredNotes.length;
  e.notes.push(...e.deferredNotes);
  e.deferredNotes = [];
  return n;
}

// ── Selection state ──
let _selectedEventId = null;
const _listeners = new Set();

// PER-LISTENER CRASH ISOLATION.
//
// `_listeners` is a Set, so it iterates in insertion order, and every
// notify in this file used to be a bare `_listeners.forEach(fn => fn(id))`.
// One listener throwing took out every listener registered AFTER it for
// that notification, silently. main.js registers the alert-strip and
// detail-panel renders in that chain, so a single bad render left the
// ledger showing stale data or nothing at all while the events
// underneath were perfectly correct, with nothing in the console
// pointing at the cause.
//
// The account switch runs through here (setCurrentActor notifies every
// listener with null so each re-filters against the new actor), and so
// does a receiver acknowledgement. Those are exactly the paths where a
// skipped render reads as a lost case.
//
// Same pattern and the same reason as `_tickBody` in drones.js, where
// this failure shipped twice. Logged once per listener so a throw on
// every frame stays visible without flooding the console.
const _listenerErrLogged = new Set();
function _notify(id) {
  for (const fn of _listeners) {
    try {
      fn(id);
    } catch (err) {
      if (!_listenerErrLogged.has(fn)) {
        _listenerErrLogged.add(fn);
        console.error('[events] listener failed, event state is unaffected:', err);
      }
    }
  }
}

export function getSelectedEventId() { return _selectedEventId; }
export function getSelectedEvent() {
  if (!_selectedEventId) return null;
  return getEvent(_selectedEventId);   // routes through actor filter
}
export function selectEvent(id) {
  _selectedEventId = id;
  _notify(id);
}
export function clearSelection() { selectEvent(null); }
export function onSelectionChange(fn) {
  _listeners.add(fn);
  return () => _listeners.delete(fn);
}
export function getEvent(id) {
  const e = EVENTS.find(x => x.id === id);
  if (!e) return null;
  return _visibleToActor(e, _currentActor) ? e : null;
}

// THE ENGINE'S READ (2026-11-04). The simulation, the case lifecycle,
// the rules, the recording and the dispatch physics stand in for the
// server, and must see every case whoever is signed in. Reading through
// the account filter made the recorded data depend on the viewer: with
// the DK Airport operator signed in, Energinet's Amager case closed as
// "lost contact" or never closed, and with Energinet's operator signed
// in the airport swarm froze. Screens keep getEvent(), which stays
// filtered. check:engine-reads holds which functions may call this one.
export function getEventForEngine(id) {
  return EVENTS.find(x => x.id === id) || null;
}

// ═══════════════════════════════════════════════════════════════════
// Actor context + tenant scoping (Phase 3 of the state-consolidation
// refactor). See scripts/check-event-mutations.mjs for the Phase 1
// safety net + docs/phase3-tenant-isolation-postmortem.pdf for design.
// ───────────────────────────────────────────────────────────────────
// Every event carries an immutable `tenantId` stamped at creation from
// SITES[siteId].operatorAccountId. Every read function in this module
// filters against the ambient current actor (set from the role
// dropdown via setCurrentActor). Cross-tenant xlink chains surface
// only what the active actor is allowed to see — the operator's view
// of a chain that crossed into another tenant contains only their own
// tenant's events; the linked-out entries are invisible at the data
// layer, not just redacted at render time.
//
// Ambient actor is the same pattern server-side auth uses: JWT →
// middleware sets req.user → downstream handlers read it implicitly.
// Client-side, the dropdown sets it. When Azure auth lands, the boot
// path swaps from getActiveRole() to a session-fetched claim. Every
// read-function signature stays identical.
//
// Default when _currentActor is null: RAW ACCESS (no filter). Used
// during boot bootstrap and inside events.js itself. Once main.js
// finishes boot and calls setCurrentActor(actorFromRole(...)), every
// subsequent read is scoped. In production this default becomes
// default-deny once every callsite provably passes through the actor
// path (dev-mode warning at every unfiltered read will surface any
// bootstrap paths that leaked through).
// ═══════════════════════════════════════════════════════════════════

let _currentActor = null;
const _adminBypassRoleIds = new Set();

export function setCurrentActor(actor) {
  _currentActor = actor;
  // Role change is a re-render trigger — every listener re-runs its
  // filter against the new actor.
  _notify(null);
}
export function getCurrentActor() { return _currentActor; }

// Register a role id as admin-bypass. Reads under this role skip the
// tenant filter entirely. Wired at boot in main.js for the ISR admin
// account. Explicitly opt-in — no role.kind === 'admin' auto-bypass.
export function registerActorAdminBypass(roleId) {
  if (roleId) _adminBypassRoleIds.add(roleId);
}

// Look up the tenant id for a site. Primary source: SITES manifest
// `tenant` field (surfaces on the loaded record as operatorAccountId).
// Returns null if the site is unknown or the manifest is silent.
export function tenantForSite(siteId) {
  if (!siteId) return null;
  return SITES[siteId]?.operatorAccountId || null;
}

// Convert a role object (from getActiveRole()) into an actor context
// suitable for tenant-scoped reads. Handles the three tenant kinds:
// admin (bypass), operator (tenant-scoped), receiver (destination-scoped).
export function actorFromRole(role) {
  if (!role) return null;
  const isBypass = _adminBypassRoleIds.has(role.id) || role.kind === 'admin';
  if (isBypass) {
    return { kind: 'admin', roleId: role.id, isAdminBypass: true };
  }
  if (role.kind === 'operator') {
    // Operator tenant = the site.operatorAccountId of any site the role
    // owns. All sites belonging to one operator share the same tenant
    // id by construction (site manifests + OPERATORS registry aligned).
    const siteId = Array.isArray(role.siteIds) ? role.siteIds[0] : null;
    const tenantId = tenantForSite(siteId) || role.id;
    return {
      kind: 'operator',
      roleId: role.id,
      tenantId,
      siteIds: Array.isArray(role.siteIds) ? role.siteIds : [],
    };
  }
  if (role.kind === 'receiver') {
    return {
      kind: 'receiver',
      roleId: role.id,
      destinationIds: Array.isArray(role.destinationIds) ? role.destinationIds : [],
    };
  }
  return null;
}

// Return the flat EVENTS array filtered against the ambient actor.
// Callers that need to iterate events themselves (xlink chain builder,
// cross-event correlator, dev-handle diagnostics) must use this
// instead of the raw EVENTS array so cross-tenant leaks stay
// impossible at the data layer.
//
// New callsites that iterate events externally must call this, NOT
// touch EVENTS directly. The safety-net grep at
// scripts/check-events-raw-iteration.mjs enforces this rule.
export function visibleEvents() {
  if (!_currentActor) return EVENTS.slice();
  return EVENTS.filter(e => _visibleToActor(e, _currentActor));
}

// Core visibility check. Applied by every read function in this module
// before returning event data. Also exported for internal callers that
// need to check membership without fetching (e.g. xlink graph pruning).
export function _visibleToActor(event, actor) {
  if (!event) return false;
  if (!actor) return true;                                // pre-boot / no filter
  if (actor.isAdminBypass || actor.kind === 'admin') return true;
  if (actor.kind === 'operator') {
    return event.tenantId === actor.tenantId;
  }
  if (actor.kind === 'receiver') {
    // Receivers see events they are ON — three ways to be on an event:
    //   1. Direct escalation recipient (destinationId match). Pre-
    //      Phase-3 this was the only path — via eventsForDestinations.
    //   2. Participant (actor or observer) on the event. Cross-agency
    //      advisories, cascade picker recipients, and any role that
    //      called pushObserver ends up here. Without this the receiver
    //      views the case file (rendered because they're in
    //      participants) but every click handler that re-fetches via
    //      getEvent(id) hits a null and the button silently no-ops.
    //   3. Their own roleId matches an escalation recipient (e.g. some
    //      surfaces attribute an escalation to a role id directly).
    if ((event.escalations || []).some(r => actor.destinationIds.includes(r.destinationId))) return true;
    if (event.participants instanceof Map && event.participants.has(actor.roleId)) return true;
    if ((event.escalations || []).some(r => r.destinationId === actor.roleId)) return true;
    return false;
  }
  return false;                                           // unknown actor kind = deny
}

// ── Filter state ──
let _filter = 'all'; // all | hostile | friendly | resolved
const _filterListeners = new Set();
export function getFilter() { return _filter; }
export function setFilter(f) {
  _filter = f;
  _filterListeners.forEach(fn => fn(f));
}
export function onFilterChange(fn) {
  _filterListeners.add(fn);
  return () => _filterListeners.delete(fn);
}

// ── Helpers ──
// Ledger ordering for live cases. An unknown classification ranks
// between hostile and friendly on purpose: it has not been ruled out,
// so it outranks a confirmed friendly and yields to a confirmed threat.
const _CLASS_RANK = { hostile: 0, unknown: 1, friendly: 2, resolved: 3 };
const _THREAT_RANK = { high: 0, medium: 1, low: 2 };

// ONE ORDERING, USED BY EVERY LEDGER.
//
// The operator's alert strip and the receiver's inbox had the same rule
// written out twice: active first, then newest. Both therefore put a
// scheduled arrival above a live runway incursion, and fixing one would
// have left the other, which is exactly how two surfaces drift apart.
//
// The receiver side is the one that matters more. A duty officer at the
// tower opening their inbox mid-incident must not find "Authorised
// flight, logged, no action" sitting on top of the five drones.
export function _byUrgencyThenRecency(a, b) {
  if (a.status === 'active' && b.status !== 'active') return -1;
  if (b.status === 'active' && a.status !== 'active') return 1;
  if (a.status === 'active' && b.status === 'active') {
    const ca = _CLASS_RANK[a.classification] ?? _CLASS_RANK.unknown;
    const cb = _CLASS_RANK[b.classification] ?? _CLASS_RANK.unknown;
    if (ca !== cb) return ca - cb;
    const ta = _THREAT_RANK[a.threat] ?? 3;
    const tb = _THREAT_RANK[b.threat] ?? 3;
    if (ta !== tb) return ta - tb;
  }
  return b.startTime.localeCompare(a.startTime);
}

export function filteredEvents() {
  // Only surface events that a real sensor has actually detected. Events
  // in transit but not yet inside any sensor coverage are held back so the
  // alert strip / receiver inbox don't fabricate a detection ahead of the
  // sensor grid. multiSiteTrack events get gated on `detected === true`
  // (flipped in main.js when the missile first enters coverage).
  const base = EVENTS
    .filter(e => e.detected !== false)
    .filter(e => _visibleToActor(e, _currentActor));   // Phase 3 tenant scope
  const evs = _filter === 'all' ? base : base.filter(e => e.classification === _filter);
  // RANK LIVE CASES BY WHAT THEY ARE, NOT BY WHICH ARRIVED LAST.
  //
  // Active before closed was already right. Among two active cases it
  // then fell straight to recency, so a friendly airliner sitting
  // exactly where its flight plan says it should be took the top of the
  // ledger off a live hostile incursion purely by spawning after it.
  // On a combined scenario that is the one case the operator is working
  // being pushed down by the one that needs no decision at all.
  //
  // Recency is the right tiebreaker and the wrong first key. Closed
  // cases keep pure recency, because a record of finished work reads
  // chronologically.
  return [...evs].sort(_byUrgencyThenRecency);
}

// Registered per-site display names. Populated by main.js at boot so we
// don't need to import SITES here (would cycle imports). Any site added
// to SITES / SITES_ENERGINET automatically resolves via this map instead
// of leaking the raw siteId key to the UI.
const _SITE_NAMES = { cph: 'CPH Airport', esbjerg: 'Esbjerg Harbour' };
export function registerSiteName(siteId, name) { if (siteId && name) _SITE_NAMES[siteId] = name; }
export function siteName(siteId) {
  return _SITE_NAMES[siteId] || siteId;
}

// ── Domain scope (per event) ──
// Every event carries a domainScope array declaring which operational
// domains are relevant to it. Starts from site type + platform when the
// event is created; grows as the trajectory crosses domain boundaries
// or as shadow events are linked at other sites. destinations.js reads
// this to filter who receives escalations for the event.
//
// Site type is registered by main.js at boot via registerSiteDomains()
// so we avoid a SITES import cycle here. Same pattern as _SITE_NAMES.
const _SITE_DEFAULT_DOMAINS = {};
export function registerSiteDomains(siteId, domains) {
  if (!siteId || !Array.isArray(domains) || !domains.length) return;
  _SITE_DEFAULT_DOMAINS[siteId] = [...new Set(domains)];
}
export function defaultDomainsForSite(siteId) {
  return _SITE_DEFAULT_DOMAINS[siteId] ? [..._SITE_DEFAULT_DOMAINS[siteId]] : ['ground'];
}
function _computeInitialDomainScope(event) {
  const scope = new Set(defaultDomainsForSite(event.siteId));
  // Airborne platforms always add aviation regardless of site type.
  if (event.platform === 'missile' || event.platform === 'jet' || event.platform === 'fixed-wing') {
    scope.add('aviation');
  }
  // Quadcopters + rotary craft over harbour sites already carry both
  // scopes from the site default. Nothing extra to add here.
  return [...scope];
}
// Public expander used when trajectory crosses a domain boundary or a
// shadow event is linked. Idempotent: adding a domain already in scope
// no-ops. Emits listener notification so consumers re-render.
export function expandEventDomainScope(eventId, ...domains) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !domains.length) return null;
  if (!Array.isArray(e.domainScope)) e.domainScope = _computeInitialDomainScope(e);
  const before = e.domainScope.length;
  const merged = new Set([...e.domainScope, ...domains.filter(Boolean)]);
  e.domainScope = [...merged];
  if (e.domainScope.length !== before) _notify(eventId);
  return e.domainScope;
}
// Recompute domainScope for every seed event. Necessary because seed
// EVENTS backfill runs at events.js module init (before main.js has
// registered site domains via registerSiteDomains), so seed events
// otherwise carry the fallback `['ground']` scope even when their
// site is an airport or harbour. main.js calls this once immediately
// after the register-site-domains loop to close the gap. Idempotent
// for dynamically-spawned events (their addEvent computed the correct
// scope from the already-populated registry).
export function refreshSeedDomainScopes() {
  EVENTS.forEach(e => {
    e.domainScope = _computeInitialDomainScope(e);
  });
  _notify(null);
}

// Union linked events' scopes into this event's scope (shadow-chain
// merge). Called from main.js when linkedEventIds is populated.
// Phase 3: operator actors only union domains from same-tenant linked
// events — cross-tenant xlink metadata is invisible at the data layer.
// Admin bypass + no-actor bootstrap paths union everything (unchanged).
export function unionLinkedEventDomains(eventId) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !Array.isArray(e.linkedEventIds) || !e.linkedEventIds.length) return null;
  const scope = new Set(Array.isArray(e.domainScope) ? e.domainScope : _computeInitialDomainScope(e));
  e.linkedEventIds.forEach(linkedId => {
    const linked = EVENTS.find(x => x.id === linkedId);
    if (!linked) return;
    // No account gate (Lucas, 2026-11-04): a case takes the domains of
    // every case linked to it, whoever is signed in. It describes where
    // the threat went and decides which agencies are alerted; it used to
    // differ between an admin and an operator session.
    if (Array.isArray(linked.domainScope)) {
      linked.domainScope.forEach(d => scope.add(d));
    }
  });
  const changed = scope.size !== (Array.isArray(e.domainScope) ? e.domainScope.length : 0);
  e.domainScope = [...scope];
  if (changed) _notify(eventId);
  return e.domainScope;
}

export function relativeTime(iso) {
  // THE REAL CLOCK, NOT A PINNED ONE.
  //
  // This read from a hardcoded 2026-07-24T14:32:41Z, which worked only
  // while every seeded event predated it. The CPH history was rewritten
  // to span July to September, so events that happened AFTER the pinned
  // reference produced a negative difference and the ledger rendered
  // "-5873959s ago" against a closed case.
  //
  // History is wall-clock by nature: "15d ago" means 15 days before now,
  // not 15 days before a constant somebody typed. sim_clock.js makes the
  // same call for record timestamps and the UTC clock, and for the same
  // reason. The simulation clock would freeze this with the scene, which
  // is wrong for an archive.
  //
  // Clamped at zero so a future timestamp reads "0s ago" rather than
  // counting backwards. That should not happen, and it just did.
  const now = new Date();
  const then = new Date(iso);
  const diffSec = Math.max(0, Math.round((now - then) / 1000));
  if (diffSec < 60) return `${diffSec}s ago`;
  if (diffSec < 3600) return `${Math.floor(diffSec/60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec/3600)}h ago`;
  return `${Math.floor(diffSec/86400)}d ago`;
}

export function formatDuration(sec) {
  if (sec == null) return '-';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (h) return `${h}h ${String(m).padStart(2,'0')}m`;
  return `${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`;
}

// ═══════════════════════════════════════════════════════════════════
// Event mutation API (Phase 1 of the state-consolidation refactor)
// ───────────────────────────────────────────────────────────────────
// POLICY: events.js is the ONLY module that writes to event objects.
// Every other module reads events + calls one of the mutators below.
// The static check at scripts/check-event-mutations.mjs enforces this
// via grep at build time.
//
// Two tiers of mutators:
//
//   Primitives      — generic write helpers (mutateEvent / appendEvent
//                     Array / addToEventSet / setEventMapKey). Use for
//                     scalar or single-field updates.
//
//   Semantic        — named functions that update several fields
//                     together as one lifecycle transition (linkEvents,
//                     markNeutralised, attachPostIncidentReport, etc).
//                     Use these when the update is a meaningful event
//                     rather than a raw field change.
//
// All mutators return the mutated event (or null if id not found) and
// fire the standard _listeners fanout so UI re-renders happen. Callsite
// code stays roughly the same length but every write is now visible in
// events.js grep-history and every write goes through the same seam
// (which is where Azure server-side persistence will attach later).
// ═══════════════════════════════════════════════════════════════════

// ── Primitives ────────────────────────────────────────────────────
//
// Primitives are SILENT by default. Many writes happen in the tick
// loop at 60Hz (lastPosition, _droneCovState, _siteAgg etc). Firing
// _listeners on every one would cause a re-render storm. The tick
// loop already orchestrates its own render at the end of each tick.
// Callers that want a listener fire pass { notify: true }.
//
// Semantic mutators (below) fire listeners by default — they represent
// meaningful lifecycle transitions where a UI update is expected.

// Merge scalar / object fields into an event. Object.assign semantics —
// arrays should use appendEventArray, Sets should use addToEventSet.
export function mutateEvent(id, patch, { notify = false } = {}) {
  const e = EVENTS.find(x => x.id === id);
  if (!e || !patch || typeof patch !== 'object') return null;
  Object.assign(e, patch);
  if (notify) _notify(id);
  return e;
}

// Append to an array field on an event. Lazily creates the array if
// missing (so callers don't need an "if (!e.foo) e.foo = []" preamble).
export function appendEventArray(id, field, item, { notify = false } = {}) {
  const e = EVENTS.find(x => x.id === id);
  if (!e || !field) return null;
  if (!Array.isArray(e[field])) e[field] = [];
  e[field].push(item);
  if (notify) _notify(id);
  return e;
}

// Add to a Set field on an event. Lazily creates the Set if missing.
// Used for de-duped membership tracking (e.g. _reacquiredSites,
// _interceptorGroupsCompleted).
export function addToEventSet(id, field, item, { notify = false } = {}) {
  const e = EVENTS.find(x => x.id === id);
  if (!e || !field) return null;
  if (!(e[field] instanceof Set)) e[field] = new Set();
  e[field].add(item);
  if (notify) _notify(id);
  return e;
}

// ── Member track mutators (swarm Phase 1) ──────────────────────
// event.memberTracks[] is the source of truth for per-member state
// inside a group (swarm) event. See
// docs/swarm-individual-tracking-architecture.md. droneState in
// main.js remains a render-time cache; anything that must survive
// (status, coverage, kinematics snapshot) lives here.

// High-frequency kinematics + coverage sync from the tick loop.
// notify defaults false: this fires per member per sample interval
// and must not storm the listener chain.
export function syncMemberTrack(id, memberId, { lat, lon, alt, heading, speedMs, inCoverage } = {}, { notify = false } = {}) {
  const e = EVENTS.find(x => x.id === id);
  const m = e?.memberTracks?.find(t => t.memberId === memberId);
  if (!m) return null;
  if (lat != null) m.kinematics.lat = lat;
  if (lon != null) m.kinematics.lon = lon;
  if (alt != null) m.kinematics.alt = alt;
  if (heading != null) m.kinematics.heading = heading;
  if (speedMs != null) m.kinematics.speedMs = speedMs;
  if (inCoverage != null) m.inCoverage = !!inCoverage;
  if (notify) _notify(id);
  return m;
}

// Attach the identity an EDGE node assigned to this object.
//
// The platform does not decide which detections are one aircraft. That
// is association, it happens at the edge with the raw signal, and what
// arrives here is the answer. This writes that answer onto the member
// track so everything downstream can key off a stable identity instead
// of an array position.
//
// memberTracks[].nnTrackId has been the designed landing spot since the
// swarm tracking work, documented as "NN-assigned track id when live
// (null in sim)". It is filled here and nowhere else.
//
// Refuses to overwrite a DIFFERENT id that is already attached. Two
// edge nodes claiming the same member is a real disagreement about what
// is one aircraft, and silently taking the most recent would hide it.
// The first claim stands and the conflict is reported to the caller.
export function attachMemberTrackIdentity(id, memberId, objectId, { provider = null, nodeId = null } = {}) {
  const e = EVENTS.find(x => x.id === id);
  const m = e?.memberTracks?.find(t => t.memberId === memberId);
  if (!m || !objectId) return null;
  if (m.nnTrackId && m.nnTrackId !== objectId) {
    return { status: 'conflict', existing: m.nnTrackId, offered: objectId };
  }
  const first = !m.nnTrackId;
  m.nnTrackId = objectId;
  m.trackProvider = provider;
  m.trackNodeId = nodeId;
  return { status: first ? 'attached' : 'unchanged', objectId };
}

// Status transition with append-only per-member history. Idempotent:
// setting the current status again records nothing.
export function setMemberStatus(id, memberId, status, extra = {}, { notify = true } = {}) {
  const e = EVENTS.find(x => x.id === id);
  const m = e?.memberTracks?.find(t => t.memberId === memberId);
  if (!m || !status || m.status === status) return null;
  m.status = status;
  Object.assign(m, extra);
  if (!Array.isArray(m.history)) m.history = [];
  m.history.push({ status, at: new Date().toISOString(), ...(extra.reason ? { reason: extra.reason } : {}) });
  if (notify) _notify(id);
  return m;
}

// Set a key on a Map field on an event. Lazily creates the Map.
// Used for per-drone state maps kept on the event (_droneCovState,
// _droneInsideState, participants).
export function setEventMapKey(id, field, key, value, { notify = false } = {}) {
  const e = EVENTS.find(x => x.id === id);
  if (!e || !field) return null;
  if (!(e[field] instanceof Map)) e[field] = new Map();
  e[field].set(key, value);
  if (notify) _notify(id);
  return e;
}

// Set a key on a plain-object field on an event. Sibling of
// setEventMapKey for cases where the sub-field is a regular {} rather
// than a real Map (bracket-key writes like event._siteAgg[siteId] = agg,
// event.dispatchOutcomes[dispatchId] = outcome). Lazily creates the
// object if missing.
export function setEventObjectKey(id, field, key, value, { notify = false } = {}) {
  const e = EVENTS.find(x => x.id === id);
  if (!e || !field) return null;
  if (!e[field] || typeof e[field] !== 'object' || Array.isArray(e[field]) || e[field] instanceof Map || e[field] instanceof Set) {
    e[field] = {};
  }
  e[field][key] = value;
  if (notify) _notify(id);
  return e;
}

// ── Semantic mutators ────────────────────────────────────────────

// Link two events bidirectionally + record correlation score. Replaces
// the three-line "eventA.linkedEventIds.push(idB); eventB.linkedEventIds
// .push(idA); eventA.correlationScore = s" pattern at every callsite.
export function linkEvents(idA, idB, correlationScore = null) {
  const a = EVENTS.find(x => x.id === idA);
  const b = EVENTS.find(x => x.id === idB);
  if (!a || !b || idA === idB) return null;
  if (!Array.isArray(a.linkedEventIds)) a.linkedEventIds = [];
  if (!Array.isArray(b.linkedEventIds)) b.linkedEventIds = [];
  if (!a.linkedEventIds.includes(idB)) a.linkedEventIds.push(idB);
  if (!b.linkedEventIds.includes(idA)) b.linkedEventIds.push(idA);
  if (correlationScore != null) {
    a.correlationScore = correlationScore;
    b.correlationScore = correlationScore;
  }
  _notify(idA);
  _notify(idB);
  return { a, b };
}

// Stamp neutralisation lifecycle. Bundles 4-5 fields that were
// previously written on separate lines: outcome, neutralisedAt (also
// legacy neutralizedAt spelling — both preserved for now), the
// dispatch responsible, and the actor that pulled the trigger. Also
// sets the needsPostIncident flag if requested by the caller.
export function markNeutralised(id, { outcome = 'neutralised', at = null, byDispatchId = null, by = null, needsPostIncident = true } = {}) {
  const e = EVENTS.find(x => x.id === id);
  if (!e) return null;
  const stampIso = at || new Date().toISOString();
  e.outcome = outcome;
  e.neutralisedAt = stampIso;
  e.neutralizedAt = stampIso;   // legacy alias, kept until every reader migrates
  if (byDispatchId != null) e.neutralisedByDispatchId = byDispatchId;
  if (by != null) e.neutralizedBy = by;
  if (needsPostIncident) e.needsPostIncident = true;
  e.projectedPath = null;   // projected path no longer meaningful post-neutralisation
  _notify(id);
  return e;
}

// Record that scene command released one or more wreckage sites.
//
// The single writer of event.sceneReleases, which src/scene_lifecycle.js
// reads to stand cordon units down. Before this existed the only release
// trigger was a compressed hold timer gated to simulation, so a live
// cordon had no release path at all.
//
// APPEND-ONLY, and scoped per wreckage rather than per event. An event
// gains wreckages one kill at a time, so a single permanent event-level
// flag would dissolve every cordon formed after the first release. Each
// call adds a record; a site already released is skipped rather than
// re-stamped, because this is the audit record of an agency decision and
// ISR does not get to revise one. A call that releases nothing new
// writes nothing.
//
// `by` is the account that recorded the release, not the platform. The
// distinction is the same one cordonReleaseDecisions makes between
// 'scene-released' and 'hold-elapsed': a timer expiring is never written
// down as an agency decision.
export function recordSceneRelease(id, { by = null, roleId = null, wreckageIds = [], at = null } = {}) {
  const e = EVENTS.find(x => x.id === id);
  if (!e) return null;
  const already = releasedWreckageIds(e);
  const fresh = (wreckageIds || []).filter(w => w && !already.has(w));
  if (!fresh.length) return e;
  if (!Array.isArray(e.sceneReleases)) e.sceneReleases = [];
  e.sceneReleases.push({
    at: at || new Date().toISOString(),
    by, roleId,
    wreckageIds: fresh,
  });
  _notify(id);
  return e;
}

// Every wreckage site released on this event so far. The one place the
// sceneReleases[] shape is unpacked, so readers never re-derive it.
export function releasedWreckageIds(event) {
  const out = new Set();
  for (const r of event?.sceneReleases || []) {
    for (const w of r?.wreckageIds || []) out.add(w);
  }
  return out;
}

// Adapter-facing: record an interaction. Used by escalation_mock,
// dispatch_mock, and any real adapter that lands later. Keeps
// interactions[] lifecycle in one place so the Azure Blob WORM swap
// only needs to hook this one function.
export function recordInteraction(id, interaction) {
  const e = EVENTS.find(x => x.id === id);
  if (!e || !interaction) return null;
  if (!Array.isArray(e.interactions)) e.interactions = [];
  e.interactions.push(interaction);
  _notify(id);
  return e;
}

// Classification pipeline attaches the fused DetectionSubject.
// Replaces detection_subject.js:243 direct write. Also invalidates the
// narrative cache since the subject changed.
export function updateEventSubject(id, subject) {
  const e = EVENTS.find(x => x.id === id);
  if (!e || !subject) return null;
  e.subject = subject;
  e.narrativeCache = null;
  _notify(id);
  return e;
}

// Record a dispatch outcome on an event. Bracket-based write on
// event.dispatchOutcomes[dispatchId] previously escaped the Phase 1
// grep (nested write on an event-owned object). Semantic mutator
// gives it a first-class name and keeps the mutation inside events.js.
export function setDispatchOutcome(eventId, dispatchId, outcome) {
  const e = EVENTS.find(x => x.id === eventId);
  if (!e || !dispatchId || !outcome) return null;
  if (!e.dispatchOutcomes || typeof e.dispatchOutcomes !== 'object') {
    e.dispatchOutcomes = {};
  }
  e.dispatchOutcomes[dispatchId] = outcome;
  _notify(eventId);
  return e;
}

// Attach a post-incident report to an event. Replaces the multiple PIR
// write sites (initial creation at closeEvent, live update as linked
// events arrive, chain resolution). Single seam for anything that
// stamps a PIR onto an event.
export function attachPostIncidentReport(id, pir) {
  const e = EVENTS.find(x => x.id === id);
  if (!e) return null;
  e.postIncidentReport = pir;
  _notify(id);
  return e;
}

// Narrative + preprocessing cache management. Callers previously wrote
// null directly to invalidate. Named functions make the intent obvious
// at the callsite ("invalidateNarrativeCache(id)" reads better than
// "e.narrativeCache = null").
export function clearNarrativeCache(id) {
  const e = EVENTS.find(x => x.id === id);
  if (!e) return null;
  e.narrativeCache = null;
  // Cascade: lenses derive from the base narrative, so any base
  // invalidation also drops the archetype reframings. Prevents a
  // stale lens from being served after Agent B regenerates.
  e.narrativeLenses = {};
  _notify(id);
  return e;
}
// Explicit lens-only invalidation. Used when a specific archetype
// lens needs re-generation (e.g. archetype directive updated) without
// dropping the base narrative. Called by main.js if we ever expose a
// "regenerate lens" affordance in the UI.
export function clearNarrativeLenses(id, archetype = null) {
  const e = EVENTS.find(x => x.id === id);
  if (!e) return null;
  if (archetype) {
    if (e.narrativeLenses) delete e.narrativeLenses[archetype];
  } else {
    e.narrativeLenses = {};
  }
  _notify(id);
  return e;
}
export function setNarrativeCache(id, cache) {
  const e = EVENTS.find(x => x.id === id);
  if (!e) return null;
  e.narrativeCache = cache;
  _notify(id);
  return e;
}
// The model's reading of whether concurrent tracks at this event's site
// look coordinated: { text, confidence: 'low'|'medium'|'high',
// modelVersion }. ASSESSED tier, so it is stored beside the event and
// never folded into linkedEventIds, which records only what the
// deterministic correlator established. Nothing calls this yet; it is
// the seam a structured inference answer lands through. The panel
// validates the shape on read (coordinationReadingFor), so a malformed
// reading renders as "not assessed" rather than as a verdict.
export function setCoordinationReading(id, reading) {
  const e = EVENTS.find(x => x.id === id);
  if (!e) return null;
  e.coordinationReading = reading || null;
  _notify(id);
  return e;
}
export function clearPreprocessedCache(id) {
  const e = EVENTS.find(x => x.id === id);
  if (!e) return null;
  e._preprocessed = null;
  _notify(id);
  return e;
}
export function setPreprocessedCache(id, preprocessed) {
  const e = EVENTS.find(x => x.id === id);
  if (!e) return null;
  e._preprocessed = preprocessed;
  _notify(id);
  return e;
}
