import { describe, expect, it } from "vitest";
import { fitsInOneCar, luggageUnits, seatsLeft } from "./vehicle";

const g = (partySize: number, largeBags = 0, smallBags = 0) => ({ partySize, largeBags, smallBags });

describe("luggageUnits", () => {
  it("counts large bags as 2 and small bags as 1", () => {
    expect(luggageUnits(g(1, 2, 1))).toBe(5);
  });
});

describe("fitsInOneCar", () => {
  it("fits up to 4 people with no luggage", () => {
    expect(fitsInOneCar([g(2), g(2)])).toEqual({ ok: true });
    expect(fitsInOneCar([g(1), g(1), g(1), g(1)])).toEqual({ ok: true });
  });

  it("rejects a 5th person", () => {
    expect(fitsInOneCar([g(3), g(2)])).toEqual({ ok: false, reason: "too_many_people" });
  });

  it("fits 4 people with 3 large suitcases (a full trunk)", () => {
    expect(fitsInOneCar([g(1, 1), g(1, 1), g(1, 1), g(1)])).toEqual({ ok: true });
  });

  it("rejects 4 people with 4 large suitcases", () => {
    expect(fitsInOneCar([g(1, 1), g(1, 1), g(1, 1), g(1, 1)])).toEqual({ ok: false, reason: "too_much_luggage" });
  });

  it("lets 3 people bring 4 large suitcases (one goes on the empty seat)", () => {
    expect(fitsInOneCar([g(1, 2), g(1, 1), g(1, 1)])).toEqual({ ok: true });
  });

  it("lets one person with lots of luggage ride alone", () => {
    expect(fitsInOneCar([g(1, 4, 2)])).toEqual({ ok: true }); // 10 units, capacity 12
  });

  it("rejects luggage that wouldn't fit even with empty seats", () => {
    expect(fitsInOneCar([g(1, 6, 1)])).toEqual({ ok: false, reason: "too_much_luggage" }); // 13 > 12
  });
});

describe("seatsLeft", () => {
  it("counts open seats for bag-less riders", () => {
    expect(seatsLeft([g(1)])).toBe(3);
    expect(seatsLeft([g(2, 1, 1)])).toBe(2);
    expect(seatsLeft([g(4)])).toBe(0);
  });

  it("drops seats when luggage takes them", () => {
    // 2 people with 4 large bags = 8 units. 3 passengers allow 8 units, 4 allow only 6.
    expect(seatsLeft([g(1, 2), g(1, 2)])).toBe(1);
  });
});

describe("UberXL", () => {
  it("fits 6 people, but not 7", () => {
    expect(fitsInOneCar([g(3), g(3)], "XL")).toEqual({ ok: true });
    expect(fitsInOneCar([g(4), g(3)], "XL")).toEqual({ ok: false, reason: "too_many_people" });
  });

  it("has room for more luggage than a regular car", () => {
    // 4 large suitcases (8 units) with 4 people: too much for a regular car, fine in an XL.
    expect(fitsInOneCar([g(2, 2), g(2, 2)])).toEqual({ ok: false, reason: "too_much_luggage" });
    expect(fitsInOneCar([g(2, 2), g(2, 2)], "XL")).toEqual({ ok: true });
  });

  it("opens 2 more seats when a full regular car switches to XL", () => {
    expect(seatsLeft([g(2), g(2)])).toBe(0);
    expect(seatsLeft([g(2), g(2)], "XL")).toBe(2);
  });
});
