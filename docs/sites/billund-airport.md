# Billund Airport · flow reference

| Field | Value |
|---|---|
| Site ID | `billund` |
| Label | Billund Airport / Billund Lufthavn |
| Code | BLL (IATA) / EKBI (ICAO) |
| Tenant | `op-billund-airport` (planned, tenant onboarding queued) |
| Onboarded | 2026-09 (seed) — customer contract still closing |
| Site type | airport |
| Operating mode | live (sensors already deployed via seed data), operator tenant activation pending contract close |

Site seed data is already registered in `sites/billund.yaml` (14 sensors online, tenant + coordinates + boundary configured). The 7-step config-only add claim held — the platform picked up Billund as a fully-configured site the moment the seed manifest landed, with no code changes. What remains is the CUSTOMER-SIDE onboarding (contract close, tenant users, real-world sensor commissioning at the physical airport). This doc describes the flow as it will operate once the customer tenant is live.

## 1. Overview

Billund Airport is Denmark's second international airport, ~4 million annual passengers, primary base for Sun-Air + charter airlines, adjacent to LEGOLAND theme park (safety-critical proximity). Class D controlled airspace up to 4500 ft AGL. Runway 09/27 is single-runway operations. The ISR C2 platform will watch airspace surrounding the airport perimeter for drone activity similar to CPH's profile, with two distinctions: (a) LEGOLAND proximity elevates public-safety concern for any low-alt drone incident, (b) charter airline schedule sensitivity means shorter tolerance for schedule disruption.

Normal operations: ~200 movements/day. Runway 09 is primary; 27 is reverse-wind alternate. Coordination with ATC on 118.500 MHz.

Sensor deployment in the manifest: 14 multi-modality nodes (radiofrequency, acoustics, visual on one board), thirteen Model 1 and the Model 2 core on the control tower, laid out below. The real test setup agreed with the airport is separate, smaller, and kept out of the repo under the NDA.

## 2. Sensor layout

14 nodes, `BLL-N01` to `BLL-N14`, numbered west to east, computed 2026-12-11 with `scripts/three-eye-solver.py` against the three-eye policy: every point inside the boundary is within 1000 m of at least three nodes. This is the second pass of the day. The first (15 nodes) had five ground nodes on the grass between the taxiways, 370 to 600 m inside the fence, and one 53 m from the parked A380 on the south apron; Lucas sent the nodes out to the perimeter and the one by the aircraft away. Before that, the hand-drawn 19 node grid of 2026-09 gave dual coverage only and put five nodes on or beside the 09/27 centreline. The constraints:

- At the fence: every ground node within 75 m of the fence (`--depth 75`) and 25 m inside it. The eight ground nodes stand 31 to 73 m in. A roof may be anywhere inside, since a building is a place to stand wherever it is.
- No ground node within 300 m of the runway centreline (the ICAO Annex 14 strip is 140 m), 60 m of a taxiway centreline, 20 m of an apron or 60 m of the A380 stand. Lines and aprons come from the OSM `aeroway` ways; the solver's `--exclude` input.
- Roofs where a roof does the job: the nodes are flat boxes whose camera cannot tilt up, so each stands on something. Every building over 150 m2 inside the fence was offered (`--roofs`); six nodes landed on roofs, including the control tower, which is seeded as the core node (`--seed`). The other eight are ground positions that need a post or a stand.
- Inside the fence, every one. No outside band was offered.
- 500 m minimum separation (closest pair 509 m) and 25 m inside the fence, as at every site.

