import * as THREE from 'three';

export type PlanetKind = 'ice';
export interface Planet { group: THREE.Group; tick: (t: number) => void }

const up = new THREE.Vector3(0, 1, 0);

/** Gradient noise shared by every surface. */
const NOISE = /* glsl */ `
vec3 hash(vec3 p){ p=fract(p*vec3(.1031,.1030,.0973)); p+=dot(p,p.yxz+33.33); return fract((p.xxy+p.yxx)*p.zyx)*2.-1.; }
float noise(vec3 p){
  p+=57.; vec3 i=floor(p), f=fract(p), u=f*f*f*(f*(f*6.-15.)+10.);
  #define G(o) dot(hash(i+o),f-o)
  return 1.25*mix(mix(mix(G(vec3(0,0,0)),G(vec3(1,0,0)),u.x),mix(G(vec3(0,1,0)),G(vec3(1,1,0)),u.x),u.y),
             mix(mix(G(vec3(0,0,1)),G(vec3(1,0,1)),u.x),mix(G(vec3(0,1,1)),G(vec3(1,1,1)),u.x),u.y),u.z);
}
float fbm(vec3 p,int n){ float a=.5,s=0.; for(int i=0;i<8;i++){ if(i>=n) break; s+=a*noise(p); p=p*2.03+vec3(17.1,3.7,9.2); a*=.5; } return s; }
float ridges(vec3 p,int n){ float a=.55,s=0.,w=1.; for(int i=0;i<8;i++){ if(i>=n) break; float r=1.-abs(noise(p))*1.5; r=max(r,0.); r*=r; s+=a*r*w; w=clamp(r*1.6,0.,1.); p=p*2.07+vec3(5.3,11.9,2.1); a*=.5; } return s; }
`;

