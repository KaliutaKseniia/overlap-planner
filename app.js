"use strict";

const $ = id => document.getElementById(id);
const { local, clock, offsetText, shiftDate, schedule, recommend, calendar, STEP } = Planner;
const defaults = [
  { zone: "America/Los_Angeles", start: 480, end: 1020 },
  { zone: "America/New_York", start: 540, end: 1080 },
  { zone: "Europe/London", start: 540, end: 1080 }
];
const zones = [...new Set([
  "UTC", ...defaults.map(c => c.zone),
  ...Intl.supportedValuesOf("timeZone")
])].sort();
const storageKey = "overlap.v1";
const cityName = zone => zone.split("/").at(-1).replaceAll("_", " ");
const title = zone => cityName(zone) + " · " + zone;
const today = city => local(Date.now(), city.zone).date;
const percent = n => n * 100 + "%";

let cities = defaults;
let duration = 30;
let day;
let plan;
let selected;
let editing;
let lanes = [];
let timer;

function notice(text) {
  $("notice").textContent = text;
  clearTimeout(timer);
  timer = setTimeout(() => { $("notice").textContent = ""; }, 4500);
}

function prettyDate(date, year = false) {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {
    weekday: "short", month: "short", day: "numeric", timeZone: "UTC",
    year: year ? "numeric" : undefined
  });
}

function restore() {
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey));
    if (!saved || !Array.isArray(saved.cities) || !saved.cities.length ||
        !saved.cities.every(city => zones.includes(city.zone))) return;
    schedule(today(saved.cities[0]), saved.cities, saved.duration);
    cities = saved.cities;
    duration = saved.duration;
  } catch {
    // A disabled or outdated storage entry must not prevent the planner from opening.
  }
}

function savePreferences() {
  try {
    localStorage.setItem(storageKey, JSON.stringify({ cities, duration }));
  } catch {
    notice("Browser storage is unavailable. This session still works.");
  }
}

function node(tag, text, className) {
  const el = document.createElement(tag);
  if (text !== undefined) el.textContent = text;
  if (className) el.className = className;
  return el;
}

function makeLane(city, index) {
  const row = node("div", undefined, "row lane");
  row.innerHTML = '<button class="city"><strong><b></b><small>Base</small>' +
    '<svg aria-hidden="true"><use href="#edit"/></svg></strong><span></span></button>' +
    '<div class="track" aria-hidden="true"><canvas></canvas></div>' +
    '<div class="local"><strong></strong><small></small></div>';
  const button = row.querySelector("button");
  button.querySelector("b").textContent = cityName(city.zone);
  button.querySelector("small").hidden = index !== 0;
  button.title = "Edit " + city.zone;
  button.setAttribute("aria-label", "Edit " + cityName(city.zone) + " work hours and zone");
  button.onclick = () => openEditor(index);
  const track = row.querySelector(".track");
  const points = plan.rows[index];
  const count = plan.slots.length;
  for (let i = 0; i < count;) {
    if (!points[i].working) { i++; continue; }
    const start = i;
    while (i < count && points[i].working) i++;
    const bar = node("div", "", "bar");
    bar.style.left = percent(start / count);
    bar.style.width = percent((i - start) / count);
    track.append(bar);
  }
  attachPointer(track);
  $("cities").append(row);
  return {
    button, canvas: row.querySelector("canvas"), info: button.querySelector("span"),
    local: row.querySelector(".local"), time: row.querySelector(".local strong"),
    date: row.querySelector(".local small")
  };
}

function paintSkies() {
  lanes.forEach((lane, i) => drawLandscape(lane.canvas, plan.rows[i], plan.slots.length, i));
  avoidLabelOverlap();
}

function avoidLabelOverlap() {
  const pin = $("pin").getBoundingClientRect();
  for (const tick of $("ticks").children) {
    const box = tick.getBoundingClientRect();
    const covered = pin.width && box.left < pin.right + 7 && box.right > pin.left - 7;
    tick.style.visibility = covered ? "hidden" : "visible";
  }
}

function drawAxis() {
  $("ticks").replaceChildren();
  const count = plan.slots.length;
  for (let i = 0; i < count; i++) {
    const time = plan.rows[0][i].minutes;
    if (time % 180) continue;
    const label = node("span", clock(time));
    label.style.left = percent(i / count);
    $("ticks").append(label);
  }
  $("axis-name").textContent = "Timeline in " + cityName(cities[0].zone) + " time";
  $("scrubber").setAttribute("aria-valuemax", count - 1);
}

