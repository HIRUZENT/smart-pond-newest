import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  allowedDevOrigins: [
    "starving-flint-upfront.ngrok-free.dev",
  ],

  images: {
    unoptimized: true,
  },
};

export default nextConfig;