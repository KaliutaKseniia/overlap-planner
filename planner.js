/* All instants are UTC milliseconds. Local wall-clock values are minutes since midnight. */
const Planner = (() => {
  "use strict";

  const STEP = 15;
  const MINUTE = 60_000;
  const DAY = 1440 * MINUTE;
  const formats = new Map();
  const two = number => String(number).padStart(2, "0");

  function clock(minutes) {
    return two(Math.floor(minutes / 60)) + ":" + two(minutes % 60);
  }

  function offsetText(minutes) {
    return "UTC" + (minutes < 0 ? "−" : "+") + clock(Math.abs(minutes));
  }

  function local(instant, zone) {
    if (!formats.has(zone)) {
      formats.set(zone, new Intl.DateTimeFormat("en-GB", {
        timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit",
        hour: "2-digit", minute: "2-digit", hourCycle: "h23"
      }));
    }
    const parts = {};
    for (const part of formats.get(zone).formatToParts(instant)) {
      if (part.type !== "literal") parts[part.type] = part.value;
    }
    const date = parts.year + "-" + parts.month + "-" + parts.day;
    const minutes = Number(parts.hour) * 60 + Number(parts.minute);
    const offset = Date.parse(date + "T00:00Z") / MINUTE + minutes - Math.floor(instant / MINUTE);
    return { date, minutes, offset };
  }

  function shiftDate(date, days) {
    const start = Date.parse(date + "T00:00:00Z");
    if (!Number.isFinite(start) || new Date(start).toISOString().slice(0, 10) !== date) {
      throw new RangeError("Choose a valid calendar date.");
    }
    return new Date(start + days * DAY).toISOString().slice(0, 10);
  }

  // Find the first real minute on or after this local date. Midnight may be skipped.
  function dayStart(date, zone) {
    const utc = Date.parse(date + "T00:00Z") / MINUTE;
    let lo = utc - 36 * 60;
    let hi = utc + 36 * 60;
    while (lo < hi) {
      const mid = Math.floor((lo + hi) / 2);
      if (local(mid * MINUTE, zone).date < date) lo = mid + 1;
      else hi = mid;
    }
    return lo * MINUTE;
  }

  function working(minutes, start, end) {
    return start < end
      ? minutes >= start && minutes < end
      : minutes >= start || minutes < end;
  }

  function validateCity(city) {
    if (typeof city?.zone !== "string" || !city.zone ||
        !Number.isInteger(city.start) || !Number.isInteger(city.end) ||
        city.start < 0 || city.start >= 1440 || city.end < 0 || city.end > 1440 ||
        city.start % STEP || city.end % STEP || city.start === city.end) {
      throw new RangeError("Choose a city and different start and end times.");
    }
    local(0, city.zone);
  }

  function schedule(date, cities, duration) {
    if (!cities.length) throw new RangeError("Choose a base city.");
    cities.forEach(validateCity);
    if (new Set(cities.map(city => city.zone)).size !== cities.length) {
      throw new RangeError("That time zone is already on your board.");
    }
    if (![15, 30, 45, 60, 90, 120].includes(duration)) {
      throw new RangeError("Choose a supported meeting duration.");
    }
    const tomorrow = shiftDate(date, 1);
    const start = dayStart(date, cities[0].zone);
    const end = dayStart(tomorrow, cities[0].zone);
    if (end <= start) throw new RangeError("This date does not exist in the base city.");
    const length = (end - start) / (STEP * MINUTE);
    const span = duration / STEP;

    // Include the following day so even the last selectable start gets a full check.
    const rows = cities.map(city => Array.from({ length: length + span }, (_, i) => {
      const point = local(start + i * STEP * MINUTE, city.zone);
      return { ...point, working: working(point.minutes, city.start, city.end) };
    }));
    const slots = Array.from({ length }, (_, i) => {
      const free = rows.map(row => row.slice(i, i + span).every(point => point.working));
      return { instant: start + i * STEP * MINUTE, free, count: free.filter(Boolean).length };
    });
    const bestCount = Math.max(...slots.map(slot => slot.count));
    const best = slots.flatMap((slot, i) => slot.count === bestCount ? [i] : []);
    return { rows, slots, best, bestCount, span };
  }

  function recommend(plan) {
    // Prefer the middle of the longest uninterrupted group of optimal starts.
    let longest = 0;
    let run = 0;
    let pick = 0;
    for (const [i, slot] of plan.slots.entries()) {
      run = slot.count === plan.bestCount ? run + 1 : 0;
      if (run > longest) {
        longest = run;
        pick = i - Math.floor((run - 1) / 2);
      }
    }
    return pick;
  }

  function calendar(instant, duration, created = Date.now()) {
    const stamp = ms => new Date(ms).toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
    return [
      "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Overlap//Meeting Planner//EN",
      "BEGIN:VEVENT", "UID:" + stamp(instant) + "-" + duration + "@overlap-planner.local",
      "DTSTAMP:" + stamp(created), "DTSTART:" + stamp(instant),
      "DTEND:" + stamp(instant + duration * MINUTE), "SUMMARY:Team meeting",
      "END:VEVENT", "END:VCALENDAR", ""
    ].join("\r\n");
  }

  return { STEP, clock, offsetText, local, shiftDate, working, schedule, recommend, calendar };
})();

if (typeof module !== "undefined") module.exports = Planner;
