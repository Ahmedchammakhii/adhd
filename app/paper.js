import * as T from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";
import { smooth } from "./chapters";

const V = T.Vector3;
const { sin, cos, PI } = Math;
const tau = 2 * PI;

// The set is a hanging book. Keep each sheaf on its own hinge, with an
// imperfect edge, copper binding holes and a different centre of gravity.
export function paperTheatre(scene) {
  const moving = [],
    planes = [];
  function mesh(parent, geo, mat) {
    const obj = new T.Mesh(geo, mat);
    obj.receiveShadow = true;
    parent.add(obj);
    return obj;
  }
  const bronze = new T.MeshStandardMaterial({ color: 0xc88a48, metalness: 0.34, roughness: 0.62 });
  const edge = new T.MeshBasicMaterial({ color: 0xd99a62 });
  const shadow = new T.MeshBasicMaterial({ color: 0x081020 });
  const night = new T.ShaderMaterial({
    side: T.BackSide,
    vertexShader: `varying vec3 ray;
    void main(){ray=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec3 ray;
      float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
      void main(){
        vec3 v=normalize(ray);
        vec2 p=vec2(atan(v.x,-v.z),v.y);
        float k=sin(11.*p.x+3.*p.y)*.014;
        float dawn=exp(-length((p-vec2(-.87,.094))*vec2(2.45,4.7)));
        vec3 sky=mix(vec3(.004,.008,.029),vec3(.044,.11,.19),exp(-abs(p.y-.15)*3.));
        sky+=vec3(1.,.34,.1)*.71*dawn;
        for(int i=0;i<4;i++){
          float j=float(i);
          vec2 q=p*vec2(7.,16.)+j*4.;
          float h=.19-.1*j+.052*sin(q.x*1.7)+k;
          if(p.y<h)sky=mix(sky,vec3(.006,.011,.039),.49);
        }
        vec2 cell=floor(p*121.);
        float dotLight=1.-smoothstep(.023,.126,length(fract(p*121.)-.52));
        sky+=step(.936,hash(cell))*dotLight*vec3(1.,.65,.26)*.88;
        gl_FragColor=vec4(sky,1.);
      }`,
  });
  mesh(scene, new T.SphereGeometry(10.4, 48, 28), night);
  function hinge(obj, x, y, z, spin, dx, dy, dz) {
    obj.position.set(x, y, z);
    moving.push({ obj, pos: obj.position.clone(), spin, dx, dy, dz });
  }
  function join(parent, geos, mat) {
    const geo = mergeGeometries(geos);
    geos.forEach((g) => g.dispose());
    return mesh(parent, geo, mat);
  }
  // Off-register graph paper, fibres and pinholes on the inside cover.
  function paper(color, ruled = false) {
    const m = new T.MeshStandardMaterial({ color, roughness: 0.94, side: T.DoubleSide });
    m.onBeforeCompile = (shader) => {
      shader.vertexShader =
        "varying vec3 page;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\npage=position;",
        );
      shader.fragmentShader =
        "varying vec3 page;\n" +
        shader.fragmentShader.replace(
          "#include <color_fragment>",
          `
        #include <color_fragment>
        vec2 pt=page.xy;
        float n=fract(sin(dot(floor(pt*vec2(930.,1360.)),vec2(67.692,73.395)))*417.32);
        vec2 cut=abs(fract((pt+.0017*sin(pt.yx*19.))*9.)-.5);
        float lines=1.-smoothstep(.005,.02+fwidth(cut.y),min(cut.x,cut.y));
        diffuseColor.rgb*=.84+n*.26;
        diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.071,.185,.24),lines*${ruled ? ".49" : ".29"});
        ${ruled ? "diffuseColor.rgb*=1.-.33*(1.-smoothstep(.012,.021,abs(page.x+.32)));" : ""}
      `,
        );
    };
    m.customProgramCacheKey = () => (ruled ? "paper-wing" : "paper-wall");
    return m;
  }
  const colors = [0x163951, 0x224355, 0x243653, 0x163348, 0x19263b];
  const sheets = colors.map((c) => paper(c));
  for (let i = 0; i < 10; i++) {
    const x = -4.78 + i * 0.602;
    if (x > -3.32 && x < -1.9) continue;
    const group = new T.Group();
    scene.add(group);
    const h = 2.62 + 0.49 * cos(5.7 * i) + 0.21 * sin(i * 2.412);
    const width = 0.292;
    const shape = new T.Shape();
    shape.moveTo(-width, -1.4);
    for (let j = 0; j <= 34; j++) {
      const b = j / 34;
      shape.lineTo(
        -width + 0.586 * b,
        h - 1.4 + 0.015 * sin(j * 1.86) + 0.01 * sin(j * 6.4) + 0.035 * b,
      );
    }
    shape.lineTo(width, -1.4);
    shape.closePath();
    const g = new T.ExtrudeGeometry(shape, { bevelEnabled: false, depth: 0.045 });
    mesh(group, g, sheets[i % 5]).castShadow = true;
    const eyelets = [],
      holes = [],
      stitch = [];
    for (let j = 0; j < 12; j++) {
      const y = -1.21 + j * 0.174;
      eyelets.push(new T.TorusGeometry(0.019, 0.004, 5, 12).translate(0.238, y, 0.048));
      holes.push(new T.CircleGeometry(0.016, 12).translate(0.238, y, 0.049));
      if (j % 2 === 0)
        stitch.push(new T.CylinderGeometry(0.006, 0.006, 0.171, 5).translate(0.238, y + 0.087, 0.056));
    }
    join(group, eyelets, bronze);
    join(group, holes, shadow);
    join(group, stitch, edge);
    hinge(
      group,
      x,
      1.4,
      -2.245 - 0.061 * cos(i * 3),
      i * 0.58,
      (i - 5) * 0.46,
      1.44 + 1.32 * cos(i),
      -1.4 + sin(i),
    );
  }
  // A warm opening instead of a black rectangle behind Mom.
  const glow = new T.ShaderMaterial({
    vertexShader: `varying vec2 p;void main(){p=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
    fragmentShader: `varying vec2 p;void main(){
      vec3 c=mix(vec3(1.,.33,.089),vec3(.195,.067,.088),smoothstep(.12,.92,p.y));
      c+=vec3(.52,.39,.16)*(1.-smoothstep(.231,.235,distance((p-.43)*vec2(.64,1.),vec2(-.08,.08))));
      for(int i=0;i<4;i++){
        float j=float(i);float off=.36-j*.069+.055*sin(p.x*5.6+j*2.)+.029*cos(12.*p.x+j);
        c=mix(c,vec3(.024,.022,.062),.48*(1.-smoothstep(off,off+.001,p.y)));
      }
      gl_FragColor=vec4(c,1.);
    }`,
  });
  const opening = mesh(scene, new T.PlaneGeometry(1.48, 2.52), glow);
  hinge(opening, -2.505, 1.22, -2.16, 3, -1.98, 1.04, -2.1);

  // Flying pages are folded from an actual single sheet. Different normals
  // on each pleat catch the light as they bank in front of the lens.
  const wing = paper(0xffe3ad, true);
  wing.emissive.setHex(0x553018);
  const verts = [];
  for (const sign of [-1, 1]) {
    const nose = [0.68, 0, 0],
      bottom = [-0.5, -0.237, 0.022 * sign],
      root = [-0.5, 0.056, 0.087 * sign],
      tip = [-0.54, 0.128, 0.56 * sign];
    verts.push(...nose, ...bottom, ...root, ...nose, ...root, ...tip);
  }
  const planeGeo = new T.Float32BufferAttribute(verts, 3),
    fold = new T.BufferGeometry();
  fold.setAttribute("position", planeGeo);
  fold.computeVertexNormals();
  function aeroplane(x, y, z, size, angle, roll) {
    const group = new T.Group();
    scene.add(group);
    const sheet = mesh(group, fold, wing);
    sheet.castShadow = true;
    group.scale.setScalar(size);
    const folds = [];
    for (const side of [-1, 1]) {
      for (let i = 1; i < 9; i++) {
        const t = i / 10;
        const a = new V(0.68 - 1.18 * t, 0.056 * t, 0.087 * t * side);
        const b = new V(0.68 - 1.22 * t, 0.128 * t, 0.56 * t * side);
        const vector = b.clone().sub(a);
        const stripe = new T.CylinderGeometry(0.004, 0.004, vector.length(), 4);
        stripe.applyQuaternion(
          new T.Quaternion().setFromUnitVectors(new V(0, 1, 0), vector.normalize()),
        );
        stripe.translate((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 + 0.003, (a.z + b.z) * 0.5);
        folds.push(stripe);
      }
    }
    join(group, folds, shadow);
    planes.push({ group, x, y, z, size, angle, roll });
  }
  aeroplane(1.01, 1.484, -0.194, 0.395, 0.32, -0.18);
  aeroplane(-0.835, 1.958, -1.255, 0.588, 2.65, 0.38);
  aeroplane(-1.42, 0.94, -0.02, 0.243, 0.052, 0.32);
  aeroplane(0.506, 2.052, -1.802, 0.254, 0.197, 0.15);
  for (let i = 0; i < 14; i++)
    aeroplane(
      0.3 + 2.74 * cos(i * 2.3),
      0.36 + (i % 6) * 0.423,
      -1.06 + 0.61 * sin(i * 4.9),
      0.18 + 0.18 * (i % 4),
      i,
      0.45,
    );
  // A long wave of ruled floorboards peels out from under the rug.
  const wood = new T.MeshStandardMaterial({ color: 0x885037, roughness: 0.86 });
  const binding = new T.MeshStandardMaterial({ color: 0xa35433 });
  for (let j = 0; j < 18; j++) {
    const x = (j - 8.5) * 0.271;
    const group = new T.Group();
    scene.add(group);
    mesh(
      group,
      new T.BoxGeometry(0.263, 0.064, 4.6 + 0.15 * sin(4.1 * j)),
      j % 3 === 0 ? binding : wood,
    );
    const dashes = [];
    for (let n = 0; n < 31; n++)
      dashes.push(new T.BoxGeometry(0.008, 0.003, 0.079).translate(0.09, 0.033, n * 0.14 - 2.15));
    join(group, dashes, bronze);
    hinge(
      group,
      x,
      -0.035,
      -0.068,
      j * 0.384,
      x * 0.79,
      Math.cos(j * 2.43) * 1.17 - 0.82,
      -0.86 + sin(j),
    );
  }
  function animate(p, time, stress) {
    const opening = 1 - smooth(0.01, 1, p);
    const loosen = Math.max(
      0.28 * opening,
      0.3 * smooth(2.62, 4.7, p) * (1 - smooth(8, 9.1, p)),
      stress,
    );
    const s = stress;
    moving.forEach(({ obj, pos, spin, dx, dy, dz }, i) => {
      const board = i >= 8;
      const f = board ? Math.max(s, 0.26 * opening) : loosen;
      obj.position.copy(pos);
      obj.position.x += dx * f;
      obj.position.y += dy * f;
      obj.position.z += dz * f;
      obj.rotation.set(
        f * (board ? sin(spin * 6) * 1.2 : sin(spin + 0.37 * time) * 0.52),
        f * 0.58 * cos(spin),
        f * (board ? 0.57 : 0.95) * sin(spin * 2.5 + 0.5 * time),
      );
    });
    planes.forEach(({ group, x, y, z, angle, roll }, i) => {
      const cloud = i > 3;
      const f = (cloud ? s : 1) * (1 - smooth(5.2, 5.67, p) * (1 - smooth(6.22, 6.8, p)));
      const phase = time * (0.28 + 0.11 * (i % 3)) + i * 2.5;
      const a = i * 2.19 + time * 0.18;
      group.visible = f > 0.001;
      const size = planes[i].size * f;
      group.scale.setScalar(size);
      group.position.set(
        x + 0.082 * sin(phase) + s * (2.27 * cos(a) - x),
        y + 0.044 * cos(phase * 1.28) + s * (1.18 + 1.18 * sin(3.4 * i + 0.46 * time) - y),
        z + 0.04 * cos(phase) + s * (1.24 * sin(a) - z),
      );
      group.rotation.set(
        -0.38 + 0.27 * sin(phase) + 0.84 * s * cos(a),
        angle + 0.16 * cos(phase) + s * (1.67 - a - angle),
        roll + 0.14 * sin(phase * 1.24) + 0.23 * s * sin(i),
      );
      if (!cloud)
        group.visible =
          f > 0.01 && !(i === 2 && p > 1.65 && (p < 6.76 || p > 8.99)) && !(p > 10.45 && p < 16.61);
      if (i === 2) {
        group.position.lerp(new V(0.755, 0.746, -0.138), opening);
        group.rotation.y += opening * 0.41;
        group.rotation.x += 1.25 * opening;
        group.rotation.z += 0.19 * opening;
        group.scale.multiplyScalar(1 + 0.24 * opening);
      }
    });
  }
  return { animate, jet: planes[2].group };
}