| Node | Lat | Lon | Stands on | Fence | Runway centreline |
|---|---|---|---|---|---|
| BLL-N01 | 55.73755 | 9.12931 | West hangar roof | 137 m | 311 m |
| BLL-N02 | 55.74335 | 9.13552 | North-west hangar roof | 91 m | 393 m |
| BLL-N03 | 55.73590 | 9.13928 | Building roof, south cargo area | 164 m | 447 m |
| BLL-N04 | 55.74823 | 9.14428 | Ground, north-west fence by the P1 car park | 32 m | 906 m |
| BLL-N05 | 55.73624 | 9.14753 | Hangar roof, south side west of the cargo apron | 251 m | 438 m |
| BLL-N06 | 55.74583 | 9.15130 | Building roof beside the terminal, landside | 294 m | 615 m |
| BLL-N07 | 55.73453 | 9.15784 | Ground, south fence east of the cargo area | 67 m | 663 m |
| BLL-N08 | 55.74778 | 9.15864 | Ground, north fence by the P9 car park | 69 m | 807 m |
| BLL-N09 (Core) | 55.73756 | 9.16729 | Control tower | 151 m | 359 m |
| BLL-N10 | 55.74643 | 9.17340 | Ground, north-east fence | 73 m | 606 m |
| BLL-N11 | 55.73835 | 9.17580 | Ground, south-east fence | 32 m | 301 m |
| BLL-N12 | 55.74531 | 9.18138 | Ground, north-east fence, east protrusion | 37 m | 453 m |
| BLL-N13 | 55.73857 | 9.18417 | Ground, east protrusion, south fence | 31 m | 334 m |
| BLL-N14 | 55.74307 | 9.18856 | Ground, east end, runway 27 side | 69 m | 474 m |

Nearest ground node to a taxiway centreline: 232 m (BLL-N07); to an apron edge: 258 m. Three roof nodes sit closer to a taxiway than 60 m (BLL-N01 25 m, BLL-N02 29 m, BLL-N05 53 m), which is allowed for a roof: the building already stands there. The parked A380 on the south apron (`src/static_aircraft.js`, 55.737268, 9.154616) is 366 m from the nearest node, BLL-N07. Verified against the nodes as written (`--verify`): 100% of the site at three or more eyes, worst point 3. The platform draws every dot at ground height; a roof node's real height is the building's and is not in the manifest (no height data for these roofs).

**Blind spots:** west sector towards LEGOLAND (~200° arc bearing 220°-320°) has degraded coverage due to LEGOLAND's tall structures. LEGOLAND is 2km SW — this matters because low-alt drone activity there is exactly the public-safety scenario we care about.

**Scenario seeds:** the nine Billund scenarios in `src/drones.js` list contributing sensors as seed values. They were re-seeded 2026-12-11 to the new nodes nearest each scenario's entry; the live geometry (P68) overwrites them once the sim runs.

**Coverage gap coordination with LEGOLAND security:** ongoing conversation about placing an additional sensor at LEGOLAND perimeter to close the western gap. TBD contract structure.

## 3. Domain scope + operating mode

- **Domain scope:** `[aviation, ground]`
- **Operating mode:** sim initially (before sensor deployment), mixed once phase-1 sensors online, live once phase-2 complete
- **Airspace regulator:** Trafikstyrelsen
- **Public-safety context:** LEGOLAND proximity — factor in every case-file emphasis

## 4. Default cascade recipients

| Event shape | Recipients | Rationale |
|---|---|---|
| Any hostile | pet, fe, politi-sydostjyl | Intel + local politikreds (Sydøstjylland) |
| Hostile + high threat | + forsvarskmd, rigspoliti, beredskab, agency-traf | National command + emergency + NOTAM |
| Low-altitude event near LEGOLAND (< 500m from park boundary) | + kom-billund (kommune SOC) | Public safety broadcast + park evacuation coordination |
| Cruise / missile signature | + flv-karup, flv-skrydstrup | Airspace intercept |
| Cyber signature | + rigspoliti-nc3, cert-dkcert | Forensic + cyber attribution |

Always-observers: `agency-traf`.

## 5. Cascade tree for common event shapes

### Low-altitude drone near LEGOLAND

```mermaid
flowchart TD
  E["Low-alt drone detected<br/>bearing 240°, altitude 60m, 1.5km from LEGOLAND"]
  E --> AUTO["Auto-observers"]
  AUTO --> TRAF[agency-traf<br/>Trafikstyrelsen]
  AUTO --> PET
  AUTO --> FE
  E --> OPS[Site operator]
  OPS -->|cascade LEGOLAND proximity| KOM[kom-billund<br/>kommune SOC]
  KOM -->|coordinate| LGL[LEGOLAND security<br/>internal notification]
  OPS -->|cascade| POLSOJ[politi-sydostjyl]
  POLSOJ -->|dispatch| PATROL[Ground patrol]
  style E fill:#2a0d0d,stroke:#ff7878,color:#fff
```

