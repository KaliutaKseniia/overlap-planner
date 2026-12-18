"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const { local, clock, offsetText, shiftDate, working, schedule, recommend, calendar } =
  require("./planner.js");

const la = { zone: "America/Los_Angeles", start: 480, end: 1020 };
const ny = { zone: "America/New_York", start: 540, end: 1080 };
const london = { zone: "Europe/London", start: 540, end: 1080 };
const utc = { zone: "UTC", start: 0, end: 1440 };
const team = [la, ny, london];

test("the complete meeting must fit, ending exactly at close is OK", () => {
  const plan = schedule("2026-01-08", team, 30);
  assert.deepEqual(plan.best.map(i => clock(plan.rows[0][i].minutes)),
    ["08:00", "08:15", "08:30", "08:45", "09:00", "09:15", "09:30"]);
  assert.equal(plan.slots[38].count, 3);
  assert.deepEqual(plan.slots[39].free, [true, true, false]);
  assert.equal(recommend(plan), 35);
});

test("spring day has 23 hours and no 02:00 in Los Angeles", () => {
  const plan = schedule("2026-03-08", team, 60);
  assert.equal(plan.slots.length, 92);
  assert.equal(clock(plan.rows[0][7].minutes), "01:45");
  assert.equal(clock(plan.rows[0][8].minutes), "03:00");
  assert.equal(plan.rows[0][8].offset, -420);
  assert.equal(plan.rows[2][8].offset, 0);
});

test("two 01:30 starts on a fall transition refer to distinct instants", () => {
  const plan = schedule("2026-11-01", [la], 30);
  assert.equal(plan.slots.length, 100);
  const indices = plan.slots.flatMap((_, i) => plan.rows[0][i].minutes === 90 ? [i] : []);
  assert.deepEqual(indices, [6, 10]);
  assert.equal(plan.slots[10].instant - plan.slots[6].instant, 3600000);
  assert.deepEqual(indices.map(i => plan.rows[0][i].offset), [-420, -480]);
});

test("a meeting spanning a skipped hour uses elapsed time", () => {
  const plan = schedule("2026-03-08", [{ ...la, start: 60, end: 210 }], 60);
  assert.equal(plan.slots[6].count, 1);
  assert.equal(plan.slots[7].count, 0);
});

test("a 30-minute clock change gives the correct day length", () => {
  const island = { ...utc, zone: "Australia/Lord_Howe" };
  assert.equal(schedule("2026-04-05", [island], 30).slots.length, 98);
  assert.equal(schedule("2026-10-04", [island], 30).slots.length, 94);
});

test("local dates and fractional offsets carry into the next year", () => {
  assert.deepEqual(local(Date.parse("2026-12-31T18:30:00Z"), "Asia/Kathmandu"),
    { date: "2027-01-01", minutes: 15, offset: 345 });
  assert.equal(offsetText(345), "UTC+05:45");
  assert.equal(offsetText(-210), "UTC−03:30");
});

test("overnight hours cover both sides of midnight", () => {
  assert.equal(working(5, 1320, 60), true);
  assert.equal(working(60, 1320, 60), false);
  const plan = schedule("2026-01-01", [{ ...utc, start: 1320, end: 60 }], 90);
  assert.equal(plan.slots[94].count, 1);
  assert.equal(plan.slots[95].count, 0);
  assert.equal(plan.rows[0][96].date, "2026-01-02");
});

test("no shared time falls back to maximum attendance", () => {
  const tokyo = { ...ny, zone: "Asia/Tokyo" };
  const plan = schedule("2026-01-08", [la, ny, tokyo], 60);
  assert.equal(plan.bestCount, 2);
  assert.equal(plan.slots[recommend(plan)].count, 2);
});

test("no city can fit the duration", () => {
  const plan = schedule("2026-03-15", [{ ...utc, end: 30 }], 60);
  assert.equal(plan.bestCount, 0);
  assert.ok(plan.slots.every(slot => slot.count === 0));
});

test("the recommendation favors the longest continuous window", () => {
  const slots = [1, 1, 0, 1, 1, 1, 1, 1, 0].map(count => ({ count }));
  assert.equal(recommend({ slots, bestCount: 1 }), 5);
});

test("date arithmetic handles leap days and invalid or skipped dates", () => {
  assert.equal(shiftDate("2024-03-01", -1), "2024-02-29");
  assert.throws(() => schedule("2026-02-29", [la], 15), RangeError);
  assert.throws(() => schedule("2011-12-30", [{ ...utc, zone: "Pacific/Apia" }], 30), /exist/);
});

test("invalid hours, zones, duplicate cities and durations are rejected", () => {
  for (const city of [{ ...la, start: 485 }, { ...la, end: 480 }, { ...la, zone: "Mars/Here" }]) {
    assert.throws(() => schedule("2026-02-02", [city], 60), RangeError);
  }
  assert.throws(() => schedule("2026-02-02", [ny, ny], 30), /already/);
  assert.throws(() => schedule("2026-02-02", team, 42), /duration/);
  assert.throws(() => schedule("2026-02-02", [], 60), /base city/);
});

test("iCalendar writes UTC instants with CRLF across a month boundary", () => {
  const file = calendar(Date.parse("2026-02-28T23:45:00Z"), 30, 0);
  assert.match(file, /DTSTART:20260228T234500Z\r\nDTEND:20260301T001500Z/);
  assert.match(file, /DTSTAMP:19700101T000000Z/);
  assert.ok(file.endsWith("END:VCALENDAR\r\n"));
  assert.ok(file.split("\r\n").every(line => line.length <= 75 && !line.includes("\n")));
});
