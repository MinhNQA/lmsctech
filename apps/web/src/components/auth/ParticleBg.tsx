'use client';

import React, { useEffect, useRef } from 'react';

const COLORS = ['#4285F4', '#6366F1', '#EA4335', '#FBBC05', '#34A853'] as const;
const COUNT = 160;
const REPEL_R = 160;
const REPEL_R2 = REPEL_R * REPEL_R;
const HALO_R2 = 280 * 280;

interface Dot {
  orbitAngle: number;
  spread: number;
  drift: number;
  phase: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  dx: number;
  dy: number;
  colorIdx: number;
}

function hash(i: number, salt: number): number {
  const v = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

function buildDots(): Dot[] {
  const list: Dot[] = [];
  for (let i = 0; i < COUNT; i += 1) {
    const orbitAngle = (i / COUNT) * Math.PI * 2 + (hash(i, 1) - 0.5) * 0.25;
    const spread = 40 + hash(i, 2) * 220;
    const dir = orbitAngle + Math.PI * 0.5 + (hash(i, 3) - 0.5) * 0.9;
    const len = 4 + hash(i, 4) * 4;
    const r = hash(i, 5);
    const colorIdx = r < 0.45 ? 0 : r < 0.6 ? 1 : r < 0.74 ? 2 : r < 0.87 ? 3 : 4;

    list.push({
      orbitAngle,
      spread,
      drift: (hash(i, 6) - 0.5) * 0.04,
      phase: hash(i, 7) * Math.PI * 2,
      ox: 0,
      oy: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      dx: Math.cos(dir) * len,
      dy: Math.sin(dir) * len,
      colorIdx,
    });
  }
  return list;
}

export function ParticleBg() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;
    const dots = buildDots();

    let w = window.innerWidth;
    let h = window.innerHeight;
    let mx = w * 0.5;
    let my = h * 0.5;
    let leanX = 0;
    let leanY = 0;
    let pointerActive = false;
    let rafId = 0;
    let lastTime = performance.now();

    const syncOrigins = (snapPositions: boolean) => {
      const cx = w * 0.5 + leanX;
      const cy = h * 0.5 + leanY;
      const rx = Math.min(w * 0.23, 250);
      const ry = Math.min(h * 0.27, 210);
      const scale = w < 640 ? Math.max(0.55, w / 640) : 1;

      for (let i = 0; i < dots.length; i += 1) {
        const d = dots[i];
        d.ox = cx + Math.cos(d.orbitAngle) * (rx + d.spread * scale);
        d.oy = cy + Math.sin(d.orbitAngle) * (ry + d.spread * scale);
        if (snapPositions) {
          d.x = d.ox;
          d.y = d.oy;
        }
      }
    };

    const resize = (snap: boolean) => {
      w = window.innerWidth;
      h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      syncOrigins(snap);
    };

    const draw = (restAlpha: number) => {
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';
      ctx.lineWidth = 2.2;

      ctx.globalAlpha = restAlpha;
      for (let c = 0; c < 5; c += 1) {
        ctx.strokeStyle = COLORS[c];
        ctx.beginPath();
        for (let i = 0; i < dots.length; i += 1) {
          const p = dots[i];
          if (p.colorIdx !== c) continue;
          if (pointerActive) {
            const d2 = (p.x - mx) * (p.x - mx) + (p.y - my) * (p.y - my);
            if (d2 < HALO_R2) continue;
          }
          ctx.moveTo(p.x - p.dx * 0.5, p.y - p.dy * 0.5);
          ctx.lineTo(p.x + p.dx * 0.5, p.y + p.dy * 0.5);
        }
        ctx.stroke();
      }

      if (pointerActive) {
        ctx.globalAlpha = 0.95;
        for (let c = 0; c < 5; c += 1) {
          ctx.strokeStyle = COLORS[c];
          ctx.beginPath();
          for (let i = 0; i < dots.length; i += 1) {
            const p = dots[i];
            if (p.colorIdx !== c) continue;
            const d2 = (p.x - mx) * (p.x - mx) + (p.y - my) * (p.y - my);
            if (d2 >= HALO_R2) continue;
            ctx.moveTo(p.x - p.dx * 0.5, p.y - p.dy * 0.5);
            ctx.lineTo(p.x + p.dx * 0.5, p.y + p.dy * 0.5);
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      if (reducedMotion || document.hidden) {
        rafId = 0;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const step = Math.min(Math.max(dt * 60, 0.25), 2);
      const t = now * 0.001;

      const targetLeanX = pointerActive
        ? Math.max(-55, Math.min(55, (mx - w * 0.5) * 0.08))
        : 0;
      const targetLeanY = pointerActive
        ? Math.max(-55, Math.min(55, (my - h * 0.5) * 0.08))
        : 0;
      leanX += (targetLeanX - leanX) * 0.06 * step;
      leanY += (targetLeanY - leanY) * 0.06 * step;

      const cx = w * 0.5 + leanX;
      const cy = h * 0.5 + leanY;
      const rx = Math.min(w * 0.23, 250);
      const ry = Math.min(h * 0.27, 210);
      const scale = w < 640 ? Math.max(0.55, w / 640) : 1;
      const damp = Math.pow(0.86, step);

      for (let i = 0; i < dots.length; i += 1) {
        const p = dots[i];
        p.orbitAngle += p.drift * dt;
        p.ox = cx + Math.cos(p.orbitAngle) * (rx + p.spread * scale);
        p.oy = cy + Math.sin(p.orbitAngle) * (ry + p.spread * scale);

        const tx = p.ox + Math.sin(t + p.phase) * 5;
        const ty = p.oy + Math.cos(t * 0.9 + p.phase) * 5;

        if (pointerActive) {
          const rxp = p.x - mx;
          const ryp = p.y - my;
          const d2 = rxp * rxp + ryp * ryp;
          if (d2 < REPEL_R2 && d2 > 1) {
            const d = Math.sqrt(d2);
            const ratio = (REPEL_R - d) / REPEL_R;
            const force = ratio * Math.sqrt(ratio) * 4.2 * step;
            p.vx += (rxp / d) * force;
            p.vy += (ryp / d) * force;
          }
        }

        p.vx = (p.vx + (tx - p.x) * 0.045 * step) * damp;
        p.vy = (p.vy + (ty - p.y) * 0.045 * step) * damp;
        p.x += p.vx * step;
        p.y += p.vy * step;
      }

      draw(0.55);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!reducedMotion && !document.hidden && rafId === 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      mx = e.clientX;
      my = e.clientY;
      pointerActive = true;
    };

    const onMouseMove = (e: MouseEvent) => {
      mx = e.clientX;
      my = e.clientY;
      pointerActive = true;
    };

    const onLeave = () => {
      pointerActive = false;
    };

    const onResize = () => {
      resize(reducedMotion);
      if (reducedMotion) draw(0.65);
    };

    const onVisibility = () => {
      if (document.hidden && rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else {
        startLoop();
      }
    };

    const onMotion = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (reducedMotion) {
        syncOrigins(true);
        draw(0.65);
      } else {
        startLoop();
      }
    };

    resize(true);
    if (reducedMotion) {
      draw(0.65);
    } else {
      startLoop();
    }

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    window.addEventListener('mousemove', onMouseMove, { passive: true });
    window.addEventListener('mouseleave', onLeave);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    motionQuery.addEventListener('change', onMotion);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', onPointerMove);
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      motionQuery.removeEventListener('change', onMotion);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full"
    />
  );
}
