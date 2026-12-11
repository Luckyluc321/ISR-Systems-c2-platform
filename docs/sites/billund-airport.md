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

Site seed data is already registered in `sites/billund.yaml` (15 sensors online, tenant + coordinates + boundary configured). The 7-step config-only add claim held — the platform picked up Billund as a fully-configured site the moment the seed manifest landed, with no code changes. What remains is the CUSTOMER-SIDE onboarding (contract close, tenant users, real-world sensor commissioning at the physical airport). This doc describes the flow as it will operate once the customer tenant is live.

## 1. Overview

Billund Airport is Denmark's second international airport, ~4 million annual passengers, primary base for Sun-Air + charter airlines, adjacent to LEGOLAND theme park (safety-critical proximity). Class D controlled airspace up to 4500 ft AGL. Runway 09/27 is single-runway operations. The ISR C2 platform will watch airspace surrounding the airport perimeter for drone activity similar to CPH's profile, with two distinctions: (a) LEGOLAND proximity elevates public-safety concern for any low-alt drone incident, (b) charter airline schedule sensitivity means shorter tolerance for schedule disruption.

Normal operations: ~200 movements/day. Runway 09 is primary; 27 is reverse-wind alternate. Coordination with ATC on 118.500 MHz.

Sensor deployment in the manifest: 15 multi-modality Radxa nodes (radiofrequency, acoustics, visual on one board), laid out below. The real test setup agreed with the airport is separate, smaller, and kept out of the repo under the NDA.

## 2. Sensor layout

15 nodes, `BLL-N01` to `BLL-N15`, numbered west to east, computed 2026-12-11 with `scripts/three-eye-solver.py` against the three-eye policy: every point inside the boundary is within 1000 m of at least three nodes. This replaced the hand-drawn 19 node grid of 2026-09, which gave dual coverage only and put five nodes on or beside the 09/27 centreline. The constraints, all from Lucas's instruction that nothing may stand near the landing strip:

- No ground node within 300 m of the runway centreline (the ICAO Annex 14 strip is 140 m), 60 m of a taxiway centreline or 20 m of an apron. Lines and aprons come from the OSM `aeroway` ways; the solver's `--exclude` input.
- Roofs first: the nodes are flat boxes whose camera cannot tilt up, so each stands on something. 59 buildings over 150 m2 inside the fence were offered (`--roofs`); five nodes landed on roofs, including the control tower, which is the core node. The other ten are ground positions that need a post or a stand.
- Inside the fence, every one. The solver may use a band 250 m outside the fence only when the inside cannot reach three eyes; Billund never needed it.
- 500 m minimum separation and 25 m inside the fence, as at every site.

| Node | Lat | Lon | Stands on | Fence | Runway centreline |
|---|---|---|---|---|---|
| BLL-N01 | 55.73755 | 9.12931 | West hangar roof | 137 m | 311 m |
| BLL-N02 | 55.74262 | 9.13311 | Ground, north-west fence | 35 m | 320 m |
| BLL-N03 | 55.73590 | 9.13928 | Building roof, south cargo area | 164 m | 447 m |
| BLL-N04 | 55.74307 | 9.14149 | Ground, north side west | 407 m | 342 m |
| BLL-N05 | 55.73602 | 9.14734 | Commercial building roof, south apron | 226 m | 462 m |
| BLL-N06 | 55.74307 | 9.15186 | Ground, north of the runway, terminal side | 602 m | 306 m |
| BLL-N07 | 55.74759 | 9.15385 | Landside building north of the terminal, flat roof | 96 m | 802 m |
| BLL-N08 | 55.73768 | 9.15505 | Ground, south of the runway, GA apron side | 397 m | 304 m |
| BLL-N09 | 55.74329 | 9.16024 | Ground, north of the runway, east of the terminal apron | 563 m | 302 m |
| BLL-N10 (Core) | 55.73756 | 9.16729 | Control tower | 151 m | 359 m |
| BLL-N11 | 55.74374 | 9.17300 | Ground, north side east | 373 m | 308 m |
| BLL-N12 | 55.73835 | 9.17659 | Ground, south-east fence | 30 m | 304 m |
| BLL-N13 | 55.74464 | 9.18098 | Ground, east protrusion north | 115 m | 380 m |
| BLL-N14 | 55.73902 | 9.18457 | Ground, east protrusion south | 79 m | 305 m |
| BLL-N15 | 55.74307 | 9.18856 | Ground, east end | 69 m | 474 m |

Nearest ground node to a taxiway centreline: 66 m (taxiways D and G). The control tower and the south-apron roofs sit closer to taxiways than 60 m, which is allowed for a roof: the building already stands there. The platform draws every dot at ground height; a roof node's real height is the building's and is not in the manifest (no height data for these roofs).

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