/** The Frozen Reach: `height` shapes the land, `paint` colours it from slope, depth and distance to the impact. */
const ICE = /* glsl */ `
uniform vec3 crater;
float cut, wall, fissure, blast, burn, veins;
float height(vec3 p){
  // Mountain chains rising out of wind-worn plains
  float chains=smoothstep(-.05,.42,fbm(p*1.7+vec3(4.,1.,7.),3)+.1);
  vec3 warp=vec3(noise(p*2.5+3.),noise(p*2.5+11.),noise(p*2.5+23.))*.22;
  float h=.014*fbm(p*1.8,4)+.062*chains*ridges(p*3.1+warp,8)+.004*fbm(p*11.,5);
  h+=.0011*noise(vec3(p.x*18.,p.y*70.,p.z*18.)+4.*warp)*(1.-chains);

  // The canyon: a wandering split with ragged walls that narrows to nothing at both ends
  float c=p.x+.1-.36*noise(vec3(p.y*1.35,3.1,.7))-.13*fbm(p*3.6,3)-.045*fbm(p*13.,4);
  float front=smoothstep(.0,.4,p.z), w=(.05+.032*noise(vec3(p.y*3.2,9.,1.)))*smoothstep(.9,.35,abs(p.y+.04))*front;
  float k=abs(c)/max(w,.0004);
  cut=(1.-smoothstep(.62,1.02,k))*step(.0005,w);
  wall=(1.-smoothstep(.95,1.5,k))*step(.0005,w);
    float side=c<0.?3.7:0., branch=abs(noise(vec3(p.y*5.5+abs(c)*(c<0.?3.4:-2.6)+.5*fbm(p*9.,4),abs(c)*2.2+side,side)));
  fissure=smoothstep(.36,.02,abs(c))*front*(1.-smoothstep(.0,.004+.03*smoothstep(.36,.0,abs(c)),branch))*smoothstep(.8,.5,abs(p.y));
  h=mix(h,.006+.15*h,wall*.6);
  h-=.082*cut+.011*fissure*(1.-cut);
  h+=cut*.012*fbm(p*22.,4);

  // The impact
  vec3 e=normalize(cross(crater,vec3(0,1,0))), g=cross(crater,e);
  vec2 q=vec2(dot(p,e),dot(p,g)); float ang=atan(q.y,q.x); vec3 ring=vec3(cos(ang),sin(ang),0.);
  float a=acos(clamp(dot(p,crater),-1.,1.));
  float r=a/(.12*(1.+.3*noise(ring*2.4+2.)+.12*noise(ring*8.)));
  veins=(1.-smoothstep(.0,.075,abs(noise(ring*4.2+vec3(0,0,r*.9)+.5*noise(p*24.)))))*smoothstep(2.3,.5,r);
  h=mix(h,-.026*(1.-r*r*.8)+.004*fbm(p*30.,4),1.-smoothstep(.75,1.2,r));
  h+=.013*exp(-pow((r-1.12)*4.5,2.))*(1.+.6*noise(ring*6.));
  h-=.006*veins;
  burn=1.-smoothstep(.75,2.1+1.3*noise(ring*7.)+.7*noise(ring*19.),r+.35*fbm(p*18.,3));
  blast=exp(-r*r*7.);
  return h;
}
vec3 paint(vec3 p,vec3 n,float h,out float rough,out float glow){
  float slope=1.-dot(n,p), grain=fbm(p*26.,5), fine=noise(p*150.);
  vec3 snow=mix(vec3(.50,.58,.70),vec3(.80,.82,.85),smoothstep(-.012,.02,h+.02*grain));
  vec3 rock=mix(vec3(.055,.05,.055),vec3(.17,.145,.14),.5+grain+.25*fine);
  float bare=smoothstep(.075,.2,slope+.12*grain);
  vec3 c=mix(snow,rock,bare); rough=mix(.72,.95,bare);
  // Forests, seen from orbit as a dark, broken grain on the lower ground
  float woods=smoothstep(.02,.2,fbm(p*3.4+31.,4))*(1.-smoothstep(.012,.03,h))*(1.-smoothstep(.04,.1,slope))*smoothstep(-.12,.35,fine+1.2*noise(p*62.));
  c=mix(c,vec3(.035,.05,.048),woods*.8*(1.-wall));
  float basin=smoothstep(.0,-.011,h+.004*grain)*(1.-bare); c=mix(c,vec3(.34,.56,.66)*(.85+.4*grain),basin*.6); rough=mix(rough,.42,basin);
  // Blue ice: layered in the walls, black water at the bottom
  float strata=.5+.5*sin(h*900.+6.*grain);
  vec3 ice=mix(vec3(.02,.17,.24),vec3(.22,.62,.70),smoothstep(-.08,.0,h))*(.7+.45*strata);
  c=mix(c,ice,smoothstep(.02,.25,cut)); c=mix(c,vec3(.10,.42,.52),fissure*.85*(1.-cut));
  float water=smoothstep(.93,1.,cut); c=mix(c,vec3(.004,.02,.03),water);
  rough=mix(rough,.34,max(cut,fissure*.6)); rough=mix(rough,.16,water);
  // Scorched ground with embers in the cracks
  c=mix(c,vec3(.028,.022,.022)*(1.+1.2*grain),burn*.94); rough=mix(rough,.92,burn);
  glow=clamp(veins*smoothstep(1.,.15,1.-burn)*smoothstep(-.03,-.002,-abs(h))*.8+blast,0.,1.);
  return c;
}
`;

/**
 * Runs a surface once on the GPU and keeps it as textures, so drawing it afterwards is cheap even on phones.
 * Height goes first, packed in 24 bits; colour and slope are then read from it in a second pass.
 */
