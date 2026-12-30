// Rebuild the two jointed stop-motion puppets with node scripts/build-story-cast.mjs.
import * as T from "three";
import { writeFile } from "node:fs/promises";
import { GLTFExporter } from "three/addons/exporters/GLTFExporter.js";
import { mergeGeometries, mergeVertices } from "three/addons/utils/BufferGeometryUtils.js";

// GLTFExporter only needs the binary reader for untextured vertex-painted GLBs.
globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer();
    this.onloadend();
  }
};

const V = T.Vector3,
  tau = Math.PI * 2;
const { sin, cos, exp, pow, abs, sqrt } = Math;
const color = (c) => new T.Color(c);
const materials = new Map();
function material(hex, name = "Clay", roughness = 0.83) {
  const key = name + hex;
  if (!materials.has(key))
    materials.set(key, new T.MeshStandardMaterial({ color: hex, name: key, roughness }));
  return materials.get(key);
}
function group(parent, name, x = 0, y = 0, z = 0) {
  const g = new T.Group();
  g.position.set(x, y, z);
  g.name = name;
  parent?.add(g);
  return g;
}
function mesh(parent, geo, mat, x = 0, y = 0, z = 0) {
  const m = new T.Mesh(geo, typeof mat === "string" ? material(mat) : mat);
  m.position.set(x, y, z);
  parent.add(m);
  return m;
}
function oval(parent, mat, x, y, z, rx, ry, rz, detail = 16) {
  const m = mesh(parent, new T.SphereGeometry(1, detail, Math.ceil(detail * 0.7)), mat, x, y, z);
  m.scale.set(rx, ry, rz);
  return m;
}
function line(parent, mat, r, pts, steps = 14, segments = 7) {
  const curve = new T.CatmullRomCurve3(pts.map((p) => new V(...p)));
  return mesh(parent, new T.TubeGeometry(curve, steps, r, segments), mat);
}
function grid(sides, rows, get) {
  const positions = [],
    indices = [],
    tint = [];
  for (let row = 0; row <= rows; row++) {
    for (let i = 0; i < sides; i++) {
      const [x, y, z, c] = get((i / sides) * tau, row / rows);
      positions.push(x, y, z);
      if (c) tint.push(c.r, c.g, c.b);
      if (row === rows) continue;
      const a = row * sides + i,
        b = row * sides + ((i + 1) % sides);
      indices.push(a, b, a + sides, b, b + sides, a + sides);
    }
  }
  const geo = new T.BufferGeometry();
  geo.setIndex(indices);
  geo.setAttribute("position", new T.Float32BufferAttribute(positions, 3));
  if (tint.length) geo.setAttribute("color", new T.Float32BufferAttribute(tint, 3));
  geo.computeVertexNormals();
  return geo;
}
// Each row defines height, side radius, depth radius, and forward displacement.
function loft(parent, mat, rows, sides = 28, segments = 18, sculpt) {
  const curve = new T.CatmullRomCurve3(
    rows.map(([y, w, d]) => new V(w, y, d)),
    false,
    "catmullrom",
  );
  const offsets = new T.SplineCurve(rows.map((r, i) => new T.Vector2(i, r[3] || 0)));
  return mesh(
    parent,
    grid(sides, segments, (a, t) => {
      const v = curve.getPoint(t),
        x = sin(a) * v.x,
        z = cos(a) * v.z + offsets.getPoint(t).y;
      return sculpt ? sculpt(x, v.y, z, a, t) : [x, v.y, z];
    }),
    mat,
  );
}
function hoop(g, mat, y, rx, rz, r, z = 0) {
  const trim = mesh(g, new T.TorusGeometry(rx, r, 7, 40), mat, 0, y, z);
  trim.rotation.x = Math.PI / 2;
  trim.scale.y = rz / rx;
  return trim;
}
const skin = "#e9aa80",
  ear = "#df906b",
  navy = "#21304b",
  white = "#fff1cf",
  red = "#b5301d";
const denim = material(navy, "Denim");
const cream = material(white, "Knit");
const dark = "#341c20";
const gilt = material("#e8a64d", "Metal", 0.34);
const hairMat = material("#351e1b", "Hair", 0.67);
const strandMat = material("#46251d", "Hair", 0.64);
const shadow = material("#24141b", "Hair", 0.72);

