'use client';

import React, { useEffect, useRef } from 'react';

interface Particle {
  baseRadiusNorm: number;
  angle: number;
  angularDrift: number;
  phase: number;
  baseLength: number;
  lineWidth: number;
  baseAlpha: number;
  color: string;
  offsetX: number;
  offsetY: number;
  vx: number;
  vy: number;
}

const SPECTRUM_STOPS: readonly [number, number, number][] = [
  [37, 99, 235],   // Cobalt / Royal Blue (#2563EB) - left / upper-left
  [124, 58, 237],  // Indigo / Violet (#7C3AED) - top-right
  [225, 29, 72],   // Magenta / Crimson (#E11D48) - right / lower-right
  [245, 158, 11],  // Warm Amber / Gold (#F59E0B) - bottom / lower-left
];

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Maps an angle around the ring to a smooth Antigravity chromatic gradient
 * matching blue (left) -> violet (top-right) -> crimson (right) -> amber (bottom).
 */
function sampleSpectrumColor(angleRad: number): string {
  // Shift phase so cobalt blue sits prominently on the left/upper-left arc
  const normalized = (((angleRad + Math.PI * 0.85) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2);
  const t = (normalized / (Math.PI * 2)) * SPECTRUM_STOPS.length;
  const idxA = Math.floor(t) % SPECTRUM_STOPS.length;
  const idxB = (idxA + 1) % SPECTRUM_STOPS.length;
  const frac = t - Math.floor(t);
  const smoothFrac = frac * frac * (3 - 2 * frac);

  const [r1, g1, b1] = SPECTRUM_STOPS[idxA];
  const [r2, g2, b2] = SPECTRUM_STOPS[idxB];

  const r = Math.round(lerp(r1, r2, smoothFrac));
  const g = Math.round(lerp(g1, g2, smoothFrac));
  const b = Math.round(lerp(b1, b2, smoothFrac));
  return `rgb(${r}, ${g}, ${b})`;
}

/**
 * Deterministic pseudo-random helper in [0, 1) so particle clouds look organic
 * without flickering across resizes.
 */
function seededUnit(index: number, salt: number): number {
  const x = Math.sin((index + 1) * 12.9898 + salt * 78.233) * 43758.5453;
  return x - Math.floor(x);
}

function createParticles(count: number): Particle[] {
  const particles: Particle[] = [];
  for (let i = 0; i < count; i += 1) {
    const progress = (i + 0.5) / count;
    const radialJitter = (seededUnit(i, 1) - 0.5) * 0.14;
    const baseRadiusNorm = clamp(Math.sqrt(progress) + radialJitter, 0.04, 1.0);
    const angle = i * GOLDEN_ANGLE + (seededUnit(i, 2) - 0.5) * 0.32;

    particles.push({
      baseRadiusNorm,
      angle,
      angularDrift: (seededUnit(i, 3) - 0.5) * 0.028,
      phase: seededUnit(i, 4) * Math.PI * 2,
      baseLength: 4.5 + seededUnit(i, 5) * 5.0,
      lineWidth: 1.65 + seededUnit(i, 6) * 0.9,
      baseAlpha: 0.42 + seededUnit(i, 7) * 0.48,
      color: sampleSpectrumColor(angle),
      offsetX: 0,
      offsetY: 0,
      vx: 0,
      vy: 0,
    });
  }
  return particles;
}

/**
 * Full-bleed cursor-reactive directional dash field inspired by the
 * Google Antigravity landing page, framing an open calm center for auth UI.
 */
export function AntigravityField() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const motionMedia = window.matchMedia('(prefers-reduced-motion: reduce)');
    let reducedMotion = motionMedia.matches;

    let width = window.innerWidth;
    let height = window.innerHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const computeCount = (w: number, h: number) =>
      Math.round(clamp((w * h) / 3100, 260, 520));

    let particles = createParticles(computeCount(width, height));

    const pointer = {
      x: width * 0.5,
      y: height * 0.5,
      targetX: width * 0.5,
      targetY: height * 0.5,
      vx: 0,
      vy: 0,
      active: false,
    };

    const halo = {
      x: 0,
      y: 0,
    };

    let rafId = 0;
    let lastTime = performance.now();

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);

      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      const nextCount = computeCount(width, height);
      if (Math.abs(nextCount - particles.length) > 40) {
        particles = createParticles(nextCount);
      }

      if (!pointer.active) {
        pointer.x = width * 0.5;
        pointer.y = height * 0.5;
        pointer.targetX = width * 0.5;
        pointer.targetY = height * 0.5;
      }
    };

    const drawFrame = (now: number, staticOnly: boolean) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;
      const t = now * 0.001;

      if (!staticOnly) {
        // Smooth pointer tracking and velocity estimation
        const prevX = pointer.x;
        const prevY = pointer.y;
        const followRate = 1 - Math.exp(-14 * dt);
        pointer.x = lerp(pointer.x, pointer.targetX, followRate);
        pointer.y = lerp(pointer.y, pointer.targetY, followRate);

        const instVx = (pointer.x - prevX) / Math.max(dt, 0.008);
        const instVy = (pointer.y - prevY) / Math.max(dt, 0.008);
        pointer.vx = lerp(pointer.vx, instVx, 0.25);
        pointer.vy = lerp(pointer.vy, instVy, 0.25);

        // Macro orbital follow: gently lean the entire chromatic ring toward cursor
        const targetHaloX = pointer.active
          ? clamp((pointer.x - width * 0.5) * 0.18, -140, 140)
          : 0;
        const targetHaloY = pointer.active
          ? clamp((pointer.y - height * 0.5) * 0.18, -120, 120)
          : 0;
        const haloLerp = 1 - Math.exp(-4.5 * dt);
        halo.x = lerp(halo.x, targetHaloX, haloLerp);
        halo.y = lerp(halo.y, targetHaloY, haloLerp);
      }

      ctx.clearRect(0, 0, width, height);

      const minDim = Math.min(width, height);
      const maxDim = Math.max(width, height);
      const innerR = minDim * 0.24;
      const outerR = maxDim * 0.64;
      const ringCenterX = width * 0.5 + halo.x;
      const ringCenterY = height * 0.48 + halo.y;
      const wakeRadius = 260;

      const pointerSpeed = Math.hypot(pointer.vx, pointer.vy);
      const pointerDirX = pointerSpeed > 8 ? pointer.vx / pointerSpeed : 0;
      const pointerDirY = pointerSpeed > 8 ? pointer.vy / pointerSpeed : 0;

      ctx.lineCap = 'round';

      for (let i = 0; i < particles.length; i += 1) {
        const p = particles[i];
        const radialSpan = outerR - innerR;
        const baseR = innerR + p.baseRadiusNorm * radialSpan;

        const breath = staticOnly
          ? 0
          : Math.sin(t * 0.9 + p.phase + baseR * 0.012) * 7;
        const driftedAngle = staticOnly ? p.angle : p.angle + t * p.angularDrift;
        const cosA = Math.cos(driftedAngle);
        const sinA = Math.sin(driftedAngle);

        const homeX = ringCenterX + cosA * (baseR + breath);
        const homeY = ringCenterY + sinA * (baseR + breath);

        let influence = 0;
        let targetRotation = driftedAngle;

        if (!staticOnly && pointer.active) {
          const curX = homeX + p.offsetX;
          const curY = homeY + p.offsetY;
          const dx = pointer.x - curX;
          const dy = pointer.y - curY;
          const dist = Math.hypot(dx, dy);

          if (dist < wakeRadius && dist > 1) {
            const falloff = 1 - dist / wakeRadius;
            influence = falloff * falloff;

            const nx = dx / dist;
            const ny = dy / dist;
            // Tangential swirl + subtle outward/inward balance prevents clumping
            const swirlSign = i % 2 === 0 ? 1 : -1;
            const tx = -ny * swirlSign;
            const ty = nx * swirlSign;

            const radialPush = dist < 85 ? -18 * (1 - dist / 85) : 14 * influence;
            const forceX =
              nx * radialPush +
              tx * 22 * influence +
              pointerDirX * Math.min(pointerSpeed * 0.04, 24) * influence;
            const forceY =
              ny * radialPush +
              ty * 22 * influence +
              pointerDirY * Math.min(pointerSpeed * 0.04, 24) * influence;

            p.vx += forceX * dt * 12;
            p.vy += forceY * dt * 12;

            // Blend particle heading smoothly from radial outward to cursor pull / wake
            const wakeAngle = Math.atan2(
              ny * 0.7 + pointerDirY * 0.45,
              nx * 0.7 + pointerDirX * 0.45,
            );
            const deltaAngle = Math.atan2(
              Math.sin(wakeAngle - driftedAngle),
              Math.cos(wakeAngle - driftedAngle),
            );
            targetRotation = driftedAngle + deltaAngle * clamp(influence * 1.15, 0, 0.92);
          }
        }

        if (!staticOnly) {
          // Spring back toward home orbit
          p.vx += -p.offsetX * 14 * dt;
          p.vy += -p.offsetY * 14 * dt;
          const damping = Math.exp(-6.5 * dt);
          p.vx *= damping;
          p.vy *= damping;
          p.offsetX = clamp(p.offsetX + p.vx * dt, -72, 72);
          p.offsetY = clamp(p.offsetY + p.vy * dt, -72, 72);
        }

        const x = homeX + p.offsetX;
        const y = homeY + p.offsetY;

        // Smooth edge taper near inner eye and outer perimeter
        const innerFade = clamp((p.baseRadiusNorm - 0.04) / 0.16, 0.15, 1);
        const outerFade = clamp((1.0 - p.baseRadiusNorm) / 0.18, 0.12, 1);
        const alpha = clamp(
          p.baseAlpha * innerFade * outerFade + influence * 0.25,
          0.08,
          0.92,
        );

        const speedBoost = Math.min(Math.hypot(p.vx, p.vy) * 0.035, 6);
        const len =
          p.baseLength * (0.65 + 0.35 * innerFade) + influence * 4.5 + speedBoost;
        const halfLen = len * 0.5;
        const dirX = Math.cos(targetRotation);
        const dirY = Math.sin(targetRotation);

        ctx.globalAlpha = alpha;
        ctx.strokeStyle = p.color;
        ctx.lineWidth = p.lineWidth + influence * 0.35;
        ctx.beginPath();
        ctx.moveTo(x - dirX * halfLen, y - dirY * halfLen);
        ctx.lineTo(x + dirX * halfLen, y + dirY * halfLen);
        ctx.stroke();
      }

      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      drawFrame(now, false);
      rafId = window.requestAnimationFrame(tick);
    };

    const handlePointerMove = (event: PointerEvent) => {
      pointer.targetX = event.clientX;
      pointer.targetY = event.clientY;
      pointer.active = true;
    };

    const handlePointerLeave = () => {
      pointer.active = false;
      pointer.targetX = width * 0.5;
      pointer.targetY = height * 0.5;
    };

    const handleResize = () => {
      resize();
      if (reducedMotion) {
        drawFrame(performance.now(), true);
      }
    };

    const handleMotionChange = (event: MediaQueryListEvent) => {
      reducedMotion = event.matches;
      window.cancelAnimationFrame(rafId);
      if (reducedMotion) {
        drawFrame(performance.now(), true);
      } else {
        lastTime = performance.now();
        rafId = window.requestAnimationFrame(tick);
      }
    };

    resize();
    if (reducedMotion) {
      drawFrame(performance.now(), true);
    } else {
      lastTime = performance.now();
      rafId = window.requestAnimationFrame(tick);
    }

    window.addEventListener('pointermove', handlePointerMove, { passive: true });
    window.addEventListener('pointerleave', handlePointerLeave, { passive: true });
    window.addEventListener('resize', handleResize);
    motionMedia.addEventListener('change', handleMotionChange);

    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerleave', handlePointerLeave);
      window.removeEventListener('resize', handleResize);
      motionMedia.removeEventListener('change', handleMotionChange);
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
