import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Keep the original middleware URL so Next emits same-origin Location paths.
  skipMiddlewareUrlNormalize: true,
};

export default nextConfig;
