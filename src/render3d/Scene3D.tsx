/** Draws the circle and the simulation snapshot in 3D. It reads; it never decides what happens. */
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { radialPoints } from '../engine/geometry';
import { registry, useStore } from '../state/store';
import { useSim } from '../state/sim';

const FLIGHT = 90; // ticks a released manifestation stays visible
const SCALE = 1 / 100;

export default function Scene3D() {
  const host = useRef<HTMLDivElement>(null);
  const [failed, setFailed] = useState(false);
  const [count, setCount] = useState(0);

  useEffect(() => {
    const node = host.current!;
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true }); }
    catch { setFailed(true); return; }
    renderer.setPixelRatio(window.devicePixelRatio);
    node.appendChild(renderer.domElement);
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(40, 1, 0.1, 100);
    camera.position.set(0, 6, 8);
    camera.lookAt(0, 0.8, 0);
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
      // Step back in a narrow pane so the whole circle stays in frame.
      camera.position.set(0, 6, 8).multiplyScalar(Math.max(1, 1.25 / camera.aspect));
      camera.lookAt(0, 0.8, 0);
      camera.updateProjectionMatrix();
      draw();
    };
    const sizes = new ResizeObserver(resize);
    sizes.observe(node);
    const themes = new MutationObserver(draw);
    themes.observe(document.documentElement, { attributes: true });
    const offStore = useStore.subscribe(draw);
    const offSim = useSim.subscribe(draw);
    resize();
    return () => { sizes.disconnect(); themes.disconnect(); offStore(); offSim(); clear(); renderer.dispose(); renderer.domElement.remove(); };
  }, []);

  return (
    <div ref={host} className="scene" role="img" aria-label={`3D view, ${count} releases visible`} data-releases={count}>
      {failed && <p className="hint">3D needs WebGL, which is not available here. Use the 2D view.</p>}
    </div>
  );
}
