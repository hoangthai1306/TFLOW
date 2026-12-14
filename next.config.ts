import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  reactStrictMode: true,
  // Static HTML export into `out/` so Tauri can bundle it; no Next server in production (DEC-025).
  output: "export",
};

export default nextConfig;
