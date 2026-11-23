// ═══════════════════════════════════════════════════════════════════
// Event record: the stored form of a case, and the version each reader
// is cleared to receive
// ───────────────────────────────────────────────────────────────────
// Lucas, 2026-11-23: the history of a case, with everything that
// happened on it, must survive a reload and travel to each reader in
// the version that reader may see. Receivers read their own
// escalations and what the case shared with them, never another
// branch's internal material.
//
// Pure module: no storage, no DOM, no Cesium. It runs in the browser
// and unchanged on the server, so the Azure Event API applies exactly
// the rule the client applies (docs/event-history-store.md).
//
// Three jobs:
//   toRecord(event)       the live event as a JSON-safe record
//   fromRecord(record)    the record back into the shape addEvent takes
//   projectForReader(record, actor, deps)
//                         the record as one reader may receive it
//
// The redaction policy is NOT defined here. It is the platform's one
// existing policy, chapterVisibilityFor in src/visibility.js, applied
// to every item on the case that a role holds. Nothing is stricter or
// looser than what the report chapters already do:
//   FULL     the item as written
//   SUMMARY  presence only (who, when, status), no message, assessment,
//            reply text or asset position
//   HIDDEN   the item is left out (no rule returns it today)
// A reader who holds an item (sent it, received it, owns the asset)
// always reads it in full.
//
// Two rules are not derivable from existing code and are written here
// for Lucas to confirm (flagged 2026-11-23):
//   1. notes are the operator's own case log. They travel to the
//      operator's tenant and to admin, not to receivers, whose console
//      has never shown them.
//   2. a receiver receives the narrative lens written for its own
//      archetype(s), not the lenses written for other archetypes.
// ═══════════════════════════════════════════════════════════════════

export const EVENT_RECORD_SCHEMA_VERSION = 1;

const _isPlain = (v) => {
  const p = Object.getPrototypeOf(v);
  return p === Object.prototype || p === null;
};

// ── Encoding ─────────────────────────────────────────────────────

function _enc(v, path, onDrop) {
  if (v === null) return null;
  const t = typeof v;
  if (t === 'string' || t === 'boolean') return v;
  if (t === 'number') return Number.isFinite(v) ? v : null;
  if (t === 'undefined' || t === 'function' || t === 'symbol' || t === 'bigint') {
    if (t !== 'undefined') onDrop?.(path, t);
    return undefined;
  }
  if (Array.isArray(v)) return v.map((x, i) => { const e = _enc(x, `${path}[${i}]`, onDrop); return e === undefined ? null : e; });
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : v.toISOString();
  if (v instanceof Map) {
    const out = [];
    for (const [k, val] of v) {
      const ek = _enc(k, `${path}{key}`, onDrop);
      const ev = _enc(val, `${path}{${String(k)}}`, onDrop);
      if (ek !== undefined) out.push([ek, ev === undefined ? null : ev]);
    }
    return { $map: out };
  }
  if (v instanceof Set) {
    return { $set: [...v].map((x) => _enc(x, `${path}{set}`, onDrop)).filter((x) => x !== undefined) };
  }
  if (!_isPlain(v)) { onDrop?.(path, v.constructor?.name || 'object'); return undefined; }
  const out = {};
  for (const k of Object.keys(v)) {
    const e = _enc(v[k], `${path}.${k}`, onDrop);
    if (e !== undefined) out[k] = e;
  }
  return out;
}

/**
 * The live event as a JSON-safe record.
 * Top-level fields starting with "_" are engine state (coverage maps,
 * caches, transition logs), never part of the record. Nested fields
 * such as an escalation's _schemaVersion are kept. Maps and Sets are
 * encoded, functions and non-plain objects (Cesium handles) are left
 * out and reported through onDrop(path, kind).
 */
export function toRecord(event, { onDrop = null, now = new Date().toISOString() } = {}) {
  if (!event || typeof event !== 'object' || !event.id) return null;
  const record = {};
  for (const k of Object.keys(event)) {
    if (k.startsWith('_') || k === 'recordMeta') continue;
    const e = _enc(event[k], k, onDrop);
    if (e !== undefined) record[k] = e;
  }
  record.recordMeta = { schemaVersion: EVENT_RECORD_SCHEMA_VERSION, savedAt: now };
  return record;
}

// ── Decoding ─────────────────────────────────────────────────────

