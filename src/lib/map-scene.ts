import * as THREE from 'three';
import { mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';

export interface Spot { x: number; z: number; clear: number; button: HTMLElement }
export interface MapScene { travel: (world: number) => void; focus: (spot: Spot | null) => void; zoom: (factor: number) => void; reveal: (spot: Spot) => void }

const SIZE = 24, HALF = SIZE / 2, MAX = 16;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const step = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Value noise with a fixed seed: the land is the same for everyone. */
const table = new Float32Array(65536);
for (let i = 0, s = 7; i < 65536; i++) { s = (s * 1664525 + 1013904223) >>> 0; table[i] = s / 4294967296; }
const noise = (x: number, y: number) => {
  const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v);
  const at = (p: number, q: number) => table[((q & 255) << 8) | (p & 255)];
  return mix(mix(at(i, j), at(i + 1, j), a), mix(at(i, j + 1), at(i + 1, j + 1), a), b);
};
const fbm = (x: number, y: number, n: number) => { let s = 0, a = 0.5; for (let i = 0; i < n; i++) { s += a * noise(x, y); x = x * 2.03 + 17.1; y = y * 2.03 + 9.2; a *= 0.5; } return s; };
const ridge = (x: number, y: number, n: number) => { let s = 0, a = 0.55, w = 1; for (let i = 0; i < n; i++) { const r = (1 - Math.abs(noise(x, y) * 2 - 1)) ** 2; s += a * r * w; w = Math.min(1, r * 1.7); x = x * 2.07 + 5.3; y = y * 2.07 + 11.9; a *= 0.5; } return s; };

const SCAR = [-1.6, 0.1], CANYON = [1.15, 0.5], PLAIN = [3.5, -0.8], TUSK = [-3.7, -1.4], STONE = [-3.2, 1.8], GATE = [-1.4, -3.1], DOOR = [GATE[0], GATE[1] + 0.36], WATER = -0.85, FALLS = -1;
const from = (c: number[], x: number, z: number) => Math.hypot(x - c[0], z - c[1]);
/** Distance to the canyon of ice: 0 in its middle, 1 at the edge of its cliffs. */
const canyon = (x: number, z: number) => {
  const bend = (noise(z * 0.55 + 40, 3) - noise(CANYON[1] * 0.55 + 40, 3)) * 1.5, side = x > CANYON[0] + bend ? 20 : 60;
  return Math.abs(x - CANYON[0] - bend) / ((0.36 + 0.42 * fbm(z * 1.3 + side, side, 4)) * step(5, 3.4, Math.abs(z - CANYON[1])) + 0.001);
};
/** How thick the forest grows: around the crater, deepest in Tuskwood, thin beyond the plain. It opens around the stone and the gate. */
const wood = (x: number, z: number) => {
  const d = Math.hypot(x - SCAR[0], z - SCAR[1]) * (0.8 + 0.45 * noise(x * 1.7, z * 1.7));
  const rough = 0.8 + 0.45 * noise(x * 1.7 + 30, z * 1.7);
  const woods = Math.max(step(2.6, 1.8, from(TUSK, x, z) * rough), step(2.1, 1.4, from(STONE, x, z) * rough) * 0.8, step(2, 1.3, from(GATE, x, z) * rough) * 0.7);
  return Math.max(woods, step(2.7, 1.7, d), step(1.5, 2.1, Math.hypot(x - PLAIN[0], z - PLAIN[1])) * step(0.45, 0.6, noise(x * 1.4 + 9, z * 1.4)) * (x > CANYON[0] ? 0.8 : 0)) * step(0.72, 0.95, from(STONE, x, z) * rough) * step(0.7, 0.95, from(DOOR, x, z) * rough) * step(1.35, 2.1, canyon(x, z));
};

/** The shape of the land. */
function height(x: number, z: number) {
  const wx = x + (fbm(x * 0.7 + 3, z * 0.7, 3) - 0.45) * 1.1, wz = z + (fbm(x * 0.7 + 50, z * 0.7 + 9, 3) - 0.45) * 1.1, d = Math.hypot(wx, wz * 1.08);
  const near = (c: number[], r: number) => step(r, r * 0.45, Math.hypot(wx - c[0], wz - c[1]));
  const chains = step(2, 4.2, d) * (0.65 + 0.6 * step(1, -4, wz));
  let h = 0.12 * fbm(x * 0.9, z * 0.9, 4) + chains * 1.75 * ridge(wx * 0.52 + 2, wz * 0.52 + 7, 6) + 0.17 * ridge(wx * 1.1, wz * 1.1, 5);
  const edge = canyon(x, z);
  h = mix(h, 0.1 + 0.05 * fbm(x * 2, z * 2, 3), Math.max(near(PLAIN, 2.1), near(SCAR, 2.9) * 0.85, near(TUSK, 2.6) * 0.8, near(STONE, 2.3) * 0.9, near(GATE, 2.2) * 0.9, step(4, 1.6, edge) * 0.95));
  // A clearing burnt into the forest, with a rim of thrown earth
  const bowl = Math.hypot(x - SCAR[0], z - SCAR[1]) * (1 + (noise(x * 3, z * 3) - 0.5) * 0.25);
  h = mix(h, -0.06 + bowl * 0.1, step(0.85, 0.65, bowl)) + 0.07 * Math.exp(-(((bowl - 0.84) * 9) ** 2));
  h += 0.62 * Math.max(0, 1 - Math.hypot((x - STONE[0] + 0.06) / 0.5, (z - STONE[1] + 0.3) / 0.33) * (0.75 + 0.5 * noise(x * 6, z * 6))) ** 0.8; // the stone
  // Tall walls down to a narrow water. North of the falls the river is frozen, and runs higher.
  const deep = step(FALLS - 0.12, FALLS + 0.1, z);
  h = mix(h, mix(-0.24, WATER - 0.42 * step(0.36, 0, edge), deep), step(1, mix(0.7, 0.36, deep), edge));
  return h - step(9.5, 12, Math.hypot(x, z)) * 1.5;
}

