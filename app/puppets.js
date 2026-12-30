import * as T from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { smooth } from "./chapters";

const V = T.Vector3;
const down = new V(0, -1, 0);
const { sin, cos, sqrt, max } = Math;
const mix = T.MathUtils.lerp;
const loader = new GLTFLoader();

// Solve in the parent's local space. The pole keeps the knees forward
// and the elbows down, even as the toy changes hands.
function bend(upper, lower, end, goal, pole) {
  const a = -lower.position.y;
  const b = -end.position.y;
  const direction = goal.clone().sub(upper.position);
  const length = T.MathUtils.clamp(direction.length(), Math.abs(a - b) + 0.0001, a + b - 0.0001);
  direction.normalize();
  const along = (a * a - b * b + length * length) / (2 * length);
  pole.addScaledVector(direction, -pole.dot(direction)).normalize();
  const joint = direction
    .clone()
    .multiplyScalar(along)
    .addScaledVector(pole, sqrt(max(0, a * a - along * along)));
  const fore = direction.multiplyScalar(length).sub(joint).normalize();
  upper.quaternion.setFromUnitVectors(down, joint.normalize());
  lower.quaternion.setFromUnitVectors(down, fore).premultiply(upper.quaternion.clone().invert());
  end.quaternion.copy(lower.quaternion).invert().multiply(upper.quaternion.clone().invert());
}

async function puppet(name) {
  const { scene } = await loader.loadAsync("/" + name + ".glb");
  const bones = {};
  const mom = name === "mom";
  scene.traverse((obj) => {
    if (obj.name) bones[obj.name] = obj;
    if (obj.isMesh) {
      obj.castShadow = true;
      obj.receiveShadow = true;
      obj.userData.character = name;
      const material = obj.material;
      if (/Knit|Denim|Rib/.test(material.name)) {
        // Tiny interlocking stitches follow the local coordinates of each joint.
        material.onBeforeCompile = (shader) => {
          shader.vertexShader =
            "varying vec3 localPoint;\n" +
            shader.vertexShader.replace(
              "#include <begin_vertex>",
              "#include <begin_vertex>\nlocalPoint=position;",
            );
          shader.fragmentShader =
            "varying vec3 localPoint;\n" +
            shader.fragmentShader.replace(
              "#include <color_fragment>",
              `
            #include <color_fragment>
            vec2 tile=vec2(localPoint.x+localPoint.z*.73,localPoint.y)*vec2(545.,722.);
            float fiber=cos(tile.x+.83*sin(tile.y))*cos(tile.y*.5+sin(tile.x));
            float fuzz=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711056,.00583715))));
            diffuseColor.rgb *= .97 + .20*fiber*(1.-smoothstep(.9,3.6,fwidth(tile.y))) + .095*fuzz;
          `,
            );
        };
      }
    }
  });
  const body = bones.Body,
    head = bones.Head;
  const height = body.position.y;
  const side = mom ? 1 : -1;
  function place(x, z, angle, kneel, travel, time) {
    // Footfalls follow distance travelled. Idle breathing can continue mid-step.
    const walk = sin(Math.PI * travel);
    const phase = travel * Math.PI * (mom ? 3 : 2);
    scene.position.set(x, 0, z);
    scene.rotation.y = angle;
    body.position.y =
      height - (mom ? 0.384 : 0) * kneel + 0.004 * sin(time * 2.04 + side) - 0.024 * walk;
    body.rotation.set(
      (mom ? 0.115 : 0.022) * kneel + 0.023 * walk + 0.014 * sin(time * 1.88 + side),
      0,
      -side * 0.041 * kneel,
    );
    for (const s of [-1, 1]) {
      const k = s < 0 ? "L" : "R";
      const hip = bones["Thigh" + k],
        shin = bones["Shin" + k],
        foot = bones["Foot" + k];
      hip.position.y = body.position.y;
      const stride = sin(phase) * walk * s;
      const target = new V(
        hip.position.x + s * 0.029,
        (mom ? 0.113 : 0.096) + max(0, cos(phase) * s) * walk * 0.07,
        s * 0.031 + stride * 0.193 + (mom ? kneel * (s < 0 ? 0.23 : -0.327) : 0),
      );
      bend(hip, shin, foot, target, new V(0.18 * s, 0, 1));
      foot.rotation.y = 0.14 * s;
      if (mom && s === 1) foot.rotation.x = kneel * 1.08;
    }
    scene.updateMatrixWorld();
  }
  function poseArm(s, goal, cover = 0) {
    const k = s < 0 ? "L" : "R";
    const arm = bones["Arm" + k],
      elbow = bones["Elbow" + k],
      hand = bones["Hand" + k];
    if (cover) {
      const ear = new V(s * 0.255, 0.115, 0.047);
      ear.applyQuaternion(head.quaternion).add(head.position);
      ear.y -= 0.053;
      goal.lerp(ear, cover);
    }
    bend(arm, elbow, hand, goal, new V(s * 0.79, -1, 0.2));
    // The hands follow the forearms as the elbows bend.
    hand.quaternion.identity();
    if (cover) hand.rotation.x = cover * 0.2;
  }
  function look(at, time, anxiety, blink, still) {
    const origin = body.localToWorld(head.position.clone().add(new V(0, 0.164, 0)));
    const d = at.clone().sub(origin);
    const yaw = T.MathUtils.clamp(Math.atan2(d.x, d.z) - scene.rotation.y, -0.94, 0.94);
    const pitch = T.MathUtils.clamp(-Math.atan2(d.y, Math.hypot(d.x, d.z)) * 0.65, -0.36, 0.53);
    head.rotation.set(
      pitch - body.rotation.x + 0.014 * sin(time * 1.6),
      yaw * (mom ? 0.72 : 0.86),
      (mom ? -0.104 : side * 0.045) + 0.02 * sin(time * 1.36 + side),
      "YXZ",
    );
    const phase = (time + (mom ? 1.4 : 0.34)) % 4.1;
    const open = still ? 1 : 1 - 0.98 * Math.exp(-((phase - 1.2) ** 2) / 0.004);
    for (const k of ["L", "R"]) {
      bones["Blink" + k].scale.y = open * (1 - 0.96 * blink);
      bones["Brow" + k].position.y = 0.244 + 0.003 * anxiety;
      bones["Brow" + k].rotation.z =
        (k === "L" ? 1 : -1) * (mom ? 0.017 + 0.221 * anxiety : 0.12 + 0.43 * anxiety);
    }
    if (mom) {
      bones.Smile.scale.set(0.96, 0.93 - 0.26 * anxiety, 1);
      for (const k of ["L", "R"]) {
        bones["Drop" + k].rotation.z =
          (k === "L" ? -1 : 1) * 0.079 - head.rotation.z + 0.046 * sin(time * 3.1);
        bones["Drop" + k].rotation.x = -0.77 * head.rotation.x;
      }
    } else bones.Smile.scale.set(0.61 + 0.19 * anxiety, -0.16 - 0.87 * anxiety, 1);
    bones.Smile.rotation.z = anxiety * 0.08;
  }
  return { scene, place, look, poseArm, body, head, bones };
}

