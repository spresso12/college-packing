// School configuration.
//
// To launch OffCampus at a new college, add an entry to SCHOOLS below and run
// `npm run db:seed`. No other code changes are needed: sign-up, hotspots and
// the ride board all read from the database.

import type { HotspotCategory } from "@prisma/client";

export type HotspotConfig = {
  slug: string; // stable id, lowercase-with-dashes
  name: string;
  category: HotspotCategory;
  lat: number;
  lng: number;
  servedByShuttle?: boolean; // a free campus shuttle already goes here
  terminals?: string[]; // airports only
  sortOrder?: number; // lower = shown first
  // Where riders meet here for a ride BACK to campus (see CampusSpotConfig).
  meetingSpots?: CampusSpotConfig[];
};

/**
 * A meeting spot: a landmark where riders meet in person before one of them
 * books the Uber/Lyft. It must be on a street where rideshare cars can stop.
 * lat/lng is the curb point for the app's pickup pin. Be specific in
 * `meetNote`: which side of the street, in front of what.
 * Slugs must be unique across the whole school.
 */
export type CampusSpotConfig = {
  slug: string;
  name: string; // the landmark, e.g. "Arrillaga Family Dining Commons"
  meetNote?: string; // exactly where to stand
  street?: string; // the road the car stops on (must allow rideshare pickups)
  lat: number;
  lng: number;
  sortOrder?: number;
};

export type SchoolConfig = {
  slug: string;
  name: string;
  shortName: string;
  emailDomain: string;
  campusLabel: string;
  campusLat: number;
  campusLng: number;
  timezone: string;
  // Buttons, links and the header use this color. A hex like "#8C1515".
  brandColor?: string;
  // Extra settings. shuttle = the free campus shuttle, linked from
  // "A free campus shuttle goes here" (see src/lib/shuttle.ts).
  settings?: { shuttle?: { name: string; url: string } };
  hotspots: HotspotConfig[];
  campusSpots: CampusSpotConfig[];
  // Old spot slugs to hide (e.g. spots with no road). Hidden, not deleted,
  // so past trips that used them still make sense.
  retiredSpots?: string[];
};

