import type { Metadata } from 'next';
import React from 'react';
import { DemoControlBar } from '@/components/shell/DemoControlBar';
import { ToastProvider } from '@/components/shell/ToastProvider';
import { DataProviderProvider } from '@/lib/data-provider/data-provider.context';
import './globals.css';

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
    <html lang="vi">
      <body className="min-h-screen bg-slate-50 text-slate-900">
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