export async function cast(room) {
  const [mom, amir] = await Promise.all([puppet("mom"), puppet("amir")]);
  const actors = [mom.scene, amir.scene];
  room.add(...actors);
  // A real strand of yarn leaves the ribbed cuff, visible in the macro shot.
  const thread = new T.Mesh(
    new T.TubeGeometry(
      new T.CatmullRomCurve3(
        [
          [0, 0, 0],
          [-0.014, 0.02, 0.01],
          [-0.031, 0.045, 0.019],
          [-0.068, 0.053, 0.023],
          [-0.083, 0.022, 0.015],
          [-0.061, 0.016, 0.007],
          [-0.06, 0.048, 0.003],
          [-0.111, 0.077, 0.008],
          [-0.129, 0.061, 0.004],
        ].map((p) => new V(...p)),
      ),
      76,
      0.0023,
      8,
    ),
    new T.MeshStandardMaterial({ color: 0xf98a47, emissive: 0x641909 }),
  );
  room.add(thread);
  const focus = new V();
  function pose(p, time, dt, still, interaction, camera, bag) {
    const intro = 1 - smooth(0.05, 0.83, p);
    const practice = p > 8;
    const close = smooth(9, 10, p);
    const atClock = smooth(10, 11, p) * (1 - smooth(12, 13, p));
    const putAway = smooth(11.16, 11.96, p);
    const sleeve = smooth(12, 13, p) * (1 - smooth(14, 15, p));
    const roll = smooth(13.24, 13.87, p);
    const window = smooth(14, 15, p) * (1 - smooth(16, 17, p));
    const shut = smooth(15.41, 15.96, p);
    const cue = smooth(17, 17.32, p);
    const step = smooth(17.24, 17.89, p);
    const grasp = smooth(17.63, 18, p);
    const lift = smooth(18.18, 18.93, p);
    const guide = cue * (1 - smooth(17.68, 18.12, p));
    const tense = smooth(5.95, 6.96, p) * (1 - smooth(8, 9, p));
    const cuff = sleeve + smooth(3.24, 3.94, p) * (1 - smooth(4.33, 4.96, p));
    const listening =
      smooth(0.7, 1, p) * (1 - smooth(1, 1.96, p)) + smooth(5.25, 6, p) * (1 - smooth(6, 6.78, p));

    const effort = tense * 0.93 + 0.69 * intro + 0.33 * (1 - intro) * (1 - tense);
    const tapped =
      interaction.focus && interaction.elapsed < 2.65 ? 1 - smooth(1.6, 2.65, interaction.elapsed) : 0;
    const trembling = (still ? 0 : sin(time * 17) * 0.003) * tense;
    const homeX = -1.82 + 0.945 * close;
    const homeZ = -0.84 - 0.046 * close - 0.39 * sin(close * Math.PI);
    const pos = new V(homeX, 0, homeZ)
      .lerp(new V(1.62 + 0.076 * putAway, 0, -0.253), atClock)
      .lerp(new V(-0.107, 0, -0.701), sleeve)
      .lerp(new V(0.228 + 0.21 * shut, 0, -1.529), window);
    const heading = mix(
      mix(0.84 - 0.023 * close - 0.36 * cue, -1.27 + putAway * 1.11, atClock),
      1.99,
      window,
    );
    mom.place(pos.x, pos.z, heading, close * (1 - window) * (1 - 0.57 * atClock), close, time * 0.38);
    const firstPerson = (p >= 1.5 && p <= 6.5) || (p >= 10.55 && p < 16.53);
    // Keep his actual arms and sweater when looking down. The lens sits inside
    // his head in these shots so the head itself must leave the render pass.
    amir.head.visible = !firstPerson;
    amir.scene.visible = !firstPerson || (p > 3.39 && p < 4.81) || (p >= 12.65 && p < 14.38);
    const angle = -2.572 + 0.265 * listening - 0.28 * tense + 0.174 * close;
    amir.place(
      0.368 - 0.603 * step,
      0.012 - 0.245 * step,
      firstPerson ? -Math.PI : angle - 0.254 * step,
      0,
      step,
      time * 0.83,
    );
    amir.body.rotation.x += 0.109 * effort + 0.32 * grasp * (1 - lift);
    amir.body.rotation.z -= 0.085 * grasp * (1 - lift);
    amir.scene.updateMatrixWorld();
    const handle = new V(-0.647 + 0.092 * lift, 0.594 + 0.167 * lift, -0.269 + 0.074 * lift);

    bag.rotation.y = 1.1 - 0.315 * lift;
    bag.rotation.z = -0.068 * lift;
    bag.rotation.x = sin(lift * Math.PI) * 0.141;
    // Pivot the satchel about the stitched loop, including while it swings.
    bag.position.copy(handle).sub(new V(0, 0.559, 0).applyQuaternion(bag.quaternion));
    const kidEye = amir.scene.position.clone().add(new V(0, 1.12 - 0.108 * grasp, 0));
    const kidView = new V(-0.46, 0.922, -1.006);
    kidView.lerp(new V(-0.71, 0.52, -0.803), tense);
    kidView.lerp(new V(-0.337, 1.08, -0.38), close);
    if (practice)
      kidView
        .lerp(mom.scene.position.clone().add(new V(0, 1.17, 0)), close)
        .lerp(handle, cue * (1 - 0.89 * lift));
    // A tap draws his shoulders in. He never turns to face the viewer.
    const withdraw = interaction.focus === "amir" ? tapped : 0;
    kidView.y -= 0.49 * withdraw;
    mom.look(
      kidEye
        .clone()
        .lerp(handle, guide * 0.84)
        .lerp(
          new V(1.118 + 0.62 * putAway, 0.805, -0.315 + 0.574 * putAway),
          atClock * (1 - 0.64 * putAway),
        )
        .lerp(new V(0.3, 0.747, -0.31), sleeve)
        .lerp(new V(0.8 + 0.57 * shut, 1.509, -1.84), window)
        .lerp(camera.position, interaction.focus === "mom" ? tapped : 0),
      time,
      0.26 + 0.35 * listening - 0.23 * lift,
      0,
      still,
    );
    amir.look(kidView, time + 0.17, effort, tense * 0.94, still);
    // She shows the handle, leaving the last bit of the reach to Amir.
    if (practice) {
      mom.head.rotation.x += sin(Math.PI * lift) * 0.17;
      mom.bones.Smile.scale.x += 0.16 * lift;
      mom.poseArm(
        -1,
        new V(-0.24, 0.063 + 0.19 * close, 0.21 + 0.158 * close).lerp(
          new V(-0.086, 0.183, 0.447),
          guide,
        ),
      );
      mom.poseArm(
        1,
        new V(0.233, 0.06, 0.19).lerp(
          new V(0.043, 0.34, 0.194),
          Math.max(lift, close * (1 - cue) * 0.89),
        ),
      );
    } else {
      mom.poseArm(-1, new V(-0.25, 0.022 + 0.139 * listening, 0.19 + 0.19 * listening));
      mom.poseArm(1, new V(0.279 - 0.172 * close, -0.019 + 0.322 * close, 0.107 + 0.38 * close));
    }
    const ear = Math.max(tense, withdraw * 0.93 * (1 - cuff));
    const fidget = 0.01 * sin(time * 4);
    amir.poseArm(
      1,
      new V(0.18, 0.008, 0.11)
        .lerp(new V(0.055, 0.149 + fidget, 0.303), cuff)
        .lerp(amir.body.worldToLocal(handle.clone().add(new V(0.038, 0.041, 0))), grasp),
      ear,
    );
    amir.poseArm(
      -1,
      new V(-0.186 + 0.087 * intro, 0.012 + 0.11 * intro, 0.131 + 0.076 * intro).lerp(
        new V(-0.097, 0.152, 0.262 + fidget),
        cuff,
      ),
      Math.min(1, Math.max(intro, tense) + trembling),
    );
    amir.scene.updateMatrixWorld();

    // Each assisted shot uses the prop in world space as an IK target.
    if (atClock > 0.001) {
      const target = new V(
        1.189 + 0.554 * putAway,
        1.046 + 0.062 * putAway + 0.162 * sin(putAway * Math.PI),
        -0.284 + 0.464 * putAway,
      );
      mom.poseArm(1, mom.body.worldToLocal(target));
      mom.poseArm(-1, new V(-0.227, 0.066, 0.12));
    }
    if (sleeve > 0.001) {
      const wrist = amir.bones.HandR.localToWorld(new V(0, 0.021, 0));
      const sleeveEnd = amir.bones.ElbowR.localToWorld(new V(0, -0.082, 0));
      const hand = wrist
        .clone()
        .lerp(sleeveEnd, roll)
        .add(new V(-0.087, 0.044 + 0.086 * (1 - roll), -0.008));
      mom.poseArm(1, mom.body.worldToLocal(hand));
      mom.poseArm(-1, mom.body.worldToLocal(wrist.clone().add(new V(-0.085, -0.039, -0.082))));
      mom.body.rotation.x += 0.031 * roll;
    }
    if (window > 0.001) {
      const pull = new V(
        0.777 + 0.264 * shut,
        1.483 - 0.461 * sin(Math.PI * smooth(15, 15.68, p)),
        -1.722,
      );
      mom.poseArm(-1, mom.body.worldToLocal(pull));
      mom.poseArm(1, new V(0.27, 0.268, 0.216));
    }
    // Turn back the knitted edge to reveal the wrist.
    const fabric = amir.bones.ElbowR;
    for (const mesh of fabric.children)
      if (mesh.isMesh) {
        mesh.scale.y = 1 - 0.22 * sleeve * roll;
      }
    thread.visible = cuff > 0.01 && roll < 0.999;
    const wrist = amir.bones.HandR.localToWorld(new V(0, 0.015, 0));
    thread.position.copy(wrist).add(new V(-0.01 + 0.065 * sleeve, 0.042 + 0.015 * sleeve, 0.016));
    thread.rotation.set(-0.55, 0.08, 0.14 + 0.036 * sin(3 * time));
    thread.scale.setScalar(cuff * (1 - roll) * (1 + 0.48 * sleeve));
    focus.copy(thread.position).add(new V(-0.027, 0.011, -0.009));
    // Only the forearms enter the field of view when he looks down.
    for (const item of amir.body.children) if (item.isMesh) item.visible = !firstPerson;
  }
  return { actors, pose, focus, cuff: thread.position, hand: mom.bones.HandL };
}
