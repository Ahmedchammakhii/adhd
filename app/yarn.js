import * as T from "three";
import { smooth } from "./chapters";

const V = T.Vector3;
const TAU = Math.PI * 2;

// One length of red wool. Its points are in the same space as the clock,
// bus, cuff and handle. The yarn tightens back to one arc as the knot opens.
export function yarn(scene) {
  const count = 376,
    sides = 8;
  const g = new T.PlaneGeometry(1, 1, count, sides);
  const pos = g.attributes.position;
  const uniforms = { time: { value: 0 }, tension: { value: 0 } };
  const m = new T.ShaderMaterial({
    uniforms,
    side: T.DoubleSide,
    vertexShader: `
    varying vec2 p;
    void main(){ p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }`,
    fragmentShader: `
    uniform float time,tension;
    varying vec2 p;
    void main(){
      float a=p.y*6.283185;
      float fibres=cos(3.*a+482.*p.x);
      float pulse=exp(-pow(11.*abs(fract(p.x-time*.19)-.5),2.));
      float light=.55+.45*cos(a-1.);
      float seam=.5+.5*fibres;
      float grain=fract(sin(dot(gl_FragCoord.xy, vec2(47.319,17.77)))*4375.);
      vec3 colour=mix(vec3(.42,.009,.006),vec3(1.51,.125,.026),light);
      colour+=vec3(.68,.15,.057)*(seam*.51+grain*.25+light*pulse);
      colour.g+=.36*tension*light;
      gl_FragColor=vec4(colour,1.);
    }`,
  });
  const strand = new T.Mesh(g, m);
  strand.frustumCulled = false;
  scene.add(strand);
  const centre = new V(),
    n = new V(),
    side = new V(),
    v = new V(),
    dir = new V();
  const path = new T.CatmullRomCurve3([]);
  // Parallel transport avoids a twist when the loop passes over the top.
  function lay(points, radius) {
    path.points = points;
    n.set(0.11, 0.98, 0.05);
    const step = 1 / count;
    for (let i = 0; i <= count; i++) {
      const u = i * step;
      path.getPoint(u, centre);
      path
        .getPoint(i === count ? 1 - step : u + step, dir)
        .sub(centre)
        .normalize();
      if (i === count) dir.negate();
      side.crossVectors(dir, n).normalize();
      n.crossVectors(side, dir).normalize();
      const r =
        radius * (0.84 + 0.16 * Math.sin(i * 1.23)) * (0.51 + 0.49 * Math.min(1, u * 24, (1 - u) * 24));
      for (let j = 0; j <= sides; j++) {
        const angle = (j * TAU) / sides;
        v.copy(centre)
          .addScaledVector(side, r * Math.cos(angle))
          .addScaledVector(n, r * Math.sin(angle));
        pos.setXYZ(j * (count + 1) + i, v.x, v.y, v.z);
      }
    }
    pos.needsUpdate = true;
  }
  return function weave(p, time, stress, near, quiet, camera, players, set) {
    uniforms.time.value = time;
    const intro = 1 - smooth(0.12, 1, p);
    const snag = smooth(0.98, 2.96, p) * (1 - smooth(8, 8.95, p));
    const bus = smooth(4.12, 5, p) * (1 - smooth(8, 8.96, p));
    const cuff = smooth(3.04, 4, p) * (1 - smooth(4, 4.71, p));
    const tide = stress * 0.12;
    const hand = players.cuff.clone();
    const loop = set.bag.localToWorld(new V(0, 0.56, 0));
    const points = [hand];
    const practice = p > 8;
    const help = smooth(9, 10, p);
    const lift = smooth(17.38, 18, p);
    uniforms.tension.value = help;
    const wave = 0.036 * Math.sin(2.8 * time);
    if (p > 10.56 && p < 16.63) {
      const quieting = smooth(11, 11.95, p);
      const closed = smooth(15, 15.95, p);
      const bus = p > 14.48;
      const fold = p > 12.4 && !bus;
      const pin = bus ? set.busModel : set.clock;
      const centre = pin.position;
      const shrink = 1 - (bus ? closed : quieting);
      strand.visible = !fold && shrink > 0.01;
      if (strand.visible) {
        points[0] = centre.clone().add(new V(-0.54, -0.8, 0.1));
        for (let i = 0; i <= 18; i++) {
          const a = (i * TAU) / 18;
          points.push(
            pin.localToWorld(
              new V(
                Math.cos(a) * (bus ? 0.69 : 0.219),
                Math.sin(a) * (bus ? 0.33 : 0.2) + (bus ? 0.24 : 0),
                bus ? 0.26 : 0.079,
              ),
            ),
          );
        }
        points.push(centre.clone().add(new V(1.4, 0.487, 0.2)));
        lay(points, 0.005 * shrink);
      }
      return;
    }
    if (practice) {
      const fingertip = players.hand.localToWorld(new V(0, -0.074, 0));
      const guide = help * (1 - lift);
      points.push(
        hand
          .clone()
          .lerp(loop, 0.23)
          .add(new V(0.015, -0.077 - wave, 0.094).multiplyScalar(1 - lift)),
        hand
          .clone()
          .lerp(loop, 0.56)
          .add(new V(-0.05, 0.12 + wave, 0.14))
          .lerp(fingertip, guide),
        loop
          .clone()
          .add(new V(0.092, 0.06, 0.09))
          .lerp(loop, 0.74 * lift),
        loop,
      );
      strand.visible = lift < 0.995;
      if (strand.visible) lay(points, 0.0085 * (1 - lift));
      return;
    }
    strand.visible = true;
    const spring = (1 - 0.94 * near) * snag;
    const at = (t, x, y, z, weight) =>
      hand
        .clone()
        .lerp(loop, t)
        .lerp(new V(x, y, z), weight);
    if (p < 1.65) {
      const a = hand.clone().add(new V(-0.147, 0.231, 0.193));
      const b = new V(0.14, 1.395, 0.111);
      const c = new V(0.618, 1.441, -0.223);
      const tail = set.jet.localToWorld(new V(-0.36, 0.042, 0.068));
      const knots = [
        a,
        b,
        c,
        tail,
        new V(0.702, 0.569, -0.136),
        new V(0.582, 0.551, -0.387),
        new V(0.053, 0.61, -0.625),
        new V(-0.362, 0.858, -0.216),
      ];
      for (let i = 0; i < knots.length; i++) {
        const u = (i + 1) / (knots.length + 1);
        const base = hand.clone().lerp(loop, u);
        base.y += 0.09 * Math.sin(TAU * u);
        base.z += 0.122 * Math.sin(TAU * u);
        points.push(base.lerp(knots[i], intro));
      }
      points.push(loop);
      lay(points, 0.006 + 0.002 * intro);
      return;
    }
    if (p < 2.28 || p > 8.83) {
      points.push(
        hand
          .clone()
          .lerp(loop, 0.29)
          .add(new V(0.022, -0.018, -0.143)),
        loop.clone().add(new V(0.321, 0.108, -0.19)),
        loop.clone().add(new V(0.085, 0.044, -0.048)),
        loop,
      );
      lay(points, 0.004);
      return;
    }
    const fromSleeve = hand.clone().add(new V(-0.102, 0.071 + wave, 0.019));
    points.push(fromSleeve);
    const bend = at(0.14, 0.771, 1.515, 0.478, intro);
    bend.lerp(new V(0.76, 0.675, -0.19), spring);
    points.push(bend);
    const twist = quiet ? 0.1 : 1;
    const wind = at(0.44, 0.9, 0.78, 0.302, spring);
    points.push(wind);
    for (let i = 0; i <= 16; i++) {
      const a = -2.88 + i * ((TAU * 1.23) / 16) + twist * 0.044 * Math.sin(time * 6);
      const r = 0.202 + 0.011 * Math.cos(a * 3 + time);
      const target = set.clock.localToWorld(new V(Math.cos(a) * r, Math.sin(a) * r, 0.052 + i * 0.003));
      points.push(
        wind
          .clone()
          .lerp(loop, i * 0.013)
          .lerp(target, spring * twist),
      );
    }
    const stretch = bus * (1 - 0.95 * near);
    points.push(at(0.57, 1.84, 1.1 + tide + wave, -1.43, stretch));
    const rim = set.busModel.localToWorld(new V(-0.43, 0.182, 0.276));
    for (let i = 0; i <= 12; i++) {
      const a = (i * TAU) / 12;
      const target = rim
        .clone()
        .add(new V(0.52 * Math.cos(a), 0.36 * Math.sin(a), 0.154 * Math.cos(a * 2)));
      points.push(at(0.59 + 0.012 * i, target.x, target.y, target.z, stretch));
    }
    points.push(
      at(0.76, 0.03, 1.623 + 0.25 * stress, -1.34, stretch),
      at(0.82, -0.583, 0.938 + tide + 0.04 * Math.sin(time), -0.642, stretch),
      at(0.88, -0.88, 0.39, 0.17, Math.max(stretch, intro)),
      loop.clone().add(new V(0.026, 0.104 + wave, 0.091)),
      loop,
    );
    lay(points, T.MathUtils.lerp(0.0052 + 0.005 * stress + 0.0025 * intro, 0.0015, cuff));
  };
}