export const SCHOOLS: SchoolConfig[] = [
  {
    slug: "stanford",
    name: "Stanford University",
    shortName: "Stanford",
    emailDomain: "stanford.edu",
    campusLabel: "Stanford campus",
    brandColor: "#8C1515", // Stanford cardinal red
    settings: { shuttle: { name: "Marguerite", url: "https://transportation.stanford.edu/getting-stanford/marguerite" } },
    // Roughly the center of campus (near Tresidder / Main Quad).
    campusLat: 37.4268,
    campusLng: -122.1701,
    timezone: "America/Los_Angeles",
    hotspots: [
      // Airports first: they're the main reason students need to split a ride.
      {
        slug: "sfo", name: "San Francisco International Airport", category: "AIRPORT", lat: 37.6213, lng: -122.379, sortOrder: 1,
        terminals: ["Terminal 1", "Terminal 2", "Terminal 3", "International"],
      },
      {
        slug: "sjc", name: "San José Mineta International Airport", category: "AIRPORT", lat: 37.3639, lng: -121.9289, sortOrder: 2,
        terminals: ["Terminal A", "Terminal B"],
      },
      {
        slug: "san-francisco", name: "San Francisco (downtown / 4th & King Caltrain)", category: "CITY", lat: 37.7766, lng: -122.3947, sortOrder: 10,
        meetingSpots: [
          {
            slug: "sf-townsend-taxi", name: "4th & King Caltrain, Townsend St side", street: "Townsend St",
            meetNote: "On Townsend St about 250 ft west of 4th St, next to the taxi and tour bus zone. Not on 4th St or King St: rideshare pickups get ticketed there.",
            lat: 37.7774, lng: -122.3961, sortOrder: 1,
          },
        ],
      },
      { slug: "santa-cruz", name: "Santa Cruz / beaches", category: "BEACH", lat: 36.9641, lng: -122.0177, sortOrder: 11 },
      // Places the free Marguerite shuttle serves — still listed, but flagged.
      { slug: "palo-alto-caltrain", name: "Palo Alto Caltrain station", category: "TRANSIT", lat: 37.443, lng: -122.165, servedByShuttle: true, sortOrder: 20 },
      {
        slug: "downtown-palo-alto", name: "Downtown Palo Alto (University Ave)", category: "CITY", lat: 37.4447, lng: -122.1612, servedByShuttle: true, sortOrder: 21,
        meetingSpots: [
          {
            slug: "pa-transit-center", name: "Palo Alto Transit Center (Caltrain)", street: "University Ave",
            meetNote: "At the rideshare pickup by the Palo Alto Caltrain station, 95 University Ave, at the foot of University Ave. About a 5 min walk from downtown.",
            lat: 37.4434, lng: -122.1648, sortOrder: 1,
          },
          {
            slug: "pa-alma-st", name: "Caltrain station, Alma St side", street: "Alma St",
            meetNote: "In the pick-up/drop-off area on Alma St, on the east side of the Palo Alto Caltrain station.",
            lat: 37.4431, lng: -122.1641, sortOrder: 2,
          },
          {
            slug: "pa-city-hall", name: "Palo Alto City Hall (King Plaza)", street: "Hamilton Ave",
            meetNote: "On Hamilton Ave in front of City Hall, 250 Hamilton Ave, between Bryant St and Ramona St.",
            lat: 37.4443, lng: -122.1611, sortOrder: 3,
          },
        ],
      },
      { slug: "stanford-shopping-center", name: "Stanford Shopping Center", category: "SHOPPING", lat: 37.443, lng: -122.1715, servedByShuttle: true, sortOrder: 22 },
      { slug: "california-ave", name: "California Ave (Palo Alto)", category: "CITY", lat: 37.4289, lng: -122.1431, sortOrder: 23 },
      { slug: "town-and-country", name: "Town & Country Village", category: "SHOPPING", lat: 37.4383, lng: -122.159, servedByShuttle: true, sortOrder: 24 },
      { slug: "san-antonio-target", name: "San Antonio Shopping Center / Target (Mountain View)", category: "SHOPPING", lat: 37.4032, lng: -122.108, servedByShuttle: true, sortOrder: 25 },
    ],
    // Campus meeting spots. Riders meet here in person BEFORE one of them
    // books the car, so each one is on a real road where Uber/Lyft can stop.
    // The first four are the stops Stanford's break airport shuttles use
    // (Student Services' "SSS Shuttles Stop Map"), so students already know them.
    // Pins are close but NOT checked in the Uber/Lyft apps yet: see /admin/spots.
    campusSpots: [
      {
        slug: "cro-mem-turnaround", name: "Cro Mem turnaround (East Campus)", street: "Escondido Rd",
        meetNote: "On Escondido Rd at the turnaround in front of Crothers and Crothers Memorial (Cro Mem), next to Stern and a short walk from Arrillaga Dining.",
        lat: 37.4252815, lng: -122.1650009, sortOrder: 1,
      },
      {
        slug: "rays-grill", name: "Across from Ray's Grill (EVGR / grad housing)", street: "Escondido Rd",
        meetNote: "On Escondido Rd, across the street from Ray's Grill at EVGR (750 Escondido Rd).",
        lat: 37.4237528, lng: -122.1582716, sortOrder: 2,
      },
      {
        slug: "faculty-club", name: "Faculty Club (Central Campus, near Tresidder)", street: "Lagunita Dr",
        meetNote: "On Lagunita Dr in front of the Faculty Club (439 Lagunita Dr). Tresidder's front faces White Plaza, where cars can't go, so meet here instead.",
        lat: 37.4236601, lng: -122.1717641, sortOrder: 3,
      },
      {
        slug: "aoerc", name: "AOERC (West Campus)", street: "Santa Teresa St",
        meetNote: "On Santa Teresa St in front of AOERC, the Arrillaga Outdoor Education and Recreation Center (285 Santa Teresa St). Closest to Roble, Lagunita and the Row's west end.",
        lat: 37.4262678, lng: -122.1776637, sortOrder: 4,
      },
      {
        slug: "wilbur", name: "Wilbur Hall (Escondido Rd)", street: "Escondido Rd",
        meetNote: "On Escondido Rd at the Wilbur Hall entrance (658 Escondido Rd), outside Wilbur Dining.",
        lat: 37.4238, lng: -122.1631, sortOrder: 5,
      },
      {
        slug: "the-oval", name: "The Oval (top of Palm Dr)", street: "Palm Dr loop",
        meetNote: "At the top of the Oval on the loop road, on the Main Quad side.",
        lat: 37.4297, lng: -122.1694, sortOrder: 6,
      },
      {
        slug: "gsb", name: "Knight Management Center (GSB)", street: "Knight Way",
        meetNote: "On Knight Way in front of the Knight Management Center (655 Knight Way).",
        lat: 37.4285, lng: -122.1614, sortOrder: 7,
      },
      {
        slug: "governors-corner", name: "Governor's Corner", street: "Campus Dr West",
        meetNote: "At the bus pull-out on Campus Dr West in front of Governor's Corner.",
        lat: 37.4172, lng: -122.1805, sortOrder: 8,
      },
    ],
    // No road in front (Tresidder faces White Plaza; Arrillaga Dining is on
    // Arguello Mall), or covered by a shuttle stop next door.
    retiredSpots: ["tresidder", "arrillaga", "stern", "roble", "lagunita", "escondido-village", "florence-moore"],
  },
];