function drawSuggestions() {
  const all = plan.bestCount === cities.length;
  $("suggest-title").textContent = all ? "Shared start times" : "Best available times";
  $("suggest-note").textContent = !plan.bestCount ? "Try a shorter meeting" :
    (all ? "All cities" : plan.bestCount + " of " + cities.length + " cities") +
      " · " + cityName(cities[0].zone) + " time";
  $("options").replaceChildren();
  if (!plan.bestCount) return;
  const labels = plan.best.map(i => clock(plan.rows[0][i].minutes));
  plan.best.forEach((i, pos) => {
    const point = plan.rows[0][i];
    const repeated = labels.indexOf(labels[pos]) !== labels.lastIndexOf(labels[pos]);
    const btn = node("button", labels[pos] + (repeated ? " " + offsetText(point.offset) : ""));
    btn.dataset.index = i;
    btn.onclick = () => selectSlot(i);
    $("options").append(btn);
  });
}

function range(index) {
  const from = plan.rows[index][selected];
  const to = plan.rows[index][selected + plan.span];
  const crossing = from.offset !== to.offset;
  const show = point => clock(point.minutes) + (crossing ? " " + offsetText(point.offset) : "");
  return show(from) + " – " + show(to) + (from.date !== to.date ? " (+1 day)" : "");
}

function selectSlot(index, reveal = true) {
  selected = Math.max(0, Math.min(index, plan.slots.length - 1));
  const slot = plan.slots[selected];
  const first = plan.rows[0][selected];
  const name = cityName(cities[0].zone);
  const value = clock(first.minutes);
  $("board").style.setProperty("--at", percent(selected / plan.slots.length));
  $("board").style.setProperty("--span", percent(plan.span / plan.slots.length));
  $("pin").textContent = value;
  avoidLabelOverlap();
  $("scrubber").setAttribute("aria-valuenow", selected);
  $("scrubber").setAttribute("aria-valuetext", name + " " + value + " " + offsetText(first.offset));

  lanes.forEach((lane, i) => {
    const city = cities[i];
    const point = plan.rows[i][selected];
    lane.time.textContent = clock(point.minutes);
    lane.date.textContent = prettyDate(point.date);
    lane.info.textContent = offsetText(point.offset) + " · " + clock(city.start) + "–" + clock(city.end);
    lane.local.classList.toggle("off", !slot.free[i]);
    lane.local.title = range(i) + (slot.free[i] ? " · Within hours" : " · Outside hours");
  });
  for (const btn of $("options").children) {
    const active = Number(btn.dataset.index) === selected;
    btn.setAttribute("aria-pressed", active);
    if (active && reveal) {
      const strip = $("options");
      const delta = btn.getBoundingClientRect().left - strip.getBoundingClientRect().left;
      if (delta < 0 || delta + btn.offsetWidth > strip.clientWidth) {
        strip.scrollLeft += delta - (strip.clientWidth - btn.offsetWidth) / 2;
      }
    }
  }
  const all = cities.length === slot.count;
  const outside = cities.filter((_, i) => !slot.free[i]).map(c => cityName(c.zone));
  $("summary").parentElement.classList.toggle("partial", !all);
  $("status-icon").setAttribute("href", all ? "#check" : "#clock");
  $("meeting").textContent = range(0) + " · " + name;
  $("availability").textContent = all
    ? (cities.length === 1 ? "Within working hours" : "Within working hours for all " + cities.length + " cities")
    : "Outside working hours in " + outside.join(", ");
}

function rebuild(date, nextCities = cities, minutes = duration, preserve = false) {
  if (!date || date < $("date").min || date > $("date").max) {
    throw new RangeError("Choose a date from 2000 through 2099.");
  }
  const oldInstant = plan?.slots[selected]?.instant;
  const next = schedule(date, nextCities, minutes);
  cities = nextCities;
  plan = next;
  day = date;
  duration = minutes;
  $("date").value = day;
  $("date-label").textContent = prettyDate(day, true);
  $("prev").disabled = day === $("date").min;
  $("next").disabled = day === $("date").max;
  $("duration").value = String(duration);
  $("cities").replaceChildren();
  lanes = cities.map(makeLane);
  drawAxis();
  paintSkies();
  drawSuggestions();
  const found = preserve ? plan.slots.findIndex(slot => slot.instant === oldInstant) : -1;
  selectSlot(found >= 0 ? found : recommend(plan));
}

function attachPointer(target) {
  function choose(e) {
    const box = target.getBoundingClientRect();
    const ratio = (e.clientX - box.left) / box.width;
    selectSlot(Math.round(ratio * plan.slots.length));
  }
  target.onpointerdown = event => {
    if (!event.isPrimary || event.button !== 0) return;
    target.setPointerCapture(event.pointerId);
    $("scrubber").focus({ preventScroll: true });
    choose(event);
  };
  target.onpointermove = event => {
    if (target.hasPointerCapture(event.pointerId)) choose(event);
  };
}