// Tapered, flattened locks with longitudinal grooves, following the skull.
function lock(g, curvePoints, width, depth, mat = hairMat, center = new V(0, 0.204, -0.02)) {
  const curve = new T.CatmullRomCurve3(curvePoints.map((p) => new V(...p)));
  const geometry = grid(14, 18, (a, t) => {
    const v = curve.getPoint(t);
    const tangent = curve.getTangent(t);
    const right = v.clone().sub(center).cross(tangent).normalize();
    const up = tangent.clone().cross(right);
    const radius = pow(Math.max(0.0001, sin(Math.PI * t)), 0.48) * (1.22 - 0.47 * t);
    v.addScaledVector(right, cos(a) * radius * width);
    v.addScaledVector(up, sin(a) * radius * depth * (1 + 0.064 * cos(7 * a)));
    return v.toArray();
  });
  mesh(g, geometry, mat);
}

function hair(head) {
  const g = group(head, "Hair");
  const thick = 0.249;
  // Scalp is cropped above the eyebrows and extends down behind the ears.
  mesh(
    g,
    grid(52, 22, (a, t) => {
      const b =
        Math.acos(T.MathUtils.clamp(0.85 * cos(a) - 0.41 + 0.06 * sin(3 * a), -0.97, 0.86)) * (1 - t);
      return [thick * sin(a) * sin(b), 0.217 + 0.236 * cos(b), -0.024 + 0.238 * cos(a) * sin(b)];
    }),
    shadow,
  );
  const count = 18;
  for (let i = 0; i < count; i++) {
    const a = (tau * i) / count;
    const p = (theta, h, r) => [sin(theta) * r, h, cos(theta) * r - 0.018];
    const material = i % 3 === 0 ? strandMat : hairMat;
    {
      const h = 0.168 + 0.096 * cos(a) + 0.032 * sin(a * 4.5);
      const tip = i % 2 ? 0.26 : 0.244;
      lock(
        g,
        [
          [0.055, 0.418, -0.025],
          p(a + 0.33, 0.423 + 0.033 * sin(3 * a), 0.145),
          p(a, 0.34 + 0.04 * cos(a), 0.224),
          p(a - 0.13, h + 0.06, 0.254),
          p(a - 0.49 + 0.15 * sin(a * 6), h, tip - 0.026),
        ],
        0.08,
        0.049,
        material,
      );
    }
  }
  {
    // Short, uneven crown and nape layers seen from behind the child.
    for (let i = 0; i < 13; i++) {
      const a = (i - 6) * 0.235;
      const point = (angle, y, r) => [sin(angle) * r, y, -0.024 - cos(angle) * r];
      const high = 0.201 + 0.04 * sin(i * 3.51);
      lock(
        g,
        [
          point(a - 0.73, 0.426, 0.088),
          point(a - 0.41, 0.408 + 0.018 * sin(i * 7), 0.183),
          point(a - 0.19, 0.345 + 0.025 * cos(i), 0.254),
          point(a + 0.104, 0.263 + 0.033 * sin(i * 1.32), 0.29),
          point(a + 0.26, high, 0.282 + 0.022 * cos(i * 5)),
        ],
        0.059,
        0.036,
        i % 4 === 1 ? strandMat : hairMat,
      );
    }
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.05;
      lock(
        g,
        [
          [x - 0.09, 0.393, -0.067],
          [x - 0.025, 0.46, -0.076],
          [x + 0.031, 0.482 + 0.012 * cos(i), -0.113],
          [x + 0.073, 0.456 + 0.019 * sin(i), -0.146],
        ],
        0.043,
        0.028,
        i % 2 ? hairMat : strandMat,
      );
    }
    for (let i = 0; i < 5; i++) {
      const x = (i - 2) * 0.067;
      lock(
        g,
        [
          [x + 0.057, 0.44, 0.039],
          [x + 0.043, 0.432, 0.133],
          [x + 0.018, 0.371, 0.195],
          [x - 0.026, 0.313 + 0.008 * cos(i * 5), 0.208],
          [x - 0.063, 0.296 + 0.021 * cos(i * 3), 0.173],
        ],
        0.073,
        0.045,
        i % 2 ? hairMat : strandMat,
      );
    }
    lock(
      g,
      [
        [-0.04, 0.39, -0.03],
        [-0.105, 0.472, 0.012],
        [-0.139, 0.502, 0.048],
        [-0.186, 0.497, 0.075],
      ],
      0.039,
      0.03,
    );
    lock(
      g,
      [
        [0.015, 0.422, -0.07],
        [0.031, 0.479, 0.018],
        [0.008, 0.514, 0.041],
        [-0.043, 0.542, 0.039],
      ],
      0.035,
      0.025,
      strandMat,
    );
  }
}

