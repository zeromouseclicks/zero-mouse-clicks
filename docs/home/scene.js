/* The 3D view of the tower. One mesh holds every element; the day of the schedule decides, in the vertex shader, what is built.
   While something moves: one sun and three sky lights. At rest the light is sampled again and again from other directions and averaged,
   which gives the soft shadows of a real scale model; then drawing stops, so an open page costs nothing. */
import * as THREE from 'three';
import { solid, elevOf, levelName, F, GX } from './tower.js?v=2';
import { els, sched } from './model.js?v=2';
import { apartment } from './apartment.js?v=2';

const MATS = {   // colour, roughness, metal, pattern (1 concrete, 2 brick, 3 wood)
  concrete: ['#b9b8b4', .9, 0, 1], slab: ['#c9c8c4', .88, 0, 1], brick: ['#8b8079', .92, 0, 2], glass: ['#8fa3ad', .06, 0, 0], bronze: ['#35322f', .45, .35, 0],
  duct: ['#c3c9cd', .34, .85, 0], copper: ['#b56f45', .32, .85, 0], red: ['#a8382e', .5, 0, 0], white: ['#eceae6', .6, 0, 0], steel: ['#8d9297', .45, .6, 0], gypsum: ['#f0eeea', .95, 0, 0],
  wood: ['#a98058', .65, 0, 3], tile: ['#bdbbb6', .5, 0, 0], roof: ['#a3a5a6', .95, 0, 0], pv: ['#1d2836', .18, .3, 0], rebar: ['#7a5a48', .7, .4, 0], rig: ['#dfe1e2', .6, 0, 0], prop: ['#8b8f93', .6, .2, 0],
};
const col = Object.fromEntries(Object.entries(MATS).map(([k, v]) => [k, new THREE.Color(v[0])]));

/* when each element goes up, from the app's own schedule */
els.forEach((e) => {
  const s = sched.elAct.get(e.id); if (!s) { e.t0 = e.t1 = 1e6; return; }
  const n = s.a.n || 1, d = Math.max(.8, Math.min(5, s.a.dur * Math.max(.16, 2 / n)));
  e.act = s.a; e.r = s.r; e.t0 = s.a.es + s.r * Math.max(0, s.a.dur - d); e.t1 = e.t0 + d;
});
const landing = els.filter((e) => e.type === 'Stair landing'); landing.forEach((e) => { const c = els.find((x) => x.f === e.f && x.ifc === 'StairFlight'); e.t0 = c.t0; e.t1 = c.t1; });

class Mesher {
  constructor() { this.p = []; this.n = []; this.c = []; this.m = []; this.t = []; this.i = []; this.e = []; }
  tri(pos, idx, mat, t0, t1, gone, y0, id, rnd) {
    const M = MATS[mat], k = col[mat], v = .5 + rnd;
    for (let q = 0; q < idx.length; q += 3) {
      const [a, b, c] = [idx[q], idx[q + 1], idx[q + 2]].map((j) => [pos[j * 3], pos[j * 3 + 1], pos[j * 3 + 2]]);
      const u = [b[0] - a[0], b[1] - a[1], b[2] - a[2]], w = [c[0] - a[0], c[1] - a[1], c[2] - a[2]];
      let n = [u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0]]; const L = Math.hypot(...n) || 1;
      const s = this.p.length / 3;
      for (const r of [a, b, c]) { this.p.push(...r); this.n.push(n[0] / L, n[1] / L, n[2] / L); this.c.push(k.r, k.g, k.b, v); this.m.push(M[1], M[2], M[3]); this.t.push(t0, t1, gone, y0); this.e.push(id); }
      this.i.push(s, s + 1, s + 2);
    }
  }
  box(b, mat, t0, t1, gone, id = 0, rnd = .5) { const g = solid(b); this.tri(g.pos, g.idx, mat, t0, t1, gone, b[1], id, rnd); }
  bar(a, b, w, mat, t0 = -9) {   // a square member between two points
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), d = B.clone().sub(A).normalize(), u = new THREE.Vector3(Math.abs(d.y) > .9 ? 1 : 0, Math.abs(d.y) > .9 ? 0 : 1, 0).cross(d).normalize(), v = d.clone().cross(u), p = [];
    for (const e of [A, B]) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const q = e.clone().addScaledVector(u, i * w / 2).addScaledVector(v, j * w / 2); p.push(q.x, q.y, q.z); }
    this.tri(p, [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 3, 7, 6, 3, 6, 2, 0, 4, 7, 0, 7, 3, 1, 2, 6, 1, 6, 5], mat, t0, t0, 1e6, Math.min(a[1], b[1]), 0, .5);
  }
  shape(S) {   // a shape of the apartment: triangles that already carry their colour
    for (const v of S.p) this.p.push(v); for (const v of S.n) this.n.push(v); let i = this.t.length / 4;
    for (const [k, n] of S.c) { const b = k === 'brick', q = b ? col.brick : k; for (let j = 0; j < n; j++) { this.c.push(q.r, q.g, q.b, .5); this.m.push(b ? .92 : .75, 0, b ? 2 : 0); this.t.push(-9, -9, 1e6, 0); this.e.push(0); this.i.push(i++); } } return this;
  }
  geo() {
    const g = new THREE.BufferGeometry(), f = (a, n, T = Float32Array, norm) => new THREE.BufferAttribute(new T(a), n, norm);
    g.setAttribute('position', f(this.p, 3)); g.setAttribute('normal', f(this.n.map((x) => Math.round(x * 127)), 3, Int8Array, true));
    g.setAttribute('aCol', f(this.c.map((x) => Math.min(255, Math.round(x * 170))), 4, Uint8Array, true)); g.setAttribute('aMat', f(this.m.map((x, i) => (i % 3 === 2 ? x : Math.round(x * 255))), 3, Uint8Array)); g.setAttribute('aT', f(this.t, 4)); g.setAttribute('aId', f(this.e, 1));
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(12.6, 16, 7), 60); return g;
  }
}
const rnd = (i) => { const x = Math.sin(i * 127.1) * 43758.5453; return x - Math.floor(x); };

