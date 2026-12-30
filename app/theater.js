import * as T from "three";
import { overload } from "./chapters";
import { direct } from "./director";

// One lens for the entire sequence. Depth controls focus, while the same
// envelope as the sound mix controls lens separation and light falloff.
const vertexShader = `
 varying vec2 vUv;
 void main(){vUv=uv;gl_Position=vec4(position.xy,1.,1.);}
`;
const fragmentShader = `
  uniform sampler2D room,depthMap;
  uniform vec2 resolution;
  uniform float focus,stress,portrait,progress,time;
  varying vec2 vUv;
  float hash(vec2 p){return fract(52.982*fract(dot(p,vec2(.06711056,.00583715))));}
  void main(){
    vec2 v=vUv-.5;
    float edge=dot(v,v);
    vec2 uv=vUv+v*edge*stress*.094;
    vec3 col=texture2D(room,uv).rgb;
    float d=texture2D(depthMap,uv).r;
    float depth=1.08/(18.-d*17.94);
    float defocus=abs(depth-focus)/min(1.,focus*.66);
    float wide=smoothstep(3.7,5.2,focus);
    float blur=smoothstep(.18+.44*wide,1.57,defocus)*(7.4-5.1*wide)+stress*edge*12.;
    float grain=hash(gl_FragCoord.xy);
    if(blur>.04){
      vec2 size=vec2(blur)/resolution;
      float start=grain*6.283;
      for(int i=0;i<12;i++){
        float angle=start+float(i)*2.4;
        vec2 offset=vec2(cos(angle),sin(angle))*sqrt(float(i+1)*.083);
        col+=texture2D(room,uv+offset*size).rgb;
      }
      col/=13.;
    }
    col=pow(col,vec3(.4545));
    float light=dot(col,vec3(.287,.601,.112));
    col=mix(vec3(light),col,.76+.24*stress);
    col=mix(vec3(.006,.016,.043),col,.48+.52*smoothstep(.028,.58,light));
    col*=vec3(.99,.963,.92);
    if(stress>.001) {
      vec2 off=v*(.027+.013*sin(time*.87))*stress;
      vec3 echo=vec3(texture2D(room,uv-off).r,texture2D(room,uv).g,texture2D(room,uv+off).b);
      col=mix(col,pow(echo,vec3(.5)),.28*stress);
      col=mix(col,col*vec3(1.06,.72,.76)+vec3(.012,.002,.004),stress);
    }
    float dark=smoothstep(7.25,8.,progress)*(1.-smoothstep(8.,8.93,progress));
    col*=1.-dark*.32;
    col*=1.-.63*smoothstep(.054,.51,edge);
    col+=vec3(.008,.012,.022);
    col+=(grain-.5)*.038;
    float cut=min(abs(progress-1.5),abs(progress-6.5));
    float blink=smoothstep(.015,.191,cut);
    col*=.04+.96*(1.-smoothstep(-.052,.066,abs(v.y)+.17*v.x*v.x-.7*blink+.056));
    gl_FragColor=vec4(col,1.);
  }
`;
function particles(scene, uniforms) {
  const geo = new T.BufferGeometry();
  let seed = 7919;
  const values = Float32Array.from(
    { length: 3200 * 3 },
    () => (seed = Math.imul(16807, seed) >>> 0) / 4294967296,
  );
  geo.setAttribute("position", new T.BufferAttribute(values, 3));
  const shader = new T.ShaderMaterial({
    uniforms,
    transparent: true,
    depthTest: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
    vertexShader: `
      uniform float progress,time,portrait,stress,scale;
      uniform vec2 cursor;
      varying float amount,star;
      void main(){
        float fly=stress;
        float z=fract(position.z-.07*progress-fly*(progress-3.7)*.36-time*(.011+.048*fly));
        vec2 xy=position.xy-.5;
        xy+=.035*vec2(sin(8.*position.y+.45*time),cos(12.*position.x+.21*time));
        xy+=cursor*.018;
        vec4 pt=vec4(xy*2.,z*.6-.5,z+.29);
        pt.y+=portrait*.21*pt.w;
        gl_Position=pt;
        float lum=pow(.5+.5*sin(42.*position.x+time*(1.+position.z)),2.);
        amount=(.26+.74*lum)*smoothstep(.0,.18,z)*(1.-smoothstep(.86,1.,z));
        amount*=.45+.18*fly;
        amount*=smoothstep(.05,.45,pt.x/pt.w+.63)+fly*.36;
        if(position.x<.8 && position.z>.27+fly) amount=0.;
        if(portrait>.5) amount*=smoothstep(-.2,.23,pt.y/pt.w);
        star=0.;
        gl_PointSize=scale*((.89+position.x*2.9+star*7.)/(z+.32));
      }`,
    fragmentShader: `
      varying float amount,star;
      void main(){
        vec2 q=abs(gl_PointCoord-.5);
        float shape=1.-smoothstep(.01,.5,length(q));
        float rays=1.-smoothstep(.02,.07,q.x*q.y*4.+.09*length(q));
        gl_FragColor=vec4(1.,.808,.49,amount*(shape+star*rays));
      }`,
  });
  const dust = new T.Points(geo, shader);
  dust.frustumCulled = false;
  scene.add(dust);
}

