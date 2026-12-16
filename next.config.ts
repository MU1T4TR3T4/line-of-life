import type { NextConfig } from "next";

/**
 * PAGES_BASE_PATH (ex.: "/line-of-life") gera o site estático para o GitHub Pages.
 * Sem ela, roda normal (npm run dev, Vercel).
 */
const base = process.env.PAGES_BASE_PATH;

const nextConfig: NextConfig = {
  reactStrictMode: true,
  ...(base !== undefined ? { output: "export", basePath: base || undefined, trailingSlash: true } : {}),
};

export default nextConfig;
