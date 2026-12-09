
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Mengizinkan akses development melalui ngrok
  allowedDevOrigins: [
    "starving-flint-upfront.ngrok-free.dev",
  ],
  images: {
    unoptimized: true, // wajib jika memakai next/image pada static export
  },

  // Konfigurasi Turbopack tetap dipertahankan
  turbopack: {
    root: process.cwd(),
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;