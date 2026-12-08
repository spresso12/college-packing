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
  sortOrder?: number; // lower = shown first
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
  hotspots: HotspotConfig[];
};

export const SCHOOLS: SchoolConfig[] = [
  {
    slug: "stanford",
    name: "Stanford University",
    shortName: "Stanford",
    emailDomain: "stanford.edu",
    campusLabel: "Stanford campus",
    // Roughly the center of campus (near Tresidder / Main Quad).
    campusLat: 37.4268,
    campusLng: -122.1701,
    timezone: "America/Los_Angeles",
    hotspots: [
      // Airports first: they're the main reason students need to split a ride.
      { slug: "sfo", name: "SFO (San Francisco Airport)", category: "AIRPORT", lat: 37.6213, lng: -122.379, sortOrder: 1 },
      { slug: "sjc", name: "SJC (San José Airport)", category: "AIRPORT", lat: 37.3639, lng: -121.9289, sortOrder: 2 },
      { slug: "san-francisco", name: "San Francisco (downtown / 4th & King Caltrain)", category: "CITY", lat: 37.7766, lng: -122.3947, sortOrder: 10 },
      { slug: "santa-cruz", name: "Santa Cruz / beaches", category: "BEACH", lat: 36.9641, lng: -122.0177, sortOrder: 11 },
      // Places the free Marguerite shuttle serves — still listed, but flagged.
      { slug: "palo-alto-caltrain", name: "Palo Alto Caltrain station", category: "TRANSIT", lat: 37.443, lng: -122.165, servedByShuttle: true, sortOrder: 20 },
      { slug: "downtown-palo-alto", name: "Downtown Palo Alto (University Ave)", category: "CITY", lat: 37.4447, lng: -122.1612, servedByShuttle: true, sortOrder: 21 },
      { slug: "stanford-shopping-center", name: "Stanford Shopping Center", category: "SHOPPING", lat: 37.443, lng: -122.1715, servedByShuttle: true, sortOrder: 22 },
      { slug: "california-ave", name: "California Ave (Palo Alto)", category: "CITY", lat: 37.4289, lng: -122.1431, sortOrder: 23 },
      { slug: "town-and-country", name: "Town & Country Village", category: "SHOPPING", lat: 37.4383, lng: -122.159, servedByShuttle: true, sortOrder: 24 },
      { slug: "san-antonio-target", name: "San Antonio Shopping Center / Target (Mountain View)", category: "SHOPPING", lat: 37.4032, lng: -122.108, servedByShuttle: true, sortOrder: 25 },
    ],
  },
];