/** Height, slope and cast shadow of the whole land, in one texture. */
function survey(n: number) {
  const h = new Float32Array(n * n), data = new Uint16Array(n * n * 4), cell = SIZE / (n - 1), half = THREE.DataUtils.toHalfFloat;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) h[j * n + i] = height(i * cell - HALF, j * cell - HALF);
  const at = (i: number, j: number) => h[Math.min(n - 1, Math.max(0, j)) * n + Math.min(n - 1, Math.max(0, i))];
  const stride = n / 256;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    let light = 1;
    for (let k = 1; k < 26; k++) { const run = k * 1.25 * stride; light = Math.min(light, 1 - (at(Math.round(i - run * 0.86), Math.round(j - run * 0.5)) - at(i, j) - run * cell * 0.52) * 7); }
    const o = (j * n + i) * 4;
    data[o] = half(at(i, j)); data[o + 1] = half((at(i + 1, j) - at(i - 1, j)) / (2 * cell)); data[o + 2] = half((at(i, j + 1) - at(i, j - 1)) / (2 * cell)); data[o + 3] = half(Math.max(0, light));
  }
  const map = new THREE.DataTexture(data, n, n, THREE.RGBAFormat, THREE.HalfFloatType);
  map.magFilter = map.minFilter = THREE.LinearFilter; map.needsUpdate = true;
  return { map, at: (x: number, z: number) => { const u = (x + HALF) / cell, v = (z + HALF) / cell, i = Math.floor(u), j = Math.floor(v); return mix(mix(at(i, j), at(i + 1, j), u - i), mix(at(i, j + 1), at(i + 1, j + 1), u - i), v - j); } };
}

/** Seamless grain, read by the ground and the fog. */
function grain() {
  const n = 256, d = new Uint8Array(n * n * 4);
  const tile = (x: number, y: number, p: number) => { const i = Math.floor(x), j = Math.floor(y), u = x - i, v = y - j, a = u * u * (3 - 2 * u), b = v * v * (3 - 2 * v), t = (q: number, r: number) => table[((r % p) * 251 + (q % p) * 7 + p * 991) & 65535]; return mix(mix(t(i, j), t(i + 1, j), a), mix(t(i, j + 1), t(i + 1, j + 1), a), b); };
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) { let s = 0, a = 0.5; for (let p = 4; p < 200; p *= 2) { s += a * tile((x / n) * p, (y / n) * p, p); a *= 0.55; } const o = (y * n + x) * 4; d[o] = d[o + 1] = d[o + 2] = Math.min(255, s * 235); d[o + 3] = 255; }
  const t = new THREE.DataTexture(d, n, n); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.magFilter = THREE.LinearFilter; t.minFilter = THREE.LinearMipmapLinearFilter; t.generateMipmaps = true; t.anisotropy = 4; t.needsUpdate = true;
  return t;
}

