'use client';

import React, { useEffect, useRef } from 'react';

const COLORS = ['#4285F4', '#EA4335', '#FBBC05', '#34A853'] as const;
const COUNT = 140;
const HALO_R2 = 280 * 280;
const REPEL_R = 95;
const REPEL_R2 = REPEL_R * REPEL_R;

interface Fleck {
  nx: number;
  ny: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
  dx: number;
  dy: number;
  colorIdx: number;
}

function hash(i: number, salt: number): number {
  const s = Math.sin((i + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return s - Math.floor(s);
}

function buildFlecks(): Fleck[] {
  const out: Fleck[] = [];
  for (let i = 0; i < COUNT; i += 1) {
    // Keep center calm for the sign-in card
    let nx = hash(i, 1);
    let ny = hash(i, 2);
    if (Math.abs(nx - 0.5) < 0.16 && Math.abs(ny - 0.5) < 0.24) {
      nx = nx < 0.5 ? nx - 0.19 : nx + 0.19;
    }
    const a = hash(i, 3) * Math.PI * 2;
    const len = 1.6 + hash(i, 4) * 2.0;
    const r = hash(i, 5);
    const colorIdx = r < 0.55 ? 0 : r < 0.7 ? 1 : r < 0.85 ? 2 : 3;

    out.push({
      nx,
      ny,
      ox: 0,
      oy: 0,
      x: 0,
      y: 0,
      dx: Math.cos(a) * len,
      dy: Math.sin(a) * len,
      colorIdx,
    });
  }
  return out;
}

export function AntigravityField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionQuery.matches;

    const flecks = buildFlecks();
    let w = window.innerWidth;
    let h = window.innerHeight;
    let mx = w * 0.5;
    let my = h * 0.5;
    let hx = mx;
    let hy = my;
    let active = false;
    let rafId = 0;

    const syncSize = () => {
      w = window.innerWidth;
      h = window.innerHeight;
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      canvas.width = Math.floor(w * dpr);
      canvas.height = Math.floor(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      for (let i = 0; i < flecks.length; i += 1) {
        const f = flecks[i];
        f.ox = f.nx * w;
        f.oy = f.ny * h;
        if (f.x === 0 && f.y === 0) {
          f.x = f.ox;
          f.y = f.oy;
        }
      }
    };

    const draw = () => {
      ctx.clearRect(0, 0, w, h);
      ctx.lineCap = 'round';
      ctx.lineWidth = 1.65;

      // Pass 1: whisper-faint resting flecks outside cursor halo (4 batched strokes)
      ctx.globalAlpha = 0.14;
      for (let c = 0; c < 4; c += 1) {
        ctx.strokeStyle = COLORS[c];
        ctx.beginPath();
        for (let i = 0; i < flecks.length; i += 1) {
          const f = flecks[i];
          if (f.colorIdx !== c) continue;
          const d2 = (f.x - hx) * (f.x - hx) + (f.y - hy) * (f.y - hy);
          if (active && d2 < HALO_R2) continue;
          ctx.moveTo(f.x, f.y);
          ctx.lineTo(f.x + f.dx, f.y + f.dy);
        }
        ctx.stroke();
      }

      // Pass 2: illuminated flecks inside cursor halo (4 batched strokes)
      if (active) {
        ctx.globalAlpha = 0.85;
        for (let c = 0; c < 4; c += 1) {
          ctx.strokeStyle = COLORS[c];
          ctx.beginPath();
          for (let i = 0; i < flecks.length; i += 1) {
            const f = flecks[i];
            if (f.colorIdx !== c) continue;
            const d2 = (f.x - hx) * (f.x - hx) + (f.y - hy) * (f.y - hy);
            if (d2 >= HALO_R2) continue;
            ctx.moveTo(f.x, f.y);
            ctx.lineTo(f.x + f.dx, f.y + f.dy);
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
    };

    const tick = () => {
      rafId = 0;
      if (reducedMotion) return;

      hx += (mx - hx) * 0.12;
      hy += (my - hy) * 0.12;

      let moving = Math.abs(mx - hx) > 0.25 || Math.abs(my - hy) > 0.25;

      for (let i = 0; i < flecks.length; i += 1) {
        const f = flecks[i];
        let tx = f.ox;
        let ty = f.oy;

        if (active) {
          const rx = f.ox - hx;
          const ry = f.oy - hy;
          const d2 = rx * rx + ry * ry;
          if (d2 < REPEL_R2 && d2 > 1) {
            const d = Math.sqrt(d2);
            const push = ((REPEL_R - d) / REPEL_R) * 26;
            tx += (rx / d) * push;
            ty += (ry / d) * push;
          }
        }

        const sx = (tx - f.x) * 0.14;
        const sy = (ty - f.y) * 0.14;
        f.x += sx;
        f.y += sy;
        if (Math.abs(sx) > 0.15 || Math.abs(sy) > 0.15) {
          moving = true;
        }
      }

      draw();
      if (moving) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const wake = () => {
      if (!reducedMotion && rafId === 0) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onMove = (e: MouseEvent) => {
      mx = e.clientX;
      my = e.clientY;
      active = true;
      wake();
    };

    const onLeave = () => {
      active = false;
      mx = w * 0.5;
      my = h * 0.5;
      wake();
    };

    const onResize = () => {
      syncSize();
      draw();
    };

    const onMotion = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
      if (rafId) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      }
      if (reducedMotion) {
        for (let i = 0; i < flecks.length; i += 1) {
          flecks[i].x = flecks[i].ox;
          flecks[i].y = flecks[i].oy;
        }
        draw();
      }
    };

    syncSize();
    draw();

    window.addEventListener('mousemove', onMove, { passive: true });
    window.addEventListener('mouseleave', onLeave);
    window.addEventListener('resize', onResize);
    motionQuery.addEventListener('change', onMotion);

    return () => {
      if (rafId) window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseleave', onLeave);
      window.removeEventListener('resize', onResize);
      motionQuery.removeEventListener('change', onMotion);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-0 h-full w-full bg-white"
    />
  );
}
