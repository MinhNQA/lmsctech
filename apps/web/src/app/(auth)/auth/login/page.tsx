import React from 'react';
import { AntigravityField } from '@/components/auth/AntigravityField';
import { LoginCard } from '@/components/auth/LoginCard';

const SSR_FLECKS = [
  [8, 14, 10, 15, '#4285F4'],
  [16, 28, 18, 29, '#4285F4'],
  [12, 74, 14, 75, '#4285F4'],
  [22, 86, 24, 85, '#34A853'],
  [26, 18, 28, 19, '#EA4335'],
  [31, 68, 33, 69, '#FBBC05'],
  [72, 16, 74, 17, '#4285F4'],
  [78, 34, 80, 35, '#4285F4'],
  [84, 22, 86, 21, '#34A853'],
  [88, 62, 90, 63, '#EA4335'],
  [76, 78, 78, 79, '#4285F4'],
  [92, 82, 94, 81, '#FBBC05'],
  [44, 10, 46, 11, '#4285F4'],
  [58, 88, 60, 89, '#4285F4'],
] as const;

export default function LoginPage() {
  return (
    <div className="relative flex min-h-[calc(100vh-44px)] w-full items-center justify-center overflow-hidden bg-white px-4 py-8 text-[#0F1115]">
      {/* Static SSR first-paint micro-flecks; covered cleanly once canvas mounts */}
      <svg
        aria-hidden="true"
        viewBox="0 0 100 100"
        preserveAspectRatio="none"
        className="pointer-events-none fixed inset-0 z-0 h-full w-full opacity-20"
      >
        {SSR_FLECKS.map(([x1, y1, x2, y2, stroke], idx) => (
          <line
            key={idx}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke={stroke}
            strokeWidth="0.22"
            strokeLinecap="round"
          />
        ))}
      </svg>

      <AntigravityField />
      <LoginCard />
    </div>
  );
}
