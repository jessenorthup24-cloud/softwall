// The mark around the staging point: a ribbon strung between stakes, orange and paper, just past where the player's steps run out.
// It brightens where he leans on it and fades when the round starts. One mesh, one draw, only there while the attackers wait.
import * as THREE from 'three';
import { G, clamp, damp } from '../core/ctx.js';
import { glowMaterial } from '../core/materials.js';
import { STAGE_R } from '../game/player.js';
const POSTS = 14,
  SEG = 6,
  R = STAGE_R + 1.35,
  TOP = 0.86;
let mesh = null,
  mat = null,
  on = 0,
  press = 0;
function build() {
  const p = [],
    uv = [],
    ix = [];
  const quad = (a, b, y0a, y0b, h, u0, u1, v0, v1) => {
    const i = p.length / 3;
    p.push(a[0], y0a, a[1], b[0], y0b, b[1], b[0], y0b + h, b[1], a[0], y0a + h, a[1]);
    uv.push(u0, v0, u1, v0, u1, v1, u0, v1);
    ix.push(i, i + 1, i + 2, i, i + 2, i + 3);
  };
  const at = i => {
    const a = (i / POSTS) * Math.PI * 2;
    return [Math.sin(a) * R, Math.cos(a) * R];
  };
  let run = 0;
  for (let i = 0; i < POSTS; i++) {
    const A = at(i),
      B = at(i + 1),
      L = Math.hypot(B[0] - A[0], B[1] - A[1]),
      sag = t => TOP - 0.1 - 0.13 * 4 * t * (1 - t) * (0.6 + ((i * 7) % 5) * 0.16);
    for (let j = 0; j < SEG; j++) {
      const t0 = j / SEG,
        t1 = (j + 1) / SEG,
        q = t => [A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t];
      quad(q(t0), q(t1), sag(t0), sag(t1), 0.085, run + L * t0, run + L * t1, 0, 1);
    }
    run += L;
    // a stake: two crossed boards
    quad([A[0] - 0.025, A[1]], [A[0] + 0.025, A[1]], 0, 0, TOP, 0, 1, 2, 3);
    quad([A[0], A[1] - 0.025], [A[0], A[1] + 0.025], 0, 0, TOP, 0, 1, 2, 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(ix);
  mat = glowMaterial({
    blending: THREE.NormalBlending,
    uniforms: { uMe: { value: new THREE.Vector3() }, uPress: { value: 0 } },
    fragHead: 'uniform vec3 uMe; uniform float uPress;',
    fragAlbedo: `float nr=smoothstep(4.5,1.2,length(vW.xz-uMe.xz))*uPress;
      if(vUv.y>1.5) alb.rgb=vUv.y>2.86?vec3(.95,.2,.03):vec3(.30,.17,.08);
      else { float s=step(.5,fract(vUv.x*2.2+floor(vUv.y*4.)*.09)); alb.rgb=mix(vec3(.62,.52,.38),vec3(.95,.23,.03),s)*(.85+.9*nr); }`,
  });
  mesh = new THREE.Mesh(g, mat);
  mesh.name = 'staging';
  mesh.renderOrder = 3;
  mesh.visible = false;
  G.scene.add(mesh);
}
export const edge = {
  update(dt) {
    const P = G.player,
      want = G.match.phase === 'prep' && P.safe && P.home && !G.replay?.active ? 1 : 0;
    if (!want && on < 0.01) {
      if (mesh?.visible) mesh.visible = false;
      return;
    }
    if (!mesh) build();
    on = G.replay?.active ? 0 : damp(on, want, want ? 8 : 3, dt);
    press = damp(press, want ? clamp(P.edge, 0, 1) : 0, 10, dt);
    mesh.visible = on > 0.01;
    if (want) mesh.position.copy(P.home);
    mat.uniforms.uMe.value.copy(P.pos);
    mat.uniforms.uPress.value = press;
    mat.uniforms.uOpacity.value = Math.min(1, on * 1.05);
  },
  hide() {
    on = 0;
    if (mesh) mesh.visible = false;
  },
};
