import type { Metadata } from 'next';
import React from 'react';
import { LoginForm } from '@/components/auth/LoginForm';
import { ParticleBg } from '@/components/auth/ParticleBg';

export const metadata: Metadata = {
  title: 'Đăng nhập · LMS CTech',
};

export default function LoginPage() {
  return (
    <div className="relative flex w-full flex-1 items-center justify-center overflow-x-hidden bg-white px-4 py-10 text-[#0F1115]">
      <ParticleBg />
      <main className="relative z-10 flex w-full items-center justify-center">
        <LoginForm />
      </main>
    </div>
  );
}
