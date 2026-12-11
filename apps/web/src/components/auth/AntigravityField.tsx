'use client';

import React, { useEffect, useRef } from 'react';

type ParticleShape = 'capsule' | 'circle';

interface Particle {
  shape: ParticleShape;
  orbitAngle: number;
  spreadDist: number;
  jitterX: number;
  jitterY: number;
  originX: number;
  originY: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  baseAngle: number;
  angle: number;
  angularVel: number;
  spinDir: number;
  idlePhase: number;
  width: number;
  height: number;
  radius: number;
  color: string;
  alpha: number;
}

const GOOGLE_PALETTE = [
  '#4285F4', // Blue
  '#EA4335', // Red
  '#FBBC05', // Yellow
  '#34A853', // Green
  '#8AB4F8', // Soft Blue
] as const;

const REPULSION_RADIUS = 150;
const REPULSION_STRENGTH = 3.8;
const SPRING_K = 0.04;
const DAMPING = 0.86;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function seededUnit(index: number, salt: number): number {
  const v = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
}

function computeParticleCount(width: number, height: number): number {
  return clamp(Math.round((width * height) / 6800), 160, 220);
}

function computeOrigin(
  p: Pick<Particle, 'orbitAngle' | 'spreadDist' | 'jitterX' | 'jitterY'>,
  width: number,
  height: number,
): { originX: number; originY: number } {
  const cx = width * 0.5;
  const cy = height * 0.5;
  const rx = Math.min(width * 0.24, 260);
  const ry = Math.min(height * 0.28, 220);

  // Gracefully scale outer spread slightly on very narrow screens so the ring stays visible
  const spreadScale = width < 640 ? Math.max(0.55, width / 640) : 1;
  const effectiveSpread = p.spreadDist * spreadScale;

  const cosA = Math.cos(p.orbitAngle);
  const sinA = Math.sin(p.orbitAngle);

  const originX = cx + cosA * (rx + effectiveSpread) + p.jitterX * spreadScale;
  const originY = cy + sinA * (ry + effectiveSpread) + p.jitterY * spreadScale;

  return { originX, originY };
}

function createParticles(count: number, width: number, height: number): Particle[] {
  const particles: Particle[] = [];

  for (let i = 0; i < count; i += 1) {
    const orbitAngle =
      (i / count) * Math.PI * 2 + (seededUnit(i, 1) - 0.5) * 0.28;
    const spreadDist = 160 + seededUnit(i, 2) * 80; // +160px to +240px outward
    const jitterX = (seededUnit(i, 3) - 0.5) * 34;
    const jitterY = (seededUnit(i, 4) - 0.5) * 34;

    const { originX, originY } = computeOrigin(
      { orbitAngle, spreadDist, jitterX, jitterY },
      width,
      height,
    );

    const isCapsule = seededUnit(i, 5) < 0.7;
    const baseAngle =
      orbitAngle + Math.PI * 0.5 + (seededUnit(i, 6) - 0.5) * 1.1;

    particles.push({
      shape: isCapsule ? 'capsule' : 'circle',
      orbitAngle,
      spreadDist,
      jitterX,
      jitterY,
      originX,
      originY,
      x: originX,
      y: originY,
      vx: 0,
      vy: 0,
      baseAngle,
      angle: baseAngle,
      angularVel: 0,
      spinDir: seededUnit(i, 7) >= 0.5 ? 1 : -1,
      idlePhase: seededUnit(i, 8) * Math.PI * 2,
      width: 8 + seededUnit(i, 9) * 6, // 8-14px
      height: 3 + seededUnit(i, 10) * 1.5, // 3-4.5px
      radius: 2 + seededUnit(i, 11) * 1.5, // 2-3.5px
      color: GOOGLE_PALETTE[Math.floor(seededUnit(i, 12) * GOOGLE_PALETTE.length)],
      alpha: 0.75 + seededUnit(i, 13) * 0.2, // 0.75-0.95
    });
  }

  return particles;
}

