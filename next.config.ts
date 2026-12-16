import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Every page in this app reads a cookie and hits Supabase, so there is
  // nothing worth statically pre-rendering. Keeping this explicit stops
  // `next build` from trying to prerender /manager and /me and failing on
  // the cookie read.
  reactStrictMode: true,
};

export default nextConfig;
