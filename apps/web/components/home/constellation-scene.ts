/**
 * The hero constellation (SPEC §10). One star per preserved record: real count, no content.
 * Stars drift slowly and gather into subject clusters as the visitor scrolls.
 * All motion runs in the vertex shader; the CPU only updates uniforms each frame.
 * Loaded lazily (dynamic import) after first paint so three.js never blocks the hero text.
 */
import {
  AdditiveBlending,
  BufferAttribute,
  BufferGeometry,
  Group,
  PerspectiveCamera,
  Points,
  Scene,
  ShaderMaterial,
  WebGLRenderer,
} from 'three';
import { mulberry32 } from '@/lib/prng';

export const SUBJECT_COUNT = 12; // SPEC §5.2 subject facet
export const MAX_STARS = 60000;

const vertexShader = /* glsl */ `
  uniform float uTime;
  uniform float uProgress;
  uniform float uPixelRatio;
  uniform float uSize;
  attribute vec3 aTarget;
  attribute float aSeed;
  attribute float aKind;
  varying float vAlpha;
  varying float vKind;

  void main() {
    // Each star leaves for its cluster at a slightly different moment.
    float t = clamp(uProgress * 1.35 - aSeed * 0.35, 0.0, 1.0);
    float p = t * t * (3.0 - 2.0 * t);
    vec3 pos = mix(position, aTarget, p);
    float drift = 0.45 * (1.0 - 0.7 * p);
    pos += drift * vec3(
      sin(uTime * 0.11 + aSeed * 41.0),
      cos(uTime * 0.09 + aSeed * 29.0),
      sin(uTime * 0.07 + aSeed * 17.0)
    );
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    float twinkle = 0.72 + 0.28 * sin(uTime * (0.5 + aSeed * 1.9) + aSeed * 113.0);
    vAlpha = twinkle * (0.7 + 0.3 * p);
    vKind = aKind;
    gl_PointSize = uSize * (0.55 + aSeed * aSeed * 1.6) * uPixelRatio * (30.0 / -mv.z);
  }
`;

const fragmentShader = /* glsl */ `
  varying float vAlpha;
  varying float vKind;
  void main() {
    float d = length(gl_PointCoord - 0.5);
    if (d > 0.5) discard;
    float halo = pow(smoothstep(0.5, 0.0, d), 1.6) * 0.7;
    float core = smoothstep(0.2, 0.0, d) * 1.25;
    vec3 ivory = vec3(0.929, 0.902, 0.839);
    vec3 amber = vec3(0.851, 0.643, 0.255);
    vec3 cyan  = vec3(0.361, 0.784, 0.910);
    vec3 col = vKind < 0.5 ? ivory : (vKind < 1.5 ? amber : cyan);
    float a = (halo + core) * vAlpha;
    gl_FragColor = vec4(col * a, a);
  }
`;

export type ConstellationHandle = {
  setProgress: (p: number) => void;
  setActive: (active: boolean) => void;
  dispose: () => void;
};

function gaussian(rand: () => number): number {
  // Box–Muller
  const u = Math.max(rand(), 1e-9);
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * rand());
}

function buildGeometry(count: number, aspect: number): BufferGeometry {
  const rand = mulberry32(0xda1947);
  const start = new Float32Array(count * 3);
  const target = new Float32Array(count * 3);
  const seed = new Float32Array(count);
  const kind = new Float32Array(count);

  // Subject cluster centres on an ellipse fitted to the viewport, with uneven sizes.
  const wide = aspect >= 1;
  const rx = wide ? 13.5 : 5.2;
  const ry = wide ? 6.4 : 11.5;
  const centres: { x: number; y: number; z: number; spread: number; weight: number }[] = [];
  let totalWeight = 0;
  for (let i = 0; i < SUBJECT_COUNT; i++) {
    const a = (i / SUBJECT_COUNT) * Math.PI * 2 + 0.35;
    const weight = 0.45 + rand() * 1.1;
    totalWeight += weight;
    centres.push({
      x: Math.cos(a) * rx * (0.82 + rand() * 0.3),
      y: Math.sin(a) * ry * (0.82 + rand() * 0.3),
      z: (rand() - 0.5) * 6,
      spread: 0.7 + weight * 0.75,
      weight,
    });
  }
  const cumulative: number[] = [];
  centres.reduce((acc, c) => {
    cumulative.push((acc + c.weight) / totalWeight);
    return acc + c.weight;
  }, 0);

  for (let i = 0; i < count; i++) {
    // Start: a tilted, flattened disc with a bright core, like a galaxy seen at an angle.
    const r = 2 + Math.pow(rand(), 0.7) * (wide ? 30 : 22);
    const theta = rand() * Math.PI * 2;
    start[i * 3] = Math.cos(theta) * r;
    start[i * 3 + 1] = gaussian(rand) * (1.2 + r * 0.12) + Math.sin(theta) * r * 0.28;
    start[i * 3 + 2] = Math.sin(theta) * r * 0.6 - 4;

    // Target: a subject cluster.
    const pick = rand();
    const ci = Math.max(0, cumulative.findIndex((c) => pick <= c));
    const c = centres[ci]!;
    target[i * 3] = c.x + gaussian(rand) * c.spread;
    target[i * 3 + 1] = c.y + gaussian(rand) * c.spread * 0.8;
    target[i * 3 + 2] = c.z + gaussian(rand) * c.spread * 0.6;

    seed[i] = rand();
    const k = rand();
    kind[i] = k < 0.025 ? 2 : k < 0.14 ? 1 : 0; // cyan used sparingly
  }

  const geometry = new BufferGeometry();
  geometry.setAttribute('position', new BufferAttribute(start, 3));
  geometry.setAttribute('aTarget', new BufferAttribute(target, 3));
  geometry.setAttribute('aSeed', new BufferAttribute(seed, 1));
  geometry.setAttribute('aKind', new BufferAttribute(kind, 1));
  return geometry;
}

