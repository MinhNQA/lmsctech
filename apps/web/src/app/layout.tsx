import type { Metadata } from 'next';
import { Be_Vietnam_Pro } from 'next/font/google';
import React from 'react';
import { DemoControlBar } from '@/components/shell/DemoControlBar';
import { ToastProvider } from '@/components/shell/ToastProvider';
import { DataProviderProvider } from '@/lib/data-provider/data-provider.context';
import './globals.css';

const beVietnamPro = Be_Vietnam_Pro({
  subsets: ['vietnamese', 'latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-be-vietnam-pro',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'LMS CTech — Hệ thống Quản lý Học tập',
  description:
    'Hệ thống Quản lý Học tập LMS CTech v0.1 hỗ trợ chế độ kép Dual-Mode (DB+FE+BE & LocalStorage+BE).',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="min-h-screen bg-slate-50 font-sans text-slate-900 antialiased">
        <ToastProvider>
          <DataProviderProvider>
            <DemoControlBar />
            {children}
          </DataProviderProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
