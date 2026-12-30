import { smooth, overload } from "./chapters";
export function animateEchoes(layer, p, now, reduced, held, quiet) {
  const time = now * 0.001;
  const flood = overload(p) * smooth(6.34, 7, p) * (1 - held);
  const loop = smooth(1.6, 2.1, p) * (1 - smooth(2.16, 2.75, p));
  const clock = smooth(2.5, 2.95, p) * (1 - smooth(3, 3.65, p));
  layer.hidden = !(clock || loop || flood);
  if (layer.hidden) return;
  for (let i = 0; i < layer.children.length; i++) {
    const v = layer.children[i];
    const beat = (i + Math.floor(time)) % 3 === 0;
    const strength =
      i < 3
        ? quiet
          ? 0
          : Math.max(flood, clock) * (beat ? 1 : 0.45)
        : i >= 8 && i < 11
          ? loop * 0.32
          : flood;
    const phase = time * 1.37 + i * 6.73;
    v.style.opacity = strength * (reduced ? 0.59 : 0.46 + 0.26 * Math.sin(phase));
    v.style.translate = reduced
      ? "none"
      : Math.sin(phase) * 13 + "px " + Math.cos(phase * 0.57) * 9 + "px";
    v.style.scale = reduced ? "1" : 1 + 0.075 * Math.cos(phase * 1.58);
  }
}
