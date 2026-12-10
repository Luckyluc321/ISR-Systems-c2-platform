// ═══════════════════════════════════════════════════════════════════
// The 3D city loads on every address; ?google=0 holds it back
// ───────────────────────────────────────────────────────────────────
// Lucas, 2026-10-28: the Google bill. Google charged a 3D session every
// time the photorealistic tileset's root was requested, and the 2D
// satellite layer per tile as the map panned. Both were created at
// every page load, so every development reload paid for 3D nobody
// looked at. Google became opt-in during development: ?google=1.
//
// Lucas, 2026-12-10: Google refuses both its 3D city and its 2D map
// to our key in the EEA (403, since 2026-11-07), so the switch no
// longer saves a Google bill. What it did instead was hide the city
// on the plain address: main.js falls back to Cesium ion for the city
// when Google refuses, and that fallback only ran with the switch on.
// The plain address showed white OSM boxes where the product shows a
// textured city, and nobody flipped the default when Google died.
// The city is the product. It loads by default, everywhere.
//
// THE RULE
//   production build (import.meta.env.DEV false)   loads, whatever the address says
//   development, plain address                      loads: Google is tried, ion
//                                                    streams the city when Google
//                                                    refuses, as with ?google=1 before
//   development, ?google=0 in the address           held back: no 3D tileset, and
//                                                    the base map is Cesium's bundled
//                                                    offline imagery. For automated
//                                                    gate runs, which must not spend
//                                                    an ion session per load
//
// The switch is per page load and survives a reload, because a reload
// keeps the address. Nothing is paid to Google either way in the EEA;
// what a load costs is one ion session for the city asset.
//
// It only ever changes anything where a Google key is configured. A
// development server with no key (1573) takes the ion path it always
// took, exactly as before.
//
// Pure, so check:google-guard can test it without a browser.
// ═══════════════════════════════════════════════════════════════════

/** Whether this page load may request the 3D city. */
export function googleTilesAllowed({ isDev, search }) {
  if (!isDev) return true;
  try {
    return new URLSearchParams(search || '').get('google') !== '0';
  } catch (_) {
    return true;
  }
}
