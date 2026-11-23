# Event history store: how a case's history is kept, and what each reader receives

Decided with Lucas 2026-11-16, built 2026-11-23. The browser store is live.
The Azure store is a placeholder with its contract written down, so the day
the backend exists it is filled in, not designed again.

## Where it stands

| | State |
|---|---|
| Who sees which case | Solved. `visibleEvents()` / `_visibleToActor()` in `src/events.js`: an operator sees its own tenant, a receiver sees cases it is on, admin sees all |
| Company and site on every case | Solved. `tenantId` is stamped at creation |
| Case history after a reload | **Solved in the browser.** Every closed case, with everything on it, is saved in IndexedDB and restored into the ledger at boot |
| What each reader receives | **Solved.** One projection, `src/event_record.js`, applied in the browser today and by the server tomorrow |
| History shared between machines | Waits for the Azure backend. An operator and its receivers sit on different machines, so shared history needs a server |
| Open cases | Not saved yet. An open case is a live track, and a track cannot resume after a reload. Second step, with the live feed on the backend |
| Flight recordings | Kept in the browser (IndexedDB, `src/recording_store.js`), unchanged |

## The seam

```
src/event_record.js   pure: the stored form of a case, and the reader projection
src/event_store.js    the seam, the backends, and the wiring into events.js
```

Three calls. Screens never call them: they keep reading `EVENTS` through
`visibleEvents()`, and the store merges restored cases into `EVENTS` at boot.

```
saveEvent(event)        the whole case, whoever is signed in
listEvents(actor)       every stored case this reader may receive, each in its version
getEvent(id, actor)     one case, or null
```

| Backend | Where data lives | Who projects for the reader |
|---|---|---|
| `BrowserEventStore` | IndexedDB `isr_events`, same pattern as `recording_store.js`, nothing ever evicted on its own | the client, `projectForReader` |
| `AzureEventStore` | the Event API, placeholder until Azure sign-in exists | the server, from the sign-in token, with the same `projectForReader`. The client filter stays as a second check |

Selection: `VITE_EVENT_STORE=browser|azure`, with `VITE_EVENT_API_URL` for the
Azure one. No env set means the browser store.

## Data flow

```mermaid
flowchart LR
  A[closeEvent, and every later change to a closed case] --> B[event_store listener, 500 ms debounce]
  B --> C[saveEvent: toRecord of the whole case, read through getEventForEngine]
  C --> D{store}
  D -->|browser| E[(IndexedDB isr_events)]
  D -->|azure| F[Event API]
  F --> G[(Database, Denmark region)]
  H[boot, after the precedent index] --> I[restoreStoredEvents]
  I --> J[listEvents for the signed-in account]
  J --> K[fromRecord, then addEvent into EVENTS, before the first render]
```

1. **Write.** A case is saved the moment it closes and again on every later
   change to it (a receiver's reply, a scene release, a report chain). The
   store reads the case through `getEventForEngine`, never through the
   signed-in filter, so the record is the same whoever was watching. On
   `pagehide` every pending save is flushed.
2. **Record.** `toRecord` keeps every field of the case except engine state
   (top-level fields starting with `_`), functions and Cesium handles, which
   are left out and logged once. Maps and Sets are encoded. The record is
   stamped with `recordMeta.schemaVersion` and `savedAt`.
3. **Read.** At boot, after the precedent index and before the first render,
   `restoreStoredEvents` lists the cases the signed-in account may receive and
   adds each through `addEvent`, so tenant stamps, defaults and listeners apply
   as for any other case. Cases already in `EVENTS` are left alone. Today's ids
   are reserved (`reserveEventIdSuffix` in `events.js`) so a new case never
   reuses a stored id after a reload.
4. **Wipe.** Only the explicit `__isr_clearAllSimData()` (or `'events'`) clears
   the store. Nothing else deletes a record.

## What each reader receives

The projection is not a new policy. It is the platform's one existing rule,
`chapterVisibilityFor` in `src/visibility.js`, applied to every item on the
case that a role holds, with the real roles, destinations and ownership tables.

| Reader | Receives |
|---|---|
| Admin | the whole record |
| Operator | its own tenant's cases, in full, except items held by a compartmented branch (intelligence, forensic) which arrive as presence only, exactly as its report chapters read today |
| Receiver | cases it is on. Its own escalations, replies, assessments and assets in full. Other agencies' items in full when their branch is open (the platform's default), presence only when compartmented |
| Anyone else | nothing |

Presence only means who, when, status and whether a reply exists. No message,
no assessment, no reply text, no asset position. Every projected record lists
what was withheld in `recordMeta.redactions`.

A reader who holds an item always reads it in full: the sender of an
escalation, the agency it went to, the owner of a dispatched asset, either party
to an interaction.

Two rules are not derivable from existing code and are flagged for Lucas
(2026-11-23):

1. **Notes** are the operator's case log. They travel to the operator's tenant
   and to admin, not to receivers, whose console has never shown them. The
   receiver's record carries `notesWithheld` with the count.
2. **Narrative lenses** are written per receiver archetype. A receiver gets the
   lens for its own archetype(s) only.

## What the Azure setup must provide

- A database in a Danish or EU region, per the Azure-first rule.
- Sign-in tokens carrying `tenantId`, `kind` (admin, operator, receiver),
  `roleId` and `destinationIds`, so the server builds the same actor the
  client builds in `actorFromRole`.
- An Event API matching `AzureEventStore`: `PUT /events/:id` with the full
  record, `GET /events` and `GET /events/:id` returning records already
  projected for the token's actor with `projectForReader` and the four
  functions in `PROJECTION_DEPS` (`_visibleToActor`, `chapterVisibilityFor`,
  a role lookup, `ownerRoleIdForDestination`). `event_record.js` has no
  imports, so the server runs the same file.
- `getSessionToken()` in `event_store.js` replaced by the real session.
- Blob storage for recordings, next to the cases, with the same seam.

## Open decisions for Lucas

1. The two flagged rules above (notes, lenses).
2. The starting history per site: seed each site from its manifest, or drop
   the seven hardcoded cases and let real use fill it. Either way the two
   Esbjerg seeds already moved to Aarhus.
3. Saving open cases (crash safety and multi-machine live view), once the
   backend holds the live feed.
4. Annulling a case from history (`annul-history`) today removes it from the
   precedent index only. The case itself stays in the store. Whether an
   annulment is a flag on the record is a doctrine question.

## Done means

- Close a case, reload, sign in again: it is in the ledger and History, for the
  right accounts only, with everything that happened on it. Done in the browser.
- An operator never receives another tenant's cases from the server, checked by
  a gate against the API, not only the client filter. Waits for the API.
- `check:event-store` holds the round trip, the projection against the real
  role tables, the seam and the wiring. It runs in CI.
