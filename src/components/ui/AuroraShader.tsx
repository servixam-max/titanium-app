"use client";

import { useEffect, useRef } from "react";

/**
 * Fondo «aurora» en WebGL.
 *
 * Un único quad a pantalla completa con un fragment shader barato: tres focos
 * de color deformados por ruido fbm y un desplazamiento por scroll. Se dibuja
 * a 0.65 del tamaño real (el fondo es suave, no necesita nitidez) y con el
 * pixel ratio limitado a 1.25, así que cuesta una fracción de lo que costaría
 * el mismo efecto en CSS con varios `blur()` grandes.
 *
 * Reglas:
 * - Si WebGL no está disponible, no pinta nada y queda el fondo CSS de respaldo.
 * - Con `prefers-reduced-motion` dibuja un solo fotograma y para.
 * - Se pausa cuando la pestaña no está visible y se libera todo al desmontar.
 * - No captura toques: `pointer-events: none`.
 */

const VERT = /* glsl */ `
  void main() {
    gl_Position = vec4(position, 1.0);
  }
`;

const FRAG = /* glsl */ `
  precision mediump float;

  uniform float u_time;
  uniform vec2  u_res;
  uniform float u_scroll;
  uniform float u_dark;

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453123);
  }

  float noise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  float fbm(vec2 p) {
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < 3; i++) {
      v += a * noise(p);
      p *= 2.03;
      a *= 0.5;
    }
    return v;
  }

  void main() {
    vec2 uv = gl_FragCoord.xy / u_res;
    float aspect = u_res.x / u_res.y;
    vec2 p = vec2(uv.x * aspect, uv.y);

    float t = u_time * 0.035;
    vec2 q = vec2(
      fbm(p * 2.4 + vec2(0.0, t)),
      fbm(p * 2.4 + vec2(4.2, -t))
    );
    float n = fbm(p * 1.8 + q * 0.9 + vec2(t * 0.6, u_scroll * 0.9));

    // Tres focos. El desplazamiento por scroll los sube muy despacio.
    vec2 a = vec2(0.10, 0.06 + u_scroll * 0.18);
    vec2 b = vec2(0.96, 0.42 - u_scroll * 0.12);
    vec2 c = vec2(0.38, 1.05 - u_scroll * 0.20);

    float d1 = length((uv - a) * vec2(aspect, 1.0));
    float d2 = length((uv - b) * vec2(aspect, 1.0));
    float d3 = length((uv - c) * vec2(aspect, 1.0));

    float f1 = smoothstep(0.62, 0.0, d1) * (0.55 + 0.45 * n);
    float f2 = smoothstep(0.58, 0.0, d2) * (0.50 + 0.50 * n);
    float f3 = smoothstep(0.70, 0.0, d3) * (0.45 + 0.55 * n);

    vec3 base = mix(vec3(0.925, 0.945, 0.960), vec3(0.027, 0.031, 0.043), u_dark);
    vec3 emerald = vec3(0.063, 0.725, 0.506);
    vec3 blue    = vec3(0.098, 0.365, 0.850);
    vec3 violet  = vec3(0.478, 0.294, 0.900);

    float strength = mix(0.20, 0.42, u_dark);
    vec3 col = base;
    col += emerald * f1 * strength;
    col += blue * f2 * strength * 0.85;
    col += violet * f3 * strength * 0.60;

    // Viñeta suave para que el contenido siempre tenga base oscura detrás.
    float vig = smoothstep(0.95, 0.25, length((uv - 0.5) * vec2(1.0, 0.9)));
    col *= mix(0.88, 1.0, vig);

    // Grano mínimo: rompe el banding del degradado sin coste perceptible.
    float grain = hash(uv * u_res + fract(u_time)) - 0.5;
    col += grain * mix(0.006, 0.012, u_dark);

    gl_FragColor = vec4(col, 1.0);
  }
`;

type ThreeBits = {
  renderer: import("three").WebGLRenderer;
  scene: import("three").Scene;
  camera: import("three").Camera;
  material: import("three").ShaderMaterial;
  mesh: import("three").Mesh;
};

