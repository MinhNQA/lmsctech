import React from 'react';
import { PortalShell } from '@/components/shell/PortalShell';

export default function PortalLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return <PortalShell>{children}</PortalShell>;
}
