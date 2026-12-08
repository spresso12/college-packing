import { describe, expect, it } from "vitest";
import {
  cashAppLink,
  formatPhone,
  lyftLink,
  normalizeCashtag,
  normalizePhone,
  normalizeVenmo,
  normalizeZelle,
  parseDollars,
  splitFare,
  uberLink,
  venmoLink,
} from "./payments";

describe("splitFare", () => {
  it("splits evenly between single riders", () => {
    const s = splitFare(6000, [{ userId: "a", partySize: 1 }, { userId: "b", partySize: 1 }, { userId: "c", partySize: 1 }], "a");
    expect([s.get("a"), s.get("b"), s.get("c")]).toEqual([2000, 2000, 2000]);
  });

  it("charges per seat when someone brings a friend", () => {
    const s = splitFare(6000, [{ userId: "a", partySize: 1 }, { userId: "b", partySize: 2 }], "a");
    expect(s.get("b")).toBe(4000);
    expect(s.get("a")).toBe(2000);
  });

  it("rounds riders up so the booker is never short, and shares add up to the fare", () => {
    const s = splitFare(5000, [{ userId: "a", partySize: 1 }, { userId: "b", partySize: 1 }, { userId: "c", partySize: 1 }], "a");
    expect(s.get("b")).toBe(1667);
    expect(s.get("c")).toBe(1667);
    expect(s.get("a")).toBe(1666);
    expect([...s.values()].reduce((x, y) => x + y, 0)).toBe(5000);
  });

  it("returns nothing for an empty car", () => {
    expect(splitFare(5000, [], "a").size).toBe(0);
  });
});

describe("parseDollars", () => {
  it("accepts normal fares", () => {
    expect(parseDollars("58.40")).toBe(5840);
    expect(parseDollars("$62")).toBe(6200);
    expect(parseDollars(" 1,000 ")).toBe(100000);
  });
  it("rejects nonsense", () => {
    expect(parseDollars("")).toBeNull();
    expect(parseDollars("abc")).toBeNull();
    expect(parseDollars("0")).toBeNull();
    expect(parseDollars("12.345")).toBeNull();
    expect(parseDollars("5000")).toBeNull();
  });
});

describe("phone numbers", () => {
  it("normalizes US numbers", () => {
    expect(normalizePhone("(650) 555-1234")).toBe("+16505551234");
    expect(normalizePhone("1 650 555 1234")).toBe("+16505551234");
    expect(normalizePhone("+44 20 7946 0958")).toBe("+442079460958");
  });
  it("rejects too-short numbers", () => {
    expect(normalizePhone("555-1234")).toBeNull();
    expect(normalizePhone("")).toBeNull();
  });
  it("formats US numbers for display", () => {
    expect(formatPhone("+16505551234")).toBe("(650) 555-1234");
    expect(formatPhone("+442079460958")).toBe("+442079460958");
  });
});

describe("payment handles", () => {
  it("cleans up Venmo usernames", () => {
    expect(normalizeVenmo("@Maya-Lee")).toBe("Maya-Lee");
    expect(normalizeVenmo("https://venmo.com/u/Maya-Lee")).toBe("Maya-Lee");
    expect(normalizeVenmo("hi")).toBeNull();
    expect(normalizeVenmo("not a name!")).toBeNull();
  });
  it("cleans up cashtags", () => {
    expect(normalizeCashtag("$mayalee")).toBe("mayalee");
    expect(normalizeCashtag("https://cash.app/$mayalee")).toBe("mayalee");
    expect(normalizeCashtag("$1abc")).toBeNull();
  });
  it("accepts an email or phone for Zelle", () => {
    expect(normalizeZelle("Maya@Example.com")).toBe("maya@example.com");
    expect(normalizeZelle("650-555-1234")).toBe("+16505551234");
    expect(normalizeZelle("maya")).toBeNull();
  });
});

describe("deep links", () => {
  const campus = { lat: 37.4268, lng: -122.1701, name: "Tresidder Union" };
  const sfo = { lat: 37.6213, lng: -122.379, name: "SFO" };

  it("builds an Uber link with pickup and drop-off", () => {
    const url = new URL(uberLink(campus, sfo));
    expect(url.origin + url.pathname).toBe("https://m.uber.com/looking");
    expect(JSON.parse(url.searchParams.get("pickup")!)).toMatchObject({ latitude: 37.4268 });
    expect(JSON.parse(url.searchParams.get("drop[0]")!)).toEqual({ latitude: 37.6213, longitude: -122.379, addressLine1: "SFO" });
    expect(uberLink(campus, { ...sfo, name: "SFO, Terminal 2" })).not.toContain("+"); // spaces as %20
  });

  it("builds a Lyft link with pickup and destination", () => {
    const url = new URL(lyftLink(campus, sfo));
    expect(url.searchParams.get("destination[longitude]")).toBe("-122.379");
    expect(url.searchParams.get("pickup[longitude]")).toBe("-122.1701");
  });

  it("uses the phone's current location as the pickup", () => {
    const uber = new URL(uberLink("current", sfo));
    expect(uber.searchParams.get("pickup")).toBe("my_location");
    expect(JSON.parse(uber.searchParams.get("drop[0]")!).addressLine1).toBe("SFO");
    const lyft = new URL(lyftLink("current", sfo));
    expect(lyft.searchParams.get("pickup[latitude]")).toBeNull();
    expect(lyft.searchParams.get("destination[longitude]")).toBe("-122.379");
  });

  it("builds payment links with the amount filled in", () => {
    const v = new URL(venmoLink("Maya-Lee", 1667, "OffCampus ride to SFO"));
    expect(v.searchParams.get("recipients")).toBe("Maya-Lee");
    expect(v.searchParams.get("amount")).toBe("16.67");
    expect(cashAppLink("mayalee", 2000)).toBe("https://cash.app/$mayalee/20.00");
  });
});