function meshes() {
  const A = new Mesher(), G = new Mesher();
  els.forEach((e) => e.b.forEach((b) => { const m = b[6] || e.mat; (m === 'glass' ? G : A).box(b, m, e.t0, e.t1, 1e6, e.id, rnd(e.id)); }));
  // site works that come and go: starter bars, props under fresh slabs, edge protection
  const at = new Map(); els.forEach((e) => { if (e.ifc === 'Column') at.set([e.b[0][0], e.b[0][2], e.f].join(), e); });
  at.forEach((e) => { const b = e.b[0], up = at.get([b[0], b[2], e.f + 1].join()); if (!up) return; const y = elevOf(e.f + 1); for (const i of [.06, .25, .44]) for (const j of [.06, .44]) A.box([b[0] + i - .014, b[4], b[2] + j - .014, b[0] + i + .014, y + .95, b[2] + j + .014], 'rebar', e.t0, e.t1, up.t1); });
  els.forEach((e) => { if (!/^Concrete slab 220/.test(e.type) || e.f < 1) return; const b = e.b[0], y0 = elevOf(e.f - 1); for (let x = b[0] + .7; x < b[3] - .3; x += 1.55) for (let z = b[2] + .7; z < b[5] - .3; z += 1.7) A.box([x - .035, y0, z - .035, x + .035, b[1], z + .035], 'prop', e.t0 - 1.5, e.t0, e.t1 + 11 + rnd(x * 7 + z) * 3); });
  for (let f = 1; f <= F; f++) {
    const S = els.filter((e) => e.f === f && /^Concrete slab 220/.test(e.type)), V = els.filter((e) => e.f === f && /^Brick/.test(e.type)); if (!S.length || !V.length) continue;
    const t = Math.max(...S.map((e) => e.t1)), g = Math.min(...V.map((e) => e.t0)), y = elevOf(f), X = (f >= 10 ? 18.9 : 25.2) + .2, P = [[-.2, -.2, X, -.2], [X, -.2, X, 14.6], [-.2, 14.6, X, 14.6], [-.2, -.2, -.2, 14.6]];
    P.forEach(([x0, z0, x1, z1]) => { const L = Math.hypot(x1 - x0, z1 - z0), n = Math.round(L / 2.1); for (let k = 0; k <= n; k++) { const x = x0 + (x1 - x0) * k / n, z = z0 + (z1 - z0) * k / n; A.box([x - .025, y, z - .025, x + .025, y + 1.1, z + .025], 'rig', t, t + 1, g); } for (const h of [.55, 1.07]) A.box([Math.min(x0, x1) - .018, y + h, Math.min(z0, z1) - .018, Math.max(x0, x1) + .018, y + h + .036, Math.max(z0, z1) + .018], 'rig', t, t + 1, g); });
  }
  return [A.geo(), G.geo()];
}