function _dec(v) {
  if (v === null || typeof v !== 'object') return v;
  if (Array.isArray(v)) return v.map(_dec);
  const keys = Object.keys(v);
  if (keys.length === 1 && keys[0] === '$map' && Array.isArray(v.$map)) return new Map(v.$map.map(([k, val]) => [_dec(k), _dec(val)]));
  if (keys.length === 1 && keys[0] === '$set' && Array.isArray(v.$set)) return new Set(v.$set.map(_dec));
  const out = {};
  for (const k of keys) out[k] = _dec(v[k]);
  return out;
}

/** The record back into the shape addEvent takes. */
export function fromRecord(record) {
  if (!record || typeof record !== 'object' || !record.id) return null;
  const out = {};
  for (const k of Object.keys(record)) {
    if (k === 'recordMeta') continue;
    out[k] = _dec(record[k]);
  }
  return out;
}

// ── Reader projection ───────────────────────────────────────────

const FULL = 'full';
const SUMMARY = 'summary';
const HIDDEN = 'hidden';

const _pick = (obj, keys) => {
  const out = {};
  for (const k of keys) if (obj[k] !== undefined) out[k] = obj[k];
  return out;
};

// Presence shape of each role-held item. These are the fields the
// Incident Report already shows every reader (post_incident_report.js
// _mapEscalations, dispatch rows, timeline), so a SUMMARY reader loses
// nothing it could read today and gains nothing it could not.
const ESCALATION_PRESENCE = ['_schemaVersion', 'id', 'destinationId', 'initiatedAt', 'initiatedBy', 'initiatedByRoleId', 'payload',
  'status', 'statusHistory', 'overdue', 'overdueAt', 'progressStatus', 'progressHistory', 'blockedReason', 'dispatchesTriggered'];
const DISPATCH_PRESENCE = ['dispatchId', 'groupId', 'memberIndex', 'memberCount', 'variantId', 'assetId', 'assetName', 'groupName', 'kind',
  'archetype', 'state', 'dispatchedTs', 'dispatchedAt', 'ownerRoleId', 'viaRequestFromRoleId', 'rtbCompleted', 'cordonReleasedAt', 'cordonReleaseReason'];
const INTERACTION_PRESENCE = ['id', 'timestamp', 'flow', 'from_role_id', 'to_role_id', 'ackStatus', 'ackedAt', 'ackedBy'];
const ACK_PRESENCE = ['destinationId', 'destinationName', 'receivedAt'];

/**
 * The record as one reader may receive it, or null when the reader is
 * not on the case at all.
 *
 * @param {object} record   a stored record (toRecord output)
 * @param {object|null} actor  events.js actor: {kind, roleId, tenantId?, destinationIds?, isAdminBypass?}
 * @param {object} deps  the platform's own rules, injected so this file
 *   has no imports and the server can pass the same functions:
 *   visibleToActor(event, actor)            events.js _visibleToActor
 *   chapterVisibilityFor(viewer, role, ev)  visibility.js
 *   roleById(id)                            a RECEIVERS/OPERATORS/ADMIN entry or null
 *   ownerRoleIdForDestination(destId)       agency_ownership.js
 */
