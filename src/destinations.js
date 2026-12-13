import { contextForSite } from './site_context.js';
// Escalation destination catalog (mock)
// Real product: this comes from customer's Config module + server API.
// Each destination represents someone who receives escalations.
//
// Tiers:
//   1 = Internal site personnel + integrated systems (immediate)
//   2 = Local law enforcement + operational coordination (5 to 15 min response)
//   3 = National authorities (coordinated national response)
//   4 = Military response (real airborne or maritime threat)
//   5 = NATO / international (cross border or high-severity)

// Consequence response recipients, site-independent. Medical, fire and
// rescue for the impact auto-cascade. Ids equal the receiver role ids so
// escalation visibility (the destinationId equals roleId path) and name
// rendering both resolve without a mapping layer. Tier 3 is external
// authority, and siteId is null because they respond wherever the
// impact happens.
//
// Held in a named constant rather than inline below because the saved
// override array REPLACES the whole destination list at boot
// (DESTINATIONS.length = 0). Any browser carrying an override saved
// before these entries existed would silently lose them, and the impact
// cascade would go back to reaching nobody. Re-added after the override
// load, the same way the Aktionsstyrken entries already survive it.
const CONSEQUENCE_DESTINATIONS = [
  { id: 'amk-hovedstaden', siteId: null, tier: 3, type: 'agency',
    name: 'Akutmedicinsk Koordinationscenter Hovedstaden',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'hospital-rigshospitalet', siteId: null, tier: 3, type: 'agency',
    name: 'Rigshospitalet Akutmodtagelse',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'hospital-hvidovre', siteId: null, tier: 3, type: 'agency',
    name: 'Hvidovre Hospital Akutmodtagelse',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'hospital-bispebjerg', siteId: null, tier: 3, type: 'agency',
    name: 'Bispebjerg Hospital Akutmodtagelse',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'kbr-hovedstaden', siteId: null, tier: 3, type: 'agency',
    name: 'Hovedstadens Beredskab',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'brs-naestved', siteId: null, tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen Sjælland (Næstved)',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'brs-hedehusene', siteId: null, tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen Hovedstaden (Hedehusene)',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },

  // Added 2026-09-22. Every one of these roles already existed in
  // roles.js with no destination, so it could be named but never
  // reached. Names are taken verbatim from each role's org field so the
  // two cannot drift. See src/consequence_routing.js for which site
  // each one serves.
  // Added 2026-12-10 with Aarhus Lufthavn, the first site in Region
  // Midtjylland that can declare a scene. Same rule: names verbatim from
  // the role's org field, destination id equal to the role id.
  { id: 'amk-midtjylland', siteId: null, tier: 3, type: 'agency',
    name: 'Akutmedicinsk Koordinationscenter Midtjylland',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'amk-nordjylland', siteId: null, tier: 3, type: 'agency',
    name: 'Akutmedicinsk Koordinationscenter Nordjylland',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'amk-sjaelland', siteId: null, tier: 3, type: 'agency',
    name: 'Akutmedicinsk Koordinationscenter Sjælland',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'amk-syddanmark', siteId: null, tier: 3, type: 'agency',
    name: 'Akutmedicinsk Koordinationscenter Syddanmark',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'brs-haderslev', siteId: null, tier: 3, type: 'agency',
    name: 'BRS Haderslev',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  // Beredskabsstyrelsen Midtjylland, the state reinforcement for Region
  // Midtjylland, Djursland included. Aarhus Lufthavn's rescue centre.
  { id: 'brs-herning', siteId: null, tier: 3, type: 'agency',
    name: 'BRS Herning',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'brs-thisted', siteId: null, tier: 3, type: 'agency',
    name: 'BRS Thisted',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'hospital-aabenraa-sygehus', siteId: null, tier: 3, type: 'agency',
    name: 'Sygehus Sønderjylland, Aabenraa',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  // Region Midtjylland's level-1 trauma centre, about 30 km from Aarhus
  // Lufthavn in a straight line. The consequence routing for
  // 'aarhus_airport' names it.
  { id: 'hospital-auh-aarhus', siteId: null, tier: 3, type: 'agency',
    name: 'Aarhus Universitetshospital',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'hospital-auh-aalborg', siteId: null, tier: 3, type: 'agency',
    name: 'Aalborg Universitetshospital',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'hospital-esbjerg-sygehus', siteId: null, tier: 3, type: 'agency',
    name: 'Esbjerg Sygehus',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'hospital-herlev', siteId: null, tier: 3, type: 'agency',
    name: 'Herlev Hospital',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'hospital-kolding-sygehus', siteId: null, tier: 3, type: 'agency',
    name: 'Kolding Sygehus',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  // Fyn's traumecenter and 24-hour fælles akutmodtagelse, 14 km from
  // Odense Lufthavn. The consequence routing for 'odense' names it, and
  // without a destination here that escalation would be written to an id
  // resolving to nothing.
  { id: 'hospital-ouh-odense', siteId: null, tier: 3, type: 'agency',
    name: 'Odense Universitetshospital (OUH)',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'hospital-suh-koege', siteId: null, tier: 3, type: 'agency',
    name: 'Sjællands Universitetshospital, Køge',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  // §60 shared service for Randers, Favrskov, Norddjurs and Syddjurs, so
  // it is first-line fire and rescue for Aarhus Lufthavn at Tirstrup.
  { id: 'kbr-beredskab-sikkerhed', siteId: null, tier: 3, type: 'agency',
    name: 'Beredskab & Sikkerhed',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'kbr-brsj', siteId: null, tier: 3, type: 'agency',
    name: 'Brand & Redning Sønderjylland',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  // §60 shared service for all nine Fyn kommuner, Nordfyns included, so
  // it is first-line fire and rescue for Odense Lufthavn at Beldringe.
  { id: 'kbr-fyn', siteId: null, tier: 3, type: 'agency',
    name: 'Beredskab Fyn',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'kbr-frederiksborg', siteId: null, tier: 3, type: 'agency',
    name: 'Frederiksborg Brand & Redning',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'kbr-koege', siteId: null, tier: 3, type: 'agency',
    name: 'Brand & Redning Køge-Solrød-Stevns',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'kbr-nordjyllands', siteId: null, tier: 3, type: 'agency',
    name: 'Nordjyllands Beredskab',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'kbr-sydvestjysk', siteId: null, tier: 3, type: 'agency',
    name: 'Sydvestjysk Brandvæsen',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'kbr-taarnby', siteId: null, tier: 3, type: 'agency',
    name: 'Tårnby Brandvæsen',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
  { id: 'kbr-trekantbrand', siteId: null, tier: 3, type: 'agency',
    name: 'TrekantBrand',
    contactMethods: ['phone', 'in-app'], availabilityStatus: '24-7' },
];

const DESTINATIONS = [
  ...CONSEQUENCE_DESTINATIONS,

  // ═══════════════════════════════════════════════════════════
  // CPH AIRPORT
  // ═══════════════════════════════════════════════════════════

  // Tier 1, site personnel
  { id: 'cph-t1-sec-ops', siteId: 'cph', tier: 1, type: 'internal',
    name: 'DK Airport Security Operations Centre',
    contactMethods: ['in-app', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'cph-t1-duty-mgr', siteId: 'cph', tier: 1, type: 'internal',
    name: 'DK Airport Duty Manager',
    contactMethods: ['phone', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'cph-t1-fire', siteId: 'cph', tier: 1, type: 'internal',
    name: 'DK Airport Fire and Rescue Service',
    contactMethods: ['phone', 'in-app'], availabilityStatus: 'on-shift' },
  { id: 'cph-t1-atc', siteId: 'cph', tier: 1, type: 'internal',
    name: 'DK Airport Tower',
    contactMethods: ['phone', 'api'], availabilityStatus: 'on-shift' },
  { id: 'cph-t1-ground', siteId: 'cph', tier: 1, type: 'internal',
    name: 'DK Airport Ground Operations',
    contactMethods: ['in-app', 'phone'], availabilityStatus: 'on-shift' },
  // Tier 1, integrated systems
  { id: 'cph-sys-genetec', siteId: 'cph', tier: 1, type: 'system',
    name: 'DK Airport Camera Surveillance System',
    contactMethods: ['webhook'], availabilityStatus: 'on-shift' },
  { id: 'cph-sys-scada', siteId: 'cph', tier: 1, type: 'system',
    name: 'DK Airport Operations Data Broker',
    contactMethods: ['mqtt'], availabilityStatus: 'on-shift' },

  // Tier 2, local law enforcement + aviation coordination
  { id: 'cph-t2-politi', siteId: 'cph', tier: 2, type: 'agency',
    name: 'Københavns Politi',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'cph-t2-pet', siteId: 'cph', tier: 2, type: 'agency',
    name: 'PET · Operations, Politiets Efterretningstjeneste',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'cph-sys-eurocontrol', siteId: 'cph', tier: 2, type: 'system',
    name: 'Eurocontrol NOTAM System',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },

  // Tier 3, national authorities
  { id: 'cph-t3-rigspoliti', siteId: 'cph', tier: 3, type: 'agency',
    name: 'Rigspolitiet',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'cph-t3-fe', siteId: 'cph', tier: 3, type: 'agency',
    name: 'Forsvarets Efterretningstjeneste (FE)',
    contactMethods: ['api'], availabilityStatus: 'off-hours' },
  { id: 'cph-t3-beredskab', siteId: 'cph', tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 4, military response (airborne priority for CPH)
  { id: 'cph-t4-flv-luftfor', siteId: 'cph', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Kontrolgruppen og Luftforsvarsgruppen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'cph-t4-qra', siteId: 'cph', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Quick Reaction Alert, Skrydstrup (F-35)',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'cph-t4-forsvar', siteId: 'cph', tier: 4, type: 'agency',
    name: 'Forsvarskommandoen',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'cph-t4-hjv', siteId: 'cph', tier: 4, type: 'agency',
    name: 'Hjemmeværnet',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 5, NATO / international
  { id: 'cph-t5-aircom', siteId: 'cph', tier: 5, type: 'agency',
    name: 'NATO Allied Air Command, Ramstein',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'cph-t5-caoc', siteId: 'cph', tier: 5, type: 'agency',
    name: 'Combined Air Operations Centre, Uedem',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },

  // ═══════════════════════════════════════════════════════════
  // ESBJERG HARBOUR
  // ═══════════════════════════════════════════════════════════

  // Tier 1, site personnel
  { id: 'esb-t1-sec-ops', siteId: 'esbjerg', tier: 1, type: 'internal',
    name: 'Port of Esbjerg Security Operations Centre',
    contactMethods: ['in-app', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'esb-t1-duty', siteId: 'esbjerg', tier: 1, type: 'internal',
    name: 'Port of Esbjerg Duty Officer',
    contactMethods: ['phone', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'esb-t1-control', siteId: 'esbjerg', tier: 1, type: 'internal',
    name: 'Port Authority Control Room',
    contactMethods: ['in-app', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'esb-t1-terminal', siteId: 'esbjerg', tier: 1, type: 'internal',
    name: 'Terminal Operations Centre',
    contactMethods: ['in-app', 'phone'], availabilityStatus: 'on-shift' },
  // Tier 1, integrated systems
  { id: 'esb-sys-milestone', siteId: 'esbjerg', tier: 1, type: 'system',
    name: 'Port of Esbjerg Camera Surveillance System',
    contactMethods: ['webhook'], availabilityStatus: 'on-shift' },
  { id: 'esb-sys-scada', siteId: 'esbjerg', tier: 1, type: 'system',
    name: 'Port of Esbjerg Operations Data Broker',
    contactMethods: ['mqtt'], availabilityStatus: 'on-shift' },

  // Tier 2, local law enforcement + maritime coordination
  { id: 'esb-t2-politi', siteId: 'esbjerg', tier: 2, type: 'agency',
    name: 'Syd- og Sønderjyllands Politi',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'esb-t2-pet', siteId: 'esbjerg', tier: 2, type: 'agency',
    name: 'PET · Operations, Politiets Efterretningstjeneste',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'esb-sys-vts', siteId: 'esbjerg', tier: 2, type: 'system',
    name: 'Vessel Traffic Services',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },

  // Tier 3, national authorities
  { id: 'esb-t3-rigspoliti', siteId: 'esbjerg', tier: 3, type: 'agency',
    name: 'Rigspolitiet',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'esb-t3-fe', siteId: 'esbjerg', tier: 3, type: 'agency',
    name: 'Forsvarets Efterretningstjeneste (FE)',
    contactMethods: ['api'], availabilityStatus: 'off-hours' },
  { id: 'esb-t3-beredskab', siteId: 'esbjerg', tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 4, military response (maritime priority for Esbjerg)
  { id: 'esb-t4-navy', siteId: 'esbjerg', tier: 4, type: 'agency',
    name: 'Søværnets Operative Kommando',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'esb-t4-coastguard', siteId: 'esbjerg', tier: 4, type: 'agency',
    name: 'Kystvagten (Coast Guard)',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'esb-t4-qra', siteId: 'esbjerg', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Quick Reaction Alert, Skrydstrup (F-35)',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'esb-t4-airforce', siteId: 'esbjerg', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Kontrolgruppen og Luftforsvarsgruppen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'esb-t4-forsvar', siteId: 'esbjerg', tier: 4, type: 'agency',
    name: 'Forsvarskommandoen',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'esb-t4-hjv', siteId: 'esbjerg', tier: 4, type: 'agency',
    name: 'Hjemmeværnet',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 5, NATO / international
  { id: 'esb-t5-marcom', siteId: 'esbjerg', tier: 5, type: 'agency',
    name: 'NATO Allied Maritime Command, Northwood',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  // NORDEFCO for Esbjerg was declared inline here AND emitted by the
  // universal tier-5 generator below, so the id existed twice and which
  // one a lookup returned depended on array order. The generated one is
  // canonical; this inline copy is removed.

  // ═══════════════════════════════════════════════════════════
  // AARHUS HARBOUR
  // ═══════════════════════════════════════════════════════════
  // Same structure as Esbjerg, the other port. Local police is
  // Østjyllands Politi (hovedstation Ridderstræde 1, Aarhus C, see
  // receiver_bases.js). Site personnel are named for the site, not the
  // port company, until the port agrees to appear by name. Tier 5 NORDEFCO
  // comes from the universal generator further down, as for Esbjerg.

  // Tier 1, site personnel
  { id: 'aar-t1-sec-ops', siteId: 'aarhus_harbour', tier: 1, type: 'internal',
    name: 'DK Harbour Security Operations Centre',
    contactMethods: ['in-app', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'aar-t1-duty', siteId: 'aarhus_harbour', tier: 1, type: 'internal',
    name: 'DK Harbour Duty Officer',
    contactMethods: ['phone', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'aar-t1-control', siteId: 'aarhus_harbour', tier: 1, type: 'internal',
    name: 'Harbour Control Room',
    contactMethods: ['in-app', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'aar-t1-terminal', siteId: 'aarhus_harbour', tier: 1, type: 'internal',
    name: 'Container Terminal Operations Centre',
    contactMethods: ['in-app', 'phone'], availabilityStatus: 'on-shift' },
  // Tier 1, integrated systems
  { id: 'aar-sys-cameras', siteId: 'aarhus_harbour', tier: 1, type: 'system',
    name: 'DK Harbour Camera Surveillance System',
    contactMethods: ['webhook'], availabilityStatus: 'on-shift' },
  { id: 'aar-sys-broker', siteId: 'aarhus_harbour', tier: 1, type: 'system',
    name: 'DK Harbour Operations Data Broker',
    contactMethods: ['mqtt'], availabilityStatus: 'on-shift' },

  // Tier 2, local law enforcement + maritime coordination
  { id: 'aar-t2-politi', siteId: 'aarhus_harbour', tier: 2, type: 'agency',
    name: 'Østjyllands Politi',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'aar-t2-pet', siteId: 'aarhus_harbour', tier: 2, type: 'agency',
    name: 'PET · Operations, Politiets Efterretningstjeneste',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'aar-sys-vts', siteId: 'aarhus_harbour', tier: 2, type: 'system',
    name: 'Vessel Traffic Services',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },

  // Tier 3, national authorities
  { id: 'aar-t3-rigspoliti', siteId: 'aarhus_harbour', tier: 3, type: 'agency',
    name: 'Rigspolitiet',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'aar-t3-fe', siteId: 'aarhus_harbour', tier: 3, type: 'agency',
    name: 'Forsvarets Efterretningstjeneste (FE)',
    contactMethods: ['api'], availabilityStatus: 'off-hours' },
  { id: 'aar-t3-beredskab', siteId: 'aarhus_harbour', tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 4, military response (maritime priority, as Esbjerg)
  { id: 'aar-t4-navy', siteId: 'aarhus_harbour', tier: 4, type: 'agency',
    name: 'Søværnets Operative Kommando',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'aar-t4-qra', siteId: 'aarhus_harbour', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Quick Reaction Alert, Skrydstrup (F-35)',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'aar-t4-airforce', siteId: 'aarhus_harbour', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Kontrolgruppen og Luftforsvarsgruppen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'aar-t4-forsvar', siteId: 'aarhus_harbour', tier: 4, type: 'agency',
    name: 'Forsvarskommandoen',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'aar-t4-hjv', siteId: 'aarhus_harbour', tier: 4, type: 'agency',
    name: 'Hjemmeværnet',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 5, NATO / international (maritime, as Esbjerg)
  { id: 'aar-t5-marcom', siteId: 'aarhus_harbour', tier: 5, type: 'agency',
    name: 'NATO Allied Maritime Command, Northwood',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },

  // ═══════════════════════════════════════════════════════════
  // ENERGINET · Hovegård
  // ═══════════════════════════════════════════════════════════

  // Tier 1, site personnel + integrated systems
  { id: 'hvg-t1-sec', siteId: 'energinet_hovegaard', tier: 1, type: 'internal',
    name: 'Energinet Site Security, Hovegård',
    contactMethods: ['in-app', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'hvg-t1-nk', siteId: 'energinet_hovegaard', tier: 1, type: 'internal',
    name: 'Energinet Nationalt Kontrolcenter, Fredericia',
    contactMethods: ['phone', 'api'], availabilityStatus: 'on-shift' },
  { id: 'hvg-t1-scada', siteId: 'energinet_hovegaard', tier: 1, type: 'system',
    name: 'Energinet SCADA Broker',
    contactMethods: ['mqtt'], availabilityStatus: 'on-shift' },

  // Tier 2, local law enforcement
  { id: 'hvg-t2-politi', siteId: 'energinet_hovegaard', tier: 2, type: 'agency',
    name: 'Nordsjællands Politi',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'hvg-t2-pet', siteId: 'energinet_hovegaard', tier: 2, type: 'agency',
    name: 'PET · Operations, Politiets Efterretningstjeneste',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 3, national authorities
  { id: 'hvg-t3-rigspoliti', siteId: 'energinet_hovegaard', tier: 3, type: 'agency',
    name: 'Rigspolitiet',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'hvg-t3-fe', siteId: 'energinet_hovegaard', tier: 3, type: 'agency',
    name: 'Forsvarets Efterretningstjeneste (FE)',
    contactMethods: ['api'], availabilityStatus: 'off-hours' },
  { id: 'hvg-t3-beredskab', siteId: 'energinet_hovegaard', tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 4, military response (grid infra: no QRA priority, ground reinforcement + national coordination)
  { id: 'hvg-t4-qra', siteId: 'energinet_hovegaard', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Quick Reaction Alert, Skrydstrup (F-35)',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'hvg-t4-forsvar', siteId: 'energinet_hovegaard', tier: 4, type: 'agency',
    name: 'Forsvarskommandoen',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'hvg-t4-hjv', siteId: 'energinet_hovegaard', tier: 4, type: 'agency',
    name: 'Hjemmeværnet Region Hovedstaden',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 5, cross border grid coordination
  { id: 'hvg-t5-entsoe', siteId: 'energinet_hovegaard', tier: 5, type: 'agency',
    name: 'ENTSO-E, European Network of Transmission System Operators for Electricity',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },

  // ═══════════════════════════════════════════════════════════
  // ENERGINET · Bjæverskov HVDC
  // ═══════════════════════════════════════════════════════════

  // Tier 1, site personnel + integrated systems
  { id: 'bjk-t1-sec', siteId: 'energinet_bjaeverskov', tier: 1, type: 'internal',
    name: 'Energinet Site Security, Bjæverskov HVDC',
    contactMethods: ['in-app', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'bjk-t1-nk', siteId: 'energinet_bjaeverskov', tier: 1, type: 'internal',
    name: 'Energinet Nationalt Kontrolcenter, Fredericia',
    contactMethods: ['phone', 'api'], availabilityStatus: 'on-shift' },
  { id: 'bjk-t1-scada', siteId: 'energinet_bjaeverskov', tier: 1, type: 'system',
    name: 'Energinet SCADA Broker',
    contactMethods: ['mqtt'], availabilityStatus: 'on-shift' },

  // Tier 2, local law enforcement
  // Bjaeverskov is in Koge Kommune, and politi.dk lists Koge under
  // Midt- og Vestsjaellands Politi. This entry named Sydsjaellands og
  // Lolland-Falsters Politi, whose kommune list (Slagelse, Soro,
  // Naestved, Faxe, Vordingborg, Guldborgsund, Lolland) does not
  // include Koge. Corrected 2026-09-22.
  { id: 'bjk-t2-politi', siteId: 'energinet_bjaeverskov', tier: 2, type: 'agency',
    name: 'Midt- og Vestsjællands Politi',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'bjk-t2-pet', siteId: 'energinet_bjaeverskov', tier: 2, type: 'agency',
    name: 'PET · Operations, Politiets Efterretningstjeneste',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 3, national authorities
  { id: 'bjk-t3-rigspoliti', siteId: 'energinet_bjaeverskov', tier: 3, type: 'agency',
    name: 'Rigspolitiet',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'bjk-t3-fe', siteId: 'energinet_bjaeverskov', tier: 3, type: 'agency',
    name: 'Forsvarets Efterretningstjeneste (FE)',
    contactMethods: ['api'], availabilityStatus: 'off-hours' },
  { id: 'bjk-t3-beredskab', siteId: 'energinet_bjaeverskov', tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 4, military response (grid infra: no QRA priority, ground reinforcement + national coordination)
  { id: 'bjk-t4-qra', siteId: 'energinet_bjaeverskov', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Quick Reaction Alert, Skrydstrup (F-35)',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'bjk-t4-forsvar', siteId: 'energinet_bjaeverskov', tier: 4, type: 'agency',
    name: 'Forsvarskommandoen',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'bjk-t4-hjv', siteId: 'energinet_bjaeverskov', tier: 4, type: 'agency',
    name: 'Hjemmeværnet Region Sjælland',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 5, cross border grid coordination
  { id: 'bjk-t5-entsoe', siteId: 'energinet_bjaeverskov', tier: 5, type: 'agency',
    name: 'ENTSO-E, European Network of Transmission System Operators for Electricity',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },

  // ═══════════════════════════════════════════════════════════
  // ENERGINET · Landerupgård
  // ═══════════════════════════════════════════════════════════

  // Tier 1, site personnel + integrated systems
  { id: 'ldg-t1-sec', siteId: 'energinet_landerupgaard', tier: 1, type: 'internal',
    name: 'Energinet Site Security, Landerupgård',
    contactMethods: ['in-app', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'ldg-t1-nk', siteId: 'energinet_landerupgaard', tier: 1, type: 'internal',
    name: 'Energinet Nationalt Kontrolcenter, Fredericia',
    contactMethods: ['phone', 'api'], availabilityStatus: 'on-shift' },
  { id: 'ldg-t1-scada', siteId: 'energinet_landerupgaard', tier: 1, type: 'system',
    name: 'Energinet SCADA Broker',
    contactMethods: ['mqtt'], availabilityStatus: 'on-shift' },

  // Tier 2, local law enforcement
  { id: 'ldg-t2-politi', siteId: 'energinet_landerupgaard', tier: 2, type: 'agency',
    name: 'Sydøstjyllands Politi',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'ldg-t2-pet', siteId: 'energinet_landerupgaard', tier: 2, type: 'agency',
    name: 'PET · Operations, Politiets Efterretningstjeneste',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 3, national authorities
  { id: 'ldg-t3-rigspoliti', siteId: 'energinet_landerupgaard', tier: 3, type: 'agency',
    name: 'Rigspolitiet',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'ldg-t3-fe', siteId: 'energinet_landerupgaard', tier: 3, type: 'agency',
    name: 'Forsvarets Efterretningstjeneste (FE)',
    contactMethods: ['api'], availabilityStatus: 'off-hours' },
  { id: 'ldg-t3-beredskab', siteId: 'energinet_landerupgaard', tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 4, military response (grid infra: no QRA priority, ground reinforcement + national coordination)
  { id: 'ldg-t4-qra', siteId: 'energinet_landerupgaard', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Quick Reaction Alert, Skrydstrup (F-35)',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'ldg-t4-forsvar', siteId: 'energinet_landerupgaard', tier: 4, type: 'agency',
    name: 'Forsvarskommandoen',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'ldg-t4-hjv', siteId: 'energinet_landerupgaard', tier: 4, type: 'agency',
    name: 'Hjemmeværnet Region Syddanmark',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 5, cross border grid coordination
  { id: 'ldg-t5-entsoe', siteId: 'energinet_landerupgaard', tier: 5, type: 'agency',
    name: 'ENTSO-E, European Network of Transmission System Operators for Electricity',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },

  // ═══════════════════════════════════════════════════════════
  // ENERGINET · Kassø
  // ═══════════════════════════════════════════════════════════

  // Tier 1, site personnel + integrated systems
  { id: 'kas-t1-sec', siteId: 'energinet_kassoe', tier: 1, type: 'internal',
    name: 'Energinet Site Security, Kassø',
    contactMethods: ['in-app', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'kas-t1-nk', siteId: 'energinet_kassoe', tier: 1, type: 'internal',
    name: 'Energinet Nationalt Kontrolcenter, Fredericia',
    contactMethods: ['phone', 'api'], availabilityStatus: 'on-shift' },
  { id: 'kas-t1-scada', siteId: 'energinet_kassoe', tier: 1, type: 'system',
    name: 'Energinet SCADA Broker',
    contactMethods: ['mqtt'], availabilityStatus: 'on-shift' },

  // Tier 2, local law enforcement
  { id: 'kas-t2-politi', siteId: 'energinet_kassoe', tier: 2, type: 'agency',
    name: 'Syd- og Sønderjyllands Politi',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'kas-t2-pet', siteId: 'energinet_kassoe', tier: 2, type: 'agency',
    name: 'PET · Operations, Politiets Efterretningstjeneste',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 3, national authorities
  { id: 'kas-t3-rigspoliti', siteId: 'energinet_kassoe', tier: 3, type: 'agency',
    name: 'Rigspolitiet',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'kas-t3-fe', siteId: 'energinet_kassoe', tier: 3, type: 'agency',
    name: 'Forsvarets Efterretningstjeneste (FE)',
    contactMethods: ['api'], availabilityStatus: 'off-hours' },
  { id: 'kas-t3-beredskab', siteId: 'energinet_kassoe', tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 4, military response (grid infra: no QRA priority, ground reinforcement + national coordination)
  { id: 'kas-t4-qra', siteId: 'energinet_kassoe', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Quick Reaction Alert, Skrydstrup (F-35)',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'kas-t4-forsvar', siteId: 'energinet_kassoe', tier: 4, type: 'agency',
    name: 'Forsvarskommandoen',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'kas-t4-hjv', siteId: 'energinet_kassoe', tier: 4, type: 'agency',
    name: 'Hjemmeværnet Region Syddanmark',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 5, cross border grid coordination
  { id: 'kas-t5-entsoe', siteId: 'energinet_kassoe', tier: 5, type: 'agency',
    name: 'ENTSO-E, European Network of Transmission System Operators for Electricity',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },

  // ═══════════════════════════════════════════════════════════
  // ENERGINET · Ferslev
  // ═══════════════════════════════════════════════════════════

  // Tier 1, site personnel + integrated systems
  { id: 'frv-t1-sec', siteId: 'energinet_ferslev', tier: 1, type: 'internal',
    name: 'Energinet Site Security, Ferslev',
    contactMethods: ['in-app', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'frv-t1-nk', siteId: 'energinet_ferslev', tier: 1, type: 'internal',
    name: 'Energinet Nationalt Kontrolcenter, Fredericia',
    contactMethods: ['phone', 'api'], availabilityStatus: 'on-shift' },
  { id: 'frv-t1-scada', siteId: 'energinet_ferslev', tier: 1, type: 'system',
    name: 'Energinet SCADA Broker',
    contactMethods: ['mqtt'], availabilityStatus: 'on-shift' },

  // Tier 2, local law enforcement
  { id: 'frv-t2-politi', siteId: 'energinet_ferslev', tier: 2, type: 'agency',
    name: 'Nordjyllands Politi',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'frv-t2-pet', siteId: 'energinet_ferslev', tier: 2, type: 'agency',
    name: 'PET · Operations, Politiets Efterretningstjeneste',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 3, national authorities
  { id: 'frv-t3-rigspoliti', siteId: 'energinet_ferslev', tier: 3, type: 'agency',
    name: 'Rigspolitiet',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'frv-t3-fe', siteId: 'energinet_ferslev', tier: 3, type: 'agency',
    name: 'Forsvarets Efterretningstjeneste (FE)',
    contactMethods: ['api'], availabilityStatus: 'off-hours' },
  { id: 'frv-t3-beredskab', siteId: 'energinet_ferslev', tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 4, military response (grid infra: no QRA priority, ground reinforcement + national coordination)
  { id: 'frv-t4-qra', siteId: 'energinet_ferslev', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Quick Reaction Alert, Skrydstrup (F-35)',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'frv-t4-forsvar', siteId: 'energinet_ferslev', tier: 4, type: 'agency',
    name: 'Forsvarskommandoen',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'frv-t4-hjv', siteId: 'energinet_ferslev', tier: 4, type: 'agency',
    name: 'Hjemmeværnet Region Nordjylland',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 5, cross border grid coordination
  { id: 'frv-t5-entsoe', siteId: 'energinet_ferslev', tier: 5, type: 'agency',
    name: 'ENTSO-E, European Network of Transmission System Operators for Electricity',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },

  // ═══════════════════════════════════════════════════════════
  // BILLUND AIRPORT (BLL / EKBI)
  // ═══════════════════════════════════════════════════════════
  // Second-busiest DK passenger airport + largest air cargo hub.
  // Municipal-owned. Sydøstjyllands Politi + TrekantBrand + Karup
  // for air response. Naviair Remote Tower Centre is the ATC seat.

  // Tier 1, site personnel + integrated systems
  { id: 'bll-t1-sec-ops', siteId: 'billund', tier: 1, type: 'internal',
    name: 'Billund Airport Security Operations Centre',
    contactMethods: ['in-app', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'bll-t1-duty-mgr', siteId: 'billund', tier: 1, type: 'internal',
    name: 'Billund Airport Duty Manager',
    contactMethods: ['phone', 'sms'], availabilityStatus: 'on-shift' },
  { id: 'bll-t1-atc', siteId: 'billund', tier: 1, type: 'internal',
    name: 'Naviair Remote Tower Centre, Billund',
    contactMethods: ['phone', 'in-app'], availabilityStatus: 'on-shift' },
  { id: 'bll-t1-arff', siteId: 'billund', tier: 1, type: 'internal',
    name: 'Billund Airport ARFF (fire station)',
    contactMethods: ['in-app', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'bll-t1-ground', siteId: 'billund', tier: 1, type: 'internal',
    name: 'Ground Operations Control',
    contactMethods: ['in-app', 'phone'], availabilityStatus: 'on-shift' },
  // Integrated systems
  { id: 'bll-sys-cameras', siteId: 'billund', tier: 1, type: 'system',
    name: 'Billund Airport CCTV / Video Management System',
    contactMethods: ['webhook'], availabilityStatus: 'on-shift' },
  { id: 'bll-sys-broker', siteId: 'billund', tier: 1, type: 'system',
    name: 'Billund Airport Operations Data Broker',
    contactMethods: ['mqtt'], availabilityStatus: 'on-shift' },

  // Tier 2, local law enforcement + national security service
  { id: 'bll-t2-politi', siteId: 'billund', tier: 2, type: 'agency',
    name: 'Sydøstjyllands Politi',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'bll-t2-pet', siteId: 'billund', tier: 2, type: 'agency',
    name: 'PET · Operations, Politiets Efterretningstjeneste',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'bll-t2-trekantbrand', siteId: 'billund', tier: 2, type: 'agency',
    name: 'Trekantområdets Brandvæsen',
    contactMethods: ['phone', 'in-app'], availabilityStatus: 'on-shift' },
  { id: 'bll-sys-eurocontrol', siteId: 'billund', tier: 2, type: 'system',
    name: 'EUROCONTROL Network Manager',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },

  // Tier 3, national authorities
  { id: 'bll-t3-rigspoliti', siteId: 'billund', tier: 3, type: 'agency',
    name: 'Rigspolitiet',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'bll-t3-fe', siteId: 'billund', tier: 3, type: 'agency',
    name: 'Forsvarets Efterretningstjeneste (FE)',
    contactMethods: ['api'], availabilityStatus: 'off-hours' },
  { id: 'bll-t3-beredskab', siteId: 'billund', tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'bll-t3-traf', siteId: 'billund', tier: 3, type: 'agency',
    name: 'Trafikstyrelsen (Danish Civil Aviation Authority)',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },

  // Tier 4, military response (air priority for Billund — Karup is nearest base)
  { id: 'bll-t4-qra', siteId: 'billund', tier: 4, type: 'agency',
    name: 'Flyvestation Karup (nearest air response base)',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'bll-t4-qra-skrydstrup', siteId: 'billund', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Quick Reaction Alert, Skrydstrup (F-35)',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'bll-t4-forsvar', siteId: 'billund', tier: 4, type: 'agency',
    name: 'Forsvarskommandoen',
    contactMethods: ['api', 'encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'bll-t4-hjv', siteId: 'billund', tier: 4, type: 'agency',
    name: 'Hærhjemmeværnsdistrikt Syd- og Sønderjylland',
    contactMethods: ['api', 'phone'], availabilityStatus: 'on-shift' },

  // Tier 5, NATO / international air coordination
  { id: 'bll-t5-nato-airc', siteId: 'billund', tier: 5, type: 'agency',
    name: 'NATO Combined Air Operations Centre, Uedem',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },

  // ── Odense Lufthavn (EKOD), Beldringe ──────────────────────────────
  //
  // Mirrors Billund's ladder, with Fyn's agencies substituted. The
  // tier-2 Politikreds is Fyns Politi and it is wired into that role's
  // destinationIds in roles.js; without that the impact cascade would
  // alert medical and fire that the scene is not declared safe, with no
  // police district able to declare it safe or release it.
  //
  // UNVERIFIED, and named neutrally for that reason: whether the
  // aerodrome runs full ATC or an AFIS service, and who provides it.
  // Billund's entry names Naviair's remote tower centre because that is
  // established there. Asserting the same here would be a guess printed
  // in front of an operator.
  { id: 'ode-t1-sec-ops', siteId: 'odense', tier: 1, type: 'internal',
    name: 'DK Regional Airport Security Operations',
    contactMethods: ['in-app', 'phone'], availabilityStatus: '24-7' },
  { id: 'ode-t1-duty-mgr', siteId: 'odense', tier: 1, type: 'internal',
    name: 'DK Regional Airport Duty Manager',
    contactMethods: ['in-app', 'phone'], availabilityStatus: '24-7' },
  { id: 'ode-t1-atc', siteId: 'odense', tier: 1, type: 'internal',
    name: 'DK Regional Airport Tower',
    contactMethods: ['phone', 'radio'], availabilityStatus: 'on-shift' },
  { id: 'ode-t1-arff', siteId: 'odense', tier: 1, type: 'internal',
    name: 'DK Regional Airport ARFF (fire station)',
    contactMethods: ['radio', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'ode-t1-ground', siteId: 'odense', tier: 1, type: 'internal',
    name: 'Ground Operations Control',
    contactMethods: ['in-app', 'radio'], availabilityStatus: 'on-shift' },
  { id: 'ode-sys-cameras', siteId: 'odense', tier: 1, type: 'system',
    name: 'DK Regional Airport CCTV / Video Management System',
    contactMethods: ['api'], availabilityStatus: '24-7' },
  { id: 'ode-sys-broker', siteId: 'odense', tier: 1, type: 'system',
    name: 'DK Regional Airport Operations Data Broker',
    contactMethods: ['api'], availabilityStatus: '24-7' },
  { id: 'ode-t2-politi', siteId: 'odense', tier: 2, type: 'agency',
    name: 'Fyns Politi',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'ode-t2-pet', siteId: 'odense', tier: 2, type: 'agency',
    name: 'PET · Operations, Politiets Efterretningstjeneste',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'ode-t2-beredskab-fyn', siteId: 'odense', tier: 2, type: 'agency',
    name: 'Beredskab Fyn',
    contactMethods: ['phone', 'in-app'], availabilityStatus: 'on-shift' },
  { id: 'ode-sys-eurocontrol', siteId: 'odense', tier: 2, type: 'system',
    name: 'EUROCONTROL Network Manager',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'ode-t3-rigspoliti', siteId: 'odense', tier: 3, type: 'agency',
    name: 'Rigspolitiet',
    contactMethods: ['encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'ode-t3-fe', siteId: 'odense', tier: 3, type: 'agency',
    name: 'Forsvarets Efterretningstjeneste (FE)',
    contactMethods: ['encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'ode-t3-beredskab', siteId: 'odense', tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen',
    contactMethods: ['phone', 'encrypted-email'], availabilityStatus: '24-7' },
  { id: 'ode-t3-traf', siteId: 'odense', tier: 3, type: 'agency',
    name: 'Trafikstyrelsen (Danish Civil Aviation Authority)',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'ode-t4-qra', siteId: 'odense', tier: 4, type: 'agency',
    name: 'Flyvestation Karup (nearest air response base)',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: '24-7' },
  { id: 'ode-t4-qra-skrydstrup', siteId: 'odense', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Quick Reaction Alert, Skrydstrup (F-35)',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: '24-7' },
  { id: 'ode-t4-forsvar', siteId: 'odense', tier: 4, type: 'agency',
    name: 'Forsvarskommandoen',
    contactMethods: ['encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'ode-t4-hjv', siteId: 'odense', tier: 4, type: 'agency',
    name: 'Hjemmeværnsdistrikt Fyn',
    contactMethods: ['phone', 'in-app'], availabilityStatus: 'on-shift' },
  { id: 'ode-t5-nato-airc', siteId: 'odense', tier: 5, type: 'agency',
    name: 'NATO Combined Air Operations Centre, Uedem',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },

  // ── Aarhus Lufthavn (EKAH), Tirstrup ───────────────────────────────
  //
  // Mirrors Odense's ladder, with East Jutland's agencies substituted.
  // The prefix is the ICAO code because 'aar-' is Aarhus Harbour's. The
  // tier-2 Politikreds is Østjyllands Politi, wired into that role's
  // destinationIds in roles.js next to the harbour's aar-t2-politi.
  //
  // The tower entry names Naviair because roles.js already carries
  // agency-naviair-twr-aar, "Naviair aerodromkontroltårn EKAH,
  // Tirstrup". Odense's entry stayed neutral for want of that.
  { id: 'ekah-t1-sec-ops', siteId: 'aarhus_airport', tier: 1, type: 'internal',
    name: 'Aarhus Lufthavn Security Operations',
    contactMethods: ['in-app', 'phone'], availabilityStatus: '24-7' },
  { id: 'ekah-t1-duty-mgr', siteId: 'aarhus_airport', tier: 1, type: 'internal',
    name: 'Aarhus Lufthavn Duty Manager',
    contactMethods: ['in-app', 'phone'], availabilityStatus: '24-7' },
  { id: 'ekah-t1-atc', siteId: 'aarhus_airport', tier: 1, type: 'internal',
    name: 'Naviair Tower Aarhus (EKAH)',
    contactMethods: ['phone', 'radio'], availabilityStatus: 'on-shift' },
  { id: 'ekah-t1-arff', siteId: 'aarhus_airport', tier: 1, type: 'internal',
    name: 'Aarhus Lufthavn ARFF (fire station)',
    contactMethods: ['radio', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'ekah-t1-ground', siteId: 'aarhus_airport', tier: 1, type: 'internal',
    name: 'Ground Operations Control',
    contactMethods: ['in-app', 'radio'], availabilityStatus: 'on-shift' },
  { id: 'ekah-sys-cameras', siteId: 'aarhus_airport', tier: 1, type: 'system',
    name: 'Aarhus Lufthavn CCTV / Video Management System',
    contactMethods: ['api'], availabilityStatus: '24-7' },
  { id: 'ekah-sys-broker', siteId: 'aarhus_airport', tier: 1, type: 'system',
    name: 'Aarhus Lufthavn Operations Data Broker',
    contactMethods: ['api'], availabilityStatus: '24-7' },
  { id: 'ekah-t2-politi', siteId: 'aarhus_airport', tier: 2, type: 'agency',
    name: 'Østjyllands Politi',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'ekah-t2-pet', siteId: 'aarhus_airport', tier: 2, type: 'agency',
    name: 'PET · Operations, Politiets Efterretningstjeneste',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'ekah-t2-beredskab-sikkerhed', siteId: 'aarhus_airport', tier: 2, type: 'agency',
    name: 'Beredskab & Sikkerhed',
    contactMethods: ['phone', 'in-app'], availabilityStatus: 'on-shift' },
  { id: 'ekah-sys-eurocontrol', siteId: 'aarhus_airport', tier: 2, type: 'system',
    name: 'EUROCONTROL Network Manager',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
  { id: 'ekah-t3-rigspoliti', siteId: 'aarhus_airport', tier: 3, type: 'agency',
    name: 'Rigspolitiet',
    contactMethods: ['encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'ekah-t3-fe', siteId: 'aarhus_airport', tier: 3, type: 'agency',
    name: 'Forsvarets Efterretningstjeneste (FE)',
    contactMethods: ['encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'ekah-t3-beredskab', siteId: 'aarhus_airport', tier: 3, type: 'agency',
    name: 'Beredskabsstyrelsen',
    contactMethods: ['phone', 'encrypted-email'], availabilityStatus: '24-7' },
  { id: 'ekah-t3-traf', siteId: 'aarhus_airport', tier: 3, type: 'agency',
    name: 'Trafikstyrelsen (Danish Civil Aviation Authority)',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: 'on-shift' },
  { id: 'ekah-t4-qra', siteId: 'aarhus_airport', tier: 4, type: 'agency',
    name: 'Flyvestation Karup (nearest air response base)',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: '24-7' },
  { id: 'ekah-t4-qra-skrydstrup', siteId: 'aarhus_airport', tier: 4, type: 'agency',
    name: 'Flyvevåbnet Quick Reaction Alert, Skrydstrup (F-35)',
    contactMethods: ['encrypted-email', 'phone'], availabilityStatus: '24-7' },
  { id: 'ekah-t4-forsvar', siteId: 'aarhus_airport', tier: 4, type: 'agency',
    name: 'Forsvarskommandoen',
    contactMethods: ['encrypted-email'], availabilityStatus: 'on-shift' },
  { id: 'ekah-t4-hjv', siteId: 'aarhus_airport', tier: 4, type: 'agency',
    name: 'Hjemmeværnsdistrikt Østjylland',
    contactMethods: ['phone', 'in-app'], availabilityStatus: 'on-shift' },
  { id: 'ekah-t5-nato-airc', siteId: 'aarhus_airport', tier: 5, type: 'agency',
    name: 'NATO Combined Air Operations Centre, Uedem',
    contactMethods: ['api'], availabilityStatus: 'on-shift' },
];

// ═══════════════════════════════════════════════════════════════════
// P75 additions — new Danish agencies + universal tier-5 destinations
// ───────────────────────────────────────────────────────────────────
// Rather than duplicate ~15 destinations across 8 sites by hand, expand
// programmatically. Preserves existing site-specific IDs; new IDs use
// per-site prefix + tier/agency suffix.
// ═══════════════════════════════════════════════════════════════════

// Politikreds entries declare their official politi.dk name inline.
// Until 2026-09-22 cph-t2-politi and esb-t2-politi declared one name
// here and had it silently overwritten by a rename pass at this point
// in the file. A declared value that a later pass rewrites is two
// sources of truth for one field, and the second one is invisible to
// anyone reading the table.

const _SITE_PREFIXES = {
  cph: 'cph',
  esbjerg: 'esb',
  aarhus_harbour: 'aar',
  energinet_hovegaard: 'hvg',
  energinet_bjaeverskov: 'bjk',
  energinet_landerupgaard: 'ldg',
  energinet_kassoe: 'kas',
  energinet_ferslev: 'frv',
  energinet_amager_koblingsstation: 'amk',
  // Billund and Odense declare their own national endpoints inline but
  // were never added here, so they had no CFCS, Center for Terroranalyse,
  // NC3 or tier-5 endpoint (audit of 2026-10-30).
  billund: 'bll',
  odense: 'ode',
};

const _UNIVERSAL_CYBER_INTEL = [
  { tier: 3, type: 'agency', name: 'CFCS · Centre for Cybersecurity', suffix: 't3-cfcs',    ch: ['api', 'encrypted-email'] },
  { tier: 3, type: 'agency', name: 'PET · Center for Terror Analyse (CTA)', suffix: 't3-cta', ch: ['encrypted-email', 'phone'] },
  { tier: 3, type: 'agency', name: 'Rigspolitiet · NC3 (National Cyber Crime Center)', suffix: 't3-nc3', ch: ['api'] },
];
const _UNIVERSAL_TIER5 = [
  { tier: 5, type: 'agency', name: 'Statsministeriet · Kriseberedskab', suffix: 't5-stm',      ch: ['phone', 'encrypted-email'] },
  { tier: 5, type: 'agency', name: 'NOST · National Operativ Stab',     suffix: 't5-nost',     ch: ['api', 'encrypted-email'] },
  { tier: 5, type: 'agency', name: 'NORDEFCO · Nordic Defence Cooperation', suffix: 't5-nordefco', ch: ['api'] },
  { tier: 5, type: 'agency', name: 'EUROPOL',                            suffix: 't5-europol',  ch: ['api'] },
  { tier: 5, type: 'agency', name: 'NATO Air Policing Baltic',           suffix: 't5-nap-baltic', ch: ['api'] },
];
const _CPH_ONLY = [
  { tier: 3, type: 'agency', name: 'Trafikstyrelsen · Aviation Authority', suffix: 't3-trafikstyr', ch: ['api', 'encrypted-email'] },
];
const _ESBJERG_ONLY = [
  { tier: 2, type: 'agency', name: 'JRCC Denmark · Joint Rescue Coordination Centre', suffix: 't2-jrcc', ch: ['api', 'phone'] },
];
const _ENERGY_SITE = [
  { tier: 1, type: 'agency', name: 'Energinet Kontrolcenter · Grid Control Room', suffix: 't1-kontrol', ch: ['api', 'phone'] },
  { tier: 3, type: 'agency', name: 'Energistyrelsen · Danish Energy Agency', suffix: 't3-enagency',  ch: ['api'] },
  { tier: 3, type: 'agency', name: 'Sektorberedskab Energi',                 suffix: 't3-sektorber', ch: ['api', 'phone'] },
];

function _pushForSite(siteId, entries) {
  const pfx = _SITE_PREFIXES[siteId];
  if (!pfx) return;
  for (const e of entries) {
    const id = `${pfx}-${e.suffix}`;
    // Idempotent. A site that also declares one of these inline would
    // otherwise end up with the id twice.
    if (DESTINATIONS.some(d => d.id === id)) continue;
    DESTINATIONS.push({
      id,
      siteId, tier: e.tier, type: e.type, name: e.name,
      contactMethods: e.ch, availabilityStatus: 'on-shift',
    });
  }
}

// Apply universal cyber/intel + tier-5 to every configured site
for (const sid of Object.keys(_SITE_PREFIXES)) {
  _pushForSite(sid, _UNIVERSAL_CYBER_INTEL);
  _pushForSite(sid, _UNIVERSAL_TIER5);
}
_pushForSite('cph',     _CPH_ONLY);
_pushForSite('esbjerg', _ESBJERG_ONLY);
for (const sid of ['energinet_hovegaard', 'energinet_bjaeverskov', 'energinet_landerupgaard', 'energinet_kassoe', 'energinet_ferslev', 'energinet_amager_koblingsstation']) {
  _pushForSite(sid, _ENERGY_SITE);
}
// AMK (Amager Koblingsstation) missed the original CPH-metro Politi row —
// add its local Politikreds now (Amager is under Københavns Politi).
_pushForSite('energinet_amager_koblingsstation', [
  { tier: 2, type: 'agency', name: 'Københavns Politi', suffix: 't2-politi', ch: ['encrypted-email', 'phone'] },
]);

// Load overrides from localStorage (destination edits persist across refreshes)
// Storage key bumped 2026-08-11 to v5 — invalidates cached v4 overrides that
// don't include the P75 additions (CFCS, NOST, NORDEFCO, JRCC, Energistyrelsen etc).
const STORAGE_KEY = 'isr_c2_destinations_overrides_v5';
function loadOverrides() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw);
  } catch (e) { return null; }
}
function saveOverrides() {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(DESTINATIONS));
  } catch (e) {}
}
const overrides = loadOverrides();
if (Array.isArray(overrides) && overrides.length) {
  DESTINATIONS.length = 0;
  DESTINATIONS.push(...overrides);
}

// Re-add any consequence destination the override wipe removed. An
// override array saved before these entries shipped does not contain
// them, and without this the impact cascade escalates to ids that no
// longer resolve, so medical, fire and rescue silently receive nothing.
// Runs after the override load for exactly that reason, matching the
// Aktionsstyrken block below. Never overwrites an existing entry, so an
// operator's own edit to one of these still wins.
(() => {
  const present = new Set(DESTINATIONS.map(d => d.id));
  for (const d of CONSEQUENCE_DESTINATIONS) {
    if (!present.has(d.id)) DESTINATIONS.push({ ...d });
  }
})();

// Auto-add Aktionsstyrken destinations per site. AKS is the national
// police tactical unit that responds to any critical incident. Rather
// than adding one entry per site inline in every site's block above
// (repetitive, easy to miss when adding a new site), add them at boot
// by scanning existing site IDs and adding a matching AKS entry per
// site if one doesn't already exist. Same pattern any national-role
// service could adopt (PET, FE, Beredskabsstyrelsen national coord).
(() => {
  // siteId null marks a SHARED destination (the consequence agencies),
  // not a site. Including it generated an Aktionsstyrken entry for "no
  // site", whose prefix came from the first shared destination,
  // amk-hovedstaden. That produced id 'amk-t3-aks' with siteId null,
  // colliding with Amager Koblingsstation's real amk-t3-aks, because
  // that site's code is also AMK. getDestination returns the first
  // match, so which one you got depended on array order.
  const existingSiteIds = new Set(DESTINATIONS.map(d => d.siteId).filter(id => id != null));
  const existingAksIds = new Set(DESTINATIONS.filter(d => /-t3-aks$/.test(d.id)).map(d => d.siteId));
  for (const sid of existingSiteIds) {
    if (existingAksIds.has(sid)) continue;
    // Site-code prefix derived from existing destinations. Falls back
    // to the siteId itself if no naming convention detected.
    const sample = DESTINATIONS.find(d => d.siteId === sid);
    const prefix = sample?.id?.split('-')[0] || sid;
    DESTINATIONS.push({
      id: `${prefix}-t3-aks`,
      siteId: sid,
      tier: 3,
      type: 'agency',
      name: 'Aktionsstyrken, national police tactical unit',
      contactMethods: ['api', 'encrypted-email', 'phone'],
      availabilityStatus: 'on-shift',
      domains: ['ground'],
    });
  }
})();

// Every site reaches the national agencies. The comment above the
// Aktionsstyrken block named this as the pattern to adopt, and the
// 2026-10-30 audit showed why: Amager Koblingsstation had no PET, FE,
// Rigspolitiet, Beredskabsstyrelsen, Forsvarskommandoen, air force or
// Hjemmeværnet endpoint at all, so nothing about an incident there could
// reach them. For each national service, every site that lacks it gets a
// copy of Copenhagen's entry (the reference site), with its own id and
// site. Runs after the override load for the same reason as the blocks
// above, and never touches an entry a site already has, so a site's own
// declaration (Billund's Karup entry, say) and an operator's edit win.
// The universal cyber, terror-analysis, cyber-crime and tier-5 endpoints
// were only pushed before the override load, so a browser with saved
// destination edits never got the ones added for Billund and Odense.
// Re-applied here, after the load. Idempotent: nothing already present
// is touched.
for (const sid of Object.keys(_SITE_PREFIXES)) {
  _pushForSite(sid, _UNIVERSAL_CYBER_INTEL);
  _pushForSite(sid, _UNIVERSAL_TIER5);
}

export const NATIONAL_SERVICE_SUFFIXES = Object.freeze([
  't2-pet',          // PET, Politiets Efterretningstjeneste
  't3-rigspoliti',   // Rigspolitiet
  't3-fe',           // Forsvarets Efterretningstjeneste
  't3-beredskab',    // Beredskabsstyrelsen
  't4-qra',          // Flyvevåbnet, quick reaction alert
  't4-forsvar',      // Forsvarskommandoen
  't4-hjv',          // Hjemmeværnet
]);
(() => {
  const siteIds = [...new Set(DESTINATIONS.map(d => d.siteId).filter(id => id != null))];
  for (const suffix of NATIONAL_SERVICE_SUFFIXES) {
    const template = DESTINATIONS.find(d => d.id === `cph-${suffix}`)
      || DESTINATIONS.find(d => d.siteId != null && d.id.endsWith(`-${suffix}`));
    if (!template) continue;
    for (const sid of siteIds) {
      if (DESTINATIONS.some(d => d.siteId === sid && d.id.endsWith(`-${suffix}`))) continue;
      const prefix = DESTINATIONS.find(d => d.siteId === sid)?.id?.split('-')[0] || sid;
      DESTINATIONS.push({ ...template, id: `${prefix}-${suffix}`, siteId: sid });
    }
  }
})();

const _listeners = new Set();
function _notify() { _listeners.forEach(fn => fn()); }
export function onDestinationsChange(fn) { _listeners.add(fn); return () => _listeners.delete(fn); }

export function destinationsForSite(siteId) {
  return DESTINATIONS.filter(d => d.siteId === siteId).sort((a, b) => a.tier - b.tier || a.name.localeCompare(b.name));
}

// ── Domain relevance layer ──
// Every destination declares which operational domains it cares about
// (maritime, aviation, ground, intel, cyber). Every event carries a
// domainScope Set that starts from site type + platform and grows as
// the trajectory evolves or linked shadow events are added at other
// sites. destinationsForEvent applies the intersection so an inland
// event never routes to Kystvagten but a drone that crosses the
// coastline does. Additive to destinationsForSite — same base list,
// domain filter on top.
export const DOMAIN_VOCAB = ['maritime', 'aviation', 'ground', 'intel', 'cyber', 'all'];

// Inference used at module boot to attach `domains: [...]` to every
// destination in DESTINATIONS. Keeps the catalog readable without
// hand-tagging every one of ~250 entries. Fallback is `['all']` so a
// mis-classified destination stays visible rather than silently hidden.
function _inferDomainsForDestination(dest) {
  const n = (dest.name || '').toLowerCase();
  // Explicit override wins over inference.
  if (Array.isArray(dest.domains) && dest.domains.length) return dest.domains;
  // Internal site staff own the site regardless of domain.
  if (dest.type === 'internal') return ['all'];
  // System integrations: NOTAM feeds are aviation, SCADA + camera stay ground.
  if (dest.type === 'system') {
    if (/eurocontrol|notam|aviation/.test(n)) return ['aviation'];
    if (/scada|mqtt|broker/.test(n)) return ['all'];
    if (/camera|surveillance/.test(n)) return ['all'];
    return ['all'];
  }
  // Agency mapping (order matters — most specific first).
  if (/kystvagt|søværn|soevaern|marcom|jrcc|joint rescue|vessel traffic|vts/.test(n)) return ['maritime'];
  if (/søfartsstyrelsen/.test(n)) return ['maritime'];
  if (/nato allied air|allied air command|ramstein|air policing|combined air operations|caoc/.test(n)) return ['aviation'];
  if (/flyvevåbnet|flyvevaabnet|quick reaction|f-35|f-16|karup|skrydstrup|luftforsvar|kontrolgruppen/.test(n)) return ['aviation'];
  if (/trafikstyrelsen|eurocontrol/.test(n)) return ['aviation'];
  if (/cfcs|nc3|cyber/.test(n)) return ['cyber'];
  if (/rigspoliti/.test(n)) return ['all'];
  if (/\bpet\b|efterretning/.test(n)) return ['all'];
  if (/\bpoliti\b/.test(n)) return ['ground'];
  if (/hæren|haeren|slagelse|høvelte|hoevelte|varde|bornholm|oksbøl|oksboel/.test(n)) return ['ground'];
  if (/hjemmev|beredskab|region|kommune/.test(n)) return ['all'];
  if (/forsvarskommand|nordefco|nato/.test(n)) return ['all'];
  return ['all'];
}
function _annotateDomains() {
  DESTINATIONS.forEach(d => { d.domains = _inferDomainsForDestination(d); });
}
_annotateDomains();

// Filter destinations for a site by an event's live domainScope.
// A destination is included when it declares 'all' OR shares at least
// one domain with the event scope. Falls back to the raw per-site list
// when event.domainScope is missing (backwards-compat for callers that
// haven't been event-aware wired up yet).
export function destinationsForEvent(event) {
  if (!event || !event.siteId) return [];
  const base = destinationsForSite(event.siteId);
  const scope = Array.isArray(event.domainScope) ? event.domainScope : null;
  if (!scope || !scope.length) return base;
  return base.filter(d => {
    const domains = Array.isArray(d.domains) && d.domains.length ? d.domains : ['all'];
    if (domains.includes('all')) return true;
    return domains.some(dom => scope.includes(dom));
  });
}

// The responsible police district for an event, as destination ids.
//
// Every site declares exactly one tier-2 Politikreds, and every site's
// domain scope includes 'ground', which is the domain a police
// destination carries, so this resolves at every site including ones
// added later. Deterministic and offline: it reads the same
// hand-configured destination table the rest of the escalation system
// reads.
//
// NOT derived from sovereign_geo_routing. That module returns role ids
// rather than destination ids, needs a 30MB Datafordeler polygon pull,
// is never primed in a normal session, and its own authors marked it
// non-authoritative for routing in two separate files. It is for
// display and audit enrichment, not for deciding who gets a case.
//
// Returns an array because the shape allows more than one, though every
// site configured today yields exactly one.
export function localPoliceDestinationIds(event) {
  return destinationsForEvent(event)
    .filter(d => d.tier === 2 && destinationParent(d) === 'Politi')
    .map(d => d.id);
}

// Companion to destinationsForSite() — same hand-configured destinations
// PLUS a `geoContext` object describing which kommune/politikreds/region
// this site's coordinates fall inside. Non-authoritative for routing;
// intended for UI display + narrative enrichment + audit trails.
// Returns null geoContext if the sovereign geo router isn't primed or
// the site has no lat/lon.
export function destinationsForSiteWithGeoContext(siteId, siteLatLon) {
  const destinations = destinationsForSite(siteId);
  let geoContext = null;
  try {
    const resolver = (typeof window !== 'undefined' && window.__isr_geo_routing) ? window.__isr_geo_routing : null;
    const stats = resolver?.stats?.();
    if (resolver && stats?.primed && siteLatLon?.lat != null && siteLatLon?.lon != null) {
      const geo = resolver.forPoint(siteLatLon.lat, siteLatLon.lon);
      if (geo?.admins) geoContext = { ...geo.admins, receiverIds: geo.ids || [] };
    }
  } catch (_) { /* fail-safe */ }
  return { destinations, geoContext };
}

// Infer the parent agency short name from the raw destination name.
// Groups everything under one banner so escalate/rules UI can collapse
// tier-4's "Flyvevåbnet Kontrolgruppen + Flyvevåbnet QRA + ..." into a
// single "Flyvevåbnet" row with a departments dropdown.
export function destinationParent(dest) {
  const n = dest.name || '';
  // Site-scoped operations + systems
  if (n.startsWith('Copenhagen Airport') || n.startsWith('DK Airport') || n.startsWith('DK Regional Airport') || n.startsWith('Port of Esbjerg')) {
    return dest.type === 'system' ? 'Site Systems' : 'Site Operations';
  }
  if (/Energinet/.test(n)) return dest.type === 'system' ? 'Energinet Systems' : 'Energinet Operations';
  // Danish agencies
  if (n.startsWith('Politi ') || /\bPolitikreds\b/.test(n)) return 'Politi';
  // Politikreds names by district — group under 'Politi' even without prefix.
  //
  // All twelve official districts, written in full. The previous list
  // abbreviated two of them and expected ' Politi' to follow
  // immediately, so 'Sydsjællands og Lolland-Falsters Politi' fell
  // through to 'Other'. That silently removed police from every
  // routing decision for Bjæverskov, including the impact cascade and
  // the "escalate to local Politi" action, which reported no district
  // configured while one was sitting in the table.
  if (/(Københavns|Københavns Vestegns|Vestegnens|Nordsjællands|Midt- og Vestsjællands|Sydsjællands og Lolland-Falsters|Fyns|Syd- og Sønderjyllands|Sydøstjyllands|Midt- og Vestjyllands|Østjyllands|Nordjyllands|Bornholms) Politi/.test(n)) return 'Politi';
  if (n.startsWith('PET')) return 'PET';
  if (n.startsWith('Rigspoliti')) return 'Rigspolitiet';
  if (n.startsWith('Forsvarets Efterretning') || /\bFE\b/.test(n)) return 'FE';
  if (n.startsWith('Beredskabsstyrelsen')) return 'Beredskabsstyrelsen';
  if (n.startsWith('Sektorberedskab')) return 'Beredskabsstyrelsen';
  if (n.startsWith('Flyvevåbnet') || /Quick Reaction/i.test(n)) return 'Flyvevåbnet';
  if (n.startsWith('Forsvarskommandoen')) return 'Forsvarskommandoen';
  if (n.startsWith('Hjemmeværnet')) return 'Hjemmeværnet';
  if (n.startsWith('Søværnet') || n.startsWith('Kystvagt')) return 'Søværnet';
  if (n.startsWith('JRCC')) return 'JRCC';
  if (n.startsWith('CFCS')) return 'CFCS';
  if (n.startsWith('Trafikstyrelsen')) return 'Trafikstyrelsen';
  if (n.startsWith('Energistyrelsen')) return 'Energistyrelsen';
  if (n.startsWith('Statsministeriet')) return 'Statsministeriet';
  if (n.startsWith('NOST')) return 'NOST';
  // International + aviation
  if (n.startsWith('Eurocontrol')) return 'Eurocontrol';
  if (n.startsWith('NATO') || n.startsWith('Combined Air') || /Ramstein|Uedem/.test(n)) return 'NATO';
  if (n.startsWith('NORDEFCO')) return 'NORDEFCO';
  if (n.startsWith('EUROPOL')) return 'EUROPOL';
  if (n.startsWith('ENTSO-E')) return 'ENTSO-E';
  return dest.type === 'internal' ? 'Site Operations' : (dest.type === 'system' ? 'Site Systems' : 'Other');
}

// Short department label — what appears in the dropdown after parent
// agency is expanded. Strips redundant agency prefix + trailing location.
export function destinationShortLabel(dest) {
  const parent = destinationParent(dest);
  let label = dest.name || '';
  // Strip parent prefix
  const prefixes = [
    parent + ' ',
    'Copenhagen Airport ',
    'DK Airport ',
    'DK Regional Airport ',
    'Port of Esbjerg ',
  ];
  for (const p of prefixes) {
    if (label.startsWith(p)) label = label.slice(p.length);
  }
  // Strip trailing "(F-35)" or similar parenthetical type hints
  return label.trim();
}

// A European or international body: Eurocontrol, Europol, ENTSO-E, NATO
// and its air and maritime commands, NORDEFCO. Never preselected in an
// escalation (escalation_recommendation.js) and never sent to by an
// auto-rule (rules.js): a site operator tells the Danish authorities, and
// they decide whether these are told. Matched by name because that is
// what identifies them across the per-site copies, with the obvious
// others an admin might add (Frontex, EASA, Interpol, anything European)
// included, and an explicit `international: true` on a destination wins.
// Tier 5 also holds two Danish bodies, NOST and Statsministeriet's crisis
// staff, which are not international and do not match.
const _INTERNATIONAL_BODY = /\b(eurocontrol|europol|entso-e|nato|nordefco|frontex|easa|interpol|european)\b|combined air operations centre/i;
export function isInternationalBody(d) {
  if (d?.international === true) return true;
  if (d?.international === false) return false;
  return _INTERNATIONAL_BODY.test(d?.name || '');
}

// Group destinations by parent agency within a single tier.
// Returns [{ parent, departments: [dest, ...] }, ...] alphabetically
// ordered by parent name — but 'Other' (catch-all bucket) always sorts
// to the bottom of its tier so it doesn't wedge into the middle.
export function groupByParent(destinations) {
  const map = new Map();
  for (const d of destinations) {
    const p = destinationParent(d);
    if (!map.has(p)) map.set(p, []);
    map.get(p).push(d);
  }
  return Array.from(map.entries())
    .map(([parent, departments]) => ({ parent, departments }))
    .sort((a, b) => {
      if (a.parent === 'Other' && b.parent !== 'Other') return 1;
      if (b.parent === 'Other' && a.parent !== 'Other') return -1;
      return a.parent.localeCompare(b.parent);
    });
}

// Every destination, as a snapshot.
//
// A copy rather than the array itself, so a caller cannot mutate the
// registry by accident. Note that DESTINATIONS is mutated IN PLACE when
// a saved override loads (length = 0 then push), so array identity is
// stable and a caller holding the live reference would not go stale —
// the copy is about write protection, not about identity.
//
// It does mean a snapshot taken before an override or a runtime edit is
// out of date afterwards. Subscribe to onDestinationsChange if you hold
// one, as agency_ownership does.
export function allDestinations() { return DESTINATIONS.slice(); }

export function getDestination(id) {
  return DESTINATIONS.find(d => d.id === id);
}

export function destinationTypeLabel(type) {
  return { internal: 'Internal', agency: 'External Agency', system: 'External System' }[type] || type;
}

// ── Channel metadata (icon + latency + delivery description) ──
export const CHANNEL_META = {
  'in-app':          { icon: '💬', label: 'In-app',  latency: 'instant',      fmt: 'Displays in the operator console with the full event. Single-click acknowledgment.', urgency: 'live' },
  'sms':             { icon: '📱', label: 'SMS',     latency: 'under 30 sec', fmt: 'Text message with event summary and secure evidence link.',                            urgency: 'high' },
  'phone':           { icon: '📞', label: 'Phone',   latency: 'under 2 min',  fmt: 'Automated voice call. Press 1 to acknowledge.',                                        urgency: 'high' },
  'encrypted-email': { icon: '📧', label: 'Email',   latency: 'under 5 min',  fmt: 'Encrypted email with full brief and evidence link.',                                   urgency: 'med'  },
  'webhook':         { icon: '🔌', label: 'Webhook', latency: 'instant',      fmt: 'Machine push. JSON payload to integrated endpoint.',                                   urgency: 'sys'  },
  'mqtt':            { icon: '📡', label: 'MQTT',    latency: 'instant',      fmt: 'Broker message. Retained topic for late subscribers.',                                 urgency: 'sys'  },
  'api':             { icon: '⚙️', label: 'API',     latency: 'under 10 sec', fmt: 'Direct integration call to Genetec, Milestone, or equivalent platform.',              urgency: 'sys'  },
};

// ── Destination guidance (use cases, exclusions, operational notes) ──
const _DEST_GUIDANCE_BY_TIER_TYPE = {
  '1-internal': {
    useCases: [
      'Any confirmed threat within site perimeter',
      'Primary physical response on the ground',
      'Hostile drone detected on the property',
    ],
    notAppropriate: [
      'False positives already dismissed',
      'Friendly identifications (log only)',
    ],
    notes: 'Primary site responders. Dispatch for any confirmed threat. Continuous shift coverage.',
  },
  '1-system': {
    useCases: [
      'Every confirmed event, for audit record',
      'Downstream integration with VMS, SCADA, or SIEM',
      'Machine readable event distribution',
    ],
    notAppropriate: [
      'Any workflow requiring human decision',
    ],
    notes: 'Machine integration. Automatic dispatch on every escalation. No acknowledgment expected.',
  },
  '2-agency': {
    useCases: [
      'Confirmed hostile within site perimeter',
      'Persistent unknown platform',
      'Any incident requiring police involvement',
    ],
    notAppropriate: [
      'High altitude reconnaissance (Tier 3 domain)',
      'Registered inspection flights on schedule',
    ],
    notes: 'Response window 5 to 15 minutes. Await acknowledgment before Tier 3 escalation.',
  },
  '2-system': {
    useCases: [
      'Aviation impact (Eurocontrol NOTAM)',
      'Maritime impact (Vessel Traffic Services)',
      'Coordination required with airspace or waterway operators',
    ],
    notAppropriate: [
      'Ground only threats without aviation or maritime impact',
    ],
    notes: 'Machine coordination. Automatic dispatch when threat class matches operational impact rules.',
  },
  '3-agency': {
    useCases: [
      'High altitude reconnaissance exceeding 10 minutes',
      'Weapon visually confirmed',
      'Incident spanning multiple jurisdictions',
    ],
    notAppropriate: [
      'Any incident resolvable at Tier 1 or Tier 2',
    ],
    notes: 'National level dispatch. Reserved for events exceeding local response capability.',
  },
  '4-agency': {
    useCases: [
      'Unauthorised aircraft in restricted airspace',
      'Missile signature confirmed',
      'Coordinated multi drone attack',
    ],
    notAppropriate: [
      'Any threat resolvable without military response',
    ],
    notes: 'Radiofrequency silence protocol on dispatch. Flyvevåbnet assumes operational control. Nonrecallable.',
  },
  '5-agency': {
    useCases: [
      'Confirmed cross border origin',
      'Missile with foreign launch signature',
      'Attack pattern indicating state actor',
    ],
    notAppropriate: [
      'Domestic scale incidents',
    ],
    notes: 'International handoff. Automatic dispatch only for precleared threat classes (missile, fighter jet incursion).',
  },
};

// ── AIRPORT ROLES, IN AIRPORT WORDS ───────────────────────────────────
//
// The tier-and-type guidance above gave the tower, the fire service, the
// duty manager and ground ops the same three lines ("Primary physical
// response on the ground", "Dispatch for any confirmed threat"), and
// listed maritime impact for the NOTAM system. Lucas, 2026-10-27: "AI
// generated as shit ... choice of words that are like an airport". At an
// airport each role gets what it actually does and when it wants to
// hear about a drone. Keyed on the id suffix, which both airports share
// (cph-t1-atc, bll-t1-atc), and used only where the site is an airport.
// What the role does with the report stays theirs: we are the messenger.
const _AIRPORT_GUIDANCE = {
  't1-atc': {
    useCases: ['Drone inside the control zone or on the approach and climb-out paths', 'Drone near a runway, a threshold or the extended centreline'],
    notAppropriate: ['Drones well clear of the control zone and the approach paths', 'Authorised flights the tower already knows about'],
    notes: 'The tower decides runway use and traffic. Run by the air navigation service provider, not the airport. Wants position against the runways, height in feet and track.',
  },
  't1-duty-mgr': {
    useCases: ['Every confirmed drone on or near the airport', 'Anything that could hold traffic or close a runway'],
    notAppropriate: ['Detections already dismissed', 'Authorised flights logged for the record'],
    notes: 'Runs the airport side from the operations centre: runway availability with the tower, terminals, airlines and other stakeholders. On duty around the clock.',
  },
  't1-sec-ops': {
    useCases: ['Every confirmed drone on or near the airport', 'Search for the pilot and the launch point around the fence'],
    notAppropriate: ['Detections already dismissed'],
    notes: 'Airport security: cameras, fence, patrols and the line to the police. On duty around the clock.',
  },
  't1-ground': {
    useCases: ['Drone over the manoeuvring area, the aprons or the stands', 'Drone low over vehicles and staff airside'],
    notAppropriate: ['Drones landside or outside the fence'],
    notes: 'Controls vehicles and staff airside, and agrees movements on the aprons with the tower.',
  },
  't1-fire': {
    useCases: ['Drone over the runways, aprons or stands', 'Drone near the fuel farm or an aircraft being fuelled', 'Any report of a fall, debris or impact'],
    notAppropriate: ['Drones outside the fence with no ground risk'],
    notes: 'Airport rescue and fire fighting, on station around the clock. Told so the crews know.',
  },
  't1-arff': {
    useCases: ['Drone over the runway, aprons or stands', 'Drone near the fuel farm or an aircraft being fuelled', 'Any report of a fall, debris or impact'],
    notAppropriate: ['Drones outside the fence with no ground risk'],
    notes: 'Airport rescue and fire fighting, on station around the clock. Told so the crews know.',
  },
  'sys-genetec': {
    useCases: ['Every drone within reach of the airport cameras'],
    notAppropriate: ['Anything that needs a person to decide'],
    notes: 'Points the cameras at the live track and records it. Automatic, nobody acknowledges it.',
  },
  'sys-cameras': {
    useCases: ['Every drone within reach of the airport cameras'],
    notAppropriate: ['Anything that needs a person to decide'],
    notes: 'Points the cameras at the live track and records it. Automatic, nobody acknowledges it.',
  },
  'sys-scada': {
    useCases: ['Every confirmed drone, so it shows on the airport operations feed'],
    notAppropriate: ['Anything that needs a person to decide'],
    notes: "Puts the alert on the feed the airport's own systems read. Automatic, nobody acknowledges it.",
  },
  'sys-broker': {
    useCases: ['Every confirmed drone, so it shows on the airport operations feed'],
    notAppropriate: ['Anything that needs a person to decide'],
    notes: "Puts the alert on the feed the airport's own systems read. Automatic, nobody acknowledges it.",
  },
  'sys-eurocontrol': {
    useCases: ['Drone activity that may restrict the airspace or the runways for some time'],
    notAppropriate: ['Short sightings already over', 'Drones clear of the airspace around the airport'],
    notes: 'Airspace notices and flow measures are issued by the air navigation service and the network manager, not by the airport. Never ticked by default.',
  },
  't2-politi': {
    useCases: ['Every confirmed hostile drone at the airport', 'Search for the pilot and the launch point', 'Repeated or persistent drone activity'],
    notAppropriate: ['Authorised flights logged for the record'],
    notes: 'The police lead the response to an unauthorised drone and search for the pilot. They decide what happens next.',
  },
  't2-pet': {
    useCases: ['Drones that look organised: formations, repeat visits, no catalogue match', 'Drones over critical parts of the airport'],
    notAppropriate: ['A single hobby drone straying near the fence'],
    notes: 'The police intelligence and security service. Assesses who is behind it, so the reported type and signatures matter most.',
  },
  't2-trekantbrand': {
    useCases: ['Any report of a fall, debris or fire on or near the airport', 'Back-up for the airport fire station'],
    notAppropriate: ['Drones with no ground risk'],
    notes: 'The regional fire and rescue service behind the airport fire station.',
  },
};

export function getDestinationGuidance(dest) {
  if (dest?.siteId && /airport/.test(contextForSite(dest.siteId)?.site_type || '')) {
    const g = _AIRPORT_GUIDANCE[String(dest.id || '').replace(/^[a-z_]+-/, '')];
    if (g) return g;
  }
  const key = `${dest.tier}-${dest.type}`;
  return _DEST_GUIDANCE_BY_TIER_TYPE[key] || {
    useCases: ['Use per site specific escalation policy'],
    notAppropriate: [],
    notes: 'No guidance defined for this destination class.',
  };
}

// ── Mutation API ──
let _idCounter = 9000;
function nextDestinationId(siteId) {
  _idCounter++;
  return `${siteId}-custom-${_idCounter}`;
}

export function addDestination(dest) {
  if (!dest.id) dest.id = nextDestinationId(dest.siteId);
  DESTINATIONS.push(dest);
  saveOverrides(); _notify();
  return dest.id;
}

export function updateDestination(id, patch) {
  const idx = DESTINATIONS.findIndex(d => d.id === id);
  if (idx < 0) return;
  DESTINATIONS[idx] = { ...DESTINATIONS[idx], ...patch };
  saveOverrides(); _notify();
}

export function removeDestination(id) {
  const idx = DESTINATIONS.findIndex(d => d.id === id);
  if (idx < 0) return;
  DESTINATIONS.splice(idx, 1);
  saveOverrides(); _notify();
}

export function resetDestinationsToDefault() {
  localStorage.removeItem(STORAGE_KEY);
  // Caller must reload for defaults to reapply (module state cannot un-mutate cleanly).
}

export function getAllDestinations() { return [...DESTINATIONS]; }
