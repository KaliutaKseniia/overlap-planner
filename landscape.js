/* Decorative skies follow the local clock. The availability bars are drawn separately. */
function drawLandscape(canvas, points, count, seed) {
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  if (!w || !h) return;
  const scale = Math.min(devicePixelRatio || 1, 3);
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const ctx = canvas.getContext("2d");
  ctx.scale(scale, scale);

  // Sky and three ridges. Interpolate along local time, including offset changes.
  const palette = [
    [0,  "#192849", "#444978", "#323d63", "#233355"],
    [4,  "#344478", "#7774a0", "#4e5481", "#333f6b"],
    [6,  "#fa9e7b", "#db7971", "#aa6269", "#674760"],
    [7,  "#ffd997", "#efaa79", "#d28b70", "#926266"],
    [9,  "#99d7ed", "#79bdd3", "#5298b8", "#377d94"],
    [12, "#6abce7", "#67b4d6", "#4e9abc", "#307f9e"],
    [15, "#a1dbed", "#76bfd2", "#549db6", "#467e94"],
    [17, "#ffdb9c", "#edaa76", "#c6806b", "#895d62"],
    [18, "#fa987b", "#d87973", "#9c5d6a", "#66445b"],
    [20, "#494f88", "#7c729d", "#4b5484", "#313e67"],
    [24, "#192849", "#444978", "#323d63", "#233355"]
  ];
  function color(hour, layer) {
    const index = palette.findIndex(row => row[0] > hour);
    const lo = palette[index - 1], hi = palette[index];
    const t = (hour - lo[0]) / (hi[0] - lo[0]);
    const a = parseInt(lo[layer].slice(1), 16), b = parseInt(hi[layer].slice(1), 16);
    const channels = [16, 8, 0].map(shift => Math.round(
      ((a >> shift) & 255) * (1 - t) + ((b >> shift) & 255) * t
    ));
    return "rgb(" + channels.join(",") + ")";
  }

  function gradient(layer) {
    const g = ctx.createLinearGradient(0, 0, w, 0);
    for (let i = 0; i <= count; i++) {
      g.addColorStop(i / count, color(points[i].minutes / 60, layer));
    }
    return g;
  }

  let state = (seed + 1) * 379;
  function random() {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  }
  function disc(x, y, radius, fill) {
    ctx.fillStyle = fill;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.fillStyle = gradient(1);
  ctx.fillRect(0, 0, w, h);
  const light = ctx.createLinearGradient(0, 0, 0, h);
  light.addColorStop(0, "#ffffff00");
  light.addColorStop(1, "#ffe6cb52");
  ctx.fillStyle = light;
  ctx.fillRect(0, 0, w, h);

  for (let i = 0; i < w / 5; i++) {
    const x = random();
    const hour = points[Math.floor(x * count)].minutes / 60;
    if (hour < 5.3 || hour > 18.8) {
      disc(x * w, random() * h * .64, random() * .8 + .28, "#ffffffca");
    }
  }
  for (let i = 0; i < count; i++) {
    const x = i / count * w;
    if (points[i].minutes === 720) {
      disc(x, h * .35, h * .23, "#fff9c842");
      disc(x, h * .35, h * .161, "#fff6bc");
    }
    if (points[i].minutes === 120) {
      const radius = h * .133;
      ctx.fillStyle = "#fff4d1";
      ctx.beginPath();
      ctx.arc(x, h * .35, radius, -.55, Math.PI * 1.33);
      ctx.bezierCurveTo(x - radius, h * .33, x + radius * .27, h * .56,
        x + radius * .85, h * .35 - radius * .52);
      ctx.fill();
    }
  }

  for (let layer = 2; layer < 5; layer++) {
    ctx.fillStyle = gradient(layer);
    ctx.beginPath();
    ctx.moveTo(0, h);
    let x = 0;
    while (x <= w + 40) {
      const y = .49 + .13 * (layer - 2) + random() * .20 + .07 * Math.sin(x / 36 + seed);
      ctx.lineTo(x, y * h);
      x += 5 + random() * (layer === 2 ? 13 : 28);
    }
    ctx.lineTo(w, h);
    ctx.fill();
  }
  for (let i = 0; i < count; i++) {
    if (points[i].minutes % 60 === 0) {
      ctx.fillStyle = "#ffffff28";
      ctx.fillRect(Math.round(w * i / count), 0, 1, h);
    }
  }
}
