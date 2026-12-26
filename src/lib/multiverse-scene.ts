import * as THREE from 'three';
import { createPlanet, glowSprite, type PlanetKind } from './planets';

/** Where planets sit around the first one: orbit radius, angle, height, size. Extra worlds continue on wider orbits. */
const SEATS = [[3.6, 0.45, -1.15, 0.52], [4.3, 2.75, -0.35, 0.62], [5.6, 4.1, 1.5, 0.95], [4.7, 6.1, 0.4, 0.5], [3.6, 2.0, -1.0, 0.36]];

/** Builds the map. `links` are the revealed worlds, in order. */
export function mountMultiverse(host: HTMLElement, links: HTMLAnchorElement[]) {
  const renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.shadowMap.enabled = true;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.prepend(renderer.domElement);

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(34, 1, 0.1, 80);
  const key = new THREE.DirectionalLight('#fff1e6', 3.6);
  key.position.set(-7.5, 4.6, 4.2); key.castShadow = true; key.shadow.mapSize.set(2048, 2048); key.shadow.radius = 5; key.shadow.normalBias = 0.012;
  Object.assign(key.shadow.camera, { left: -2.2, right: 2.2, top: 2.2, bottom: -2.2, near: 2, far: 18 });
  const back = new THREE.DirectionalLight('#ff2f3a', 1.5); back.position.set(6, 1.5, -6);
  scene.add(key, back, new THREE.HemisphereLight('#ffc9c4', '#2a0a12', 0.3));

  // Red mist and stars
  for (const [x, y, z, s, o, c] of [[-7, 2.5, -13, 17, 0.07, '#a80f22'], [7, -1.5, -14, 19, 0.06, '#8a0a1c'], [1, 4, -16, 15, 0.025, '#ff5a3c']] as const) {
    const mist = glowSprite(c, s, o); mist.position.set(x, y, z); scene.add(mist);
  }
  const spots = new Float32Array(700 * 3);
  for (let i = 0; i < 700; i++) { const u = Math.random() * 2 - 1, a = Math.random() * 6.283, s = Math.sqrt(1 - u * u), d = 18 + Math.random() * 16; spots.set([Math.cos(a) * s * d, u * d, Math.sin(a) * s * d], i * 3); }
  const dots = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(spots, 3));
  const dot = glowSprite('#fff', 1).material.map;
  const stars = new THREE.Points(dots, new THREE.PointsMaterial({ map: dot, color: '#ffd9d2', size: 0.42, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending }));
  scene.add(stars);

  const models = links.map((l) => createPlanet(l.dataset.planet as PlanetKind, renderer, key.position));
  const planets = models.map((planet, i) => {
    const seat = SEATS[(i - 1) % SEATS.length], lap = Math.floor((i - 1) / SEATS.length);
    const size = i ? seat[3] : 1.3;
    planet.group.scale.setScalar(size);
    scene.add(planet.group);
    return { ...planet, size, base: size, link: links[i] as HTMLAnchorElement | undefined, radius: i ? seat[0] + lap * 1.6 : 0, angle: i ? seat[1] + lap * 0.7 : 0, y: i ? seat[2] : 0 };
  });

  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const clock = new THREE.Timer(), ray = new THREE.Raycaster(), mouse = new THREE.Vector2(9, 9), at = new THREE.Vector3(), ball = new THREE.Sphere();
  let w = 1, h = 1, squeeze = 1, yaw = 0, tilt = 0, spin = 0, drag: { x: number; y: number } | null = null, moved = 0, hot: (typeof planets)[number] | undefined;

  const pick = () => {
    ray.setFromCamera(mouse, camera);
    return planets.filter((p) => ray.ray.intersectsSphere(ball.set(p.group.position, p.base * 1.05)))
      .sort((a, b) => a.group.position.distanceTo(camera.position) - b.group.position.distanceTo(camera.position))[0];
  };

  function frame() {
    clock.update();
    const t = calm ? 0 : clock.getElapsed();
    if (!drag) { yaw += spin; spin *= 0.94; }
    camera.position.set(0, 1.3 + tilt * 3.2, camera.userData.far);
    camera.lookAt(0, camera.userData.aim, 0);
    planets.forEach((p, i) => {
      if (i) {
        const a = p.angle + yaw + t * 0.022;
        p.group.position.set(Math.cos(a) * p.radius * squeeze, p.y + Math.sin(t * 0.5 + i * 2) * 0.07, Math.sin(a) * p.radius * 0.55 - 1);
        p.group.rotation.set(0.12, t * 0.09 + i + yaw, 0.1);
      } else {
        // The first world sways instead of turning away, so its landmarks stay in view until someone drags it.
        p.group.position.y = Math.sin(t * 0.6) * 0.04;
        p.group.rotation.set(0.1 + tilt * 0.4, Math.sin(t * 0.16) * 0.32 + yaw * 1.6, 0);
      }
      const goal = p === hot && p.link ? p.base * 1.05 : p.base;
      p.size += (goal - p.size) * 0.12;
      p.group.scale.setScalar(p.size);
      p.tick(t);
      if (p.link) {
        at.copy(p.group.position).project(camera);
        const px = (p.base * h) / (2 * Math.tan((camera.fov * Math.PI) / 360) * p.group.position.distanceTo(camera.position));
        p.link.style.transform = `translate(${((at.x + 1) / 2) * w}px, ${((1 - at.y) / 2) * h + px * 1.1}px) translateX(-50%)`;
        p.link.style.opacity = at.z < 1 ? '1' : '0';
      }
    });
    stars.rotation.y = yaw * 0.25 + t * 0.004;
    renderer.render(scene, camera);
  }

  new ResizeObserver(() => {
    w = host.clientWidth; h = host.clientHeight;
    const aspect = w / h;
    camera.aspect = aspect;
    camera.userData.far = Math.max(9.6, 5.9 / aspect);
    camera.userData.aim = aspect < 1 ? -0.7 : -0.42;
    squeeze = Math.min(1, 0.42 + aspect * 0.34);
    camera.updateProjectionMatrix();
    renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    renderer.setSize(w, h);
    frame();
  }).observe(host);
  new IntersectionObserver(([e]) => renderer.setAnimationLoop(e.isIntersecting ? frame : null)).observe(host);

  host.addEventListener('pointerdown', (e) => { drag = { x: e.clientX, y: e.clientY }; moved = 0; spin = 0; });
  addEventListener('pointermove', (e) => {
    const box = host.getBoundingClientRect();
    mouse.set(((e.clientX - box.left) / w) * 2 - 1, 1 - ((e.clientY - box.top) / h) * 2);
    if (drag) {
      const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
      moved += Math.abs(dx) + Math.abs(dy);
      spin = dx * 0.0035; yaw += spin;
      tilt = Math.max(-0.5, Math.min(0.7, tilt + dy * 0.0025));
      drag = { x: e.clientX, y: e.clientY };
    } else if (e.target instanceof Node && host.contains(e.target)) {
      hot = pick();
      host.classList.toggle('over', !!hot?.link);
      links.forEach((l) => l.classList.toggle('hot', l === hot?.link));
    }
  });
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { drag = null; });
  host.addEventListener('click', (e) => {
    if (moved > 8) { if (e.detail) e.preventDefault(); return; }
    if ((e.target as Element).closest('a')) return;
    const box = host.getBoundingClientRect();
    mouse.set(((e.clientX - box.left) / w) * 2 - 1, 1 - ((e.clientY - box.top) / h) * 2);
    const link = pick()?.link;
    if (link) location.href = link.href;
  });
}
