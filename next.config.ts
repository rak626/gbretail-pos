import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  poweredByHeader: false,
  reactStrictMode: true,
  experimental: {
    optimizePackageImports: ["lucide-react", "recharts"],
  },
  // Server-side proxy to the standalone backend container: in production
  // NEXT_PUBLIC_API_URL is unset, so the browser calls /api/* on THIS origin and
  // Next rewrites those requests to the backend. Auth cookies stay first-party.
  // Local dev leaves API_PROXY_TARGET unset and talks to the backend directly.
  async rewrites() {
    const target = process.env.API_PROXY_TARGET; // e.g. https://gbretail-backend.vercel.app
    const directBase = process.env.NEXT_PUBLIC_API_URL;
    // Fail closed: with neither value set, /api/* has no destination and every
    // data call would silently 404 in production instead of failing the build.
    if (process.env.NODE_ENV === "production" && !target && !directBase) {
      throw new Error(
        "API_PROXY_TARGET is required for production builds (or NEXT_PUBLIC_API_URL for a direct backend)."
      );
    }
    return target ? [{ source: "/api/:path*", destination: `${target}/api/:path*` }] : [];
  },
  async headers() {
    return [
      {
        // Next owns page headers; /api/* responses get theirs from the Hono
        // backend (secureHeaders), so they must not be stamped twice here.
        source: "/((?!api|_next/static|_next/image|favicon.ico).*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Content-Security-Policy",
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob:",
              "font-src 'self' data:",
              // Production is same-origin (/api/* proxy) — never widen it to a
              // developer's localhost origin when NEXT_PUBLIC_API_URL is unset.
              "connect-src 'self'" + (process.env.NEXT_PUBLIC_API_URL ? ` ${process.env.NEXT_PUBLIC_API_URL}` : ""),
              "frame-ancestors 'none'",
            ].join("; "),
          },
          ...(process.env.NODE_ENV === "production"
            ? [{ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" }]
            : []),
        ],
      },
    ];
  },
};

export default nextConfig;
