# Overlap

[Open the live planner](https://kaliutakseniia.github.io/overlap-planner/) to find a meeting time across cities. Compare local hours, see who would have to stay late and download a calendar event. Everything runs in your browser.

![Overlap showing a 30-minute meeting at 08:45 in Los Angeles, 11:45 in New York and 16:45 in London](./preview.webp)

## Try a scheduling conflict

1. Set the date to December 17, 2026. With the default cities, a 30-minute meeting can start between 08:00 and 09:30 in Los Angeles.
2. Select **08:45**, then add **Tokyo** with its default hours. The same instant is 01:45 the following day in Tokyo. The planner identifies the three cities whose hours overlap.
3. Select a city name to edit its hours, remove it or make it the base. Changing the base keeps the selected instant and updates the calendar date if needed.
4. Select **Copy times** for a message with local dates and UTC offsets, or **Save calendar** for an `.ics` event. The file contains a UTC start and end. No invitations are sent.

Click or drag the timeline, or focus it and use the arrow keys for 15-minute steps. Page Up and Page Down move by an hour. Home and End jump to the first and last start times.

## How it chooses a time

[planner.js](./planner.js) finds the first real minute of the selected day and the next day in the base zone. It walks the interval in 15-minute increments, so a clock change can produce fewer or more than 96 starts. During a repeated hour, identical wall-clock labels can refer to distinct instants.

Each city counts only if the **entire** meeting fits into its work hours. The check continues past midnight for late starts. If there is no shared window, the planner offers starts that fit the most cities. The default selection is near the middle of the longest such window.

[landscape.js](./landscape.js) draws each skyline on a canvas. Its colors illustrate local clock time. The green bars underneath show the actual working hours you chose.

## Scope and privacy

- One daily work interval per city, including weekends. Overnight shifts are supported.
- Time zone names and rules come from the browser's `Intl` data. Use a representative city in the same time zone if your city is missing.
- Your cities, hours and meeting duration stay in local storage when available. The planner has no calendar access, account system or analytics.

## Run locally

Download the repository and open `index.html` in a modern browser. There are no packages to install or build steps. To serve it over localhost, run the following from the project directory and open [localhost](http://127.0.0.1:8000/).

```sh
python -m http.server 8000 --bind 127.0.0.1
```

Run the scheduling and calendar tests with Node.js 20 or newer.

```sh
node --test planner.test.js
```

Tests include the repeated hour in Los Angeles, a 30-minute clock change on Lord Howe Island, fractional UTC offsets, overnight shifts, a skipped date and UTC calendar serialization.

Built with AI assistance as an independent portfolio project.