function bake(renderer: THREE.WebGLRenderer, surface: string, uniforms: Record<string, THREE.IUniform>) {
  const wide = Math.min(renderer.capabilities.maxTextureSize, innerWidth < 821 ? 2048 : 4096);
  const quad = new THREE.Mesh<THREE.PlaneGeometry, THREE.Material>(new THREE.PlaneGeometry(2, 2)), scene = new THREE.Scene().add(quad), camera = new THREE.Camera();
  quad.frustumCulled = false;
  const smooth = { depthBuffer: false, wrapS: THREE.RepeatWrapping, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, anisotropy: 8 } as const;
  const pass = (target: THREE.WebGLRenderTarget, body: string) => {
    quad.material = new THREE.RawShaderMaterial({
      glslVersion: THREE.GLSL3, uniforms, blending: THREE.NoBlending, depthTest: false,
      vertexShader: 'in vec3 position; in vec2 uv; out vec2 vUv; void main(){ vUv=uv; gl_Position=vec4(position.xy,0.,1.); }',
      fragmentShader: `precision highp float; precision highp int; in vec2 vUv; uniform sampler2D packed;
        float unpack(vec4 c){ return dot(c.rgb,vec3(1.,1./255.,1./65025.))*.5-.25; }
        ${body}`,
    });
    renderer.setRenderTarget(target); renderer.render(scene, camera); renderer.setRenderTarget(null);
    quad.material.dispose();
    return target;
  };
  const place = 'float u=vUv.x*6.28318531, v=(1.-vUv.y)*3.14159265; vec3 p=vec3(-cos(u)*sin(v),cos(v),sin(u)*sin(v));';

  const packed = pass(new THREE.WebGLRenderTarget(wide, wide / 2, { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }), `
    out vec4 o; ${NOISE} ${surface}
    void main(){ ${place} vec3 e=fract((height(p)*2.+.5)*vec3(1.,255.,65025.)); e-=e.yzz*vec3(1./255.,1./255.,0.); o=vec4(e,1.); }`);
  uniforms.packed = { value: packed.texture };

  const look = new THREE.WebGLRenderTarget(wide, wide / 2, { ...smooth, count: 2 });
  look.textures[1].type = THREE.HalfFloatType;
  pass(look, `
    layout(location=0) out vec4 color; layout(location=1) out vec4 normal; ${NOISE} ${surface}
    float at(ivec2 q){ ivec2 s=textureSize(packed,0); return unpack(texelFetch(packed,ivec2((q.x+s.x)%s.x,clamp(q.y,0,s.y-1)),0)); }
    void main(){ ${place}
      ivec2 q=ivec2(gl_FragCoord.xy); float px=6.28318531/float(textureSize(packed,0).x);
      int k=int(clamp(1./max(sin(v),.01),1.,64.));
      float dx=(at(q+ivec2(k,0))-at(q-ivec2(k,0)))/(2.*float(k)*px*max(sin(v),.01)), dy=(at(q+ivec2(0,1))-at(q-ivec2(0,1)))/(2.*px);
      vec3 n=normalize(p-1.2*(vec3(sin(u),0.,cos(u))*dx+vec3(cos(u)*cos(v),sin(v),-sin(u)*cos(v))*dy));
      float rough, glow, h=height(p); vec3 c=paint(p,n,h,rough,glow);
      // Colour is stored as its square root to keep the darks clean in 8 bits; alpha holds what does not glow.
      color=vec4(sqrt(clamp(c,0.,1.)),1.-glow); normal=vec4(n*.5+.5,rough);
    }`);

  const relief = pass(new THREE.WebGLRenderTarget(1024, 512, { ...smooth, type: THREE.HalfFloatType }), 'out vec4 o; void main(){ o=vec4(vec3(unpack(texture(packed,vUv))),1.); }');
  packed.dispose(); quad.geometry.dispose();
  return { color: look.textures[0], normal: look.textures[1], height: relief.texture };
}

export function glowSprite(color: string, size: number, opacity = 1) {
  const c = document.createElement('canvas'); c.width = c.height = 128;
  const x = c.getContext('2d')!, g = x.createRadialGradient(64, 64, 0, 64, 64, 64);
  g.addColorStop(0, '#fff'); g.addColorStop(0.25, '#ffffff80'); g.addColorStop(0.55, '#ffffff22'); g.addColorStop(1, '#fff0');
  x.fillStyle = g; x.fillRect(0, 0, 128, 128);
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color, opacity, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  s.scale.setScalar(size);
  return s;
}

