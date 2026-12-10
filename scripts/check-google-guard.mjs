// ═══════════════════════════════════════════════════════════════════
// check:google-guard — the city loads by default, ?google=0 holds it back
// ───────────────────────────────────────────────────────────────────
// Lucas, 2026-10-28: the Google bill made Google opt-in in development.
// Lucas, 2026-12-10: Google refuses our key in the EEA, the city streams
// from ion when Google refuses, and that fallback only ran with the
// switch on, so the plain address showed white boxes instead of the
// product. src/google_tiles_guard.js now loads the city on every
// address and ?google=0 holds it back, for automated runs that must
// not spend an ion session per load. This gate holds the rule and the
// wiring in main.js: no Google or ion city request is reachable on a
// held-back load, the held-back base map is offline and never ion,
// and the 3D tileset is only added to the scene when it exists.
// ═══════════════════════════════════════════════════════════════════
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { googleTilesAllowed } from '../src/google_tiles_guard.js';

let failures = 0;
const check = (label, ok, why) => {
  if (ok) { console.log(`  ok   ${label}`); return; }
  failures++; console.log(`  FAIL ${label}`); if (why) console.log(`       ${why}`);
};

console.log('\n[the rule]');
check('production loads the city, whatever the address says', googleTilesAllowed({ isDev: false, search: '' }) && googleTilesAllowed({ isDev: false, search: '?google=0' }));
check('the plain development address loads the city', googleTilesAllowed({ isDev: true, search: '' }) === true);
check('?google=1 still loads it, the old recording address keeps working', googleTilesAllowed({ isDev: true, search: '?google=1' }) === true);
check('?google=0 holds it back', googleTilesAllowed({ isDev: true, search: '?google=0' }) === false);
check('the switch works beside other parameters', googleTilesAllowed({ isDev: true, search: '?profile=photoreal&google=0' }) === false);
check('only an explicit 0 holds back', ['?google=true', '?google', '?googl=0', '?google=no'].every(q => googleTilesAllowed({ isDev: true, search: q }) === true));
check('a malformed address loads the city, without throwing', googleTilesAllowed({ isDev: true, search: undefined }) === true && googleTilesAllowed({ isDev: true, search: null }) === true);

console.log('\n[the wiring in main.js]');
const main = readFileSync(new URL('../src/main.js', import.meta.url), 'utf8');
const count = (re) => (main.match(re) || []).length;
check('the guard is computed once, from the build mode and the address',
  /const _googleOk = googleTilesAllowed\(\{ isDev: import\.meta\.env\.DEV, search: window\.location\.search \}\);/.test(main));
check('Google 2D is created in exactly one place, and only when allowed',
  count(/Google2DImageryProvider\.fromUrl/g) === 1 && /if \(_gKey2d && _googleOk\) \{[\s\S]{0,160}Google2DImageryProvider\.fromUrl/.test(main));
check('Google 3D is created in exactly one place, behind the held-back branch',
  count(/createGooglePhotorealistic3DTileset\(/g) === 1
  && /if \(_gKey && !_googleOk\) \{[\s\S]{0,600}\} else if \(_gKey\) \{[\s\S]{0,1600}createGooglePhotorealistic3DTileset\(/.test(main));
const heldBack2d = /\} else if \(_gKey2d\) \{([\s\S]*?)\} else \{/.exec(main);
check('the held-back base map is the bundled offline imagery, never ion',
  !!heldBack2d && /TileMapServiceImageryProvider\.fromUrl\(\s*Cesium\.buildModuleUrl\('Assets\/Textures\/NaturalEarthII'\)\)/.test(heldBack2d[1]) && !/Ion/.test(heldBack2d[1]));
check('a held-back load that fails stays offline instead of falling back to ion',
  /if \(_googleHeldBack\) \{\s*console\.error\('Offline base imagery failed/.test(main));
check('the 3D tileset is only added to the scene when it exists',
  /if \(googlePhotoreal\) \{\s*viewer\.scene\.primitives\.add\(googlePhotoreal\);/.test(main) && count(/primitives\.add\(googlePhotoreal\)/g) === 1);
check('a server with no key keeps the ion path it always had',
  /\} else \{\s*const bing = await Cesium\.IonImageryProvider\.fromAssetId\(2\);/.test(main)
  && /\} else \{\s*googlePhotoreal = await Cesium\.Cesium3DTileset\.fromIonAssetId\(2275207\);/.test(main));

console.log('\n[nothing else loads Google at startup]');
const ROOT = new URL('../src/', import.meta.url).pathname;
const walk = (d) => readdirSync(d).flatMap(n => { const f = join(d, n); return statSync(f).isDirectory() ? walk(f) : (f.endsWith('.js') ? [f] : []); });
const others = walk(ROOT).filter(f => !f.endsWith('main.js'))
  .filter(f => /Google2DImageryProvider|createGooglePhotorealistic3DTileset|GoogleMaps\.defaultApiKey/.test(readFileSync(f, 'utf8')));
check('no other source file creates Google tiles', !others.length, others.join(', '));

console.log(failures ? `\n${failures} failing` : '\nall passing');
process.exit(failures ? 1 : 0);
