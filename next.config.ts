import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  // `npm run dev` only serves its scripts to localhost. To open the dev server from a phone through a tunnel
  // (ngrok, for example), list the tunnel's host in HONYAKU_DEV_ORIGINS, or the page loads but no button works.
  allowedDevOrigins: (process.env.HONYAKU_DEV_ORIGINS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),
};

export default nextConfig;