// The mother's profile has a tapered jaw, swept brow, dimpled cheeks and a
// continuous bridge from her forehead to the tip of her nose.
const gold = material("#ffc65c", "Gold", 0.24);
gold.metalness = 0.42;
gold.emissive.setHex(0x381d02);
const ivory = material("#fff9ee", "Suit", 0.79);
function motherHead(body) {
  const head = group(body, "Head", 0, 0.551, 0.014);
  const paint = new T.MeshStandardMaterial({ vertexColors: true, name: "BlushedClay", roughness: 0.77 });
  const rows = [
    [0, 0.008, 0.009, 0.09],
    [0.008, 0.057, 0.098, 0.068],
    [0.027, 0.101, 0.131, 0.051],
    [0.074, 0.143, 0.173, 0.026],
    [0.124, 0.173, 0.195, 0.009],
    [0.17, 0.19, 0.201, 0.005],
    [0.215, 0.191, 0.198, 0.003],
    [0.285, 0.189, 0.194, -0.003],
    [0.339, 0.178, 0.175, -0.009],
    [0.395, 0.138, 0.134, -0.015],
    [0.427, 0.071, 0.071, -0.018],
    [0.436, 0.004, 0.004, -0.018],
  ];
  const spot = (x, y, w, h) => exp(-((x / w) ** 2 + (y / h) ** 2));
  loft(head, paint, rows, 100, 84, (x, y, z, a) => {
    const front = Math.max(0, cos(a)),
      u = abs(x);
    const flush = spot(u - 0.117, y - 0.15, 0.058, 0.043) * front;
    const ridge = spot(x, y - 0.184, 0.021, 0.074) * front;
    const tip = spot(x, y - 0.144, 0.031, 0.021) * front;
    const wing = spot(u - 0.027, y - 0.134, 0.013, 0.012) * front;
    const eye = spot(u - 0.081, y - 0.208, 0.05, 0.038) * front;
    const hollow = spot(u - 0.087, y - 0.091, 0.011, 0.016) * front;
    const chin = spot(x, y - 0.035, 0.05, 0.025) * front;
    const pigment = color("#edb28e")
      .lerp(color("#d76b63"), 0.75 * flush)
      .lerp(color("#995541"), eye * 0.34)
      .multiplyScalar(0.99 - 0.13 * hollow - 0.125 * wing - 0.04 * tip);
    return [
      x,
      y,
      z +
        0.011 * flush +
        0.028 * ridge +
        0.023 * tip +
        0.012 * wing -
        0.006 * eye -
        0.006 * hollow +
        0.008 * chin,
      pigment,
    ];
  });
  const iris = material("#55321e", "Iris", 0.23),
    ink = material("#251619", "Lashes", 0.67);
  const glint = new T.MeshBasicMaterial({ color: "#fffae3", name: "Catchlight" });
  for (const s of [-1, 1]) {
    const side = s < 0 ? "L" : "R";
    const eye = group(head, "Blink" + side, s * 0.08, 0.203, 0.18);
    eye.rotation.y = 0.447 * s;
    eye.rotation.z = s * 0.07;
    oval(eye, "#f6e4d5", 0, 0, -0.003, 0.044, 0.021, 0.012, 26);
    oval(eye, iris, -0.001 * s, 0, 0.005, 0.022, 0.022, 0.009, 22);
    oval(eye, "#1a1116", -0.001 * s, 0.001, 0.012, 0.013, 0.016, 0.004, 22);
    oval(eye, glint, -0.005, 0.007, 0.016, 0.0034, 0.0038, 0.0018, 10);
    oval(eye, glint, 0.007, -0.004, 0.015, 0.0016, 0.0019, 0.001, 8);
    line(
      eye,
      ink,
      0.0036,
      [
        [-0.043 * s, -0.002, 0.001],
        [-0.024 * s, 0.015, 0.006],
        [0, 0.021, 0.008],
        [0.025 * s, 0.017, 0.006],
        [0.043 * s, 0.003, 0.001],
        [0.055 * s, 0.009, -0.004],
      ],
      18,
    );
    line(eye, ink, 0.0017, [
      [0.018 * s, -0.018, 0.004],
      [0.036 * s, -0.01, 0.003],
      [0.044 * s, 0.005, 0],
      [0.053 * s, 0.013, -0.002],
    ]);
    const brow = group(head, "Brow" + side, s * 0.078, 0.246, 0.18);
    brow.rotation.y = 0.43 * s;
    lock(
      brow,
      [
        [-0.049 * s, 0.003, 0],
        [-0.036 * s, 0.007, 0.004],
        [0.004 * s, 0.016, 0.006],
        [0.026 * s, 0.011, 0.005],
        [0.053 * s, -0.006, -0.001],
      ],
      0.0084,
      0.0044,
      hairMat,
      new V(0, 0, -0.1),
    );
    oval(head, skin, 0.18 * s, 0.134, 0.036, 0.033, 0.051, 0.029).rotation.z = -s * 0.14;
    oval(head, ear, 0.19 * s, 0.135, 0.058, 0.015, 0.024, 0.009);
    oval(head, "#ac614e", s * 0.02, 0.132, 0.231, 0.005, 0.0018, 0.002, 12);
    // Sculpted gold drops with a narrow neck above a rounded base.
    const jewel = group(head, "Drop" + side, s * 0.194, 0.106, 0.078);
    oval(jewel, gold, 0, 0.001, 0, 0.009, 0.01, 0.009);
    loft(
      jewel,
      gold,
      [
        [-0.071, 0.001, 0.001],
        [-0.068, 0.012, 0.009],
        [-0.054, 0.02, 0.014],
        [-0.037, 0.016, 0.011],
        [-0.009, 0.005, 0.006],
        [0, 0.004, 0.004],
      ],
      20,
      16,
    );
    jewel.rotation.z = 0.116 * s;
  }
  const lips = group(head, "Smile", 0, 0.084, 0.205);
  // Two curved lip surfaces share a seam and taper toward both corners.
  for (const s of [-1, 1]) {
    mesh(
      lips,
      grid(20, 32, (a, t) => {
        const u = t * 2 - 1;
        const taper = pow(Math.max(0.00001, 1 - u * u), 1.1);
        const h = s === 1 ? 0.012 + 0.004 * exp(-(((abs(u) - 0.32) / 0.2) ** 2)) : 0.016;
        return [
          0.068 * u,
          0.009 * u * u + s * h * taper * (0.5 + 0.52 * cos(a)),
          0.006 * taper - 0.021 * u * u + 0.008 * taper * sin(a) * s,
        ];
      }),
      material(s === 1 ? "#b31028" : "#db1830", "Lip", 0.38),
    );
  }
  line(
    lips,
    "#720b1b",
    0.0015,
    [
      [-0.067, 0.009, -0.02],
      [-0.039, 0.003, -0.002],
      [0, 0, 0.007],
      [0.039, 0.003, -0.002],
      [0.067, 0.009, -0.02],
    ],
    22,
  );
  motherHair(head);
}

