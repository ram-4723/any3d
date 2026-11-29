'use client';

import { useEffect, useRef } from 'react';

const fragmentShader = `
  uniform vec2 resolution;
  uniform vec2 pointer;
  uniform float time;
  void main() {
    vec2 uv = gl_FragCoord.xy / resolution;
    vec2 p = (uv - vec2(.70, .53)) * vec2(resolution.x / resolution.y, 1.);
    p -= pointer * .09;
    float radius = length(p * vec2(.65, 1.2));
    float beam = exp(-abs(p.y + sin(p.x * 2. + time * .32) * .11) * 13.);
    float rim = exp(-abs(radius - .41) * 75.);
    float floorGrid = pow(.5 + .5 * cos(p.x * 53. / max(.3, 1. + p.y)), 18.);
    floorGrid *= pow(.5 + .5 * cos(p.y * 74.), 3.) * smoothstep(.02, .29, -p.y);
    vec2 dust = (p + vec2(time * .007, -time * .014)) * 34.;
    vec2 cell = floor(dust);
    float seed = fract(sin(dot(cell, vec2(127.1, 311.7))) * 43758.55);
    float particle = (1. - smoothstep(.024, .11, length(fract(dust) - .5))) * step(.91, seed);
    vec3 color = vec3(.032,.051,.044);
    color += vec3(.13,.29,.16) * exp(-radius * 4.) * (.6 + beam * .7);
    color += vec3(.27,.40,.14) * rim * .22;
    color += vec3(.08,.16,.09) * floorGrid * exp(-radius * 2.);
    color += vec3(.25,.33,.18) * particle * exp(-radius * 2.);
    gl_FragColor = vec4(color, 1.);
  }
`;

export default function StudioLight() {
  const host = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const motion = matchMedia('(prefers-reduced-motion: reduce)');
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (motion.matches || connection?.saveData) return;

    let disposed = false;
    let cleanup: (() => void) | undefined;
    const start = async () => {
      const three = await import('three');
      if (disposed) return;
      const canvas = document.createElement('canvas');
      const context = canvas.getContext('webgl2', { antialias: false, powerPreference: 'low-power' });
      if (!context) return;

      const renderer = new three.WebGLRenderer({ canvas, context });
      renderer.setPixelRatio(Math.min(devicePixelRatio, matchMedia('(pointer: coarse)').matches ? .85 : 1.25));
      const scene = new three.Scene();
      const camera = new three.Camera();
      const geometry = new three.PlaneGeometry(2, 2);
      const uniforms = {
        resolution: { value: new three.Vector2() },
        pointer: { value: new three.Vector2() },
        time: { value: 0 },
      };
      const material = new three.ShaderMaterial({
        uniforms,
        vertexShader: 'void main() { gl_Position = vec4(position, 1.); }',
        fragmentShader,
        depthTest: false,
      });
      scene.add(new three.Mesh(geometry, material));
      element.append(canvas);

      const target = new three.Vector2();
      const section = element.parentElement;
      let frame = 0;
      let visible = false;
      let last = 0;
      const render = (now: number) => {
        frame = requestAnimationFrame(render);
        if (now - last < 32) return;
        const seconds = last ? Math.min((now - last) / 1000, .1) : 0;
        last = now;
        uniforms.time.value += seconds;
        uniforms.pointer.value.lerp(target, 1 - Math.exp(-seconds * 6));
        renderer.render(scene, camera);
      };
      const sync = () => {
        cancelAnimationFrame(frame);
        last = 0;
        if (visible && !document.hidden && !motion.matches && !context.isContextLost()) {
          frame = requestAnimationFrame(render);
        }
        canvas.hidden = motion.matches || context.isContextLost();
      };
      const resize = new ResizeObserver(() => {
        renderer.setSize(Math.max(1, element.clientWidth), Math.max(1, element.clientHeight));
        renderer.getDrawingBufferSize(uniforms.resolution.value);
      });
      const intersection = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
        sync();
      });
      const move = (event: PointerEvent) => {
        if (event.pointerType === 'touch') return;
        const rect = element.getBoundingClientRect();
        target.set((event.clientX - rect.left) / rect.width - .5, .5 - (event.clientY - rect.top) / rect.height);
      };
      const leave = () => target.set(0, 0);
      const lost = (event: Event) => { event.preventDefault(); sync(); };
      resize.observe(element);
      intersection.observe(element);
      section?.addEventListener('pointermove', move, { passive: true });
      section?.addEventListener('pointerleave', leave);
      document.addEventListener('visibilitychange', sync);
      canvas.addEventListener('webglcontextlost', lost);
      canvas.addEventListener('webglcontextrestored', sync);
      motion.addEventListener('change', sync);
      cleanup = () => {
        cancelAnimationFrame(frame);
        resize.disconnect();
        intersection.disconnect();
        section?.removeEventListener('pointermove', move);
        section?.removeEventListener('pointerleave', leave);
        document.removeEventListener('visibilitychange', sync);
        motion.removeEventListener('change', sync);
        canvas.removeEventListener('webglcontextlost', lost);
        canvas.removeEventListener('webglcontextrestored', sync);
        geometry.dispose();
        material.dispose();
        renderer.dispose();
        renderer.forceContextLoss();
        canvas.remove();
      };
    };
    const timer = window.setTimeout(() => { void start().catch(() => cleanup?.()); }, 250);
    return () => { disposed = true; clearTimeout(timer); cleanup?.(); };
  }, []);

  return <div className="studio-light" ref={host} aria-hidden="true" />;
}
