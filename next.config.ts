import type { NextConfig } from "next";

const mediaCdnOrigin = (process.env.MEDIA_CDN_BASE_URL || "").replace(/\/+$/, "");

// Always allow VietArgo media CDN & Cloudflare R2 origins even when MEDIA_CDN_BASE_URL
// is only injected at runtime (e.g. Dokploy container env, not Docker build args).
const allowedMediaOrigins = [
  "https://media.vietargo.com",
  "https://*.vietargo.com",
  "https://*.r2.dev",
  "https://*.r2.cloudflarestorage.com",
  mediaCdnOrigin,
]
  .filter(Boolean)
  .join(" ");

const cspDirectives = [
  "default-src 'self'",
  "base-uri 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "form-action 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  `img-src 'self' data: blob: ${allowedMediaOrigins}`.trim(),
  "font-src 'self' data:",
  "worker-src 'self' blob:",
  `connect-src 'self' ${allowedMediaOrigins}`.trim(),
].join("; ");

const securityHeaders = [
  { key: "Content-Security-Policy", value: cspDirectives },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Strict-Transport-Security",
    value: "max-age=63072000; includeSubDomains; preload",
  },
];

const nextConfig: NextConfig = {
  reactStrictMode: true,
  output: "standalone",
  poweredByHeader: false,
  async redirects() {
    return [
      {
        source: "/xep-container",
        destination: "/container-packing",
        permanent: true,
      },
      {
        source: "/xep-pallet",
        destination: "/pallet-packing",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: securityHeaders,
      },
    ];
  },
};

export default nextConfig;