function changeDay(date) {
  try {
    rebuild(date);
  } catch (error) {
    $("date").value = day;
    notice(error.message);
  }
}

function openEditor(index) {
  editing = index;
  const city = cities[index] ?? { start: 540, end: 1020 };
  $("editor-title").textContent = index < 0 ? "Add city" : "Edit city";
  $("submit").textContent = index < 0 ? "Add city" : "Save changes";
  $("zone").value = city.zone ? title(city.zone) : "";
  $("start").value = String(city.start);
  $("end").value = String(city.end);
  $("base").checked = index === 0;
  $("base").disabled = index === 0;
  $("remove").hidden = index < 0 || cities.length === 1;
  $("editor-error").textContent = "";
  $("editor").showModal();
  $("zone").select();
}

function updateCities(list) {
  try {
    const switched = list[0].zone !== cities[0].zone;
    const date = switched ? local(plan.slots[selected].instant, list[0].zone).date : day;
    rebuild(date, list, duration, switched);
    savePreferences();
    $("editor").close();
  } catch (error) {
    $("editor-error").textContent = error.message;
  }
}

function setupEditor() {
  for (const zone of zones) $("zones").append(new Option(title(zone), title(zone)));
  for (let minute = 0; minute <= 1440; minute += STEP) {
    if (minute < 1440) $("start").append(new Option(clock(minute), minute));
    $("end").append(new Option(clock(minute), minute));
  }
  $("add").onclick = () => openEditor(-1);
  $("remove").onclick = () => updateCities(cities.filter((_, i) => i !== editing));
  $("city-form").onsubmit = event => {
    event.preventDefault();
    const input = $("zone").value.toLowerCase().trim();
    const matches = zones.filter(z => [z, title(z), cityName(z)].some(s => s.toLowerCase() === input));
    if (matches.length !== 1) {
      $("editor-error").textContent = "Choose a time zone from the suggested list.";
      return;
    }
    const city = { zone: matches[0], start: Number($("start").value), end: Number($("end").value) };
    const list = cities.filter((_, i) => i !== editing);
    list.splice($("base").checked ? 0 : editing < 0 ? list.length : editing, 0, city);
    updateCities(list);
  };
}

async function copyTimes() {
  const lines = cities.map((city, i) => {
    const start = plan.rows[i][selected];
    return cityName(city.zone) + " · " + prettyDate(start.date, true) + " · " +
      range(i) + " (" + offsetText(start.offset) + ")";
  });
  const text = lines.join("\n");
  try {
    await navigator.clipboard.writeText(text);
    notice("Meeting times copied.");
  } catch {
    const field = $("manual").querySelector("textarea");
    field.value = text;
    $("manual").showModal();
    field.select();
  }
}

function saveCalendar() {
  const ics = calendar(plan.slots[selected].instant, duration);
  const url = URL.createObjectURL(new Blob([ics], { type: "text/calendar;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = "meeting-" + day + ".ics";
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}

$("prev").onclick = () => changeDay(shiftDate(day, -1));
$("next").onclick = () => changeDay(shiftDate(day, 1));
$("today").onclick = () => changeDay(today(cities[0]));
$("date").onchange = () => changeDay($("date").value);
$("pick").onclick = () => {
  try {
    $("date").showPicker();
  } catch {
    $("date").style.cssText = "opacity:1;pointer-events:auto;position:static;width:155px";
    $("pick").hidden = true;
    $("date").focus();
  }
};
$("duration").onchange = () => {
  rebuild(day, cities, Number($("duration").value));
  savePreferences();
};
$("scrubber").onkeydown = event => {
  const destinations = {
    ArrowRight: selected + 1, ArrowUp: selected + 1, ArrowLeft: selected - 1, ArrowDown: selected - 1,
    Home: 0, End: plan.slots.length - 1, PageUp: selected + 4, PageDown: selected - 4
  };
  if (Object.hasOwn(destinations, event.key)) {
    event.preventDefault();
    selectSlot(destinations[event.key]);
  }
};
$("copy").onclick = copyTimes;
$("save").onclick = saveCalendar;
$("help").onclick = () => $("instructions").showModal();
for (const button of document.querySelectorAll(".dismiss")) {
  button.onclick = () => button.closest("dialog").close();
}

restore();
setupEditor();
attachPointer($("scrubber"));
rebuild(today(cities[0]));
new ResizeObserver(paintSkies).observe($("board"));
