import { yarn } from "./yarn";
import * as T from "three";
import { smooth } from "./chapters";

// Each strand is a ribbon with a luminous center. Project both edges of a
// moving spline in the vertex shader so even fine lines have soft edges.
export function threads(scene) {
  const uniforms = {
    time: { value: 0 },
    stress: { value: 0 },
    volume: { value: 0 },
    clock: { value: 0 },
    recall: { value: 0 },
    pointer: { value: new T.Vector2() },
  };
  const lines = [];
  function make(kind, count) {
    const material = new T.ShaderMaterial({
      uniforms,
      transparent: true,
      side: T.DoubleSide,
      depthWrite: false,
      blending: T.AdditiveBlending,
      forceSinglePass: true,
      defines: { KIND: kind },
      vertexShader: `
      uniform float time,stress,volume,clock,recall;
      uniform vec2 pointer;
      varying float side,glow,phase;
      vec3 path(float u,float k) {
        float a=u*6.283185;
        float t=time*(.38+stress*.68)+k*1.76;
        #if KIND == 0
          float r=.39+.07*sin(k*3.4)+stress*(.24+.22*cos(k*2.));
          float wave=.049*sin(5.*a+t)+.021*cos(9.*a-2.*t);
          float x=cos(a+.19*sin(a*3.+t))*(r*1.55+wave);
          float y=sin(a)*(r*.78+.06*sin(3.*a+t))+cos(t*.74)*x*.63;
          float z=-.22+.23*cos(2.*a+t*.75)+sin(a*3.+t)*.09;
          vec2 delta=pointer*.1;
          return vec3(x,y,z)+vec3(delta,0.);
        #elif KIND == 1
          float radius=.17+.56*fract((floor(k)+time)*.25);
          return vec3(cos(a)*radius,sin(a)*radius,.079);
        #else
          float len=u*4.;
          a=a*4.+k*2.857+time*.28;
          float radius=.15+(.31+.12*cos(k*4.3)+.12*cos(a*3.+t))*(1.-recall)+u*.93;
          return vec3(cos(a)*radius,sin(a)*radius,len-1.24);
        #endif
      }
      void main(){
        float u=position.x;
        float k=position.z;
        vec3 v=path(u,k),tangent=normalize(path(u+.00018,k)-v);
        vec3 normal=normalize(cross(tangent,vec3(0.,0.,1.)));
        side=position.y;
        phase=6.283185*u+k;
        float width=.0016+.0014*sin(k*2.3)*sin(k*2.3);
        #if KIND == 0
          glow=volume*(.37+.59*pow(abs(sin(phase*2.+time*.82)),5.));
        #elif KIND == 1
          float d=fract((floor(k)+time)*.25);
          glow=clock*pow(1.-d,2.)*.71;
          width=.0017;
        #else
          glow=stress*(.31+.57*pow(cos(phase*3.-time),4.))*(1.-smoothstep(.72,1.,u));
          width=.005;
        #endif
        gl_Position=projectionMatrix*modelViewMatrix*vec4(v+normal*side*width,1.);
      }`,
      fragmentShader: `
        varying float side,glow,phase;
        void main() {
          float l=1.-smoothstep(.04,1.,abs(side));
          vec3 ember=mix(vec3(.95,.063,.016),vec3(1.,.47,.19),.5+.5*sin(phase*4.));
          gl_FragColor=vec4(ember,glow*l);
        }
      `,
    });
    const steps = kind === 2 ? 540 : 304;
    const geom = new T.PlaneGeometry(1, 2, steps, 1);
    geom.translate(0.5, 0, 0);
    const g = new T.BufferGeometry();
    // One indexed draw per family of lines.
    const pos = [],
      idx = [];
    for (let i = 0; i < count; i++) {
      const offset = pos.length / 3;
      for (let j = 0; j < geom.attributes.position.count; j++)
        pos.push(geom.attributes.position.getX(j), geom.attributes.position.getY(j), i);
      for (const j of geom.index.array) idx.push(offset + j);
    }
    geom.dispose();

    g.setAttribute("position", new T.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    const mesh = new T.Mesh(g, material);
    mesh.frustumCulled = false;
    scene.add(mesh);
    lines.push(mesh);
    return mesh;
  }
  const weave = yarn(scene);
  const knot = make(0, 6),
    ripple = make(1, 4),
    tunnel = make(2, 6);
  knot.position.set(0.368, 1.137, 0.004);
  ripple.position.set(1.118, 0.805, -0.315);
  ripple.rotation.y = -1.08;
  return function update(p, time, stress, near, quiet, mouse, camera, players, set) {
    weave(p, time, stress, near, quiet, camera, players, set);
    const intro = 1 - smooth(0.12, 0.81, p);
    uniforms.time.value = time;
    uniforms.volume.value = Math.max(
      intro * 0.13,
      stress,
      0.21 * smooth(1.5, 3, p) * (1 - smooth(3, 3.86, p)),
    );
    uniforms.stress.value = stress * smooth(6.95, 7.92, p);
    uniforms.clock.value = quiet ? 0 : smooth(2.3, 2.96, p) * (1 - smooth(3, 3.89, p));
    uniforms.pointer.value.copy(mouse);
    uniforms.recall.value = near;
    knot.visible = uniforms.volume.value > 0.001;
    ripple.visible = uniforms.clock.value > 0.001;
    tunnel.visible = uniforms.stress.value > 0.001;
    tunnel.position
      .copy(camera.position)
      .addScaledVector(camera.getWorldDirection(new T.Vector3()), 2.65);
    tunnel.quaternion.copy(camera.quaternion);
  };
}
