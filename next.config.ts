import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env.YORU_BUILD_DIRECTORY || '.next',
};

export default nextConfig;