function motherHair(head) {
  const g = group(head, "Waves");
  const espresso = material("#241a1c", "Hair", 0.54);
  const chestnut = material("#492921", "Hair", 0.48);

  // A shallow center part with a crown that slopes down behind the ears.
  mesh(
    g,
    grid(52, 28, (a, t) => {
      const b = Math.acos(T.MathUtils.clamp(cos(a) * 1.09 - 0.38, -0.94, 0.87)) * (1 - t);
      return [0.211 * sin(a) * sin(b), 0.213 + 0.241 * cos(b), -0.021 + 0.211 * cos(a) * sin(b)];
    }),
    espresso,
  );
  loft(g, espresso, [
    [-0.207, 0.018, 0.005, -0.159],
    [-0.166, 0.193, 0.067, -0.133],
    [-0.041, 0.232, 0.112, -0.116],
    [0.149, 0.224, 0.132, -0.113],
    [0.314, 0.196, 0.127, -0.071],
    [0.434, 0.076, 0.074, -0.013],
  ]);
  const hairTint = new T.MeshStandardMaterial({ name: "WavyHair", vertexColors: true, roughness: 0.58 });
  for (const s of [-1, 1]) {
    // Back layers fall behind the jacket. Front sections are swept across
    // the temple and curl forward over the shoulder.
    for (let j = 0; j < 8; j++) {
      const a = 0.165 + j * 0.303;
      const x = sin(a),
        z = cos(a),
        h = 0.019 * sin(j * 3.76);
      const strand = [
        [0.008 * s, 0.433, 0.034],
        [0.124 * s * x, 0.407, 0.148 * z - 0.014],
        [0.206 * s * x, 0.289, 0.203 * z - 0.023],
        [(0.224 * x + 0.016) * s, 0.145, 0.211 * z - 0.031],
        [(0.235 * x - 0.005) * s, 0.043, 0.21 * z - 0.016],
        [(0.237 * x + 0.025) * s, -0.052, 0.216 * z],
        [(0.186 * x + 0.018) * s, -0.105, 0.194 * z - 0.048],
        [(0.197 * x - 0.016) * s, -0.151 + h, 0.195 * z - 0.109],
        [(0.182 * x - 0.021) * s, -0.215 + h, 0.155 * z - 0.145],
      ];
      if (j < 4) continue;
      lock(g, strand, 0.079, 0.036, j % 3 === 1 ? chestnut : espresso);
    }
    for (let j = 0; j < 4; j++) {
      const h = 0.014 * sin(2 * j + 3 * s) + (s < 0 ? 0.048 : 0),
        k = j * 0.017;
      const right = s === 1;
      const curve = [
        [s * 0.002, 0.404, 0.107 - k],
        [s * (0.066 + k), 0.407, 0.155 - k],
        [s * (0.143 + k), 0.349 + 0.008 * j, 0.154 - 0.023 * j],
        [s * (0.206 + k * 0.52), 0.272, 0.102 - 0.043 * j],
        [s * (0.212 + k * 0.7), 0.182, -0.018 - 0.051 * j],
        [s * (0.207 + k * 0.93), 0.087, -0.059 - 0.043 * j],
        [s * (0.234 + k), 0.012, 0.042 - 0.04 * j],
        [s * (0.222 + k), -0.075, (right ? 0.144 : 0.128) - 0.034 * j],
        [s * (0.169 + k), -0.147 + h, (right ? 0.224 : 0.197) - 0.025 * j],
        [s * (0.168 + k), -0.213 + h, (right ? 0.227 : 0.202) - 0.031 * j],
        [s * (0.208 + k), -0.253 + h, (right ? 0.207 : 0.174) - 0.03 * j],
        [s * (0.241 + k), -0.231 + h, 0.173 - 0.023 * j],
      ];

      const spline = new T.CatmullRomCurve3(curve.map((point) => new V(...point)));
      const step = 64;
      let normal = new V(0.15 * s, 0.68, 0.9);
      const frames = Array.from({ length: step + 1 }, (_, i) => {
        const t = i / step,
          center = spline.getPointAt(t),
          tangent = spline.getTangentAt(t);
        const across = normal.clone().cross(tangent).normalize();
        normal = tangent.cross(across).normalize();
        return { center, across, up: normal };
      });
      mesh(
        g,
        grid(22, step, (a, t) => {
          const { center, across, up } = frames[Math.round(t * step)];
          const radius = pow(Math.max(0.00001, sin(t * Math.PI)), 0.32) * (1.29 - 0.51 * t);
          const v = center
            .clone()
            .addScaledVector(across, 0.051 * cos(a) * radius)
            .addScaledVector(up, 0.039 * sin(a) * radius * (1 + 0.055 * cos(7 * a)));
          const glint = 0.5 + 0.5 * sin(7 * a + t * 4 + j * 4.9);
          const tone = color("#21171a").lerp(
            color("#5a3023"),
            (0.23 + 0.82 * t) * (0.53 + 0.47 * glint),
          );
          tone.lerp(color("#9f6243"), glint ** 4 * t * 0.49);
          return [...v.toArray(), tone];
        }),
        hairTint,
      );
    }
  }
}

