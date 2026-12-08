/** Configure the development origin and same-origin routes from Next.js to Django. */

import type { NextConfig } from "next";

/** Choose the Django origin for API, admin, and static rewrites; GraphQL can override its full destination separately. */
const backendUrl = process.env.BACKEND_ENDPOINT ?? "http://localhost:8000";

/** Allow the loopback development origin and preserve trailing slashes before applying Django proxy routes. */
const nextConfig: NextConfig = {
  allowedDevOrigins: ["127.0.0.1"],
  skipTrailingSlashRedirect: true,

  /** Proxy frontend paths to Django, preserving slash variants for API and admin requests. */
  async rewrites() {
    return [
      {
        source: "/graphql",
        destination: process.env.GRAPHQL_ENDPOINT ?? `${backendUrl}/graphql/`,
      },
      {
        source: "/api/:path*/",
        destination: `${backendUrl}/api/:path*/`,
      },
      {
        source: "/api/:path*",
        destination: `${backendUrl}/api/:path*`,
      },
      {
        source: "/admin",
        destination: `${backendUrl}/admin/`,
      },
      {
        source: "/admin/",
        destination: `${backendUrl}/admin/`,
      },
      {
        source: "/admin/:path*/",
        destination: `${backendUrl}/admin/:path*/`,
      },
      {
        source: "/admin/:path*",
        destination: `${backendUrl}/admin/:path*`,
      },
      {
        source: "/static/:path*",
        destination: `${backendUrl}/static/:path*`,
      },
    ];
  },
};

export default nextConfig;
