import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV !== "production"

// Only photos uploaded to this app may use the image service
const storageHost = process.env.NEXT_PUBLIC_SUPABASE_URL ? new URL(process.env.NEXT_PUBLIC_SUPABASE_URL).hostname : "*.supabase.co"

const securityHeaders = [
  {
    key: "X-DNS-Prefetch-Control",
    value: "on",
  },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
  {
    key: "X-Content-Type-Options",
    value: "nosniff",
  },
  {
    key: "X-Frame-Options",
    value: "SAMEORIGIN",
  },
  {
    key: "Referrer-Policy",
    value: "strict-origin-when-cross-origin",
  },
  {
    // Another site that opens Trackr in a new window gets no handle on it
    key: "Cross-Origin-Opener-Policy",
    value: "same-origin-allow-popups",
  },
  {
    key: "Permissions-Policy",
    value: "camera=(self), microphone=(self), geolocation=(), browsing-topics=(), payment=(), usb=()",
  },
  {
    key: "Content-Security-Policy",
    value: [
      "default-src 'self'",
      // 'wasm-unsafe-eval' lets the photo check run (src/lib/photo-check.ts); it does not allow eval of scripts
      // 'unsafe-eval' is only needed by the dev server (React Refresh)
      `script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval'${isDev ? " 'unsafe-eval'" : ""} https://va.vercel-scripts.com`,
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https:",
      "font-src 'self' data:",
      `connect-src 'self' https://*.supabase.co wss://*.supabase.co https://vitals.vercel-insights.com${isDev ? " ws://localhost:*" : ""}`,
      "media-src 'self' blob: https://*.supabase.co",
      "worker-src 'self' blob:",
      "manifest-src 'self'",
      "object-src 'none'",
      "frame-ancestors 'self'",
      ...(isDev ? [] : ["upgrade-insecure-requests"]),
      "base-uri 'self'",
      "form-action 'self'",
    ].join("; "),
  },
];

const nextConfig: NextConfig = {
  poweredByHeader: false,
  // The India college list the College field searches (read from disk by /api/colleges)
  outputFileTracingIncludes: { "/api/colleges": ["./src/lib/colleges/colleges.txt"] },
  experimental: {
    // Page data stays in the client router cache for 5 minutes, so a tab never waits for the server.
    // Feeds, notifications and messages load their own live data; TabKeeper refreshes Profile and Arena.
    staleTimes: { dynamic: 300, static: 300 },
  },
  images: {
    remotePatterns: [{ protocol: "https", hostname: storageHost, pathname: "/storage/v1/object/public/**" }],
    // An upload never changes, so its small copy is made once and kept for 31 days (lib/small-image.ts)
    minimumCacheTTL: 60 * 60 * 24 * 31,
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
      {
        // The folder name carries the version (scripts/photo-check-files.mjs)
        source: "/photo-check/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // The landing page film, same idea: a new film gets a new folder (src/components/landing/film.tsx)
        source: "/film/:path*",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
      {
        // Drawings and pictures of the app itself: kept for a day, then refreshed behind the scenes
        source: "/:file(avatars/.*|.*\\.webp|icon-.*\\.png|apple-touch-icon\\.png)",
        headers: [{ key: "Cache-Control", value: "public, max-age=86400, stale-while-revalidate=2592000" }],
      },
      {
        source: "/sw.js",
        headers: [
          {
            key: "Cache-Control",
            value: "no-cache, no-store, must-revalidate",
          },
          {
            key: "Pragma",
            value: "no-cache",
          },
          {
            key: "Expires",
            value: "0",
          },
          {
            key: "Service-Worker-Allowed",
            value: "/",
          },
        ],
      },
      {
        source: "/manifest.json",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
      {
        source: "/manifest.webmanifest",
        headers: [
          {
            key: "Cache-Control",
            value: "public, max-age=0, must-revalidate",
          },
        ],
      },
    ];
  },
};

export default nextConfig;
