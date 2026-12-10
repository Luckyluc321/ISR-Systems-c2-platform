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

11 nodes, `EKAH-N01` to `EKAH-N11`, numbered west to east, computed with `scripts/three-eye-solver.py` against the three-eye policy: every point inside the boundary is within 1000 m of at least three nodes. Candidates are inside the boundary and 25 m from its edge, at least 500 m apart, and, new with this site, clear of the movement area: no candidate within 150 m of a runway centreline or 50 m of a taxiway centreline (the solver's `--exclude` input, built from the OSM `aeroway=runway` and `aeroway=taxiway` ways). The plain greedy left six 17 m samples at the far west tip at two eyes; seeding the run with a node at that tip gave 100% of the site at three or more eyes with the same count.

| Node | Lat | Lon | Nearest runway centreline | Nearest taxiway centreline |
|---|---|---|---|---|
| EKAH-N01 | 56.30476 | 10.58794 | 600 m (10R/28L) | 609 m |
| EKAH-N02 | 56.30768 | 10.59442 | 215 m (10L/28R) | 220 m |
| EKAH-N03 | 56.30341 | 10.59846 | 218 m (10R/28L) | 235 m |
| EKAH-N04 | 56.30274 | 10.60656 | 202 m (10R/28L) | 205 m |
| EKAH-N05 | 56.30745 | 10.61142 | 152 m (10L/28R) | 253 m |
| EKAH-N06 | 56.30655 | 10.62032 | 152 m (10L/28R) | 104 m |
| EKAH-N07 | 56.30161 | 10.62235 | 152 m (10R/28L) | 366 m |
| EKAH-N08 (Core) | 56.30588 | 10.62842 | 169 m (10L/28R) | 50 m (taxiway A) |
| EKAH-N09 | 56.29959 | 10.63814 | 198 m (10R/28L) | 220 m |
| EKAH-N10 | 56.30251 | 10.64461 | 180 m (10L/28R) | 189 m |
| EKAH-N11 | 56.29914 | 10.65028 | 645 m (10R/28L) | 657 m |

Closest pair 506 m. The core node, with the HackRF, is the one nearest the terminal. The positions are computed, not surveyed: one may land on a drainage ditch or an apron edge, so each needs an eye before hardware is ordered.

For comparison, the older airport manifests were placed without the runway rule. Measured against the same OSM centrelines on 2026-12-10: Odense N05 sits 2 m from the 06/24 centreline and N04 and N06 within 35 m; Billund BLL-N08 sits 10 m from the 09/27 centreline and BLL-N07, N09 and N10 within 60 m; Copenhagen N15, N16, N31 and N33 sit 52 to 60 m from a runway centreline. They were left as they are; moving them is a decision for their owners.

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
