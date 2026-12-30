import * as T from "three";
import { smooth, overload, holdAt } from "./chapters";
import { cast } from "./puppets";
import { bedroom } from "./bedroom";
import { threads } from "./threads";

// World-space focus, lens distance, azimuth, elevation, horizontal framing, roll.
const shots = [
  [0.35, 1.041, 0.016, 2.19, 0.59, 0.12, 0.711, -0.018],
  [-0.681, 0.928, -0.343, 5.14, 0.599, 0.166, 0.236, 0.002],
  [-0.647, 0.315, -0.269, 1.31, 1.302, 0.65, 0.694, -0.036],
  [1.118, 0.805, -0.315, 0.883, -1.16, 0.373, 0.291, 0.051],
  [0.36, 0.742, -0.26, 0.456, 0, 0.969, 0.688, -0.093],
  [1.535, 1.454, -1.902, 2.274, -0.547, -0.173, 0.692, 0.026],
  [-1.826, 1.49, -0.747, 2.36, 1.218, -0.166, 0.7, -0.054],
  [0.368, 0.964, 0.039, 4.08, 0.217, 0.175, 0.353, 0.062],
  [0.37, 0.96, 0.042, 6.64, 0.424, 0.257, 0.5, 0],
  // The same morning, with a parent close enough to act.
  [-0.724, 0.925, -0.392, 5.57, 0.164, 0.145, 0.699, 0.006],
  [-0.185, 0.84, -0.486, 3.51, 0.087, 0.128, 0.696, -0.012],
  [1.31, 1.059, -0.311, 2.61, -0.741, 0.132, 0.71, -0.02],
  [1.474, 1.12, -0.181, 2.86, -0.491, 0.096, 0.704, 0.01],
  [0.175, 0.885, -0.43, 1.667, 0.834, 0.257, 0.725, 0.01],
  [0.218, 0.774, -0.355, 1.118, 0.988, 0.452, 0.725, -0.019],
  [0.94, 1.36, -1.52, 3.45, -0.147, 0.032, 0.723, 0],
  [0.889, 1.369, -1.511, 3.274, -0.165, 0.003, 0.726, -0.01],
  [-0.185, 0.84, -0.486, 3.51, 0.087, 0.128, 0.696, -0.012],
  [-0.524, 0.777, -0.503, 3.07, -0.442, 0.179, 0.717, -0.025],
  [-0.517, 0.829, -0.526, 3.28, -0.429, 0.124, 0.71, 0],
];
const { sin, cos, max, min } = Math;
const lerp = T.MathUtils.lerp;
export async function direct(canvas, signal, notify) {
  const room = new T.Scene();
  room.background = new T.Color(0x080d19);
  room.fog = new T.FogExp2(0x0e1522, 0.124);
  const camera = new T.PerspectiveCamera(34, 1, 0.06, 18);
  const players = await cast(room);
  const set = bedroom(room);
  const strands = threads(room);
  const ray = new T.Raycaster(),
    ndc = new T.Vector2();
  const interaction = { elapsed: 5, focus: null };
  let drag = null,
    yaw = 0,
    pitch = 0,
    orbit = 0,
    elevation = 0,
    progress = 0;
  const book = canvas.closest('[role="region"]');
  function hit(event) {
    const rect = canvas.getBoundingClientRect();
    ndc.set(
      (2 * (event.clientX - rect.left)) / rect.width - 1,
      1 - (2 * (event.clientY - rect.top)) / rect.height,
    );
    ray.setFromCamera(ndc, camera);
    if (Math.abs(progress - 3) < 0.5 && ray.intersectObject(set.clock, true).length) return "clock";
    if (Math.abs(progress - 2) < 0.5 && ray.intersectObject(set.bag, true).length) return "bag";
    if (progress > holdAt) return null;
    const visible = players.actors.filter((actor) => actor.visible);
    return ray.intersectObjects(visible, true).find((hit) => {
      let node = hit.object;
      while (node) {
        if (!node.visible) return false;
        node = node.parent;
      }
      return true;
    })?.object.userData.character;
  }
  const options = { signal };
  book.addEventListener(
    "pointerdown",
    (e) => {
      if (
        e.target.closest("button,a,[data-step]") ||
        e.button !== 0 ||
        !e.isPrimary ||
        Math.round(progress) === holdAt
      )
        return;
      drag = { x: e.clientX, y: e.clientY, target: hit(e), yaw, pitch, moved: false };
      book.setPointerCapture(e.pointerId);
    },
    options,
  );
  book.addEventListener(
    "pointermove",
    (e) => {
      if (!drag) {
        if (e.pointerType === "mouse" && !e.target.closest("button"))
          book.style.cursor = Math.round(progress) === holdAt ? "default" : hit(e) ? "pointer" : "grab";
        return;
      }
      const x = e.clientX - drag.x,
        y = e.clientY - drag.y;
      if (!drag.moved && Math.hypot(x, y) < 5) return;
      drag.moved = true;
      book.style.cursor = "grabbing";
      const inEyes = progress >= 1.5 && progress <= 6.5;
      const arc = progress > holdAt ? 0.22 : inEyes ? 0.317 : 0.534;
      yaw = T.MathUtils.clamp(drag.yaw - (2.4 * x) / book.clientWidth, -arc, arc);
      pitch = T.MathUtils.clamp(drag.pitch + y / book.clientHeight, -0.21, 0.28);
    },
    options,
  );
  function release(e) {
    if (!drag) return;
    if (e.type === "pointerup" && !drag.moved && drag.target) {
      const who = drag.target;
      if (who === "clock" || who === "bag") notify(who);
      else {
        interaction.focus = who;
        interaction.elapsed = 0;
        yaw = who === "mom" ? 0.19 : -0.17;
        notify(who === "mom" ? "worried" : progress >= 6 ? "remember" : "trying");
      }
    }
    book.style.cursor = "";
    drag = null;
  }
  book.addEventListener("pointerup", release, options);
  book.addEventListener("pointercancel", release, options);
  function pose(p, time, dt, reduced, mouse, w, h, near, clockQuiet) {
    const decay = Math.exp(-Math.abs(progress - p) * 4.35);
    if (!drag) {
      yaw *= decay;
      pitch *= decay;
    }
    // With reduced motion the renderer sleeps between inputs. A look toward
    // the reader should still end when the next shot takes over.
    if (Math.round(progress) !== Math.round(p)) {
      interaction.focus = null;
      interaction.elapsed = 5;
    }
    progress = p;
    interaction.elapsed += dt;
    const index = min(shots.length - 2, Math.floor(p)),
      t = smooth(index, index + 1, p);
    const [x, y, z, d, angle, height, u, roll] = shots[index].map((v, i) =>
      lerp(v, shots[index + 1][i], t),
    );
    const aspect = w / h,
      mobile = aspect <= 1;
    const stress = overload(p) * (1 - near);
    const response = 1 - smooth(1.22, 2.47, interaction.elapsed);
    const dist =
      d * (1 - 0.088 * response) * (mobile ? max(1.68, 1.055 / aspect) : max(1, 1.42 / aspect));
    orbit = lerp(orbit, yaw, reduced ? 1 : 1 - Math.exp(-dt * 9));
    elevation = lerp(elevation, pitch, reduced ? 1 : 1 - Math.exp(-dt * 9));
    // Restrict the final orbit to the space behind Amir's shoulder.
    const offset = orbit + mouse.x * 0.095 + 0.023 * sin(time * 0.36);
    const az = angle + max(offset, lerp(-0.71, -0.116, smooth(10, 10.8, p)));
    const el = height + elevation + mouse.y * 0.044 + 0.009 * sin(time * 0.62);
    players.pose(p, time, dt, reduced, interaction, camera, set.bag);
    const target = new T.Vector3(x, y, z);
    const eyeView = smooth(1.27, 1.5, p) * (1 - smooth(6.5, 6.73, p));
    const retreat = dist;
    room.fog.density = 0.102 * min(1, 4.2 / dist);
    // The camera pivots at the same child-height eye position through the
    // bag, clock, yarn, window and Mom shots. Shift the lens for portrait screens.
    camera.position
      .set(retreat * sin(az) * cos(el), retreat * sin(el), retreat * cos(az) * cos(el))
      .add(target);
    const eye = new T.Vector3(0.368, 1.122 + 0.004 * sin(time * 1.5), 0.012);
    const glance = new T.Vector3(-d * sin(az) * cos(el), -d * sin(el), -d * cos(az) * cos(el)).add(eye);
    const cuff = smooth(3, 4, p) * (1 - smooth(4, 5, p));
    glance.lerp(players.focus, cuff * 0.74);
    camera.position.lerp(eye, eyeView);
    target.lerp(glance, eyeView);
    camera.zoom = lerp(1, d / dist, eyeView);
    // When he asks for help, look down his own sleeve. The lens comes
    // back to the shoulder for the walk to the window.
    const help = smooth(12.57, 13, p) * (1 - smooth(14, 14.45, p));
    if (help > 0) {
      const look = players.cuff
        .clone()
        .lerp(new T.Vector3(0.012, 1.078, -0.611), 0.069 - 0.073 * smooth(13, 14, p));
      camera.position.lerp(eye, help);
      target.lerp(look, help);
      camera.zoom = lerp(camera.zoom, (mobile ? 0.218 : 0.482) + 0.041 * smooth(13, 14, p), help);
    }
    camera.lookAt(target);
    camera.rotateZ(roll + stress * 0.021 * sin(time * 0.97));
    camera.setViewOffset(
      w,
      h,
      mobile ? 0 : (0.5 - u) * w,
      mobile
        ? h *
            (p > holdAt ? 0.245 - 0.012 * help : 0.197 - 0.17 * smooth(7, 8, p) * (1 - smooth(8, 9, p)))
        : 0,
      w,
      h,
    );
    camera.updateMatrixWorld();
    set.animate(players, p, time, stress, clockQuiet);
    strands(p, time, stress, near, clockQuiet, mouse, camera, players, set);
    room.updateMatrixWorld();
    return camera.position.distanceTo(target);
  }
  function dispose() {
    book.style.cursor = "";
    set.dispose();
    room.traverse((obj) => {
      obj.geometry?.dispose();
      obj.material?.dispose();
    });
  }
  return {
    room,
    camera,
    pose,
    dispose,
    reset() {
      yaw = 0;
      pitch = 0;
      interaction.focus = null;
      interaction.elapsed = 5;
    },
  };
}