export function projectForReader(record, actor, deps) {
  for (const k of ['visibleToActor', 'chapterVisibilityFor', 'roleById', 'ownerRoleIdForDestination']) {
    if (typeof deps?.[k] !== 'function') throw new Error(`projectForReader: deps.${k} is required`);
  }
  const event = fromRecord(record);
  if (!event) return null;
  if (!deps.visibleToActor(event, actor)) return null;

  const copy = JSON.parse(JSON.stringify(record));
  copy.recordMeta = { ...(copy.recordMeta || {}), readerKind: actor?.kind || 'none', readerRoleId: actor?.roleId || null, redactions: [] };
  if (!actor || actor.kind === 'admin' || actor.isAdminBypass) return copy;

  const viewer = deps.roleById(actor.roleId) || null;
  const myDests = new Set(actor.destinationIds || []);
  const held = (ids) => ids.map((id) => (id ? deps.roleById(id) : null)).filter(Boolean);
  const isMine = (holderIds, destIds = []) =>
    holderIds.includes(actor.roleId) || destIds.some((d) => d && (myDests.has(d) || d === actor.roleId));
  // The reader's level on an item held by these roles: FULL when the
  // reader holds it, else the most restrictive chapter level across
  // its holders. Unknown ids (null, 'system') hold nothing.
  const levelFor = (holderIds, destIds = []) => {
    if (isMine(holderIds, destIds)) return FULL;
    const roles = held(holderIds);
    if (!roles.length) return FULL;
    let level = FULL;
    for (const r of roles) {
      const l = deps.chapterVisibilityFor(viewer, r, event);
      if (l === HIDDEN) return HIDDEN;
      if (l === SUMMARY) level = SUMMARY;
    }
    return level;
  };
  const redact = (what) => { if (!copy.recordMeta.redactions.includes(what)) copy.recordMeta.redactions.push(what); };

  // Escalations: held by the recipient's owner role and the sender.
  if (Array.isArray(copy.escalations)) {
    copy.escalations = copy.escalations.map((r) => {
      const owner = deps.ownerRoleIdForDestination(r.destinationId);
      const level = levelFor([owner, r.initiatedByRoleId, r.assessmentPackage?.requesterRoleId].filter(Boolean), [r.destinationId]);
      if (level === FULL) return r;
      if (level === HIDDEN) return null;
      redact('escalations');
      return { ..._pick(r, ESCALATION_PRESENCE), responded: !!(r.response || (Array.isArray(r.responses) && r.responses.length)), redacted: 'tenant-boundary' };
    }).filter(Boolean);
  }

  // Dispatches: held by the owning role and the role that asked for it.
  const summarisedDispatchIds = new Set();
  if (Array.isArray(copy.counterDispatches)) {
    copy.counterDispatches = copy.counterDispatches.map((d) => {
      const level = levelFor([d.ownerRoleId, d.viaRequestFromRoleId].filter(Boolean));
      if (level === FULL) return d;
      if (level === HIDDEN) return null;
      redact('counterDispatches');
      if (d.dispatchId) summarisedDispatchIds.add(d.dispatchId);
      return { ..._pick(d, DISPATCH_PRESENCE), redacted: 'tenant-boundary' };
    }).filter(Boolean);
  }
  if (copy.dispatchOutcomes && typeof copy.dispatchOutcomes === 'object') {
    for (const id of summarisedDispatchIds) {
      const o = copy.dispatchOutcomes[id];
      if (o && typeof o === 'object') copy.dispatchOutcomes[id] = _pick(o, ['outcomeLabel', 'outcome', 'at']);
    }
  }

  // Interactions: held by both parties.
  if (Array.isArray(copy.interactions)) {
    copy.interactions = copy.interactions.map((i) => {
      const level = levelFor([i.from_role_id, i.to_role_id].filter((x) => x && x !== 'system'));
      if (level === FULL) return i;
      if (level === HIDDEN) return null;
      redact('interactions');
      return { ..._pick(i, INTERACTION_PRESENCE), redacted: 'tenant-boundary' };
    }).filter(Boolean);
  }

  // The embedded report repeats reply text per destination.
  if (copy.postIncidentReport && Array.isArray(copy.postIncidentReport.acknowledgments)) {
    copy.postIncidentReport.acknowledgments = copy.postIncidentReport.acknowledgments.map((a) => {
      const level = levelFor([deps.ownerRoleIdForDestination(a.destinationId)].filter(Boolean), [a.destinationId]);
      if (level === FULL) return a;
      if (level === HIDDEN) return null;
      redact('postIncidentReport.acknowledgments');
      return { ..._pick(a, ACK_PRESENCE), redacted: 'tenant-boundary' };
    }).filter(Boolean);
  }

  if (actor.kind === 'receiver') {
    // Rule 1 (flagged): the operator's case log stays in its tenant.
    if (Array.isArray(copy.notes) && copy.notes.length) {
      copy.notesWithheld = copy.notes.length;
      copy.notes = [];
      redact('notes');
    }
    // Rule 2 (flagged): only the lens written for this reader.
    if (copy.narrativeLenses && typeof copy.narrativeLenses === 'object') {
      const mine = new Set([viewer?.archetype, ...(viewer?.secondaryArchetypes || [])].filter(Boolean));
      const kept = {};
      for (const k of Object.keys(copy.narrativeLenses)) if (mine.has(k)) kept[k] = copy.narrativeLenses[k];
      if (Object.keys(kept).length !== Object.keys(copy.narrativeLenses).length) redact('narrativeLenses');
      copy.narrativeLenses = kept;
    }
  }
  return copy;
}
