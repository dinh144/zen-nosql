const count = 64;
const directions = Array.from({ length: count }, (_, i) => {
  const angle = (i / count) * Math.PI * 2;
  return { x: Math.cos(angle), y: Math.sin(angle), angle };
});

const radials = {
  product: directions.map(({ x, y }) => 32 / Math.hypot(x * 1.07, y * 0.79)),
  link: directions.map(({ angle }) => 28 / Math.cos((angle + Math.PI * 2) % (Math.PI / 3) - Math.PI / 6)),
  loading: directions.map(({ angle }) => 29 + 5 * Math.sin(angle * 2)),
  error: directions.map(({ angle }) => 29 + 9 * Math.cos(angle * 7)),
  hop: directions.map(({ x, y }) => (31 + 9 * x) / Math.hypot(x * 0.77, y * 1.22)),
  theme: directions.map(({ angle }) => 31 + 8 * Math.sin(angle * 3 + 0.7)),
} as const;
type Morph = keyof typeof radials;

const timing: Record<Morph, { enter: number; hold: number; exit: number }> = {
  product: { enter: 190, hold: 160, exit: 330 },
  link: { enter: 190, hold: 150, exit: 280 },
  loading: { enter: 240, hold: 260, exit: 330 },
  error: { enter: 120, hold: 80, exit: 240 },
  hop: { enter: 180, hold: 90, exit: 270 },
  theme: { enter: 200, hold: 100, exit: 290 },
};

const easeOutQuint = (t: number) => 1 - (1 - t) ** 5;

export function createLampMorph(path: SVGPathElement, face: SVGGElement, layer: SVGSVGElement, canvas: HTMLElement, source: string) {
  const ctx = document.createElement("canvas").getContext("2d");
  if (!ctx) return null;
  const shape = new Path2D(source);
  const rest = directions.map(({ x, y }) => {
    for (let radius = 54; radius > 1; radius -= 0.5)
      if (ctx.isPointInPath(shape, 50 + x * radius, 50 + y * radius)) return radius;
    return 1;
  });
  let start = rest;
  let radius = rest;
  let from = 0;
  let opacity = 0;
  let at = 0;
  let state: Morph | null = null;
  let frame = 0;

  function sample(time: number) {
    const elapsed = time - at;
    const rhythm = state ? timing[state] : null;
    const enter = rhythm?.enter ?? 240;
    const hold = rhythm?.hold ?? 0;
    const exit = rhythm?.exit ?? 0;
    if (elapsed < enter) {
      const amount = easeOutQuint(Math.max(0, elapsed) / enter);
      const target = state ? radials[state] : rest;
      radius = start.map((r, i) => r + (target[i] - r) * amount);
      opacity = from + ((state ? 1 : 0) - from) * amount;
    } else if (state && elapsed < enter + hold) {
      radius = [...radials[state]];
      opacity = 1;
    } else if (state && elapsed < enter + hold + exit) {
      const amount = easeOutQuint((elapsed - enter - hold) / exit);
      radius = radials[state].map((r, i) => r + (rest[i] - r) * amount);
      opacity = 1 - amount;
    } else {
      radius = rest;
      opacity = 0;
    }
    return elapsed < enter + hold + exit;
  }

  function draw(time: number) {
    const active = sample(time);
    if (!active) {
      frame = 0;
      layer.style.opacity = "0";
      canvas.style.opacity = "1";
      path.setAttribute("d", source);
      return;
    }
    path.setAttribute("d", directions.map(({ x, y }, i) =>
      (i ? "L" : "M") + (50 + x * radius[i]).toFixed(1) + " " +
      (50 + y * radius[i]).toFixed(1),
    ).join(" ") + "Z");
    layer.style.opacity = String(opacity);
    canvas.style.opacity = String(1 - opacity);
    frame = requestAnimationFrame(draw);
  }

  return {
    set(next: string) {
      const desired = Object.hasOwn(radials, next) ? next as Morph : null;
      if (state === desired || (!frame && !desired)) return;
      at = performance.now();
      start = radius;
      from = opacity;
      state = desired;
      if (!frame) frame = requestAnimationFrame(draw);
    },
    look(point: { x: number; y: number } | null) {
      face.setAttribute("transform", point ? `translate(${point.x * 2.4} ${point.y * 2.4})` : "");
    },
    destroy() {
      cancelAnimationFrame(frame);
      layer.style.opacity = "0";
      canvas.style.opacity = "1";
    },
  };
}