export function createConstellation(canvas: HTMLCanvasElement, recordCount: number, onFirstFrame?: () => void): ConstellationHandle {
  const count = Math.max(1, Math.min(MAX_STARS, Math.floor(recordCount)));
  const small = Math.min(window.innerWidth, window.innerHeight) < 700;
  const renderer = new WebGLRenderer({ canvas, antialias: false, alpha: true, powerPreference: 'low-power' });
  // Adaptive quality: start at a modest pixel ratio and step down if frames run over budget
  // (software WebGL, low-end phones). Stars are soft points, so lower resolution reads fine.
  const ratios = [Math.min(window.devicePixelRatio || 1, small ? 1.25 : 1.5), 1, 0.75, 0.5].filter((r, i, a) => a.indexOf(r) === i && r <= a[0]!);
  let ratioIndex = 0;
  renderer.setPixelRatio(ratios[0]!);
  renderer.setClearColor(0x000000, 0);

  const scene = new Scene();
  const camera = new PerspectiveCamera(55, 1, 0.1, 200);
  camera.position.set(0, 0, 30);

  const material = new ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
    uniforms: {
      uTime: { value: 0 },
      uProgress: { value: 0 },
      uPixelRatio: { value: renderer.getPixelRatio() },
      uSize: { value: small ? 4.2 : 3.6 },
    },
  });

  const group = new Group();
  scene.add(group);
  let points: Points | null = null;
  let builtForWide: boolean | null = null;

  function resize() {
    const w = canvas.clientWidth || window.innerWidth;
    const h = canvas.clientHeight || window.innerHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    const wide = camera.aspect >= 1;
    if (wide !== builtForWide) {
      if (points) {
        group.remove(points);
        points.geometry.dispose();
      }
      points = new Points(buildGeometry(count, camera.aspect), material);
      group.add(points);
      builtForWide = wide;
    }
  }

  let progress = 0;
  let shown = 0;
  let active = true;
  let raf = 0;
  let first = true;
  let lowPower = false; // drift frozen; redraw only while the scroll position moves
  let frozenT = 0;
  let lastDraw = -Infinity;
  let slowFrames = 0;
  let sampled = 0;
  const FRAME_INTERVAL = 1000 / 30; // the drift is slow; 30 fps is plenty
  // GPU work is asynchronous, so judge speed by the gap between draws rather than by
  // timing render(): a gap well past the 30 fps interval means the device is struggling.
  const SLOW_GAP_MS = 50;
  const t0 = performance.now();

  function setRatio(i: number) {
    ratioIndex = i;
    renderer.setPixelRatio(ratios[i]!);
    material.uniforms.uPixelRatio!.value = ratios[i]!;
    resize();
  }

  function frame(now: number) {
    raf = 0;
    if (!active || document.hidden) return;
    const settling = Math.abs(progress - shown) > 0.0015;
    if (lowPower && !settling) {
      lastDraw = -Infinity;
      return; // idle until the next scroll
    }
    if (now - lastDraw >= FRAME_INTERVAL - 2) {
      const gap = now - lastDraw;
      lastDraw = now;
      const t = lowPower ? frozenT : (now - t0) / 1000;
      shown += (progress - shown) * (lowPower ? 0.25 : 0.08); // ease toward the scroll position
      material.uniforms.uTime!.value = t;
      material.uniforms.uProgress!.value = shown;
      group.rotation.y = Math.sin(t * 0.035) * 0.22 * (1 - shown);
      group.rotation.z = t * 0.006 * (1 - shown);
      renderer.render(scene, camera);
      if (first) {
        first = false;
        onFirstFrame?.();
      } else if (!lowPower && sampled < 120 && Number.isFinite(gap)) {
        sampled++;
        if (gap > SLOW_GAP_MS) {
          slowFrames++;
          // Two slow frames: drop resolution. Four in all: stop the idle drift for good,
          // so a struggling device spends nothing on the sky until the reader scrolls.
          if (slowFrames >= 4 || ratioIndex >= ratios.length - 1) {
            lowPower = true;
            frozenT = t;
          } else if (slowFrames % 2 === 0) setRatio(ratioIndex + 1);
        }
      }
    }
    raf = requestAnimationFrame(frame);
  }

  const start = () => {
    if (!raf && active && !document.hidden) raf = requestAnimationFrame(frame);
  };
  const onVisibility = () => start();

  resize();
  window.addEventListener('resize', resize);
  document.addEventListener('visibilitychange', onVisibility);
  start();

  return {
    setProgress(p) {
      progress = Math.min(1, Math.max(0, p));
      start();
    },
    setActive(next) {
      active = next;
      if (active) start();
      else if (raf) {
        cancelAnimationFrame(raf);
        raf = 0;
      }
    },
    dispose() {
      active = false;
      if (raf) cancelAnimationFrame(raf);
      window.removeEventListener('resize', resize);
      document.removeEventListener('visibilitychange', onVisibility);
      points?.geometry.dispose();
      material.dispose();
      renderer.dispose();
    },
  };
}