// A tailored jacket, with folded lapels over a white camisole.
function blazer(body, cloth) {
  const lining = material("#f2e6db", "Suit");
  const panel = (mat, pts) => {
    const geo = new T.BufferGeometry();
    geo.setAttribute("position", new T.Float32BufferAttribute(pts.flat(), 3));
    geo.setIndex(
      T.ShapeUtils.triangulateShape(
        pts.map(([x, y]) => new T.Vector2(x, y)),
        [],
      ).flat(),
    );
    geo.computeVertexNormals();
    mat.side = T.DoubleSide;
    mesh(body, geo, mat);
  };
  const lapel = material("#fffffb", "Suit", 0.64);
  loft(body, skin, [
    [0.26, 0.02, 0.017, 0.151],
    [0.328, 0.071, 0.021, 0.15],
    [0.42, 0.096, 0.022, 0.127],
    [0.477, 0.091, 0.029, 0.078],
    [0.509, 0.067, 0.045, 0.041],
  ]);
  panel(lining, [
    [-0.079, 0.35, 0.171],
    [0, 0.291, 0.179],
    [0.078, 0.35, 0.171],
    [0.035, 0.024, 0.168],
    [-0.035, 0.024, 0.168],
  ]);
  for (const s of [-1, 1]) {
    const side = (pts) => pts.map(([x, y, z]) => [x * s, y, z]);
    panel(
      cloth,
      side([
        [0.009, -0.022, 0.161],
        [0.02, 0.14, 0.17],
        [0.077, 0.383, 0.169],
        [0.112, 0.447, 0.136],
        [0.172, 0.411, 0.092],
        [0.162, 0.029, 0.111],
      ]),
    );
    panel(
      lapel,
      side([
        [0.027, 0.124, 0.18],
        [0.151, 0.374, 0.146],
        [0.101, 0.392, 0.163],
        [0.139, 0.418, 0.148],
        [0.099, 0.466, 0.148],
        [0.072, 0.368, 0.178],
      ]),
    );
    line(
      body,
      lining,
      0.002,
      side([
        [0.027, 0.124, 0.18],
        [0.091, 0.26, 0.166],
        [0.151, 0.374, 0.146],
      ]),
    );
  }
  oval(body, gold, 0.044, 0.102, 0.171, 0.012, 0.012, 0.006);
  for (let i = 0; i < 2; i++) {
    const y = 0.401 - i * 0.037;
    line(
      body,
      gold,
      0.0035,
      [
        [-0.075, 0.469, 0.117],
        [-0.066, 0.428, 0.157],
        [-0.041, y + 0.009, 0.174],
        [0, y, 0.177],
        [0.047, y + 0.01, 0.172],
        [0.067, 0.428, 0.157],
        [0.075, 0.469, 0.117],
      ],
      24,
    );
  }
  line(body, gold, 0.0032, [
    [0, 0.368, 0.178],
    [0.003, 0.314, 0.184],
    [0.001, 0.241, 0.185],
  ]);
  oval(body, gold, 0, 0.36, 0.178, 0.008, 0.01, 0.005);
}

