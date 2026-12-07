import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  experimental: {
    // Admin image uploads (max 5 MB per image, plus form fields).
    serverActions: { bodySizeLimit: "6mb" },
  },
};

export default nextConfig;
