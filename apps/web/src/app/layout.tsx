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
  title: 'LMS CTech',
  description: 'Cổng học tập trực tuyến LMS CTech',
};

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <html lang="vi" className={beVietnamPro.variable}>
      <body className="flex min-h-screen flex-col bg-[#F7FAF6] font-sans text-slate-900 antialiased">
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
