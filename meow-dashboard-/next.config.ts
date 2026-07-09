import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  env: {
    NEXT_PUBLIC_API_URL: process.env.NEXT_PUBLIC_API_URL || 'https://meow-api.rupakchatterjee1998.workers.dev',
  },
};

export default nextConfig;