/** The column of red light from the film. */
function beam() {
  const g = new THREE.Group();
  const shaft = (r: number, color: string, power: number, alpha: number) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r * 1.15, r, 2.9, 32, 1, true).translate(0, 1.42, 0), new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
      uniforms: { c: { value: new THREE.Color(color) }, k: { value: 1 }, t: { value: 0 } },
      vertexShader: 'varying vec2 u; varying vec3 n; varying vec3 v; void main(){ u=uv; n=normalize(normalMatrix*normal); vec4 p=modelViewMatrix*vec4(position,1.); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
      fragmentShader: `uniform vec3 c; uniform float k; uniform float t; varying vec2 u; varying vec3 n; varying vec3 v;
        void main(){ float f=pow(abs(dot(normalize(n),v)),${power.toFixed(1)}); float flow=.86+.14*sin(u.y*26.+t*9.)*sin(u.y*11.+t*5.);
          gl_FragColor=vec4(c*k*flow, ${alpha.toFixed(2)}*f*pow(1.-u.y,1.7)); }`,
    }));
    g.add(m);
    return m.material as THREE.ShaderMaterial;
  };
  const shafts = [shaft(0.15, '#ff1420', 3.5, 0.32), shaft(0.055, '#ff2a30', 2.2, 0.85), shaft(0.016, '#fff0ea', 0.8, 1)];
  const flare = glowSprite('#ff3a34', 0.62, 0.85); flare.position.y = 0.04; g.add(flare);
  const light = new THREE.PointLight('#ff2a24', 1.1, 1.5, 1.7); light.position.y = 0.16; g.add(light);
  return { group: g, pulse: (t: number) => { const k = 1 + Math.sin(t * 2.3) * 0.1 + Math.sin(t * 7.1) * 0.04; shafts.forEach((m) => { m.uniforms.k.value = k; m.uniforms.t.value = t; }); light.intensity = 1.1 * k; } };
}

/** Thin air catching the light around the edge. */
function atmosphere(color: string, sun: THREE.Vector3) {
  return new THREE.Mesh(new THREE.SphereGeometry(1.055, 96, 64), new THREE.ShaderMaterial({
    side: THREE.BackSide, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    uniforms: { c: { value: new THREE.Color(color) }, sun: { value: sun.clone().normalize() } },
    vertexShader: 'varying vec3 n; varying vec3 w; varying vec3 v; void main(){ n=normalize(normalMatrix*normal); w=normalize(mat3(modelMatrix)*normal); vec4 p=modelViewMatrix*vec4(position,1.); v=normalize(-p.xyz); gl_Position=projectionMatrix*p; }',
    fragmentShader: 'uniform vec3 c; uniform vec3 sun; varying vec3 n; varying vec3 w; varying vec3 v; void main(){ float rim=pow(clamp(-dot(normalize(n),v)*2.6,0.,1.),2.2); gl_FragColor=vec4(c, rim*(.12+.75*smoothstep(-.35,.8,dot(normalize(w),sun)))); }',
  }));
}

const builders: Record<PlanetKind, (renderer: THREE.WebGLRenderer, sun: THREE.Vector3) => Planet> = {
  ice(renderer, sun) {
    const group = new THREE.Group(), crater = new THREE.Vector3(0.5, 0.5, 0.71).normalize();
    const maps = bake(renderer, ICE, { crater: { value: crater } });
    const ground = new THREE.MeshStandardMaterial({ map: maps.color, normalMap: maps.normal, normalMapType: THREE.ObjectSpaceNormalMap, displacementMap: maps.height, displacementScale: 0.6 });
    ground.onBeforeCompile = (s) => {
      s.fragmentShader = s.fragmentShader
        .replace('#include <map_fragment>', 'vec4 baked=texture2D(map,vMapUv); diffuseColor.rgb*=baked.rgb*baked.rgb;')
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor=texture2D(normalMap,vNormalMapUv).a;')
        .replace('#include <emissivemap_fragment>', `totalEmissiveRadiance+=vec3(1.,.09,.05)*2.6*(1.-baked.a);
          totalEmissiveRadiance+=vec3(.10,.12,.15)*pow(1.-clamp(dot(normalize(vNormal),normalize(vViewPosition)),0.,1.),3.5);`);
    };
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1, 640, 400), ground);
    mesh.castShadow = mesh.receiveShadow = true;
    const light = beam();
    light.group.position.copy(crater).multiplyScalar(0.98);
    light.group.quaternion.setFromUnitVectors(up, crater);
    group.add(mesh, atmosphere('#b9cbe0', sun), light.group);
    return { group, tick: light.pulse };
  },
};

export const createPlanet = (kind: PlanetKind, renderer: THREE.WebGLRenderer, sun: THREE.Vector3) => builders[kind](renderer, sun);
