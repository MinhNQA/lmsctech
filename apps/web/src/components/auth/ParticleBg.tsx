'use client';

import React, { useEffect, useRef } from 'react';

const COLORS = ['#4285F4', '#6366F1', '#EA4335', '#FBBC05', '#34A853'] as const;
const COUNT = 160;
const REPEL_R = 180;
const REPEL_R2 = REPEL_R * REPEL_R;
const HALO_R2 = 280 * 280;

interface Dot {
  orbitAngle: number;
  spreadNorm: number;
  drift: number;
  phase: number;
  ox: number;
  oy: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseAngle: number;
  angle: number;
  angularVel: number;
  spinDir: number;
  len: number;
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
    const spreadNorm = hash(i, 2);
    const baseAngle = orbitAngle + Math.PI * 0.5 + (hash(i, 3) - 0.5) * 0.9;
    const len = 4.5 + hash(i, 4) * 5;
    const r = hash(i, 5);
    const colorIdx = r < 0.45 ? 0 : r < 0.6 ? 1 : r < 0.74 ? 2 : r < 0.87 ? 3 : 4;

    list.push({
      orbitAngle,
      spreadNorm,
      drift: (hash(i, 6) - 0.5) * 0.16,
      phase: hash(i, 7) * Math.PI * 2,
      ox: 0,
      oy: 0,
      x: 0,
      y: 0,
      vx: 0,
      vy: 0,
      baseAngle,
      angle: baseAngle,
      angularVel: 0,
      spinDir: hash(i, 8) < 0.5 ? -1 : 1,
      len,
      dx: Math.cos(baseAngle) * len,
      dy: Math.sin(baseAngle) * len,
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
      const rx = Math.min(w * 0.22, 240);
      const ry = Math.min(h * 0.26, 200);
      const spreadX = Math.max(240, w * 0.34);
      const spreadY = Math.max(200, h * 0.32);

      for (let i = 0; i < dots.length; i += 1) {
        const d = dots[i];
        d.ox = cx + Math.cos(d.orbitAngle) * (rx + d.spreadNorm * spreadX);
        d.oy = cy + Math.sin(d.orbitAngle) * (ry + d.spreadNorm * spreadY);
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
      if (document.hidden) {
        rafId = 0;
        return;
      }

      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const t = now * 0.0012;
      const floatAmp = reducedMotion ? 4 : 8;

      const targetLeanX = pointerActive ? ((mx / Math.max(w, 1)) - 0.5) * 150 : 0;
      const targetLeanY = pointerActive ? ((my / Math.max(h, 1)) - 0.5) * 150 : 0;
      leanX += (targetLeanX - leanX) * 0.06;
      leanY += (targetLeanY - leanY) * 0.06;

      const cx = w * 0.5 + leanX;
      const cy = h * 0.5 + leanY;
      const rx = Math.min(w * 0.22, 240);
      const ry = Math.min(h * 0.26, 200);
      const spreadX = Math.max(240, w * 0.34);
      const spreadY = Math.max(200, h * 0.32);

      for (let i = 0; i < dots.length; i += 1) {
        const p = dots[i];
        p.orbitAngle += p.drift * dt;
        p.ox = cx + Math.cos(p.orbitAngle) * (rx + p.spreadNorm * spreadX);
        p.oy = cy + Math.sin(p.orbitAngle) * (ry + p.spreadNorm * spreadY);

        const tx = p.ox + Math.cos(t + p.phase) * floatAmp;
        const ty = p.oy + Math.sin(t * 0.9 + p.phase) * floatAmp;

        if (pointerActive) {
          const dxm = p.x - mx;
          const dym = p.y - my;
          const d2 = dxm * dxm + dym * dym;
          if (d2 < REPEL_R2 && d2 > 0.01) {
            const d = Math.sqrt(d2);
            const force = Math.pow((REPEL_R - d) / REPEL_R, 1.5);
            const push = force * 5.5;
            p.vx += (dxm / d) * push;
            p.vy += (dym / d) * push;
            p.angularVel += p.spinDir * force * 0.14;
          }
        }

        p.vx += (tx - p.x) * 0.045;
        p.vy += (ty - p.y) * 0.045;
        p.vx *= 0.86;
        p.vy *= 0.86;
        p.x += p.vx;
        p.y += p.vy;

        const targetAngle = p.baseAngle + Math.sin(t + p.phase) * 0.15;
        p.angularVel += (targetAngle - p.angle) * 0.05;
        p.angularVel *= 0.88;
        p.angle += p.angularVel;
        p.dx = Math.cos(p.angle) * p.len;
        p.dy = Math.sin(p.angle) * p.len;
      }

      draw(0.58);
      rafId = window.requestAnimationFrame(tick);
    };

    const startLoop = () => {
      if (!document.hidden && rafId === 0) {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    const onPointerMove = (e: PointerEvent) => {
      mx = e.clientX;
      my = e.clientY;
      pointerActive = true;
    };

    const onPointerLeave = () => {
      pointerActive = false;
    };

    const onResize = () => {
      resize(false);
    };

    const onVisibility = () => {
      if (document.hidden && rafId !== 0) {
        window.cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!document.hidden) {
        startLoop();
      }
    };

    const onMotionChange = (e: MediaQueryListEvent) => {
      reducedMotion = e.matches;
    };

    resize(true);
    startLoop();

    window.addEventListener('pointermove', onPointerMove, { passive: true });
    document.addEventListener('mouseleave', onPointerLeave);
    window.addEventListener('blur', onPointerLeave);
    window.addEventListener('resize', onResize);
    document.addEventListener('visibilitychange', onVisibility);
    motionQuery.addEventListener('change', onMotionChange);

    return () => {
      if (rafId !== 0) {
        window.cancelAnimationFrame(rafId);
      }
      window.removeEventListener('pointermove', onPointerMove);
      document.removeEventListener('mouseleave', onPointerLeave);
      window.removeEventListener('blur', onPointerLeave);
      window.removeEventListener('resize', onResize);
      document.removeEventListener('visibilitychange', onVisibility);
      motionQuery.removeEventListener('change', onMotionChange);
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
