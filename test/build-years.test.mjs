import assert from "node:assert/strict";
import { test } from "node:test";
import { EnergyYearsCard, buildYears, localDate, translate } from "../dist/energy-years-card.js";

const timeZone = "Europe/Paris";
const DAY = 86400000;
// Noon UTC keeps every date on the same calendar day in Paris.
const at = (year, month, day = 1) => Date.UTC(year, month - 1, day, 12);

/** One row per day (value 1 unless given), and the matching monthly rows. */
const series = (from, to, value = () => 1) => {
  const daily = [];
  const months = new Map();
  for (let ms = from; ms <= to; ms += DAY) {
    const { year, month, day } = localDate(ms, timeZone);
    const change = value({ year, month, day });
    daily.push({ start: ms, change });
    const key = at(year, month);
    months.set(key, (months.get(key) ?? 0) + change);
  }
  return { daily, monthly: [...months].map(([start, change]) => ({ start, change })) };
};

test("dates follow the time zone of Home Assistant", () => {
  const newYear = Date.UTC(2025, 11, 31, 23);
  assert.deepEqual(localDate(newYear, "Europe/Paris"), { year: 2026, month: 1, day: 1 });
  assert.deepEqual(localDate(newYear, "UTC"), { year: 2025, month: 12, day: 31 });
});

test("no rows gives no years", () => {
  assert.deepEqual(buildYears({ monthly: [], daily: [], timeZone }), []);
});

test("years come newest first with totals and cost", () => {
  const data = series(at(2024, 1), at(2026, 3, 10));
  const years = buildYears({ ...data, price: 0.5, timeZone, now: at(2026, 3, 11) });
  assert.deepEqual(years.map((y) => y.year), [2026, 2025, 2024]);
  assert.equal(years[1].total, 365);
  assert.equal(years[2].total, 366);
  assert.equal(years[1].cost, 182.5);
});

test("the running year is compared over the same days", () => {
  const data = series(at(2025, 1), at(2026, 3, 10), ({ year }) => (year === 2026 ? 2 : 1));
  const [current] = buildYears({ ...data, timeZone, now: at(2026, 3, 11) });
  assert.equal(current.delta, 1);
  assert.deepEqual(current.until, { year: 2026, month: 3, day: 10, change: 2 });
  assert.equal(current.previous[1], 28);
  assert.equal(current.previous[2], 10);
  assert.equal(current.previous[3], null);
});

test("a day that is not over counts in the total, not in the comparison", () => {
  const data = series(at(2025, 1), at(2026, 1, 3), ({ year, day }) => (year === 2026 && day === 3 ? 0.1 : 1));
  const [current] = buildYears({ ...data, timeZone, now: at(2026, 1, 3) });
  assert.ok(Math.abs(current.total - 2.1) < 1e-9);
  assert.equal(current.delta, 0);
  assert.equal(current.previous[0], 2);
});

test("on 1 January there is nothing to compare yet", () => {
  const data = series(at(2025, 1), at(2026, 1, 1));
  const [current] = buildYears({ ...data, timeZone, now: at(2026, 1, 1) });
  assert.equal(current.year, 2026);
  assert.equal(current.delta, null);
  assert.equal(current.previous[0], null);
});

test("a finished latest year is compared in full", () => {
  const data = series(at(2025, 1), at(2026, 12, 31));
  const [current] = buildYears({ ...data, timeZone, now: at(2027, 1, 2) });
  assert.equal(current.until, null);
  assert.equal(current.delta, 0);
  assert.equal(current.previous[11], 31);
});

test("a first year that starts late is not used as a base", () => {
  const data = series(at(2024, 7), at(2026, 2, 1));
  const years = buildYears({ ...data, timeZone, now: at(2026, 2, 2) });
  assert.equal(years[2].since, 7);
  assert.equal(years[2].hasPrevious, false);
  assert.equal(years[1].comparable, false);
  assert.equal(years[1].delta, null);
  assert.equal(years[0].comparable, true);
});

test("a cost statistic replaces the price", () => {
  const data = series(at(2025, 1), at(2025, 12, 31));
  const costs = [{ start: at(2025, 1), change: 10 }, { start: at(2025, 2), change: 5 }];
  assert.equal(buildYears({ ...data, costs, price: 1, timeZone })[0].cost, 15);
});

test("texts exist in French and fall back to English", () => {
  assert.equal(translate("fr-FR", "vs", { year: 2025 }), "vs 2025");
  assert.equal(translate("fr", "full"), "année complète");
  assert.equal(translate("de", "full"), "full year");
});

test("invalid settings are refused", () => {
  const card = new EnergyYearsCard();
  assert.throws(() => card.setConfig({ statistic: "a:b", price: "abc" }), /price/);
  assert.throws(() => card.setConfig({ statistic: "a:b", years: 0 }), /years/);
});