/** Sixteen firs seen from the sky: tiers of branches under snow, lit from the north-west, with their shadow. */
function firs() {
  const cell = 128, c = document.createElement('canvas'); c.width = c.height = cell * 4;
  const x = c.getContext('2d')!; let seed = 0; const any = () => table[seed++ % 65536];
  for (let n = 0; n < 16; n++) {
    x.setTransform(1, 0, 0, 1, (n % 4 + 0.5) * cell, (Math.floor(n / 4) + 0.5) * cell);
    const shade = x.createRadialGradient(11, 9, 8, 11, 9, 46); shade.addColorStop(0, '#0a0610d0'); shade.addColorStop(0.6, '#0a061090'); shade.addColorStop(1, '#0a061000');
    x.fillStyle = shade; x.fillRect(-64, -64, cell, cell);
    for (const [reach, count] of [[42, 13], [32, 11], [21, 9], [11, 6]]) {
      const turn = any() * 7;
      for (let i = 0; i < count; i++) {
        const a = turn + ((i + any() * 0.5) / count) * Math.PI * 2, long = reach * (0.82 + any() * 0.26), wide = long * 0.17 + 2, lit = 0.5 - 0.5 * Math.cos(a - 0.6);
        x.save(); x.rotate(a);
        // A branch: dark needles, then the snow it carries, notched like a feather
        for (const [size, tone] of [[1, `rgb(${22 + reach * 0.3} ${32 + reach * 0.3} ${42 + reach * 0.3})`], [0.68, `rgb(${mix(104, 226, lit)} ${mix(118, 232, lit)} ${mix(142, 242, lit)})`]] as const) {
          x.fillStyle = tone; x.beginPath(); x.moveTo(0, 0);
          for (let s = 1; s <= 4; s++) { const at = (s / 4.6) * long, w = wide * size * (1.15 - s * 0.17); x.lineTo(at + 2, -w); x.lineTo(at, -w * 0.5); }
          x.lineTo(long * (0.86 + size * 0.14), 0);
          for (let s = 4; s >= 1; s--) { const at = (s / 4.6) * long, w = wide * size * (1.15 - s * 0.17); x.lineTo(at, w * 0.5); x.lineTo(at + 2, w); }
          x.fill();
        }
        x.restore();
      }
    }
  }
  const t = new THREE.CanvasTexture(c); t.premultiplyAlpha = true; t.anisotropy = 4;
  return t;
}

