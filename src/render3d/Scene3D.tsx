/** Draws the circle and the simulation snapshot in 3D. It reads; it never decides what happens. */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { radialPoints } from '../engine/geometry';
import { registry, useStore } from '../state/store';
import { useSim } from '../state/sim';

const FLIGHT = 90; // ticks a released manifestation stays visible
const SCALE = 1 / 100;

export default function Scene3D() {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [count, setCount] = useState(0);

  const fit = useRef(() => {});

  useEffect(() => {
    const node = host.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
    catch { setFailed(true); return; }
    renderer.setPixelRatio(window.devicePixelRatio);
    node.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enablePan = false;
    controls.minDistance = 3;
    controls.maxDistance = 40;
    controls.maxPolarAngle = Math.PI / 2 - 0.05; // stay above the circle
    // Until the person moves the camera, it keeps the whole circle in frame as the pane changes size.
    let moved = false;
    controls.addEventListener('start', () => { moved = true; });
    const home = () => {
      moved = false;
      controls.target.set(0, 0.5, 0);
      camera.position.set(0, 6, 8).multiplyScalar(Math.max(1, 1.25 / camera.aspect));
      controls.update();
    };
    const content = new THREE.Group();
    scene.add(content);
    const still = window.matchMedia('(prefers-reduced-motion: reduce)');

    const css = (value: string) => {
      node.style.color = value;
      const rgb = getComputedStyle(node).color;
      node.style.color = '';
      return new THREE.Color().setStyle(rgb);
    };
    const clear = () => {
      for (const child of [...content.children] as THREE.Mesh[]) {
        child.geometry.dispose();
        (child.material as THREE.Material).dispose();
        content.remove(child);
      }
    };
    const line = (points: { x: number; y: number }[], color: THREE.Color) => {
      const geometry = new THREE.BufferGeometry().setFromPoints([...points, points[0]!].map((p) => new THREE.Vector3(p.x * SCALE, 0, p.y * SCALE)));
      content.add(new THREE.Line(geometry, new THREE.LineBasicMaterial({ color })));
    };
    const ball = (radius: number, color: THREE.Color, x: number, y: number, z: number, opacity = 1) => {
      const mesh = new THREE.Mesh(new THREE.SphereGeometry(radius, 20, 14), new THREE.MeshBasicMaterial({ color, transparent: opacity < 1, opacity }));
      mesh.position.set(x, y, z);
      content.add(mesh);
    };

    const draw = () => {
      const { circle } = useStore.getState();
      const { state, log } = useSim.getState();
      clear();
      scene.background = css('var(--page)');
      const ink = css('var(--muted)');
      for (const shape of circle.geometry.shapes) {
        if (shape.hidden) continue;
        if (shape.kind === 'ring') line(radialPoints(72, shape.radius), ink);
        if (shape.kind === 'polygon') line(radialPoints(shape.sides, shape.radius, shape.rotation), ink);
      }
      const colourOf = new Map<string, string>();
      for (const rune of circle.runes) {
        const def = registry.get(rune.definitionId, rune.definitionVersion)!;
        for (const p of def.ports) for (const element of p.acceptedElements ?? []) colourOf.set(element, def.colour);
        const held = state.nodes[rune.id]?.held.quantity ?? 0;
        ball(0.18 + Math.min(0.2, held / 500000), css(def.colour), rune.position.x * SCALE, 0.2, rune.position.y * SCALE);
      }
      const { plan } = useSim.getState();
      const at = (id: string) => {
        const r = circle.runes.find((x) => x.id === id)!;
        return new THREE.Vector3(r.position.x * SCALE, 0.2, r.position.y * SCALE);
      };
      const curves = new Map<string, THREE.QuadraticBezierCurve3>();
      for (const link of circle.connections) {
        const a = at(link.sourceNodeId), b = at(link.targetNodeId);
        // Signals arch higher than energy, so two links between the same runes stay apart.
        const lift = link.type === 'signal' ? 1.1 : 0.5;
        const curve = new THREE.QuadraticBezierCurve3(a, a.clone().add(b).multiplyScalar(0.5).setY(lift), b);
        curves.set(link.id, curve);
        const geometry = new THREE.BufferGeometry().setFromPoints(curve.getPoints(32));
        const color = css(link.type === 'energy' ? 'var(--ink)' : 'var(--ink-soft)');
        const path = new THREE.Line(geometry, link.type === 'energy'
          ? new THREE.LineBasicMaterial({ color })
          : new THREE.LineDashedMaterial({ color, dashSize: link.type === 'signal' ? 0.16 : 0.05, gapSize: 0.1 }));
        path.computeLineDistances();
        content.add(path);
        const arrow = new THREE.Mesh(new THREE.ConeGeometry(0.07, 0.2, 10), new THREE.MeshBasicMaterial({ color }));
        arrow.position.copy(curve.getPoint(0.65));
        arrow.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), curve.getTangent(0.65).normalize());
        content.add(arrow);
      }
      // Each packet sits as far along its link as its time in transit says.
      for (const message of state.inFlight) {
        if (!('energy' in message.item)) continue;
        const id = message.item.link;
        const curve = curves.get(id), link = plan.links.find((l) => l.id === id);
        if (!curve || !link) continue;
        const progress = 1 - (message.tick - state.tick) / (link.ticks + 1);
        const p = curve.getPoint(Math.max(0, Math.min(1, progress)));
        const element = Object.keys(message.item.energy.composition)[0] ?? '';
        ball(0.09, css(colourOf.get(element) ?? 'var(--ink)'), p.x, p.y, p.z);
      }
      let flying = 0;
      for (const event of log) {
        if (event.type !== 'energy-released') continue;
        const age = state.tick - event.tick;
        const rune = circle.runes.find((r) => r.id === event.runeId);
        if (!rune || age < 0 || age > FLIGHT) continue;
        const element = Object.entries(event.composition ?? {}).sort((a, b) => b[1] - a[1])[0]?.[0] ?? '';
        const color = css(colourOf.get(element) ?? 'var(--ink)');
        const radius = 0.2 + Math.min(0.6, Math.sqrt((event.quantity ?? 0) / 1000) / 15);
        const rise = still.matches ? 1.5 : 0.4 + (age / FLIGHT) * 2.6;
        ball(radius, color, rune.position.x * SCALE, rise, rune.position.y * SCALE);
        ball(radius * 1.6, color, rune.position.x * SCALE, rise, rune.position.y * SCALE, 0.25);
        flying++;
      }
      setCount(flying);
      renderer.render(scene, camera);
    };

    const resize = () => {
      const { clientWidth: w, clientHeight: h } = node;
      if (!w || !h) return;
      renderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      if (!moved) home();
      draw();
    };
    const render = () => renderer.render(scene, camera);
    controls.addEventListener('change', render);
    fit.current = () => { home(); render(); };
    // Arrows orbit, plus and minus zoom, 0 returns to the starting view.
    const onKey = (e: KeyboardEvent) => {
      const turn: Record<string, [number, number]> = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, -0.1], ArrowDown: [0, 0.1] };
      const zoom = e.key === '+' || e.key === '=' ? 1 / 1.15 : e.key === '-' ? 1.15 : null;
      if (e.ctrlKey || e.metaKey || !(turn[e.key] || zoom || e.key === '0')) return;
      e.preventDefault();
      if (e.key === '0') return fit.current();
      moved = true;
      const offset = new THREE.Spherical().setFromVector3(camera.position.clone().sub(controls.target));
      const [dTheta, dPhi] = turn[e.key] ?? [0, 0];
      offset.theta += dTheta;
      offset.phi = Math.max(0.05, Math.min(controls.maxPolarAngle, offset.phi + dPhi));
      offset.radius = Math.max(controls.minDistance, Math.min(controls.maxDistance, offset.radius * (zoom ?? 1)));
      camera.position.setFromSpherical(offset).add(controls.target);
      controls.update();
      render();
    };
    node.addEventListener('keydown', onKey);
    const sizes = new ResizeObserver(resize);
    sizes.observe(node);
    const themes = new MutationObserver(draw);
    themes.observe(document.documentElement, { attributes: true });
    const offStore = useStore.subscribe(draw);
    const offSim = useSim.subscribe(draw);
    resize();
    return () => { sizes.disconnect(); themes.disconnect(); offStore(); offSim(); node.removeEventListener('keydown', onKey); controls.dispose(); clear(); renderer.dispose(); renderer.domElement.remove(); };
  }, []);

  return (
    <>
      <div ref={host} className="scene" tabIndex={0} role="group" data-releases={count}
        aria-label={`3D view, ${count} releases visible. Arrows orbit, plus and minus zoom, 0 resets.`}>
        {failed && <p className="hint">3D needs WebGL, which is not available here. Use the 2D view.</p>}
      </div>
      <button className="tool-btn fit-3d" onClick={() => fit.current()}>Recentre camera</button>
    </>
  );
}