function drawCapsule(
  ctx: CanvasRenderingContext2D,
  w: number,
  h: number,
): void {
  const r = h * 0.5;
  const x = -w * 0.5;
  const y = -h * 0.5;

  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.arcTo(x + w, y, x + w, y + r, r);
  ctx.arcTo(x + w, y + h, x + w - r, y + h, r);
  ctx.lineTo(x + r, y + h);
  ctx.arcTo(x, y + h, x, y + h - r, r);
  ctx.arcTo(x, y, x + r, y, r);
  ctx.closePath();
  ctx.fill();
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

    let width = window.innerWidth;
    let height = window.innerHeight;
    let particles = createParticles(
      computeParticleCount(width, height),
      width,
      height,
    );

    const mouse = {
      x: width * 0.5,
      y: height * 0.5,
      active: false,
    };

    let rafId = 0;
    let lastTimestamp = performance.now();

    const configureCanvas = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const dpr = window.devicePixelRatio || 1;

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const renderParticles = () => {
      ctx.clearRect(0, 0, width, height);

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        ctx.globalAlpha = p.alpha;
        ctx.fillStyle = p.color;

        if (p.shape === 'capsule') {
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.angle);
          drawCapsule(ctx, p.width, p.height);
          ctx.restore();
        } else {
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      ctx.globalAlpha = 1;
    };

    const stepPhysics = (now: number) => {
      const dtSec = Math.min((now - lastTimestamp) / 1000, 0.05);
      lastTimestamp = now;
      const step = clamp(dtSec * 60, 0.25, 2);
      const timeSec = now * 0.001;

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];

        // 1. Ambient zero-gravity float (+/- 4px)
        const targetX = p.originX + Math.sin(timeSec + p.idlePhase) * 4;
        const targetY = p.originY + Math.cos(timeSec + p.idlePhase) * 4;

        // 2. Radial cursor repulsion within 150px
        if (mouse.active) {
          const dx = p.x - mouse.x;
          const dy = p.y - mouse.y;
          const d = Math.hypot(dx, dy);

          if (d < REPULSION_RADIUS && d > 0.001) {
            const force = Math.pow(
              (REPULSION_RADIUS - d) / REPULSION_RADIUS,
              1.5,
            );
            p.vx += (dx / d) * force * REPULSION_STRENGTH * step;
            p.vy += (dy / d) * force * REPULSION_STRENGTH * step;

            if (p.shape === 'capsule') {
              p.angularVel += p.spinDir * force * 0.09 * step;
            }
          }
        }

        // 3. Elastic spring return & zero-gravity fluid damping
        p.vx += (targetX - p.x) * SPRING_K * step;
        p.vy += (targetY - p.y) * SPRING_K * step;

        const dampFactor = Math.pow(DAMPING, step);
        p.vx *= dampFactor;
        p.vy *= dampFactor;

        p.x += p.vx * step;
        p.y += p.vy * step;

        if (p.shape === 'capsule') {
          const angleDiff = Math.atan2(
            Math.sin(p.baseAngle - p.angle),
            Math.cos(p.baseAngle - p.angle),
          );
          p.angularVel += angleDiff * 0.015 * step;
          p.angularVel *= Math.pow(0.9, step);
          p.angle += p.angularVel * step;
        }
      }
    };

    const tick = (now: number) => {
      if (reducedMotion) return;
      stepPhysics(now);
      renderParticles();
      rafId = window.requestAnimationFrame(tick);
    };

    const handleMouseMove = (event: MouseEvent) => {
      mouse.x = event.clientX;
      mouse.y = event.clientY;
      mouse.active = true;
    };

    const handleMouseLeave = () => {
      mouse.active = false;
    };

    const handleResize = () => {
      configureCanvas();
      const targetCount = computeParticleCount(width, height);

      if (Math.abs(targetCount - particles.length) > 16) {
        particles = createParticles(targetCount, width, height);
      } else {
        for (let i = 0; i < particles.length; i += 1) {
          const p = particles[i];
          const nextOrigin = computeOrigin(p, width, height);
          p.originX = nextOrigin.originX;
          p.originY = nextOrigin.originY;
          if (reducedMotion) {
            p.x = nextOrigin.originX;
            p.y = nextOrigin.originY;
          }
        }
      }

      if (reducedMotion) {
        renderParticles();
      }
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      window.cancelAnimationFrame(rafId);

      if (reducedMotion) {
        for (let i = 0; i < particles.length; i += 1) {
          const p = particles[i];
          p.x = p.originX;
          p.y = p.originY;
          p.vx = 0;
          p.vy = 0;
          p.angle = p.baseAngle;
          p.angularVel = 0;
        }
        renderParticles();
      } else {
        lastTimestamp = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    configureCanvas();
    renderParticles();
    if (!reducedMotion) {
      lastTimestamp = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    window.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('resize', handleResize);
    motionQuery.addEventListener('change', handleMotionChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('resize', handleResize);
      motionQuery.removeEventListener('change', handleMotionChange);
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
