// ═══════════════════════════════════════════════════════════════════
// Event store: where a case's history lives, and how it comes back
// ───────────────────────────────────────────────────────────────────
// docs/event-history-store.md, decided with Lucas 2026-11-16, built
// 2026-11-23. One seam, three calls, two homes:
//
//   saveEvent(event)        the whole case, whoever is signed in
//   listEvents(actor)       every stored case this reader may receive,
//                           each in the version it is cleared for
//   getEvent(id, actor)     one case, or null
//
//   BrowserEventStore       IndexedDB, same pattern as recording_store.js.
//                           Nothing is ever evicted automatically.
//   AzureEventStore         the Event API. The server derives the reader
//                           from the sign-in token and projects with the
//                           same event_record.js rule. Placeholder until
//                           Azure sign-in exists: it needs a token.
//
// Selection: VITE_EVENT_STORE = browser (default) | azure, with
// VITE_EVENT_API_URL for azure. No env set means the browser store.
//
// What is saved: a case the moment it closes, and again on every later
// change to it (a receiver's reply, a scene release, a report chain).
// Open cases are not saved yet: an open case is a live track, and a
// track cannot resume after a reload. That is the second step in the
// plan, taken when the backend holds the live feed.
//
// The store reads the case through getEventForEngine, never through
// the signed-in filter: the record must be the same whoever was
// watching when it closed (sim independent of viewer).
//
// Screens never call this module. They keep reading EVENTS through
// visibleEvents(); restoreStoredEvents() merges stored cases into
// EVENTS at boot through addEvent, so every existing filter and render
// applies unchanged.
// ═══════════════════════════════════════════════════════════════════
import { EVENTS, addEvent, getEventForEngine, onSelectionChange, getCurrentActor, _visibleToActor, reserveEventIdSuffix } from './events.js';
import { chapterVisibilityFor } from './visibility.js';
import { ACCOUNTS } from './roles.js';
import { ownerRoleIdForDestination } from './agency_ownership.js';
import { toRecord, fromRecord, projectForReader } from './event_record.js';

export const EVENT_STORE_DB = 'isr_events';
export const EVENT_STORE_DB_VERSION = 1;
export const EVENT_STORE_OBJECTS = 'events';

const _env = (k) => { try { return import.meta.env?.[k] || ''; } catch (_) { return ''; } };

// The platform's own rules, handed to the projection. The server hands
// it the same four functions.
const _roleById = (id) => ACCOUNTS.find((a) => a.id === id) || null;
export const PROJECTION_DEPS = Object.freeze({
  visibleToActor: _visibleToActor,
  chapterVisibilityFor,
  roleById: _roleById,
  ownerRoleIdForDestination,
});

// ── Backends ────────────────────────────────────────────────────
// Each holds full records keyed by id: put(record), get(id), all(), clear().

export class MemoryEventStore {
  constructor() { this.kind = 'memory'; this._m = new Map(); }
  async put(record) { this._m.set(record.id, record); }
  async get(id) { return this._m.get(id) || null; }
  async all() { return [...this._m.values()]; }
  async clear() { this._m.clear(); return true; }
}

export class BrowserEventStore {
  constructor() { this.kind = 'browser'; this._db = null; }
  _open() {
    if (this._db) return this._db;
    this._db = new Promise((resolve, reject) => {
      if (typeof indexedDB === 'undefined') { reject(new Error('IndexedDB not available')); return; }
      const req = indexedDB.open(EVENT_STORE_DB, EVENT_STORE_DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(EVENT_STORE_OBJECTS)) db.createObjectStore(EVENT_STORE_OBJECTS, { keyPath: 'id' });
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error || new Error('IDB open failed'));
      req.onblocked = () => reject(new Error('IDB open blocked'));
    });
    return this._db;
  }
  async _store(mode) { return (await this._open()).transaction(EVENT_STORE_OBJECTS, mode).objectStore(EVENT_STORE_OBJECTS); }
  _req(req) { return new Promise((res, rej) => { req.onsuccess = () => res(req.result); req.onerror = () => rej(req.error); }); }
  async put(record) { await this._req((await this._store('readwrite')).put(record)); }
  async get(id) { return (await this._req((await this._store('readonly')).get(id))) || null; }
  async all() { return (await this._req((await this._store('readonly')).getAll())) || []; }
  // Only ever called by the operator's explicit __isr_clearAllSimData.
  async clear() { await this._req((await this._store('readwrite')).clear()); return true; }
}

