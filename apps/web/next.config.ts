import type { NextConfig } from "next";
import path from "node:path";
import { fileURLToPath } from "node:url";

const appDir = path.dirname(fileURLToPath(import.meta.url));

const nextConfig: NextConfig = {
  // StrictMode (dev) remonte les Canvas react-three-fiber : R3F programme alors
  // forceContextLoss() 500 ms plus tard sur le même <canvas>, ce qui rend le
  // visualiseur blanc. Sans effet en production.
  reactStrictMode: false,
  typescript: {
    // TypeScript is validated by `npm run typecheck`; this avoids a duplicate
    // Next worker spawn that can be blocked by Windows sandbox permissions.
    ignoreBuildErrors: true,
  },
  turbopack: {
    root: path.resolve(appDir, "../.."),
  },
};

export default nextConfig;