export async function mount(element, signal, notify) {
  const canvas = element.querySelector("canvas");
  const gl = canvas.getContext("webgl2", { antialias: true, alpha: false });
  if (!gl) return;
  const director = await direct(canvas, signal, notify);
  if (signal.aborted) {
    director.dispose();

    return;
  }
  const renderer = new T.WebGLRenderer({ canvas, context: gl, antialias: true, alpha: false });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(53.13, 1, 0.05, 100);
  const cursor = new T.Vector2(),
    target = new T.Vector2();
  const texture = new T.WebGLRenderTarget(1, 1, { depthTexture: new T.DepthTexture(1, 1) });
  const uniforms = {
    room: { value: texture.texture },

    depthMap: { value: texture.depthTexture },
    focus: { value: 3 },
    resolution: { value: new T.Vector2() },
    stress: { value: 0 },
    progress: { value: 0 },
    time: { value: 0 },
    portrait: { value: 0 },

    scale: { value: 1 },
    cursor: { value: cursor },
  };
  const film = new T.Mesh(
    new T.PlaneGeometry(2, 2),
    new T.ShaderMaterial({
      uniforms,
      vertexShader,
      fragmentShader,
      depthTest: false,
      depthWrite: false,
    }),
  );
  film.frustumCulled = false;
  film.renderOrder = -10;
  scene.add(film);
  particles(scene, uniforms);

  let dirty = true,
    quality = 1,
    slow = 0;
  function resize() {
    const { clientWidth: w, clientHeight: h } = element;
    if (!w || !h) return;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    uniforms.portrait.value = Number(w <= h);
    const ratio = Math.min(2, window.devicePixelRatio, Math.sqrt(2400000 / (w * h))) * quality;
    uniforms.scale.value = ratio;
    renderer.setPixelRatio(ratio);
    renderer.setSize(w, h, false);
    renderer.getDrawingBufferSize(uniforms.resolution.value);
    texture.setSize(uniforms.resolution.value.x, uniforms.resolution.value.y);
    dirty = true;
  }
  const observer = new ResizeObserver(resize);
  observer.observe(element);
  resize();
  window.addEventListener(
    "pointermove",
    (event) => {
      dirty = true;
      if (event.pointerType === "touch") return;
      target.set((event.clientX / innerWidth) * 2 - 1, (event.clientY / innerHeight) * 2 - 1);
    },
    { signal },
  );
  window.addEventListener("pointerup", () => (dirty = true), { signal });
  canvas.addEventListener(
    "webglcontextlost",
    () => {
      delete element.dataset.ready;
    },
    { signal },
  );
  canvas.addEventListener(
    "webglcontextrestored",
    () => {
      dirty = true;
    },
    { signal },
  );

  let lastP = -1,
    lastTime = -1,
    lastReduced = false,
    previousQuiet;
  function render(progress, near, reduced, dt, time, clockQuiet) {
    const p = reduced ? Math.round(progress) : progress;
    if (gl.isContextLost()) return;
    if (
      !dirty &&
      previousQuiet === clockQuiet &&
      lastReduced === reduced &&
      lastP === p &&
      (reduced || time - lastTime < 0.016)
    )
      return;
    lastP = p;
    lastTime = time;
    lastReduced = reduced;
    dirty = false;
    previousQuiet = clockQuiet;
    // Preserve text and UI resolution when a slower GPU needs a smaller render buffer.
    if (!reduced && quality > 0.65) {
      slow = dt > 0.044 ? slow + 1 : Math.max(0, slow - 1);
      if (slow >= 15) {
        quality *= 0.8;
        slow = 0;
        resize();
      }
    }
    if (reduced) cursor.set(0, 0);
    else cursor.lerp(target, 1 - Math.exp(-dt * 3.1));

    const { x: w, y: h } = uniforms.resolution.value;
    uniforms.stress.value = overload(p) * (1 - near);
    uniforms.time.value = time;
    uniforms.progress.value = p;
    uniforms.focus.value = director.pose(p, time, dt, reduced, cursor, w, h, near, clockQuiet);
    renderer.setRenderTarget(texture);
    renderer.render(director.room, director.camera);
    renderer.setRenderTarget(null);
    renderer.render(scene, camera);
    if (!element.dataset.ready) element.dataset.ready = "yes";
  }
  function dispose() {
    observer.disconnect();
    scene.traverse((mesh) => {
      mesh.geometry?.dispose();
      mesh.material?.dispose();
    });
    director.dispose();
    texture.dispose();

    renderer.dispose();
  }
  return {
    render,
    dispose,
    reset: () => {
      director.reset();
      dirty = true;
    },
  };
}