// PLACEHOLDER until Azure sign-in exists. The API contract it expects
// is in docs/event-history-store.md: the server stores the full
// record, derives the reader from the token and returns records
// already projected with projectForReader and these same deps.
export class AzureEventStore {
  constructor({ apiUrl, getToken }) { this.kind = 'azure'; this.apiUrl = String(apiUrl || '').replace(/\/$/, ''); this.getToken = getToken; this.projectsServerSide = true; }
  async _headers() {
    const token = await this.getToken?.();
    if (!token) throw new Error('AzureEventStore: no sign-in token. Azure sign-in is not set up yet.');
    return { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` };
  }
  async put(record) {
    const r = await fetch(`${this.apiUrl}/events/${encodeURIComponent(record.id)}`, { method: 'PUT', headers: await this._headers(), body: JSON.stringify(record) });
    if (!r.ok) throw new Error(`AzureEventStore: save ${record.id} failed, HTTP ${r.status}`);
  }
  async get(id) {
    const r = await fetch(`${this.apiUrl}/events/${encodeURIComponent(id)}`, { headers: await this._headers() });
    if (r.status === 404) return null;
    if (!r.ok) throw new Error(`AzureEventStore: get ${id} failed, HTTP ${r.status}`);
    return r.json();
  }
  async all() {
    const r = await fetch(`${this.apiUrl}/events`, { headers: await this._headers() });
    if (!r.ok) throw new Error(`AzureEventStore: list failed, HTTP ${r.status}`);
    return r.json();
  }
  // History is never wiped on the server from a client.
  async clear() { return false; }
}

// PLACEHOLDER for the Azure session. Returns the sign-in token once
// Azure auth exists; null until then, so AzureEventStore refuses to run.
export async function getSessionToken() { return null; }

export function createEventStore({ env = _env } = {}) {
  const choice = (env('VITE_EVENT_STORE') || 'browser').toLowerCase();
  if (choice === 'azure') {
    const apiUrl = env('VITE_EVENT_API_URL');
    if (apiUrl) return new AzureEventStore({ apiUrl, getToken: getSessionToken });
    console.error('[event_store] VITE_EVENT_STORE=azure but VITE_EVENT_API_URL is empty. Using the browser store so the platform runs; fix the environment.');
  } else if (choice === 'memory') {
    return new MemoryEventStore();
  }
  return new BrowserEventStore();
}

let _store = null;
export function eventStore() { if (!_store) _store = createEventStore(); return _store; }
/** Tests only: swap the backend. */
export function _setEventStoreForTests(store) { _store = store; }

// ── The seam ────────────────────────────────────────────────────

const _droppedLogged = new Set();
/** Save the whole case, whoever is signed in. */
export async function saveEvent(event) {
  if (!event?.id) return null;
  const record = toRecord(event, {
    onDrop: (path, kind) => {
      const key = `${event.id}:${path}`;
      if (_droppedLogged.has(key)) return;
      _droppedLogged.add(key);
      console.warn(`[event_store] ${event.id}: field ${path} (${kind}) is not storable and was left out of the record`);
    },
  });
  if (!record) return null;
  await eventStore().put(record);
  return record;
}

/** Every stored case this reader may receive, each as the reader may see it. */
export async function listEvents(actor = getCurrentActor()) {
  const store = eventStore();
  const records = await store.all();
  if (store.projectsServerSide) return records;
  return records.map((r) => projectForReader(r, actor, PROJECTION_DEPS)).filter(Boolean);
}

/** One stored case for this reader, or null. */
export async function getEvent(id, actor = getCurrentActor()) {
  const store = eventStore();
  const record = await store.get(id);
  if (!record) return null;
  if (store.projectsServerSide) return record;
  return projectForReader(record, actor, PROJECTION_DEPS);
}

/** Explicit wipe, from __isr_clearAllSimData only. */
export async function clearEventStore() { return eventStore().clear(); }

// ── Wiring ──────────────────────────────────────────────────────

export const PERSIST_WHEN = (event) => event?.status === 'closed';

let _detach = null;
const _pending = new Map();   // id -> timer
const _saved = new Set();     // ids saved this session, re-saved on pagehide

/**
 * Save every case the moment it closes and on every later change.
 * Returns the detach function.
 */
export function attachEventStore({ debounceMs = 500 } = {}) {
  if (_detach) return _detach;
  const flush = (id) => {
    _pending.delete(id);
    const e = getEventForEngine(id);
    if (!PERSIST_WHEN(e)) return;
    saveEvent(e).then(() => _saved.add(id)).catch((err) => console.error(`[event_store] save failed for ${id}`, err));
  };
  const off = onSelectionChange((id) => {
    if (!id) return;                       // account switch, not a case change
    const e = getEventForEngine(id);
    if (!PERSIST_WHEN(e)) return;
    if (_pending.has(id)) clearTimeout(_pending.get(id));
    _pending.set(id, setTimeout(() => flush(id), debounceMs));
  });
  const onHide = () => {
    for (const id of [..._pending.keys()]) { clearTimeout(_pending.get(id)); flush(id); }
    for (const id of _saved) { const e = getEventForEngine(id); if (PERSIST_WHEN(e)) saveEvent(e).catch(() => {}); }
  };
  if (typeof window !== 'undefined') window.addEventListener('pagehide', onHide);
  _detach = () => {
    off();
    if (typeof window !== 'undefined') window.removeEventListener('pagehide', onHide);
    for (const t of _pending.values()) clearTimeout(t);
    _pending.clear();
    _detach = null;
  };
  return _detach;
}

/**
 * Merge the stored cases this reader may receive into EVENTS, through
 * addEvent so every stamp, default and listener applies as for any
 * other case. Cases already in EVENTS (seeds, or a second call) are
 * left alone. Today's ids are reserved so a new case never reuses a
 * stored id. Returns how many were added.
 */
export async function restoreStoredEvents(actor = getCurrentActor()) {
  const records = await listEvents(actor);
  let added = 0;
  for (const record of records) {
    reserveEventIdSuffix(record.id);
    if (EVENTS.some((e) => e.id === record.id)) continue;
    const event = fromRecord(record);
    if (!event) continue;
    addEvent(event);
    added++;
  }
  return added;
}
