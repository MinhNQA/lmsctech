import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  transpilePackages: ['@lms/shared'],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