function childHead(body) {
  const head = group(body, "Head", 0, 0.361, 0.023);
  const scale = 1;
  const skinPaint = new T.MeshStandardMaterial({
    vertexColors: true,
    name: "BlushedClay",
    roughness: 0.78,
  });
  const rows = [
    [-0.002, 0.005, 0.006, 0.049],
    [0.012, 0.092, 0.114, 0.043],
    [0.054, 0.166, 0.167, 0.03],
    [0.109, 0.21, 0.198, 0.015],
    [0.15, 0.224, 0.211, 0.007],
    [0.202, 0.222, 0.216],
    [0.29, 0.216, 0.206, -0.008],
    [0.366, 0.17, 0.17, -0.013],
    [0.414, 0.096, 0.11, -0.018],
    [0.432, 0.002, 0.003, -0.017],
  ].map(([y, x, z, d]) => [y, x * scale, z, d]);
  const gauss = (x, y, w, h) => exp(-((x / w) ** 2 + (y / h) ** 2));
  loft(head, skinPaint, rows, 80, 60, (x, y, z, a) => {
    const cheek = gauss(abs(x) - 0.135 * scale, y - 0.132, 0.066, 0.047) * Math.max(0, cos(a));
    const eye = gauss(abs(x) - 0.093 * scale, y - 0.194, 0.053, 0.037) * Math.max(0, cos(a));
    const nose = gauss(x, y - 0.148, 0.034, 0.037) * Math.max(0, cos(a));
    const c = color(skin)
      .lerp(color("#d05b47"), cheek * 0.83)
      .multiplyScalar(0.94 + 0.06 * cos(a) - 0.27 * eye - 0.19 * smooth(0.23, 0.36, y));
    return [x, y, z + 0.014 * cheek - 0.012 * eye + 0.033 * nose, c];
  });
  function smooth(a, b, t) {
    return T.MathUtils.smoothstep(t, a, b);
  }
  const iris = material("#26171a", "Iris", 0.2);
  const glint = new T.MeshBasicMaterial({ color: "#fff9dd", name: "Catchlight" });
  for (const s of [-1, 1]) {
    const x = 0.096 * scale * s;
    const eye = group(head, s < 0 ? "BlinkL" : "BlinkR", x, 0.193, 0.19);
    eye.rotation.y = s * 0.38;
    const w = 0.029;
    oval(eye, iris, 0, 0, 0, w, w * 1.29, 0.012, 20);
    oval(eye, glint, -0.007, 0.011, 0.011, 0.006, 0.006, 0.002, 10);
    oval(eye, glint, 0.006, -0.009, 0.011, 0.0028, 0.0028, 0.001, 8);

    const brow = group(head, s < 0 ? "BrowL" : "BrowR", x, 0.251, 0.184);
    brow.rotation.y = s * 0.42;
    line(
      brow,
      hairMat,
      0.007,
      [
        [-s * 0.036, -0.002, 0],
        [0, 0.008, 0.002],
        [s * 0.036, 0, -0.006],
      ],
      10,
    );
    oval(head, skin, s * 0.222 * scale, 0.142, -0.003, 0.048, 0.062, 0.033).rotation.z = -s * 0.18;
    oval(head, ear, s * 0.234 * scale, 0.143, 0.023, 0.023, 0.036, 0.012);

    for (let j = 0; j < 4; j++) {
      const u = 0.11 + j * 0.013,
        h = 0.127 + 0.009 * sin(5 * j + 2);
      const z = 0.016 + 0.207 * sqrt(1 - (u / 0.22) ** 2) + 0.01;
      oval(head, "#b26c51", s * u * scale, h, z, 0.0027, 0.0027, 0.0038, 8);
    }
  }
  oval(head, "#e59a72", 0, 0.147, 0.24, 0.028, 0.021, 0.019, 20);
  const smile = group(head, "Smile", 0, 0.084, 0.211);
  line(
    smile,
    "#79372c",
    0.0048,
    [
      [-0.041, 0.009, -0.005],
      [-0.022, -0.001, -0.004],
      [0, -0.006, -0.004],
      [0.019, -0.001, -0.003],
      [0.041, 0.01, -0.005],
    ],
    18,
  );
  hair(head);
}

