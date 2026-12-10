# Photoreal coverage: where the grey boxes stop

2026-10-22. Why inner Copenhagen rendered as grey blocks over a photoreal
city, and what now decides which building layer draws where.

## The two building layers

The map carries two tilesets that both draw buildings:

| layer | source | what it is good for |
|---|---|---|
| Google Photorealistic 3D Tiles | Google, via our own key | real building meshes, but only where Google has flown a city |
| OSM Buildings | Cesium ion asset 96188 | grey extrusions from OpenStreetMap footprints, everywhere OSM has a footprint |

Both have been on together in day mode since the first prototype commit.
The intent was a fallback: boxes where Google has no meshes. The side
effect is that wherever OSM has a footprint, the box sits over the real
building. Inner Copenhagen is mapped wall to wall, so Rundetårn was a
grey cylinder and Christiansborg a grey cross. At the airport few
buildings are mapped, so it never looked wrong there.

Google publishes no list of which cities carry meshes. The edge is
only visible by looking at it.

## What decides it now

```mermaid
flowchart TD
    A[OSM box fragment] --> B{photoreal tileset loaded and shown?}
    B -- no --> D[draw the box]
    B -- yes --> C{inside a traced ring?}
    C -- no --> D
    C -- yes --> E[clipped away, Google mesh shows]
    F[site mesh loaded, e.g. Billund] --> G[its coverage rectangles add to the same clip]
```

- Rings live in `src/data/photoreal_coverage.json`, `[lon, lat]` pairs,
  one per city, dated and attributed. Data, not code. A new city is a
  pasted ring.
- `src/photoreal_coverage.js` owns the clip. It is the one writer of
  `clippingPolygons` on the OSM tileset. The Billund mesh swap in
  `building_footprints.js` routes its polygons through the same owner,
  so a site loading or unloading never wipes the city rings. Before
  this, `clearBuildingSwap` cleared the whole collection.
- The base layer follows the photoreal tileset's `show`. Night mode in
  Live hides photoreal; the boxes come back there automatically, since
  they are the only buildings. Checked once per frame, rebuilt only on a
  flip.
- No key, 403, sovereign profile, no WebGL2: nothing is clipped and the
  map draws exactly as before.

Day mode, night mode and `_updateNightPhotoreal` were not edited. The
gate `check:photoreal-coverage` asserts that no new writer of
`osmBuildings.show` appeared.

## The Copenhagen ring

Traced by Lucas on 1574 by shift-clicking where the 3D buildings turn
flat, Køge north to past Frederikssund. 30 clicks, 2 removed (a 400 m
spike and a misclick), closed across North Zealand and down the Øresund
by hand. 2672 km².

Verified: the west edge, walked by eye. Unverified: the north closure
(Helsinge to Helsingør) and the sea side. The failure inside the ring is
flat ground where Google has no mesh. If a town inside renders flat, the
ring shrinks; it never grows without a look.

## Esbjerg, Odense and Billund town, 2026-12-10

The boxes came back at Esbjerg Harbour: the first pass traced Copenhagen
and Aarhus only, and every other site drew its boxes over Google's
meshes. Three rings added, 224, 231 and 59 km². Not shift-clicked:
each was set from low oblique screenshots with the boxes hidden, flown
to the hamlets and farms at the candidate edge and kept only where
Google's mesh carried walls. The `verified` and `unverified` fields in
the json name the points. Fanø is left outside the Esbjerg ring on
purpose and the Odense ring stops short of Blommenslyst, since neither
was checked. The Billund airport itself is covered by the site mesh
polygons; that ring only adds the town.

## Aalborg, 2026-12-10

Aalborg showed about a fifth of its buildings for the same reason: no
ring, so every OSM box drew over Google's mesh. Its edge was measured,
not traced. Low oblique screenshots had misjudged three villages (summer
imagery draped on terrain reads as built), so the test became numeric:
on a 1 km grid, `scene.sampleHeightMostDetailed` at up to 12 OSM
building centres per cell and 20 m to each side, boxes hidden. Where
Google carries a mesh the roof sits metres above the ground beside it;
where it carries draped imagery both samples are the same terrain. A
cell is inside when the median lift is 2.5 m or more. The city centre
lifts 14.5 m, Nørresundby 7.2, Hasseris 8.9, Gug 4.9; Frejlev 1.0,
Svenstrup 0.4, Klarup 0.5, Vadum 0.3 and every village further out
measure flat and stay outside.

The ring is the outline of the inside cells, fjord cells without houses
counted as inside when enclosed: 42 vertices, 90 km². Its edge therefore
sits up to 500 m from the true one, and the error is on the safe side.
A street of mesh just outside keeps its boxes; no ground inside goes
flat. Two isolated cells east of Gistrup (lifts 2.5 and 4.6 m, cut off
from the city by a cell where only a quarter of the roofs lift) are left
outside for the same reason. To re-walk the ring when Google extends
coverage, run the same sampling on the cells just outside it.

## Tracing a ring

On a dev instance, console:

```
__isr_buildings.hide()       see real buildings against flat ground
__isr_coverage.arm()         shift-click adds a vertex at the click
__isr_coverage.show()        draws the line so far
__isr_coverage.undo()        drops the last vertex
__isr_coverage.ring()        prints the ring, paste it into the json
```

Plain clicks still pick entities. Cesium hands a shift-click only to
handlers registered for shift, so the map's own click handling never
sees a tracing click.

A/B without reloading: `__isr_coverage.clipOff()` brings every box back,
`clipOn()` re-applies the rings, `clipState()` says what is on.

## Cost

Cesium builds one signed-distance texture per collection, 4096 px square
at the default quality, on the GPU, once per change. Per frame the cost
is one texture sample per box fragment, the same cost Billund has paid
since its mesh landed. Measured by eye on 1574 with the swarm running;
see the commit for the result.
