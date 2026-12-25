import { describe, expect, it } from "vitest";
import { decodeCheck, encodeCheck, MAX_ITEMS, type CheckState } from "@/lib/share-link";
import { isTimeZone, todayIn } from "@/lib/today";

const state: CheckState = {
  basis: "short_stay_visa",
  visaDays: "45",
  trips: [{ country: "FR", from: "2027-01-10", to: "2027-02-08" }, { country: "XS", from: "2027-03-01", to: "" }],
  exemptions: [{ type: "residence_permit", country: "DE", from: "2026-09-01", to: "2027-08-31" }, { type: "eu_citizen", country: "", from: "2027-01-01", to: "" }],
};

describe("share link", () => {
  it("comes back the same", () => {
    expect(decodeCheck("#" + encodeCheck(state))).toEqual(state);
    expect(decodeCheck("#" + encodeURIComponent(encodeCheck(state)))).toEqual(state);
  });
  it("ignores anything it does not know", () => {
    expect(decodeCheck("")).toBeNull();
    expect(decodeCheck("#main")).toBeNull();
    expect(decodeCheck("#%E0%A4%A")).toBeNull();
    expect(decodeCheck("#v1;b.king.999;t.QQ.2027-01-01.2027-01-02;t.FR.2027-02-30.<script>;x.magic.DE..;t.toString.a.b")).toEqual({
      basis: "visa_free", visaDays: "", trips: [{ country: "FR", from: "", to: "" }], exemptions: [],
    });
  });
  it("stops at a sensible number of trips", () => {
    expect(decodeCheck("#v1;" + "t.FR.2027-01-01.2027-01-02;".repeat(500))!.trips).toHaveLength(MAX_ITEMS);
  });
});

describe("today", () => {
  it("is the calendar date in the given time zone", () => {
    const now = new Date("2027-03-01T11:30:00Z");
    expect(todayIn("Pacific/Auckland", now)).toBe("2027-03-02");
    expect(todayIn("America/Los_Angeles", now)).toBe("2027-03-01");
  });
  it("knows a real time zone", () => {
    expect(isTimeZone("Europe/London")).toBe(true);
    expect(isTimeZone("Moon/Base")).toBe(false);
    expect(isTimeZone("")).toBe(false);
  });
});
