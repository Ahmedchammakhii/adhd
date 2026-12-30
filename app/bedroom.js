import { paperTheatre } from "./paper";
import * as T from "three";
import { smooth } from "./chapters";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const TAU = Math.PI * 2;
const V = T.Vector3;

export function bedroom(scene) {
  const cache = new Map();
  const room = new T.Group();
  scene.add(room);
  function paint(c) {
    if (typeof c !== "string") return c;
    if (!cache.has(c)) cache.set(c, new T.MeshStandardMaterial({ color: c, roughness: 0.86 }));
    return cache.get(c);
  }
  function item(parent, g, c, x, y, z) {
    const o = new T.Mesh(g, paint(c));
    o.position.set(x, y, z);
    o.castShadow = true;
    o.receiveShadow = true;
    parent.add(o);
    return o;
  }
  function box(x, y, z, w, h, d, c, r = 0.012, parent = room) {
    return item(
      parent,
      r ? new RoundedBoxGeometry(w, h, d, 2, r) : new T.BoxGeometry(w, h, d),
      c,
      x,
      y,
      z,
    );
  }
  function ball(x, y, z, a, b, d, c, parent = room) {
    const o = item(parent, new T.SphereGeometry(1, 20, 14), c, x, y, z);
    o.scale.set(a, b, d);
    return o;
  }
  function rod(x, y, z, r, h, c, parent = room) {
    return item(parent, new T.CylinderGeometry(r, r, h, 28), c, x, y, z);
  }
  function ring(x, y, z, r, d, c, parent = room) {
    return item(parent, new T.TorusGeometry(r, d, 8, 60), c, x, y, z);
  }
  function wire(points, r, c, parent = room) {
    const curve = new T.CatmullRomCurve3(points.map((p) => new V(...p)));
    return item(parent, new T.TubeGeometry(curve, 26, r, 6), c, 0, 0, 0);
  }
  const walnut = "#693925",
    oak = "#ac6741",
    gold = "#e7aa51",
    cream = "#fbe7be",
    denim = "#194053",
    blue = "#173244",
    lightBlue = "#356376",
    sea = "#417e82",
    red = "#b53523";

  const { animate: unfold, jet } = paperTheatre(scene);
  box(3.568, 1.89, -2.25, 2.54, 3.8, 0.1, blue, 0);
  box(1.56, 3.4, -2.25, 1.5, 0.8, 0.1, blue, 0);
  for (const sign of [-1, 1]) box(-2.48 + sign * 0.73, 1.24, -1.95, 0.094, 2.49, 0.15, oak);
  box(-2.48, 2.49, -1.95, 1.53, 0.12, 0.15, oak);
  const door = new T.Group();
  door.position.set(-3.15, 0, -1.9);
  door.rotation.y = -0.92;
  room.add(door);
  box(0.68, 1.21, 0, 1.36, 2.42, 0.094, denim, 0.018, door);
  for (const y of [0.55, 1.7]) box(0.68, y, 0.055, 1.06, 0.85, 0.06, lightBlue, 0.022, door);
  ball(1.21, 1.1, 0.165, 0.073, 0.073, 0.073, gold, door);

  // Tall glowing window, mullions and folded curtains.
  const pane = new T.ShaderMaterial({
    vertexShader: `varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;void main(){
      float leaves=.5+.22*sin(p.x*36.+sin(p.y*17.))+.15*cos(46.*p.y+sin(p.x*37.));
      float sky=smoothstep(.0,.57,p.y+leaves*.38);
      gl_FragColor=vec4(mix(vec3(.028,.064,.127),vec3(.35,.467,.656),sky)*(.75+leaves*.5),1.);
    }`,
  });

  item(room, new T.PlaneGeometry(13, 7), pane, 1, 2.6, -5.23).castShadow = false;
  // A bus moves into the opening as the lens turns to the window.

  const street = new T.MeshStandardMaterial({ color: 0x304254, emissive: 0x0b121c });
  box(1.42, 0.893, -3.59, 9, 0.074, 2.72, street, 0);
  box(1.08, 0.931, -2.46, 9, 0.032, 0.12, "#94a7a4", 0.004);
  for (let j = 0; j < 11; j++) {
    const x = -1.5 + j * 0.65;
    const high = 0.8 + 0.52 * Math.sin(3.9 * j) + 0.32 * Math.cos(7.1 * j);
    rod(x, 1.44, -4.47, 0.036, 1.2, "#233242");
    for (let k = 0; k < 3; k++) {
      item(
        room,
        new T.ConeGeometry(0.52 - k * 0.116, high * 0.84, 17),
        "#1a3241",
        x,
        1.29 + high * (0.43 + k * 0.27),
        -4.48,
      );
    }
  }
  const busModel = new T.Group();
  const amber = new T.MeshStandardMaterial({ color: 0xe08b29, emissive: 0x88440c });
  const windowPaint = new T.MeshStandardMaterial({ color: 0x092033, emissive: 0x071424 });
  const glow = new T.MeshBasicMaterial({ color: 0xffda9c });
  const black = "#101622";
  scene.add(busModel);
  box(0.23, 0.281, 0, 1.71, 0.534, 0.49, amber, 0.065, busModel);
  box(-0.719, 0.142, 0, 0.289, 0.239, 0.459, amber, 0.046, busModel);
  box(0.233, 0.551, 0, 1.603, 0.041, 0.499, cream, 0.018, busModel);
  for (let i = 0; i < 7; i++) {
    box(-0.48 + i * 0.231, 0.373, 0.244, 0.202, 0.226, 0.027, windowPaint, 0.017, busModel);
    box(-0.48 + i * 0.231, 0.44, 0.256, 0.18, 0.009, 0.01, black, 0, busModel);
  }
  for (const y of [0.065, 0.116, 0.211]) box(0.22, y, 0.247, 1.687, 0.017, 0.007, black, 0, busModel);
  for (const x of [-0.497, 0.864]) {
    ball(x, 0.012, 0.205, 0.139, 0.139, 0.084, black, busModel);
    ball(x, 0.012, 0.274, 0.065, 0.065, 0.015, oak, busModel);
  }
  box(-0.871, 0.141, 0.156, 0.014, 0.074, 0.081, glow, 0.005, busModel);
  box(-0.523, 0.502, 0.25, 0.066, 0.032, 0.016, glow, 0.006, busModel);
  box(-0.618, 0.056, 0.257, 0.2, 0.051, 0.038, black, 0.008, busModel);
  box(0, 0, 0, 1.54, 0.024, 0.41, oak, 0.01, busModel);

  ball(0.077, -0.123, 0, 1.04, 0.008, 0.29, "#0d151f", busModel);
  busModel.rotation.y = 0.256;

  for (const x of [0.816, 1.557, 2.298]) box(x, 1.87, -1.997, 0.058, 2.24, 0.083, oak);
  for (const y of [0.76, 1.62, 2.21, 3.0]) box(1.56, y, -1.992, 1.54, 0.054, 0.085, oak);
  box(1.555, 0.737, -1.955, 1.82, 0.089, 0.34, cream);
  // The sliding sash crosses the opening before she pulls the fabric.
  const sash = new T.Group();
  scene.add(sash);
  const glass = new T.MeshPhysicalMaterial({
    color: 0x6897aa,
    transparent: true,
    opacity: 0.17,
    roughness: 0.2,
    depthWrite: false,
  });
  box(0, 1.238, 0, 1.42, 0.858, 0.023, glass, 0, sash).castShadow = false;
  box(0, 0.818, 0, 1.473, 0.043, 0.074, oak, 0.007, sash);
  box(-0.607, 0.825, 0.059, 0.097, 0.035, 0.062, gold, 0.009, sash);
  const drapes = [];
  for (const side of [-1, 1]) {
    const g = new T.PlaneGeometry(0.53, 2.56, 44, 20),
      pos = g.attributes.position;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i),
        y = pos.getY(i);
      pos.setXYZ(
        i,
        x + side * (0.11 * Math.cos(y * 2) - 0.07),
        y + 0.014 * Math.sin(x * 40),
        0.056 * Math.cos(x * 43 + y * 0.34),
      );
    }
    g.computeVertexNormals();
    const curtain = item(room, g, "#ce8441", 1.56 + side * 0.816, 1.826, -1.789);
    curtain.material.side = T.DoubleSide;
    drapes.push(curtain);
    curtain.castShadow = false;
    scene.add(curtain);
  }
  // The bed and the shelf stay on the back page as it drops away.
  box(1.515, 0.258, -1.112, 2.15, 0.165, 0.945, oak, 0.035);
  for (const x of [0.496, 2.54])
    for (const z of [-1.53, -0.697]) {
      rod(x, 0.351, z, 0.041, 0.696, walnut);
      ball(x, 0.698, z, 0.063, 0.066, 0.063, oak);
    }
  box(1.51, 0.403, -1.115, 2.03, 0.237, 0.906, cream, 0.1);
  box(1.815, 0.476, -1.11, 1.44, 0.222, 0.968, "#40697c", 0.105);
  box(0.824, 0.556, -1.19, 0.541, 0.205, 0.674, "#fff0ce", 0.095).rotation.z = -0.13;
  for (let i = 0; i < 5; i++)
    box(1.23 + 0.077 * i, 0.48, -1.11, 0.028, 0.228, 0.975, i % 2 ? red : gold);
  box(-0.671, 1.186, -2.001, 1.53, 0.072, 0.31, oak);
  for (let i = 0; i < 8; i++) {
    const h = 0.204 + 0.058 * Math.sin(i * 4.5);
    box(
      -1.345 + 0.083 * i,
      1.222 + h * 0.5,
      -1.99,
      0.079,
      h,
      0.216,
      [cream, red, sea, lightBlue, gold][i % 5],
      0.008,
    );
    box(-1.345 + 0.083 * i, 1.267, -1.88, 0.053, 0.011, 0.005, gold, 0);
  }
  const rug = rod(0, 0.007, 0.18, 1.43, 0.013, "#98402c");
  rug.scale.z = 0.797;
  for (const [radius, width] of [
    [1.41, 0.012],
    [1.32, 0.015],
    [1.28, 0.008],
    [1.12, 0.006],
  ]) {
    const stitch = ring(0, 0.013, 0.18, radius, width, "#e3ac65");
    stitch.rotation.x = TAU / 4;
    stitch.scale.y = 0.796;
  }
  // The handle becomes the final point on the thread.
  const bag = new T.Group();
  bag.position.set(-0.647, 0.035, -0.269);
  bag.rotation.y = 1.1;
  room.add(bag);
  box(0, 0.25, 0, 0.46, 0.5, 0.24, sea, 0.092, bag);
  box(0, 0.16, 0.113, 0.375, 0.225, 0.12, denim, 0.048, bag);
  box(0, 0.362, 0.103, 0.458, 0.22, 0.091, sea, 0.037, bag);
  for (const x of [-0.139, 0.139]) {
    box(x, 0.294, 0.164, 0.044, 0.215, 0.026, oak, 0.009, bag);
    box(x, 0.262, 0.182, 0.064, 0.044, 0.014, gold, 0.008, bag);
  }
  wire(
    [
      [-0.08, 0.48, 0],
      [-0.06, 0.557, 0],
      [0.051, 0.556, 0],
      [0.08, 0.48, 0],
    ],
    0.018,
    oak,
    bag,
  );
  // Bedside table and a working alarm clock with a brass second hand.
  const clock = new T.Group();
  clock.position.set(1.118, 0.805, -0.315);
  clock.rotation.y = -1.08;
  room.add(clock);
  rod(1.118, 0.58, -0.315, 0.32, 0.064, oak);
  for (const a of [0, 2.1, 4.2])
    rod(1.118 + Math.cos(a) * 0.217, 0.288, -0.315 + Math.sin(a) * 0.217, 0.031, 0.566, walnut);
  rod(0, 0, 0, 0.167, 0.117, red, clock).rotation.x = TAU / 4;
  rod(0, 0, 0.062, 0.143, 0.012, cream, clock).rotation.x = TAU / 4;
  ring(0, 0, 0.07, 0.144, 0.007, gold, clock);
  for (const sign of [-1, 1]) {
    ball(sign * 0.117, 0.146, 0, 0.073, 0.043, 0.066, red, clock).rotation.z = -sign * 0.6;
    rod(sign * 0.101, -0.153, 0, 0.014, 0.073, gold, clock).rotation.z = sign * 0.3;
  }
  wire(
    [
      [-0.115, 0.14, 0],
      [-0.074, 0.224, 0],
      [0.074, 0.224, 0],
      [0.115, 0.14, 0],
    ],
    0.006,
    gold,
    clock,
  );
  for (let i = 0; i < 12; i++)
    box(
      0.119 * Math.sin((i * TAU) / 12),
      0.119 * Math.cos((i * TAU) / 12),
      0.07,
      0.006,
      0.019,
      0.002,
      blue,
      0,
      clock,
    ).rotation.z = (-i * TAU) / 12;
  const second = new T.Group();
  clock.add(second);
  box(0, 0.055, 0.081, 0.004, 0.116, 0.004, red, 0, second);
  // Seven forty-three.
  wire(
    [
      [-0.053, -0.038, 0.076],
      [0, 0, 0.076],
      [-0.095, -0.02, 0.076],
    ],
    0.005,
    blue,
    clock,
  );
  ball(0, 0, 0.084, 0.009, 0.009, 0.007, gold, clock);

  // Keep the interactive props separate when batching static geometry.
  scene.add(bag, clock);
  room.updateMatrixWorld(true);
  const batches = new Map();
  room.traverse((obj) => {
    if (!obj.isMesh) return;
    const g = obj.geometry.index ? obj.geometry.toNonIndexed() : obj.geometry.clone();
    g.applyMatrix4(obj.matrixWorld);
    if (!batches.has(obj.material)) batches.set(obj.material, []);
    batches.get(obj.material).push(g);
    obj.geometry.dispose();
  });
  room.clear();
  for (const [mat, parts] of batches) {
    const combined = item(room, mergeGeometries(parts), mat, 0, 0, 0);
    combined.castShadow = mat !== pane;
    parts.forEach((g) => g.dispose());
  }

  // Broad soft contact shadows complement the moving window shadow.
  const patch = new T.PlaneGeometry(1, 1);
  const contact = new T.ShaderMaterial({
    depthWrite: false,
    transparent: true,
    vertexShader: `varying vec2 p;void main(){p=uv-.5;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;void main(){gl_FragColor=vec4(.045,.019,.041,.72*(1.-smoothstep(0.,.49,length(p))));}`,
  });
  const shadows = [0, 1, 2, 3].map((_, i) => {
    const shadow = new T.Mesh(patch, contact);
    shadow.rotation.x = -Math.PI / 2;
    shadow.scale.set(i === 2 ? 1.14 : 0.92, i === 2 ? 0.91 : 0.604, 1);
    scene.add(shadow);
    return shadow;
  });
  shadows[2].position.set(-0.627, 0.022, -0.264);
  shadows[3].position.set(1.11, 0.022, -0.315);
  const key = new T.DirectionalLight(0xffdbb8, 1.2);
  key.position.set(-2.47, 2.54, 2.73);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, {
    left: -2.32,
    right: 2.32,
    bottom: -2.32,
    top: 2.32,
    near: 0.1,
    far: 10,
  });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00034;
  key.shadow.normalBias = 0.006;
  key.shadow.radius = 3.5;
  const rim = new T.DirectionalLight(0xffaa69, 4.5);
  rim.position.set(1.45, 2, -3);
  const windowLight = new T.PointLight(0xffad63, 2.5, 5);
  windowLight.position.set(1.37, 1.738, -1.45);
  scene.add(key, rim, windowLight, new T.HemisphereLight(0xb6d9ff, 0x887485, 0.48));

  const hallLight = new T.PointLight(0xffaf6c, 2, 4);
  hallLight.position.set(-1.81, 1.893, -1.4);
  const bounce = new T.PointLight(0xffeade, 0.45, 2.14);
  scene.add(hallLight, bounce);
  const headlight = new T.PointLight(0xffbf66, 0, 4.6);
  scene.add(headlight);
  const rimRed = new T.Color(0xff4021),
    rimWarm = new T.Color(0xffad67);
  return {
    clock,
    jet,
    busModel,
    bag,
    animate(players, p, time, stress, quiet) {
      unfold(p, time, stress);
      const shut = smooth(15.46, 15.99, p);
      sash.position.set(1.56, 0.739 * (1 - smooth(15, 15.47, p)), -1.899);
      sash.visible = stress < 0.14;
      const away = smooth(11.16, 11.96, p);
      const gesture = smooth(17, 17.62, p);
      const tug = quiet ? stress * 0.65 : stress;
      clock.position.set(
        1.118 + 1.41 * tug + 0.63 * away,
        0.805 + 0.95 * tug + 0.062 * away + 0.162 * Math.sin(away * Math.PI),
        -0.315 - 0.91 * tug + 0.57 * away,
      );
      clock.visible = p < 12.49;
      drapes.forEach((obj, i) => {
        const side = i === 0 ? -1 : 1;
        obj.position.x = 1.56 + side * (0.816 - 0.386 * shut);
        obj.position.y = 1.826 - 2 * stress;
        obj.position.z = -1.706 - 3.61 * stress + (i === 0 ? 0.088 * shut : -0.056 * shut);
        obj.scale.x = 1 + 0.92 * shut;
        obj.visible = stress < 0.4;
      });
      clock.rotation.set(
        -0.21 * tug,
        -1.08 + 0.62 * tug + 0.43 * away,
        0.64 * tug * Math.cos(time * 1.58),
      );
      clock.scale.setScalar(1 + 3.1 * tug);
      shadows[2].position.x = bag.position.x;
      shadows[2].position.z = bag.position.z;
      shadows[2].scale.set(1.14 + 0.3 * gesture, 0.91, 1);
      const warm = smooth(9, 19, p);
      rimWarm.setRGB(1, 0.411 + 0.108 * warm, 0.131 + 0.074 * warm);
      windowLight.intensity = 2.5 + warm * 1.5;
      const bus = smooth(4.34, 5, p) * (1 - smooth(5.1, 5.95, p)) + smooth(14.26, 15, p) * (1 - shut);

      busModel.position.set(
        4.3 - 2.31 * smooth(4.09, 5.04, p) - stress * 3.52,
        1.071 + stress * 1.251 + 0.003 * Math.cos(time * 20),
        -3.06 + 1.06 * stress,
      );
      hallLight.intensity = 2.8 * (1 - smooth(1, 2, p)) + 0.94 + 1.2 * smooth(9, 11, p);
      const step = smooth(9, 10, p) * (1 - smooth(14, 15, p) * (1 - smooth(16, 17, p)));
      const pos = players.actors[0].position;
      bounce.position.set(pos.x + 0.53, 1.765 - 0.441 * step, pos.z + 0.719);
      bounce.intensity = 0.79 - 0.26 * step + 0.35 * gesture;
      headlight.position.set(1.48 + 0.22 * Math.sin(time * 1.2), 1.24, -1.32);
      headlight.intensity = bus * (7.5 + 2 * Math.sin(3 * time));
      if (!quiet) second.rotation.z = (-Math.floor(time) * TAU) / 60;
      for (let i = 0; i < 2; i++) {
        const pos = players.actors[i].position;
        shadows[i].position.set(pos.x, 0.023, pos.z + 0.047);
      }
      rim.color.copy(rimWarm).lerp(rimRed, stress);
      rim.intensity = 4.71 + stress * 3 + 0.14 * Math.cos(time * 0.6);
      key.intensity = 1.48 - 0.81 * stress + 0.7 * smooth(10, 11, p);
      busModel.visible = (p > 4.03 && p < 8.95) || (p > 14.33 && p < 16.54);
      busModel.rotation.z = stress * 0.64;
      room.position.y = -1.66 * stress * stress;
      room.position.z = -2.9 * stress;
      room.rotation.z = -0.47 * stress;
      shadows.forEach((shadow) => (shadow.visible = stress < 0.12));
    },
    dispose() {
      key.shadow.dispose();
    },
  };
}