/* tower crane: lattice mast that rises with the structure, and a slewing top */
const CR = [12.6, -4.2], slabDay = []; for (let f = 0; f <= F; f++) slabDay.push(Math.min(...els.filter((e) => e.f === f && e.ifc === 'Slab').map((e) => e.t0)));
const craneH = (t) => { let f = 0; while (f < F && slabDay[f + 1] <= t + 6) f++; const a = 14 + f * 3.1, b = slabDay[f] - 6; const k = Math.max(0, Math.min(1, (t - b) / 2)); return f ? a - 3.1 * (1 - k * k * (3 - 2 * k)) : a; };
function crane() {
  const m = new Mesher(), w = .8, L = (s) => [[-w, -w], [w, -w], [w, w], [-w, w]][s % 4];
  for (let y = -45; y < 0; y += 1.55) for (let s = 0; s < 4; s++) { const [a, b] = L(s), [c, d] = L(s + 1); m.bar([a, y, b], [a, y + 1.55, b], .13, 'rig'); m.bar([a, y, b], [c, y + 1.55, d], .06, 'rig'); m.bar([a, y, b], [c, y, d], .06, 'rig'); }
  const top = new Mesher(), J = 27, q = .55;
  top.box([-1, 0, -1, 1, .5, 1], 'steel', -9, -9, 1e6); top.box([.9, -.1, -2.1, 2.1, 1.9, -1], 'rig', -9, -9, 1e6);
  for (const [a, b] of [[-J, 9]]) for (let x = a; x < b; x += 1.5) { const y0 = 1.4, y1 = 2.6;
    for (const z of [-q, q]) { top.bar([x, y0, z], [x + 1.5, y0, z], .1, 'rig'); top.bar([x, y0, z], [x + .75, y1, 0], .05, 'rig'); top.bar([x + .75, y1, 0], [x + 1.5, y0, z], .05, 'rig'); } top.bar([x, y0, -q], [x, y0, q], .05, 'rig'); if (x + 1.5 < b) top.bar([x + .75, y1, 0], [x + 2.25, y1, 0], .1, 'rig'); }
  for (const [a, b] of [[-.8, -.8], [.8, -.8], [-.8, .8], [.8, .8]]) top.bar([a, .5, b], [0, 7, 0], .12, 'rig');
  top.bar([0, 7, 0], [-J * .62, 2.6, 0], .05, 'steel'); top.bar([0, 7, 0], [8.4, 2.6, 0], .05, 'steel'); top.box([6.4, -.6, -.9, 8.8, 1.4, .9], 'concrete', -9, -9, 1e6);
  const hook = new Mesher(); hook.box([-.5, 1.1, -.4, .5, 1.35, .4], 'steel', -9, -9, 1e6); hook.box([-.02, -9, -.02, .02, 1.1, .02], 'steel', -9, -9, 1e6); hook.box([-.25, -9.6, -.2, .25, -9, .2], 'steel', -9, -9, 1e6);
  return [m.geo(), top.geo(), hook.geo()];
}