export default function AuroraShader() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    let disposed = false;
    let raf = 0;
    let bits: ThreeBits | null = null;
    let observer: MutationObserver | null = null;
    let onScroll: (() => void) | null = null;
    let onVisibility: (() => void) | null = null;
    let onResize: (() => void) | null = null;
    let scroll = 0;
    const start = performance.now();
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const paint = (now: number) => {
      if (!bits) return;
      const time = reduce ? 0 : (now - start) / 1000;
      bits.material.uniforms.u_time.value = time;
      bits.material.uniforms.u_scroll.value = scroll;
      bits.renderer.render(bits.scene, bits.camera);
    };

    const loop = (now: number) => {
      if (disposed) return;
      paint(now);
      raf = requestAnimationFrame(loop);
    };

    (async () => {
      let THREE: typeof import("three");
      try {
        THREE = await import("three");
      } catch {
        return;
      }
      if (disposed) return;

      let renderer: import("three").WebGLRenderer;
      try {
        renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: false,
          antialias: false,
          powerPreference: "low-power",
          depth: false,
          stencil: false,
          // Permite congelar el fotograma a PNG cuando el usuario pide menos
          // movimiento: así no queda un contexto WebGL vivo consumiendo GPU.
          preserveDrawingBuffer: true,
        });
      } catch {
        return; // sin WebGL: queda el fondo CSS
      }

      const dpr = Math.min(window.devicePixelRatio || 1, 1.25);
      // 0.65 de escala: el fondo es suave y así el shader cuesta la mitad.
      renderer.setPixelRatio(dpr * 0.65);

      const uniforms = {
        u_time: { value: 0 },
        u_res: { value: new THREE.Vector2(1, 1) },
        u_scroll: { value: 0 },
        u_dark: { value: document.documentElement.classList.contains("light") ? 0 : 1 },
      };

      const material = new THREE.ShaderMaterial({
        uniforms,
        vertexShader: VERT,
        fragmentShader: FRAG,
        depthTest: false,
        depthWrite: false,
      });
      const mesh = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), material);
      const scene = new THREE.Scene();
      scene.add(mesh);
      const camera = new THREE.Camera();
      bits = { renderer, scene, camera, material, mesh };

      const resize = () => {
        const w = window.innerWidth;
        const h = window.innerHeight;
        renderer.setSize(w, h, false);
        const size = renderer.getDrawingBufferSize(new THREE.Vector2());
        uniforms.u_res.value.set(size.x, size.y);
      };
      resize();

      const applyTheme = () => {
        uniforms.u_dark.value = document.documentElement.classList.contains("light") ? 0 : 1;
      };
      observer = new MutationObserver(applyTheme);
      observer.observe(document.documentElement, { attributes: true, attributeFilter: ["class"] });

      onScroll = () => {
        scroll = Math.min(1, window.scrollY / 640);
        if (reduce) paint(performance.now());
      };
      window.addEventListener("scroll", onScroll, { passive: true });

      onResize = resize;
      window.addEventListener("resize", onResize);

      onVisibility = () => {
        cancelAnimationFrame(raf);
        if (!document.hidden && !reduce) raf = requestAnimationFrame(loop);
      };
      document.addEventListener("visibilitychange", onVisibility);

      canvas.dataset.ready = "true";
      canvas.parentElement?.classList.add("fx-ambient--gl");

      if (reduce) {
        paint(performance.now());
        // Con movimiento reducido no hace falta un contexto WebGL vivo: se
        // congela el fotograma en una imagen y se libera el lienzo.
        try {
          const url = canvas.toDataURL("image/png");
          const still = document.createElement("img");
          still.src = url;
          still.alt = "";
          still.className = "fx-aurora";
          still.dataset.ready = "true";
          canvas.replaceWith(still);
        } catch {
          // si no se puede capturar, se queda el lienzo con un solo fotograma
        }
      } else {
        raf = requestAnimationFrame(loop);
      }
    })();

    return () => {
      disposed = true;
      cancelAnimationFrame(raf);
      if (observer) observer.disconnect();
      if (onScroll) window.removeEventListener("scroll", onScroll);
      if (onResize) window.removeEventListener("resize", onResize);
      if (onVisibility) document.removeEventListener("visibilitychange", onVisibility);
      if (bits) {
        bits.mesh.geometry.dispose();
        bits.material.dispose();
        bits.renderer.dispose();
        try {
          bits.renderer.forceContextLoss();
        } catch {
          // el contexto ya podía estar perdido
        }
      }
      canvas.parentElement?.classList.remove("fx-ambient--gl");
      delete canvas.dataset.ready;
    };
  }, []);

  return <canvas ref={canvasRef} className="fx-aurora" aria-hidden="true" />;
}
