# Aarhus Airport · flow reference

| Field | Value |
|---|---|
| Site ID | `aarhus_airport` |
| Label | Aarhus Airport |
| Code | EKAH (the IATA code AAR is already the Aarhus Harbour manifest's code) |
| Tenant | `op-aarhus-airport` |
| Onboarded | 2026-12-10 |
| Site type | airport |
| Operating mode | sim |

## 1. Overview

Aarhus Lufthavn at Tirstrup, the regional airport for East Jutland. It lies in Syddjurs Kommune, about 30 km north-east of Aarhus in a straight line, which is why its routing goes to Djursland's services and not to the city's. Two parallel runways, 10L/28R (2,759 m) and 10R/28L (2,695 m), run along the long axis of a 4.2 by 1.4 km fenced area; the terminal and apron sit at the east end. The aerodrome control tower is Naviair's.

The twelfth site, and the fourth airport beside Copenhagen, Billund and Odense. The site and its operator account carry the airport's name on screen. If the platform is shown outside before the airport has agreed to appear, rename `org` and `label` in `src/roles.js` and the manifest's `label`, as the harbour's account was.

## 2. Boundary

The OpenStreetMap aerodrome relation 6332911 (`aeroway=aerodrome`, `icao=EKAH`, operator Aarhus Lufthavn A/S), fetched 2026-12-10 through Overpass. Its two outer ways join into one closed ring of 97 vertices, simplified to 55 at a 10 m tolerance. 2.72 km², no self-intersections. The municipality was confirmed by point-in-polygon against the OSM administrative boundaries (Syddjurs Kommune, Region Midtjylland), not assumed from the airport's name.

## 3. Sensor layout

11 nodes, `EKAH-N01` to `EKAH-N11`, numbered west to east, computed 2026-12-11 with `scripts/three-eye-solver.py` against the three-eye policy: every point inside the boundary is within 1000 m of at least three nodes. This replaces the layout of 2026-12-10, the first with a runway rule, which spread the nodes over the grass inside the fence; Lucas asked for them at the perimeter, the most important part of a site to have eyes on. The constraints:

- At the fence: every ground node within 75 m of the fence (`--depth 75`) and 25 m inside it. The eight ground nodes stand 25 to 73 m in; the three roof nodes 13 to 37 m in.
- No ground node within 150 m of either runway centreline, 60 m of a taxiway centreline or 20 m of the apron (the solver's `--exclude` input, built from the OSM `aeroway` ways). Billund's 300 m does not fit here, nor does 200 m: the fence runs as close as 85 m to a centreline and 282 m at the median, and at 200 m the north GA protrusion has room for two separated nodes at most, so its tip can never reach three eyes. 150 m is still 10 m beyond the ICAO Annex 14 runway strip.
- Roofs where a roof does the job: every building over 150 m2 inside the fence was offered (`--roofs`); three nodes stand on roofs, the control tower among them, seeded as the core node (`--seed`).
- Inside the fence, every one. No outside band was offered.
- 500 m minimum separation (closest pair 512 m) and 25 m inside the fence, as at every site.

| Node | Lat | Lon | Stands on | Fence | Nearest runway centreline | Nearest taxiway centreline |
|---|---|---|---|---|---|---|
| EKAH-N01 | 56.30476 | 10.58956 | Ground, west end fence | 48 m | 501 m (10R/28L) | 510 m |
| EKAH-N02 | 56.30885 | 10.59867 | Building roof, north-west fence | 13 m | 165 m (10L/28R) | 165 m |
| EKAH-N03 | 56.30364 | 10.60008 | Ground, south-west fence | 68 m | 176 m (10R/28L) | 252 m |
| EKAH-N04 | 56.30745 | 10.61142 | Ground, north fence west of the hangars | 25 m | 153 m (10L/28R) | 253 m |
| EKAH-N05 (Core) | 56.30005 | 10.61907 | Control tower | 15 m | 359 m (10R/28L) | 576 m |
| EKAH-N06 | 56.30655 | 10.62032 | Ground, north fence west of the apron | 63 m | 153 m (10L/28R) | 104 m |
| EKAH-N07 | 56.30094 | 10.62721 | Ground, south fence east of the tower | 73 m | 171 m (10R/28L) | 173 m |
| EKAH-N08 | 56.30680 | 10.63085 | Building roof at the north fence, east of the terminal | 37 m | 297 m (10L/28R) | 95 m |
| EKAH-N09 | 56.29982 | 10.63814 | Ground, south-east fence | 67 m | 173 m (10R/28L) | 200 m |
| EKAH-N10 | 56.30274 | 10.64461 | Ground, north-east fence, east end | 53 m | 174 m (10L/28R) | 186 m |
| EKAH-N11 | 56.29914 | 10.64988 | Ground, east tip | 45 m | 621 m (10R/28L) | 635 m |

Verified against the nodes as written (`--verify`): 100% of the site at three or more eyes, worst point 3. EKAH-N08 stands on a roof 95 m from taxiway A, which is allowed for a roof: the building already stands there. The positions are computed, not surveyed: one may land on a drainage ditch or an apron edge, so each needs an eye before hardware is ordered.

Odense and Billund were re-solved under the same rules on 2026-12-11 (150 m and 300 m from the runway centreline, every node at the fence or on a roof). Copenhagen's manifest predates the runway rule: measured against the OSM centrelines on 2026-12-10, N15, N16, N31 and N33 sit 52 to 60 m from a runway centreline. They were left as they are; moving them is a decision for their owners.

## 4. Routing

- **Tier 1:** site security operations, duty manager, Naviair Tower Aarhus, ARFF, ground operations control, camera system, data broker.
- **Tier 2:** Østjyllands Politi, PET, Beredskab & Sikkerhed, EUROCONTROL Network Manager.
- **Tier 3:** Rigspolitiet, FE, Beredskabsstyrelsen, Trafikstyrelsen, plus the universal generators' additions.
- **Tier 4:** Flyvestation Karup, the F-35 QRA at Skrydstrup, Forsvarskommandoen, Hjemmeværnsdistrikt Østjylland.
- **Tier 5:** NATO Combined Air Operations Centre, Uedem, plus the universal generator's additions.

Destination ids carry the `ekah-` prefix because `aar-` is the harbour's. Østjyllands Politi holds `ekah-t2-politi` next to its `aar-t2-politi`; the national accounts pick up their `ekah-` endpoints through `auto_destinations.js`, which `check:national-reach` verifies.

The manifest's receivers mirror Odense's with East Jutland's bodies substituted: Østjyllands Politi, Beredskab & Sikkerhed, Helicopter Wing Karup, Trafikstyrelsen and Syddjurs Kommune as actors; Naviair's tower and the national observers in the loop; Region Midtjylland, the CBRN and nuclear centres and Hærhjemmeværnsdistriktet Østjylland as conditional observers.

## 5. Consequence routing

The first Region Midtjylland site with an entry in `src/consequence_routing.js`: Akutmedicinsk Koordinationscenter Midtjylland, Aarhus Universitetshospital as the receiving trauma centre, Beredskab & Sikkerhed as the municipal fire service (Syddjurs is one of its four member kommuner; Østjyllands Brandvæsen covers Aarhus, Skanderborg, Odder and Samsø and would have been wrong here), and Beredskabsstyrelsen Midtjylland in Herning as the state reinforcement. All four roles existed; each now holds its own id as a destination, which is the shape `check:impact-cascade` verifies.

## 6. Agent context

Not built, the same gap Odense has: no entry in `src/site_context.js`, so the agent summary has nothing site-specific to correlate against and degrades gracefully. Build it from pins on the map with `scripts/site-context-from-geojson.mjs`, not from names.

## 7. Scenarios

No site-specific routes. The simulate-threat menu lists the site from the registry like every other.

## 8. Not built yet

- `regulatory_context`: airspace class, Tower and Ground frequencies, runway-in-use practice. Stated as missing in the manifest rather than invented.
- Sensor positions surveyed on the ground.
