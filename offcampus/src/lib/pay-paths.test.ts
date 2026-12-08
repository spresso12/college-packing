import { describe, expect, it } from "vitest";
import { canPayBooker, canSendTo, canSplitFare, defaultSplit, payBackWorks, paysBookerDirectly, possibleBookers, uberSplitWorks } from "./pay-paths";

const p = (...payApps: string[]) => ({ payApps });

describe("who can pay whom", () => {
  it("sends money only with a shared Venmo, Cash App or Zelle", () => {
    expect(canSendTo(p("VENMO"), p("VENMO", "UBER"))).toBe(true);
    expect(canSendTo(p("VENMO"), p("ZELLE"))).toBe(false);
    expect(canSendTo(p("LYFT"), p("LYFT"))).toBe(false); // Lyft can't send money
  });

  it("pays the booker through Uber Split Fare when both have Uber", () => {
    expect(canPayBooker(p("UBER"), p("UBER"))).toBe(true);
    expect(canPayBooker(p("UBER"), p("VENMO"))).toBe(false);
  });

  it("can't split when nobody can pay anyone (Uber only + no Uber)", () => {
    const maya = p("UBER");
    const sia = p("LYFT", "VENMO", "CASH_APP", "ZELLE");
    expect(canSplitFare([maya, sia])).toBe(false);
    expect(possibleBookers([maya, sia])).toEqual([]);
  });

  it("finds the one booker everyone can pay", () => {
    const a = p("UBER", "VENMO"); // can take Split Fare and Venmo
    const b = p("UBER"); // Split Fare only
    const c = p("VENMO"); // Venmo only
    expect(possibleBookers([a, b, c])).toEqual([a]);
    expect(canSplitFare([a, b, c])).toBe(true);
  });

  it("is fine for one rider alone", () => {
    expect(canSplitFare([p("LYFT")])).toBe(true);
  });
});

describe("how a group splits by default", () => {
  it("uses Split Fare when everyone has Uber", () => {
    expect(defaultSplit(p("UBER"), [p("UBER"), p("UBER", "VENMO")])).toBe("UBER_SPLIT_FARE");
  });
  it("uses pay me back when someone has no Uber and everyone can send money", () => {
    expect(defaultSplit(p("UBER", "VENMO"), [p("UBER", "VENMO"), p("VENMO")])).toBe("PAY_BOOKER");
  });
  it("mixes when one rider only has Uber and another has no Uber", () => {
    const booker = p("UBER", "VENMO");
    const riders = [p("UBER"), p("VENMO")];
    expect(defaultSplit(booker, riders)).toBe("UBER_SPLIT_FARE");
    expect(uberSplitWorks(booker, riders)).toBe(true);
    expect(payBackWorks(booker, riders)).toBe(false);
  });
  it("pays directly without Uber or by choice", () => {
    expect(paysBookerDirectly({ payApps: ["VENMO"] })).toBe(true);
    expect(paysBookerDirectly({ payApps: ["UBER"], payDirect: true })).toBe(true);
    expect(paysBookerDirectly({ payApps: ["UBER"] })).toBe(false);
  });
});