function torso(body, mom, knit, rib) {
  const f = mom ? 1 : 0.73,
    width = mom ? 1 : 0.82;
  const rows = [
    [-0.045, 0.04, 0.036],
    [-0.028, 0.201, 0.148],
    [0.028, 0.223, 0.158],
    [0.105, 0.213, 0.162],
    [0.243, 0.181, 0.15],
    [0.364, 0.204, 0.156],
    [0.429, 0.201, 0.13],
    [0.471, 0.145, 0.107],
    [0.487, 0.084, 0.073],
    [0.488, 0.002, 0.002],
  ];
  loft(
    body,
    knit,
    rows.map(([y, x, z]) => [y * f, x * width, z * width]),
    42,
    32,
  );
  oval(body, skin, 0, 0.491 * f, 0, 0.079, 0.111, 0.071);
  if (mom) {
    blazer(body, knit);
  } else {
    hoop(body, rib, 0.045 * f, 0.221 * width, 0.157 * width, 0.016);
    hoop(body, rib, 0.068 * f, 0.22 * width, 0.156 * width, 0.009);
    hoop(body, rib, 0.477 * f, 0.12 * width, 0.106 * width, 0.019);
    for (const s of [-1, 1]) {
      oval(body, cream, s * 0.05, 0.325, 0.091, 0.049, 0.026, 0.045).rotation.z = 0.36 * s;
      for (let j = 0; j < 2; j++) {
        const x = s * (0.048 + j * 0.044);
        for (const a of [-1, 1]) {
          line(
            body,
            rib,
            0.0044,
            Array.from({ length: 31 }, (_, i) => {
              const t = i / 30;
              return [
                x + 0.0074 * a * sin(17 * t),
                0.065 + t * 0.239,
                -0.128 + 0.019 * j + 0.012 * sin(t * 3) - a * 0.003 * cos(17 * t),
              ];
            }),
            36,
            5,
          );
          line(
            body,
            rib,
            0.0043,
            Array.from({ length: 31 }, (_, i) => {
              const h = i / 30;
              return [
                x + 0.008 * a * sin(18 * h),
                0.076 + h * 0.202,
                0.13 - 0.019 * j - 0.01 * sin(h * 3) + a * 0.003 * cos(18 * h),
              ];
            }),
            36,
            5,
          );
        }
      }
    }
  }
}
function shoe(g, mom) {
  const leather = mom ? "#643528" : red;
  const size = mom ? 1.17 : 1;
  const s = group(g, "", 0, 0, 0);
  s.scale.setScalar(size);
  loft(s, mom ? "#321e21" : white, [
    [-0.096, 0.014, 0.044, 0.047],
    [-0.093, 0.078, 0.151, 0.049],
    [-0.068, 0.079, 0.15, 0.049],
    [-0.063, 0.064, 0.12, 0.041],
  ]);
  loft(s, leather, [
    [-0.071, 0.075, 0.147, 0.048],
    [-0.046, 0.078, 0.146, 0.048],
    [-0.008, 0.073, 0.129, 0.033],
    [0.025, 0.066, 0.084, 0.004],
    [0.064, 0.068, 0.076, 0],
  ]);
  hoop(s, leather, 0.056, 0.066, 0.074, 0.008);
  if (!mom) {
    oval(s, white, 0, -0.043, 0.145, 0.072, 0.035, 0.056);
    for (let j = 0; j < 3; j++) {
      line(
        s,
        white,
        0.005,
        [
          [0.046, 0.011 - j * 0.012, 0.075 + j * 0.026],
          [0, 0.025 - j * 0.013, 0.093 + j * 0.023],
          [-0.046, 0.011 - j * 0.012, 0.075 + j * 0.026],
        ],
        8,
      );
    }
  }
}

