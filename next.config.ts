import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  /* config options here */
  reactStrictMode: true,
  turbopack: {},
  // En desarrollo, abrir la app desde el teléfono en la misma red (http://192.168.x.x:3000).
  allowedDevOrigins: ["192.168.*.*"],
  images: {
    unoptimized: true,
  },
};

export default nextConfig;