/** The gate: a torii with snow on its roof, leaning back so that it reads from above, and the shadow it casts. Feet at 0, one unit tall. */
function torii(shared: Record<string, THREE.IUniform>) {
  const group = new THREE.Group(), body = new THREE.Group(), fading: THREE.Material[] = [];
  const paint = (color: string, roughness: number) => { const m = new THREE.MeshStandardMaterial({ color, roughness, transparent: true }); fading.push(m); return m; };
  const wood = paint('#5a3536', 0.6), snow = paint('#c3cadb', 1), stone = paint('#6d6a76', 0.95);
  const add = (geometry: THREE.BufferGeometry, material: THREE.Material, x = 0, y = 0, z = 0) => { const m = new THREE.Mesh(geometry, material); m.position.set(x, y, z); m.renderOrder = 1.5; body.add(m); return m; };
  // A lintel: its ends rise and are cut on a slant. A snowy one has an uneven top and no hard edge.
  const lintel = (reach: number, low: number, high: number, deep: number, rise: number, snowy = false) => {
    const s = new THREE.Shape(), n = snowy ? 90 : 40, up = (k: number) => rise * Math.abs(k) ** 2.4;
    for (let i = 0; i <= n; i++) { const k = (i / n) * 2 - 1; s[i ? 'lineTo' : 'moveTo'](k * reach, low + up(k)); }
    for (let i = n; i >= 0; i--) { const k = (i / n) * 2 - 1; s.lineTo(k * (reach + 0.03), high + up(k) + (snowy ? 0.05 * (fbm(k * 7 + 30, 8, 3) - 0.5) : 0)); }
    const g = new THREE.ExtrudeGeometry(s, { depth: deep, bevelEnabled: true, bevelSize: snowy ? 0.02 : 0.008, bevelThickness: snowy ? 0.03 : 0.008, bevelSegments: snowy ? 5 : 2, steps: snowy ? 10 : 1 }); g.translate(0, 0, -deep / 2);
    if (!snowy) return g;
    g.deleteAttribute('uv'); g.deleteAttribute('normal');
    const soft = mergeVertices(g, 0.002), at = soft.attributes.position;
    for (let i = 0; i < at.count; i++) { const x = at.getX(i), y = at.getY(i), z = at.getZ(i); at.setY(i, y + 0.03 * (fbm(x * 9 + 20, z * 9 + 20, 3) - 0.45)); at.setZ(i, z + 0.018 * (fbm(x * 7 + 60, y * 9 + 60, 3) - 0.45)); }
    soft.computeVertexNormals();
    return soft;
  };
  for (const side of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.05, 0.064, 1.02, 20), wood, side * 0.5, 0.51).rotation.z = side * 0.06;
    add(new THREE.CylinderGeometry(0.085, 0.1, 0.09, 20), stone, side * 0.53, 0.045);
  }
  add(new THREE.BoxGeometry(1.36, 0.075, 0.07), wood, 0, 0.74);
  add(new THREE.BoxGeometry(0.13, 0.2, 0.05), wood, 0, 0.88);
  add(lintel(0.8, 0.98, 1.05, 0.12, 0.05), wood); add(lintel(0.92, 1.05, 1.13, 0.2, 0.08), wood); add(lintel(0.92, 1.15, 1.19, 0.2, 0.085, true), snow);
  // The way through: fire that turns, and thins out into its own glow so that no edge shows
  const door = new THREE.ShaderMaterial({
    uniforms: { grain: shared.grain, time: shared.time, lit: { value: 0 } }, transparent: true, premultipliedAlpha: true, depthWrite: false,
    vertexShader: 'varying vec2 u; void main(){ u=uv*2.-1.; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 u; uniform sampler2D grain; uniform float time; uniform float lit;
      void main(){
        vec2 q=u*vec2(1.45,1.28); float r=length(q), a=atan(q.y,q.x)/6.28318+r*.42-time*.03;
        float fire=textureLod(grain,vec2(a*2.,r*.34+time*.03),1.).r*.7+textureLod(grain,vec2(a*4.+r,r*.7+time*.05),1.).r*.4;
        float edge=1.-smoothstep(.55,1.,max(abs(u.x),abs(u.y)));
        float heat=exp(-r*r*2.2)*1.15+(fire-.55)*.9*exp(-r*r*.7);
        float body=smoothstep(.02,.62,heat), glow=exp(-r*r*1.5);
        vec3 c=mix(vec3(.62,.03,.03),vec3(1.,.17,.12),smoothstep(.1,.6,heat)); c=mix(c,vec3(1.,.60,.42),smoothstep(.6,1.,heat)); c=mix(c,vec3(1.,.94,.86),smoothstep(.95,1.35,heat));
        gl_FragColor=vec4(c*body+vec3(.55,.05,.04)*glow*(1.-body),body*.92)*edge*lit;
      }`,
  });
  add(new THREE.PlaneGeometry(1.56, 1), door, 0, 0.4, -0.05).renderOrder = 1.4;
  body.rotation.x = -0.95; body.position.y = 0.05;
  // Moonlight from the north-west, like the rest of the land, and the red of the door on the wood
  const moon = new THREE.DirectionalLight('#dfe8ff', 2.6); moon.position.set(-3, 3.4, -0.9);
  const glow = new THREE.PointLight('#ff3a30', 0.5, 0, 1.6); glow.position.set(0, 0.35, 0.3); body.add(glow);
  group.add(body, moon, new THREE.HemisphereLight('#aab4d8', '#4a1a20', 1.1));

  const c = document.createElement('canvas'); c.width = c.height = 512;
  const x = c.getContext('2d')!; x.setTransform(150, 0, 105, 82, 200, 130); x.filter = 'blur(3px)'; x.fillStyle = '#06040c';
  for (const s of [-1, 1]) x.fillRect(s * 0.5 - 0.055, 0, 0.11, 1);
  x.fillRect(-0.68, 0.7, 1.36, 0.08); x.beginPath(); x.moveTo(-0.92, 1.12); x.quadraticCurveTo(0, 0.95, 0.92, 1.12); x.lineTo(0.95, 1.27); x.quadraticCurveTo(0, 1.1, -0.95, 1.27); x.fill();
  const dark = new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(c), transparent: true, depthWrite: false });
  const shadow = new THREE.Mesh(new THREE.PlaneGeometry(512 / 150, 512 / 150).rotateX(-Math.PI / 2), dark); shadow.position.set(56 / 150, 0, 126 / 150); shadow.renderOrder = 1.2; group.add(shadow);
  return { group, light: (k: number) => { group.visible = k > 0; fading.forEach((m) => { m.opacity = k; }); dark.opacity = 0.85 * k; door.uniforms.lit.value = k; } };
}

const COMMON = /* glsl */ `
uniform sampler2D grain; uniform vec4 clear[${MAX}]; uniform float time;
/** 1 where an episode has lifted the fog. */
float known(vec2 p){ float k=0.; float e=texture2D(grain,p*.11).r-.5+.4*(texture2D(grain,p*.37).r-.5);
  for(int i=0;i<${MAX};i++){ float r=clear[i].z*clear[i].w; if(r>0.) k+=pow(max(0.,1.-.5*pow(distance(p,clear[i].xy)/r,2.)),2.); } return smoothstep(.16,.42,k+e*.35); }
`;

function sprite(color: string, size: number, opacity: number) {
  const c = document.createElement('canvas'); c.width = c.height = 64;
  const x = c.getContext('2d')!, g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
  g.addColorStop(0, '#fff'); g.addColorStop(0.3, '#ffffff70'); g.addColorStop(1, '#fff0'); x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending })); s.scale.setScalar(size);
  return s;
}

export function mountMap(host: HTMLElement, spots: Spot[], pick: (spot: Spot | null) => void): MapScene {
  const renderer = new THREE.WebGLRenderer({ antialias: true });
  const token = (name: string) => getComputedStyle(host).getPropertyValue(name).trim(); // colours come from tokens.css
  renderer.setClearColor(token('--black'));
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.prepend(renderer.domElement);
  const small = innerWidth < 821, calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(32, 1, 0.1, 80);
  const land = survey(small ? 384 : 640);
  const clear = Array.from({ length: MAX }, () => new THREE.Vector4());
  const shared = { grain: { value: grain() }, clear: { value: clear }, time: { value: 0 }, slide: { value: 0 }, land: { value: land.map }, scar: { value: new THREE.Vector2(...SCAR) } };

  // Ground
  scene.add(new THREE.Mesh(new THREE.PlaneGeometry(SIZE, SIZE).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: shared,
    vertexShader: 'varying vec2 p; void main(){ p=position.xz; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }',
    fragmentShader: `varying vec2 p; uniform sampler2D land; uniform vec2 scar; ${COMMON}
      /** The survey, smoothed so its lines stay round up close. */
      vec4 smooth4(vec2 at){
        float n=float(textureSize(land,0).x); vec2 q=at*n-.5, f=fract(q); q-=f;
        vec2 a=(1.-f)*(1.-f)*(1.-f)/6., d=f*f*f/6., b=2./3.-f*f*(1.-f*.5), e=1.-a-b-d, l=a+b, m=e+d, u=(q-.5+b/l)/n, v=(q+1.5+d/m)/n;
        return (texture2D(land,vec2(u.x,u.y))*l.x+texture2D(land,vec2(v.x,u.y))*m.x)*l.y+(texture2D(land,vec2(u.x,v.y))*l.x+texture2D(land,vec2(v.x,v.y))*m.x)*m.y;
      }
      void main(){
        vec4 s=smooth4(p/${SIZE}.+.5); float y=s.r;
        float g1=texture2D(grain,p*.9).r-.5, g2=texture2D(grain,p*3.1).r-.5;
        vec2 e=vec2(.004,0.); vec2 micro=vec2(texture2D(grain,p*2.2+e.xy).r-texture2D(grain,p*2.2-e.xy).r,texture2D(grain,p*2.2+e.yx).r-texture2D(grain,p*2.2-e.yx).r);
        float slope=length(s.gb);
        vec3 n=normalize(vec3(-s.g,1.,-s.b)-vec3(micro.x,0.,micro.y)*(1.2+2.*slope));
        float sun=max(0.,dot(n,normalize(vec3(-.78,.55,-.45))))*s.a, sky=.5+.5*n.y;
        float brink=min(min(texture2D(land,(p+vec2(.09,0.))/${SIZE}.+.5).r,texture2D(land,(p-vec2(.09,0.))/${SIZE}.+.5).r),min(texture2D(land,(p+vec2(0.,.09))/${SIZE}.+.5).r,texture2D(land,(p-vec2(0.,.09))/${SIZE}.+.5).r));
        brink=smoothstep(-.12,-.3,brink); // snow holds to the very edge of the cliffs
        float bare=smoothstep(.62,1.05,slope+g1*.7+g2*.4)*(1.-brink);
        n=normalize(mix(n,vec3(0.,1.,0.),brink)); sun=mix(sun,max(sun,.4),brink);
        vec3 snow=mix(vec3(.60,.67,.80),vec3(.93,.94,.97),.5+g1), rock=vec3(.17,.155,.17)*(1.+1.3*g2+.5*g1);
        vec3 col=mix(snow,rock,bare); float r=distance(p,scar), pulse=1.+.12*sin(time*2.1);
        // The canyon: cliffs of blue ice, black water far below
        float cliff=smoothstep(.02,-.07,y)*step(1.,r), depth=clamp(y/${WATER.toFixed(2)},0.,1.), water=smoothstep(${(WATER + 0.42).toFixed(2)},${(WATER - 0.06).toFixed(2)},y+.22*(texture2D(grain,p*.55).r-.5))*cliff; // the ice sinks slowly into the dark
        float ribs=texture2D(grain,vec2(p.y*1.5+p.x*.3,y*.10)).r-.5, fine=texture2D(grain,vec2(p.y*5.+p.x,y*.22)).r-.5; // streaks run from the rim down to the water
        vec3 ice=mix(vec3(.40,.84,.92),vec3(.01,.17,.27),smoothstep(0.,.95,depth))*(1.+2.1*ribs+1.5*fine);
        // The crater: burnt earth around a red heart
        float burnt=smoothstep(.92+.35*g1,.70,r);
        col=mix(col,vec3(.15,.125,.115)*(1.+1.2*g1+1.2*g2),burnt*.95);
        vec3 c=col*(sun*vec3(1.02,.90,.84)+sky*vec3(.17,.20,.29));
        c=mix(c,ice*(.55+.55*sun),cliff);
        float wave=texture2D(grain,p*vec2(1.3,2.6)+vec2(time*.006,time*.011)).r-.5, glint=texture2D(grain,p*vec2(3.1,6.)-vec2(time*.012,0.)).r-.5;
        c=mix(c,vec3(.012,.085,.13)*(1.+1.2*wave)+vec3(.05,.13,.17)*max(0.,wave*.8+glint*1.3)*1.6,water);
        // The frozen river, then the falls: ice that breaks and drops into the dark
        float lip=p.y+.35*(texture2D(grain,vec2(p.x*.9,.7)).r-.5), river=cliff*smoothstep(${(FALLS + 0.04).toFixed(2)},${(FALLS - 0.1).toFixed(2)},lip);
        float crack=smoothstep(.035,.0,abs(texture2D(grain,p*vec2(.42,.34)).r-.5))+.6*smoothstep(.03,.0,abs(texture2D(grain,p*vec2(.9,1.1)+.4).r-.48));
        c=mix(c,mix(vec3(.20,.40,.52),vec3(.62,.76,.84),smoothstep(.3,.7,texture2D(grain,p*.35+.2).r))*(.85+.5*g2)+vec3(.35,.38,.4)*crack,river*.85);
        float thread=texture2D(grain,vec2(p.x*1.9,p.y*.18)).r-.5, drop=cliff*smoothstep(${(FALLS - 0.14).toFixed(2)},${(FALLS + 0.02).toFixed(2)},lip)*smoothstep(${(FALLS + 0.75).toFixed(2)},${(FALLS + 0.05).toFixed(2)},lip+1.1*thread);
        c=mix(c,vec3(.66,.88,.95)*(.85+.9*thread),drop*.85);
        float gate=distance(p,vec2(${DOOR})); c+=vec3(1.,.10,.08)*pulse*(.42*exp(-gate*gate*5.)*(.35+col)+.06*exp(-gate*1.4)*col)*(1.-cliff);
        c+=vec3(1.,.10,.08)*pulse*(.55*exp(-r*r*2.6)*(.35+col)+.55*exp(-r*r*26.)+.10*exp(-r*.9)*col)*(1.-cliff);
        // Drawn like a surveyor's map: contour lines and a faint grid
        float level=y*14., soft=smoothstep(.9,.3,fwidth(level)), line=soft*(1.-smoothstep(.0,1.3,abs(fract(level-.5)-.5)/fwidth(level))), major=soft*(1.-smoothstep(.0,1.6,abs(fract(level/5.-.5)-.5)/fwidth(level/5.)));
        float halfway=smoothstep(.22,.08,fwidth(level))*(1.-smoothstep(.0,1.1,abs(fract(level)-.5)/fwidth(level))); // finer lines appear up close
        // Every level is the edge of a sheet laid on the one below: lit towards the sun, casting a shadow away from it
        float run=14.*max(slope,.03), up=fract(level), facing=dot(-s.gb/max(slope,.001),vec2(-.87,-.5)), firm=smoothstep(.10,.24,slope), ground=soft*(1.-burnt)*(1.-cliff); // flat snow keeps no edge
        float shade=smoothstep(.13,0.,(1.-up)/run)*smoothstep(-.1,.8,-facing)*firm, shine=smoothstep(.05,0.,up/run)*smoothstep(0.,.9,facing)*firm;
        c*=mix(1.,.90+.30*smoothstep(-.1,1.5,y),ground)*(1.-.62*shade*ground)*(1.+.55*shine*ground);
        vec2 q=abs(fract(p/2.-.5)-.5)/fwidth(p/2.), sq=abs(fract(p*2.-.5)-.5)/fwidth(p*2.); float grid=1.-min(min(q.x,q.y),1.);
        float small=(1.-min(min(sq.x,sq.y),1.))*smoothstep(.02,.008,fwidth(p.x)); // a finer grid up close
        float cross=(1.-smoothstep(.6,1.6,min(q.x,q.y)))*(1.-smoothstep(6.,8.,max(q.x,q.y))); // a mark where the lines meet
        c=vec3(.055,.03,.036)*(1.-cliff)+c*mix(.46,.9,max(cliff,burnt));
        c+=vec3(.72,.64,.65)*(line*(.17+.20*max(0.,facing))*firm+major*.42*firm+halfway*.07*firm)*(1.-burnt)*(1.-cliff)+vec3(1.)*(grid*.07+small*.025+cross*.45*(1.-burnt))*(1.-cliff);
        float k=known(p); c=mix(c*vec3(.10,.055,.065),c,k);
        gl_FragColor=vec4(pow(c,vec3(.92)),1.);
      }`,
  })));

  // Fog: thin sheets stacked above everything no episode has shown yet
  const sheets = small ? 9 : 15;
  const shroud = new THREE.InstancedMesh(new THREE.PlaneGeometry(SIZE * 1.7, SIZE * 1.7).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...shared, sheets: { value: sheets } }, transparent: true, depthWrite: false,
    vertexShader: 'attribute float layer; varying vec3 w; varying float l; void main(){ l=layer; w=(instanceMatrix*vec4(position,1.)).xyz; gl_Position=projectionMatrix*modelViewMatrix*vec4(w,1.); }',
    fragmentShader: `varying vec3 w; varying float l; uniform float sheets; uniform float slide; ${COMMON}
      void main(){
        vec2 p=w.xz; float k=known(p); if(k>.995) discard;
        p.x+=slide; // every world has its own mist
        float a=texture2D(grain,p*.055+vec2(time*.0022,l*.05)).r, b=texture2D(grain,p*.17-vec2(time*.004,l*.07)).r;
        float body=a*.66+b*.46, top=smoothstep(l*.62+.10,l*.62+.34,body);
        float edge=smoothstep(20.,11.,length(w.xz)), alpha=top*(1.-k)*edge*(7./sheets);
        vec3 c=mix(vec3(.03,.012,.018),vec3(.50,.36,.39),pow(l,1.25)*smoothstep(.34,.72,body))*mix(1.,.55,smoothstep(3.,11.,length(w.xz)));
        c+=vec3(.55,.06,.06)*smoothstep(.02,.6,k)*(1.-k)*.55; // the edge of the known land glows
        gl_FragColor=vec4(c,clamp(alpha,0.,1.));
      }`,
  }), sheets);
  const layers = new Float32Array(sheets);
  for (let i = 0; i < sheets; i++) { layers[i] = i / (sheets - 1); shroud.setMatrixAt(i, new THREE.Matrix4().makeTranslation(0, 0.12 + layers[i] * 1.35, 0)); }
  shroud.geometry.setAttribute('layer', new THREE.InstancedBufferAttribute(layers, 1)); shroud.frustumCulled = false; shroud.renderOrder = 2;
  scene.add(shroud);

  // The forest, closing around the crater
  const seats: number[][] = [], want = small ? 4400 : 8000;
  for (let i = 0; i < 65536 && seats.length < want; i++) {
    const x = (table[i] - 0.5) * 14, z = (table[(i * 3 + 11) % 65536] - 0.5) * 11, y = land.at(x, z);
    if (table[(i * 7 + 5) % 65536] > wood(x, z) || Math.hypot(x - SCAR[0], z - SCAR[1]) < 0.92 || y < 0.02 || y > 0.75 || Math.abs(land.at(x + 0.06, z) - y) > 0.06) continue;
    seats.push([x, z, 0.75 + table[(i * 13) % 65536] * 0.75]);
  }
  seats.sort((a, b) => a[1] - b[1]); // the nearer trees cover the farther ones
  const pines = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.2, 0.2).rotateX(-Math.PI / 2), new THREE.ShaderMaterial({
    uniforms: { ...shared, firs: { value: firs() } }, transparent: true, premultipliedAlpha: true, depthWrite: false,
    vertexShader: 'attribute float kind; varying vec2 u; varying vec2 p; void main(){ u=(uv+vec2(mod(kind,4.),floor(kind/4.)))/4.; vec4 w=instanceMatrix*vec4(position,1.); p=w.xz; gl_Position=projectionMatrix*viewMatrix*w; }',
    fragmentShader: `varying vec2 u; varying vec2 p; uniform sampler2D firs; uniform vec2 scar; ${COMMON}
      void main(){ float k=known(p); if(k<.03) discard; vec4 c=texture2D(firs,u); float r=distance(p,scar), deep=smoothstep(2.6,1.,distance(p,vec2(${TUSK})));
        c.rgb*=mix(vec3(1.),vec3(.62,.74,.66),deep); // Tuskwood is darker, and green
        c.rgb=c.rgb*mix(vec3(.86,.82,.88),vec3(1.05,.62,.62),exp(-r*r*.8))+vec3(.42,.03,.03)*exp(-r*1.3)*c.a; gl_FragColor=vec4(c.rgb*mix(.1,1.,k),c.a); }`,
  }), seats.length);
  pines.geometry.setAttribute('kind', new THREE.InstancedBufferAttribute(new Float32Array(seats.map((_, i) => Math.floor(table[(i * 5 + 3) % 65536] * 16))), 1));
  pines.renderOrder = 1;
  const place = new THREE.Object3D();
  seats.forEach(([x, z, s], i) => { place.position.set(x, 0.01, z); place.scale.setScalar(s); place.updateMatrix(); pines.setMatrixAt(i, place.matrix); });
  scene.add(pines);

  const gate = torii(shared);
  gate.group.scale.setScalar(0.56); gate.group.position.set(DOOR[0], 0.02, DOOR[1] + 0.2); scene.add(gate.group);

  // The lights seen from above: the one that opened the land, and the one behind the gate
  const light = ([[SCAR, token('--beam'), 1.7, 0.75], [SCAR, token('--white'), 0.34, 1], [DOOR, token('--beam'), 1.5, 0.22]] as const).map(([at, color, size, power]) => { const s = sprite(color, size, 0); s.position.set(at[0], 0.1, at[1]); s.renderOrder = 3; scene.add(s); return { m: s.material as THREE.SpriteMaterial, power, at }; });

  // Camera: `to` is where it is asked to go, `now` where it is
  camera.up.set(0, 0, -1); // straight above, north at the top
  let w = 1, h = 1, wide = 17;
  const to = { x: 0.1, z: -0.3, far: 17 }, now = { ...to, far: 25 };
  const shown = new Map<Spot, number>(), clock = new THREE.Timer(), at = new THREE.Vector3();
  const lift = () => (h < 1 ? 0 : small || w < 700 ? 0.13 : 0.04); // room for the text below

  function frame() {
    clock.update();
    const dt = Math.min(0.2, clock.getDelta()), ease = calm ? 1 : 1 - Math.exp(-dt * 3.4), t = calm ? 0 : clock.getElapsed();
    for (const key of ['x', 'z', 'far'] as const) now[key] += (to[key] - now[key]) * ease;
    shared.time.value = t;
    let slot = 0;
    for (const [spot, k] of shown) { const next = calm ? 1 : Math.min(1, k + dt / 2.6); shown.set(spot, next); if (slot < MAX) clear[slot++].set(spot.x, spot.z, spot.clear, 1 - (1 - next) ** 3); }
    const lit = (c: readonly number[]) => { for (const [s, k] of shown) if (from([...c], s.x, s.z) < 0.5) return k; return 0; }; // a light comes on with its place
    gate.light(lit(GATE));
    light.forEach(({ m, power, at }) => { m.opacity = lit(at) * power * (0.88 + 0.12 * Math.sin(t * 2.1)); });
    camera.position.set(now.x, now.far, now.z);
    camera.lookAt(now.x, 0, now.z);
    camera.setViewOffset(w, h, 0, h * lift(), w, h);
    renderer.render(scene, camera);
    for (const s of spots) {
      at.set(s.x, 0, s.z).project(camera);
      const x = ((at.x + 1) / 2) * w, y = ((1 - at.y) / 2) * h, on = (shown.get(s) ?? 0) > 0.45 && x > 16 && x < w - 16 && y > 96 && y < h - 16; // clear of the menu
      s.button.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
      s.button.classList.toggle('on', on);
    }
  }

  const bound = () => { const r = Math.hypot(to.x, to.z), max = 7; if (r > max) { to.x *= max / r; to.z *= max / r; } to.far = Math.min(wide, Math.max(4.5, to.far)); };
  new ResizeObserver(() => {
    w = host.clientWidth; h = host.clientHeight; if (!w || !h) return;
    camera.aspect = w / h; const before = wide;
    wide = Math.max(20.5, Math.min(36, 21 / Math.min(1.15, camera.aspect)));
    if (to.far >= before - 0.01 || to.far > wide) to.far = wide;
    renderer.setPixelRatio(Math.min(small ? 1.75 : 2, devicePixelRatio)); renderer.setSize(w, h); camera.updateProjectionMatrix(); frame();
  }).observe(host);
  new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? frame : null)).observe(host);

  // One finger or the mouse moves the map, two fingers or the wheel zoom
  const fingers = new Map<number, { x: number; y: number }>(); let moved = 0, spread = 0;
  const canvas = renderer.domElement;
  canvas.addEventListener('pointerdown', (e) => { canvas.setPointerCapture(e.pointerId); fingers.set(e.pointerId, { x: e.clientX, y: e.clientY }); if (fingers.size === 1) moved = 0; spread = 0; });
  canvas.addEventListener('pointermove', (e) => {
    const last = fingers.get(e.pointerId); if (!last) return;
    const dx = e.clientX - last.x, dy = e.clientY - last.y, unit = ((2 * Math.tan((camera.fov * Math.PI) / 360) * now.far) / h) / fingers.size;
    moved += Math.abs(dx) + Math.abs(dy); last.x = e.clientX; last.y = e.clientY;
    to.x -= dx * unit; to.z -= dy * unit;
    if (fingers.size === 2) { const [a, b] = [...fingers.values()], s = Math.hypot(a.x - b.x, a.y - b.y); if (spread) to.far *= spread / s; spread = s; }
    bound();
  });
  for (const type of ['pointerup', 'pointercancel'] as const) canvas.addEventListener(type, (e) => { if (!fingers.delete(e.pointerId)) return; spread = 0; if (type === 'pointerup' && !fingers.size && moved < 6) pick(null); });
  canvas.addEventListener('wheel', (e) => { if (e.deltaY > 0 && to.far >= wide - 0.01) return; e.preventDefault(); to.far *= Math.exp(Math.max(-60, Math.min(60, e.deltaY)) * 0.004); bound(); }, { passive: false }); // fully zoomed out, the wheel scrolls the page again

  return {
    focus(spot) { if (spot) { to.x = spot.x; to.z = spot.z; to.far = Math.min(wide, w < 700 ? 12 : 8.5); } else { to.x = 0.1; to.z = -0.3; to.far = wide; } bound(); },
    travel(world) { shared.slide.value = world * 9; this.focus(null); Object.assign(now, to, { far: wide * 1.25 }); }, // called while the screen is black; the new world then comes closer
    zoom(factor) { to.far *= factor; bound(); },
    reveal(spot) { if (!shown.has(spot)) shown.set(spot, calm ? 1 : 0); },
  };
}