function limb(part, mat, length, r, mid = 1) {
  loft(
    part,
    mat,
    [
      [-length - r * 0.6, 0.001, 0.001],
      [-length - r * 0.42, r * 0.69, r * 0.68],
      [-length, r * 0.9, r * 0.91],
      [-length * 0.65, r * mid, r * mid],
      [-length * 0.3, r * 1.04, r],
      [-0.01, r, r],
      [r * 0.55, 0.67 * r, 0.71 * r],
      [r * 0.77, 0.001, 0.001],
    ],
    22,
    17,
  );
}
function create(mom) {
  const root = group(null, mom ? "Mom" : "Amir");
  const knit = mom ? ivory : material("#e39925", "Knit");
  const rib = mom ? material("#f3ece5", "Suit") : material("#c4761c", "Rib");
  const body = group(root, "Body", 0, mom ? 0.89 : 0.555);
  torso(body, mom, knit, rib);
  if (mom) motherHead(body);
  else childHead(body);
  for (const s of [-1, 1]) {
    const side = s < 0 ? "L" : "R";
    const arm = group(body, "Arm" + side, s * (mom ? 0.193 : 0.147), mom ? 0.396 : 0.286, 0);
    const a = mom ? 0.255 : 0.176,
      b = mom ? 0.241 : 0.168,
      r = mom ? 0.082 : 0.068;
    limb(arm, knit, a, r);
    const forearm = group(arm, "Elbow" + side, 0, -a);
    limb(forearm, knit, b - 0.037, r * 0.93, 1.06);
    if (mom) {
      hoop(forearm, rib, -b + 0.015, r * 0.8, r * 0.8, 0.014);
      hoop(forearm, gold, -b - 0.004, r * 0.68, r * 0.68, 0.004);
    } else
      for (let j = 0; j < 3; j++) hoop(forearm, rib, -b + 0.012 * j + 0.006, r * 0.79, r * 0.79, 0.0095);
    const palm = group(forearm, "Hand" + side, 0, -b);
    palm.scale.setScalar(mom ? 1 : 0.79);
    oval(palm, skin, 0, -0.05, 0, 0.051, 0.081, 0.05);
    oval(palm, skin, -s * 0.04, -0.041, 0.032, 0.021, 0.044, 0.024).rotation.z = -s * 0.28;
    for (let k = 0; k < 4; k++) {
      const d = (k - 1.5) * 0.019;
      oval(palm, skin, d, -0.091, 0.003, 0.013, 0.032 - 0.004 * abs(k - 1), 0.032, 10);
    }
    const t = mom ? 0.391 : 0.218,
      l = mom ? 0.386 : 0.216;
    const thigh = group(root, "Thigh" + side, s * (mom ? 0.105 : 0.085), body.position.y, 0);
    limb(thigh, denim, t, mom ? 0.104 : 0.089);
    const shin = group(thigh, "Shin" + side, 0, -t);
    limb(shin, denim, l - 0.037, mom ? 0.086 : 0.075);
    const ankle = group(shin, "Foot" + side, 0, -l);
    oval(ankle, cream, 0, 0.034, 0, 0.053, 0.083, 0.052);
    hoop(ankle, denim, 0.059, mom ? 0.08 : 0.068, mom ? 0.08 : 0.068, 0.012);
    shoe(ankle, mom);
  }
  return root;
}

// Merge by material within each joint, keeping every pivot separately poseable.
function batch(parent) {
  const sets = new Map();
  for (const obj of [...parent.children]) {
    if (!obj.isMesh) {
      batch(obj);
      continue;
    }
    obj.updateMatrix();
    const geo = obj.geometry.clone().applyMatrix4(obj.matrix);
    geo.deleteAttribute("uv");
    const mat = obj.material;
    if (!sets.has(mat)) sets.set(mat, []);
    sets.get(mat).push(geo);
    parent.remove(obj);
  }
  for (const [mat, parts] of sets) {
    const geom = mergeGeometries(parts);
    mesh(parent, mergeVertices(geom, 0.000001), mat);
  }
}
for (const mom of [false, true]) {
  const root = create(mom);
  batch(root);
  const data = await new GLTFExporter().parseAsync(root, { binary: true, trs: true });
  await writeFile(
    new URL("../public/" + root.name.toLowerCase() + ".glb", import.meta.url),
    new Uint8Array(data),
  );
  console.log(root.name, data.byteLength);
}