## 6. Full flow: detection → closed report

Canonical case: unauthorized drone over Billund airspace during charter schedule window.

```mermaid
sequenceDiagram
  participant RF as billund-rf-01
  participant RD as billund-radar-01
  participant NN as NN Classifier
  participant EF as Event Fabric
  participant OP as Operator (op-billund-airport)
  participant TRAF as Trafikstyrelsen
  participant POL as politi-sydostjyl
  participant KOM as kom-billund
  participant PIR as PIR
  RF->>EF: DJI-signature RF at 55.740, 9.150
  RD->>EF: 0.05 m² RCS at 200m altitude
  EF->>NN: classify
  NN-->>EF: family=commercial-quadcopter, hostile suspect
  EF->>EF: routing → auto-observers
  EF->>OP: NEW EVENT
  OP->>OP: reclassify hostile + high (charter departure window)
  OP->>TRAF: cascade with NOTAM request
  TRAF-->>OP: acknowledged, issuing 30-min restriction
  OP->>POL: cascade for ground patrol
  POL-->>OP: patrol dispatched, 12 min ETA
  Note over EF: drone location within 1.5km of LEGOLAND — public-safety flag fires
  OP->>KOM: cascade to Billund kommune SOC
  KOM-->>OP: acknowledged, LEGOLAND security notified as courtesy
  Note over EF: drone leaves airspace before patrol arrives
  OP->>EF: closeEvent(outcome=fled)
  EF->>PIR: buildPostIncidentReport
  PIR-->>OP: Step 7 with chapters
```

## 7. Edge cases

- **Charter departure windows:** heightened threat baseline (medium) during scheduled charter departure windows (Sun-Air, TUI). Reflects schedule sensitivity of chartered operations vs regular airline.
- **LEGOLAND proximity:** any event within 2km of LEGOLAND boundary auto-suggests kom-billund cascade. Especially critical during peak season (April-October). LEGOLAND security has direct comms line to Billund kommune SOC.
- **Cross-boundary with Karup Air Base:** Karup (military) 60km NW. Cross-linked events rare but possible during military exercises when air corridors overlap.
- **Single-runway constraint:** Billund is single-runway. Any restriction disrupts all operations. NOTAM issuance is a heavier decision than at CPH; operator + Trafikstyrelsen coordinate more explicitly on duration.
- **Weather:** frequent low clouds + fog in the region. Sensor degradation more common than CPH.

## 8. Escalation SLA overrides

| Event shape | Platform default | Billund override |
|---|---|---|
| hostile + high | 5 min | 4 min |
| Low-alt near LEGOLAND (any classification) | 15 min | 5 min |
| Charter departure window + hostile | 5 min | 3 min |

## 9. Regulatory context

Class D controlled airspace up to 4500 ft AGL. Coordination with Air Traffic Control on 118.500 MHz (Tower), 121.850 MHz (Ground).

**NOTAM authority:** Trafikstyrelsen. Same shape as CPH — cylinder restriction, coordinated with airport ops.

**Reporting obligations:**
- Aviation Safety Reporting: as per CPH (24-hour report window for runway-proximity events)
- LEGOLAND proximity events: additional courtesy report to kom-billund within 12 hours
- Every hostile-classified event: report to PET within 24 hours

**Data retention:** as per CPH.

**Customer contract compliance:** TBD — contract closing.

## 10. Contacts

| Role | Contact | On-call |
|---|---|---|
| Billund Airport Ops Lead | | 24/7 (post-onboarding) |
| Trafikstyrelsen liaison | | Business hours + on-call |
| Politi Sydøstjylland | | 114 |
| Billund kommune SOC | | Business hours + on-call |
| LEGOLAND security liaison | | Business hours |
| ISR technical integration | | Business hours |

## 11. Change history

| Date | Change | Author |
|---|---|---|
| 2026-09-13 | Flow reference doc written pre-onboarding to validate "7-step config-only add" claim | ISR C2 build |
| TBD | Site manifest + tenant + sensors deploy | ISR + customer |

---

**Reference:** `docs/integration-contracts.md` Section 3 "Site definition".