export function createScene(canvas) {
  const R = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: false, premultipliedAlpha: true, powerPreference: 'high-performance' });
  R.setClearColor(0, 0); R.shadowMap.enabled = true; R.shadowMap.type = THREE.PCFShadowMap; R.toneMapping = THREE.NoToneMapping; R.outputColorSpace = THREE.LinearSRGBColorSpace; R.info.autoReset = false;
  const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(20, 1, 20, 600);
  const U = { uDay: { value: 0 }, uSel: { value: 0 }, uSelA: { value: 0 }, uAcc: { value: new THREE.Color('#6a4fd6') }, uAct: { value: 1 }, uTint: { value: null }, uTintOn: { value: 0 } };
  // one texel per element: a colour to mix in and how much; 255 takes the element out of the view
  const TW = 64, TH = Math.ceil((els.length + 1) / TW), tint = new Uint8Array(TW * TH * 4), tex = new THREE.DataTexture(tint, TW, TH); U.uTint.value = tex; tex.needsUpdate = true;

  // reflections: a plain studio, only for metal and glass
  { const s = new THREE.Scene(), g = new THREE.SphereGeometry(10, 32, 16), m = new THREE.ShaderMaterial({ side: THREE.BackSide, vertexShader: 'varying vec3 d;void main(){d=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: 'varying vec3 d;void main(){float y=normalize(d).y,a=atan(d.x,d.z);vec3 c=mix(vec3(1.05,1.03,1.),vec3(.42,.55,.72),smoothstep(-.02,.75,y));c=mix(c,vec3(.36,.35,.34),smoothstep(.02,-.1,y));c+=1.6*smoothstep(.35,.0,abs(a-.9))*smoothstep(.0,.3,y)*smoothstep(.8,.4,y);gl_FragColor=vec4(c,1.);}' }); s.add(new THREE.Mesh(g, m)); const pm = new THREE.PMREMGenerator(R); scene.environment = pm.fromScene(s, 0, .1, 50).texture; pm.dispose(); }

  const VH = `attribute vec4 aT;attribute float aId;uniform float uDay,uTintOn;uniform sampler2D uTint;
  vec4 tintOf(){int i=int(aId+.5);return texelFetch(uTint,ivec2(i%64,i/64),0);}
  float grow(){return clamp((uDay-aT.x)/max(aT.y-aT.x,.001),0.,1.);}
  bool off(){return uDay<aT.x||uDay>=aT.z||(uTintOn>.5&&aT.x>-5.&&tintOf().a>.99);}\n`;
  const VB = `if(off())transformed=vec3(0.,-500.,0.);else{float g=grow();g=1.-(1.-g)*(1.-g);transformed.y=aT.w+(transformed.y-aT.w)*max(g,.002);}`;
  const patch = (mat, full) => { mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = VH + (full ? 'attribute vec4 aCol;attribute vec3 aMat;uniform float uSel;varying vec4 vC,vT;varying vec3 vM,vW,vN;varying float vA,vS;\n' : '') + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VB + (full ? `vC=aCol*1.5;vM=vec3(aMat.xy/255.,aMat.z);vW=(modelMatrix*vec4(transformed,1.)).xyz;vN=mat3(modelMatrix)*normal;vT=tintOf();vT.a=aT.x>-5.&&aId>.5?min(vT.a*1.3,1.)*uTintOn:0.;
      float g1=grow();vA=aT.x<-5.||aT.z<1e5?0.:(g1<1.?1.:exp(-(uDay-aT.y)*.55));vS=(aId>.5&&abs(aId-uSel)<.5)?1.:0.;` : ''));
    if (!full) return;
    s.fragmentShader = `uniform vec3 uAcc;uniform float uSelA,uAct;varying vec4 vC,vT;varying vec3 vM,vW,vN;varying float vA,vS;
      float h1(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
      float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}\n` + s.fragmentShader
      .replace('#include <color_fragment>', `
        vec3 base=vC.rgb;vec2 q=abs(vN.y)>.5?vW.xz:(abs(vN.x)>.5?vW.zy:vW.xy);
        if(vM.z>1.5&&vM.z<2.5){ // brick: courses and joints, fading out before they shimmer
          float fw=max(fwidth(q.y),fwidth(q.x)),k=smoothstep(.06,.012,fw);float row=floor(q.y/.075);vec2 c=vec2(q.x/.24+mod(row,2.)*.5,q.y/.075);vec2 f=fract(c);float j=step(.045,f.x)*step(.14,f.y);
          float t=h1(floor(c));base*=mix(1.,mix(.8,1.,j)*(.9+.2*t),k);base*=.95+.1*vn(q*.8);}
        else if(vM.z>.5&&vM.z<1.5){base*=.94+.08*vn(q*1.3)+.05*vn(q*7.);}
        else if(vM.z>2.5){float fw=fwidth(q.y);float b=floor(q.y/.14);base*=mix(1.,.86+.28*h1(vec2(b,floor(q.x/1.8+b*.37))),smoothstep(.12,.02,fw));}
        base*=.95+.1*vC.a/1.5*1.5*.5;
        float ac=vA*uAct*.72;base=mix(base,uAcc,ac);base=mix(base,vT.rgb,vT.a);base=mix(base,uAcc,vS*uSelA*.92);
        diffuseColor.rgb=base;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=mix(vM.x,.6,max(max(ac,vT.a),vS*uSelA));')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor=vM.y*(1.-max(max(ac,vT.a),vS*uSelA));')
      .replace('#include <lights_fragment_maps>', '#include <lights_fragment_maps>\niblIrradiance*=.12;')
      .replace('#include <opaque_fragment>', `outgoingLight+=uAcc*vS*uSelA*.35;\n#include <opaque_fragment>\n${full === 1 ? 'if(vW.y<-.02){float u=.62*smoothstep(-8.5,-.5,vW.y);gl_FragColor=vec4(gl_FragColor.rgb*u,u);}else gl_FragColor.a=1.;' : ''}`);
  }; mat.customProgramCacheKey = () => 'k' + full; return mat; };
  const solidM = patch(new THREE.MeshStandardMaterial({ blending: THREE.NoBlending, side: THREE.FrontSide }), 1);
  const glassM = patch(new THREE.MeshStandardMaterial({ transparent: true, opacity: .46, depthWrite: false, envMapIntensity: 1.5 }), 2);
  const depthM = () => patch(new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking }), 0);
  const [ga, gg] = meshes(), add = (g, m, cast) => { const o = new THREE.Mesh(g, m); o.castShadow = cast; o.receiveShadow = true; o.frustumCulled = false; o.customDepthMaterial = depthM(); scene.add(o); return o; };
  add(ga, solidM, true); const gl = add(gg, glassM, false); gl.renderOrder = 3;
  const [cm, ct, ch] = crane(), mast = add(cm, solidM, true), top = add(ct, solidM, true), hook = add(ch, solidM, true), tower = scene.children.filter((o) => o.isMesh);

  // the apartment of the New CAD scene, on the same ground, shown in the tower's place
  const flat = new THREE.Group(), AP = apartment(), RISE = .32, put = (shapes, m, cast) => { const M = new Mesher(); shapes.forEach((s) => M.shape(s)); const o = add(M.geo(), m, cast); flat.add(o); return o; };
  put(AP.still, solidM, true); put(AP.glass, new THREE.MeshStandardMaterial({ color: '#a9bcc4', roughness: .06, transparent: true, opacity: .35, depthWrite: false }), false).renderOrder = 3;
  const doors = AP.doors.map((d) => { const o = put([d.shape], solidM, true); o.position.set(d.x, 0, d.z); o.rotation.y = d.a; o.userData = d; return o; }), fridge = put([AP.fridge.shape], solidM, true); flat.position.y = RISE; flat.visible = false; scene.add(flat);

  // the ground only shows the shade that falls on it
  const groundM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1, transparent: true, depthWrite: false, envMapIntensity: 0 });
  const G = { uFull: { value: 1 } };
  groundM.onBeforeCompile = (s) => { Object.assign(s.uniforms, G); s.fragmentShader = 'uniform float uFull;\n' + s.fragmentShader.replace('#include <opaque_fragment>', 'float sh=clamp(1.-dot(reflectedLight.directDiffuse,vec3(.3333))/uFull,0.,1.);gl_FragColor=vec4(vec3(.05,.06,.09),sh*.62);'); };
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), groundM); ground.rotation.x = -Math.PI / 2; ground.position.set(12, -.01, 7); ground.receiveShadow = true; ground.renderOrder = 1; scene.add(ground);

  // light
  const SUN = new THREE.Vector3(-.52, .78, .72).normalize(), C = new THREE.Vector3(12.6, 14, 7.2);
  let RAD = 33;
  let small = Math.min(innerWidth, innerHeight) < 700, NS = small ? 2 : 3;
  const mk = (i, size, r) => { const l = new THREE.DirectionalLight(0xffffff, i); l.castShadow = true; l.shadow.mapSize.set(size, size); l.shadow.radius = r; l.shadow.bias = -.0006; l.shadow.normalBias = .035; const c = l.shadow.camera; c.left = c.bottom = -RAD; c.right = c.top = RAD; c.near = 10; c.far = 170; l.target.position.copy(C); scene.add(l, l.target); return l; };
  const sun = mk(3.5, small ? 1024 : 2048, 1.6), sky = []; for (let i = 0; i < NS; i++) sky.push(mk(1, 1024, 5));
  sun.color.set('#fff1de'); sky.forEach((l) => l.color.set('#dfe8f5'));
  const hemi = new THREE.HemisphereLight('#dfe6f0', '#e0d8cc', .92); scene.add(hemi);
  const place = (l, d) => l.position.copy(C).addScaledVector(d, 80);
  const v = new THREE.Vector3();
  function lights(n) {   // n = 0 while moving; 1.. = a new set of directions
    const h2 = (i, b) => { let f = 1, r = 0; while (i > 0) { f /= b; r += f * (i % b); i = Math.floor(i / b); } return r; };
    v.copy(SUN); if (n) { v.x += (h2(n, 2) - .5) * .05; v.y += (h2(n, 3) - .5) * .05; } place(sun, v.normalize());
    let E = sun.intensity * Math.max(0, v.y) * (.3333 * (sun.color.r + sun.color.g + sun.color.b));
    sky.forEach((l, k) => { const i = n * NS + k + 1, y = n ? .08 + .9 * ((k + h2(n + 1, 2)) / NS) : [.86, .5, .62][k], a = n ? 2 * Math.PI * h2(i, 3) : [2.4, .75, -1.2][k], s = Math.sqrt(1 - y * y); v.set(Math.cos(a) * s, y, Math.sin(a) * s); l.intensity = 2.5 / NS; place(l, v); E += l.intensity * y * (l.color.r + l.color.g + l.color.b) / 3; });
    G.uFull.value = E / Math.PI;
  }

  // targets: the frame, the running average, and the last step that puts it on the page
  const HF = { type: THREE.HalfFloatType, depthBuffer: true, samples: 4 };
  const rt = new THREE.WebGLRenderTarget(2, 2, HF), acc = new THREE.WebGLRenderTarget(2, 2, { type: THREE.HalfFloatType, depthBuffer: false });
  const fs = new THREE.Scene(), fc = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; fs.add(quad);
  const vs = 'varying vec2 u;void main(){u=uv;gl_Position=vec4(position.xy,0.,1.);}';
  const mix = new THREE.ShaderMaterial({ vertexShader: vs, fragmentShader: 'uniform sampler2D t;uniform float k;varying vec2 u;void main(){gl_FragColor=texture2D(t,u)*k;}', uniforms: { t: { value: rt.texture }, k: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneFactor, premultipliedAlpha: true });
  const out = new THREE.ShaderMaterial({ vertexShader: vs, uniforms: { t: { value: null }, o: { value: 1 }, k: { value: 1 } }, depthTest: false, depthWrite: false, blending: THREE.NoBlending,
    fragmentShader: `uniform sampler2D t;uniform float o,k;varying vec2 u;
      vec3 f(vec3 x){x*=.92;return clamp((x*(2.43*x+.06))/(x*(2.36*x+.62)+.14),0.,1.);}
      void main(){vec4 c=texture2D(t,u)*k;vec3 r=c.a>.001?c.rgb/c.a:vec3(0.);float l=dot(r,vec3(.2126,.7152,.0722));vec3 m=mix(f(r),f(vec3(l))*r/max(l,1e-4),.55);m=clamp(m,0.,1.);m=mix(m*12.92,1.055*pow(max(m,vec3(.0031)),vec3(1./2.4))-.055,step(vec3(.0031),m));float a=clamp(c.a,0.,1.)*o;gl_FragColor=vec4(m*a,a);}` });

  let W = 2, H = 2, pr = 1, n = 0, N = small ? 18 : 30, dirty = true, slow = 0, last = 0;
  const S = { day: 0, tx: 12.6, ty: 16, tz: 7, az: .6, el: .2, fit: 50, sx: 0, sy: 0, op: 1, fix: 0, mode: 'tower' };
  function size(w, h, ratio) { W = w; H = h; pr = ratio || Math.min(devicePixelRatio || 1, small ? 2 : 1.75); R.setPixelRatio(pr); R.setSize(w, h, false); rt.setSize(Math.round(w * pr), Math.round(h * pr)); acc.setSize(Math.round(w * pr), Math.round(h * pr)); dirty = true; }
  function aim(jx = 0, jy = 0) {
    cam.aspect = W / H; const f = S.fit * Math.max(1, S.aspectMin ? S.aspectMin / cam.aspect : 1), d = f / 2 / Math.tan(cam.fov * Math.PI / 360);
    cam.position.set(S.tx + Math.sin(S.az) * Math.cos(S.el) * d, S.ty + Math.sin(S.el) * d, S.tz + Math.cos(S.az) * Math.cos(S.el) * d); cam.near = Math.max(1, d - 60); cam.far = d + 160; cam.lookAt(S.tx, S.ty, S.tz);
    cam.setViewOffset(W, H, -S.sx * W + jx, -S.sy * H + jy, W, H); cam.updateMatrixWorld();
  }
  let inFlat = null;
  function pose() {
    const f = S.mode === 'flat'; if (f !== inFlat) { inFlat = f; flat.visible = f; tower.forEach((o) => { o.visible = !f; }); C.set(...(f ? [0, 1, 0] : [12.6, 14, 7.2])); RAD = f ? 8.5 : 33; [sun, ...sky].forEach((l) => { l.target.position.copy(C); l.shadow.normalBias = f ? .012 : .035; const c = l.shadow.camera; c.left = c.bottom = -RAD; c.right = c.top = RAD; c.updateProjectionMatrix(); }); }
    if (f) { const k = S.fix, d = doors.find((q) => q.userData.entry), a = d.userData, st = a.shut * .6; fridge.position.z = AP.fridge.slide * Math.min(1, Math.max(0, k * 2 - .1)); d.rotation.y = k < 0 ? a.shut + (st - a.shut) * (1 + k) : st + (a.a - st) * Math.min(1, Math.max(0, k * 2 - 1)); U.uDay.value = 0; return; } U.uDay.value = S.day; const y = craneH(S.day); mast.position.set(CR[0], y, CR[1]); top.position.set(CR[0], y, CR[1]); top.rotation.y = -.55 + Math.sin(S.day * .16) * .5 + Math.sin(S.day * .057) * .5; hook.rotation.y = top.rotation.y; const r = 14 + 6 * Math.sin(S.day * .23); hook.position.set(CR[0] - Math.cos(top.rotation.y) * r, y, CR[1] + Math.sin(top.rotation.y) * r); const gone = S.day > sched.T - 12; mast.visible = top.visible = hook.visible = !gone && !S.bare; }
  function frame() {   // one drawing; returns true while more are needed
    const now = performance.now();
    if (dirty) {
      if (last && now - last < 400) { slow = now - last > 38 ? slow + 1 : Math.max(0, slow - 1); if (slow > 24 && pr > .8) { slow = 0; size(W, H, Math.max(.75, pr * .75)); } }
      last = now; pose(); lights(0); aim(); R.info.reset(); R.setRenderTarget(rt); R.clear(); R.render(scene, cam); show(rt.texture, 1); n = 0; dirty = false; return true;
    }
    last = 0; if (n >= N) return false;
    n++; lights(n); aim(((n * .7549) % 1) - .5, ((n * .5698) % 1) - .5); R.info.reset(); R.setRenderTarget(rt); R.clear(); R.render(scene, cam);
    if (n === 1) { R.setRenderTarget(acc); R.clear(); }
    quad.material = mix; R.setRenderTarget(acc); R.autoClear = false; R.render(fs, fc); R.autoClear = true;
    if (n > 5 || N < 6) show(acc.texture, 1 / n); return n < N;
  }
  function show(t, k) { out.uniforms.t.value = t; out.uniforms.k.value = k; out.uniforms.o.value = S.op; quad.material = out; R.setRenderTarget(null); R.render(fs, fc); }
  const pv = new THREE.Vector3(), ray = new THREE.Raycaster(), hit = new THREE.Vector3(), bx = new THREE.Box3();
  return {
    S, U, THREE, tint(fn) { const k = new THREE.Color(); tint.fill(0); if (fn) for (const e of els) { const r = fn(e); if (!r) continue; const i = e.id * 4; if (r === 'hide') tint[i + 3] = 255; else { k.set(r); tint[i] = k.r * 255; tint[i + 1] = k.g * 255; tint[i + 2] = k.b * 255; tint[i + 3] = 160; } } tex.needsUpdate = true; dirty = true; }, touch() { dirty = true; }, size, frame, get n() { return n; }, set N(x) { N = x; }, renderer: R,
    project(x, y, z) { pv.set(x, y, z).project(cam); return [(pv.x * .5 + .5) * W, (-pv.y * .5 + .5) * H, pv.z]; }, aim,
    pick(px, py) { aim(); ray.setFromCamera({ x: px / W * 2 - 1, y: 1 - py / H * 2 }, cam); let best = null, D = 1e9;
      for (const e of els) { if (S.day < e.t1 || S.mode === 'flat') continue; for (const b of e.b) { bx.min.set(b[0], b[1], b[2]); bx.max.set(b[3], b[4], b[5]); if (ray.ray.intersectBox(bx, hit)) { const d = hit.distanceTo(cam.position); if (d < D) { D = d; best = e; } } } } return best; },
  };
}
