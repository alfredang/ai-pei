// Webhook auto-deploy smoke test — safe to remove.
import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  output: "standalone",
  // Next's standalone tracer doesn't auto-include the optional native
  // subpackages shipped alongside @anthropic-ai/claude-agent-sdk (the
  // linux-x64 / arm64 binary that powers the chatbot subprocess). Force
  // them in so the Docker image isn't missing the binary at runtime.
  outputFileTracingIncludes: {
    "/api/chat": ["./node_modules/@anthropic-ai/**/*"],
    "/api/ai/assist": ["./node_modules/@anthropic-ai/**/*"],
  },
  images: {
    remotePatterns: [
      { protocol: "https", hostname: "www.tertiaryinfotech.edu.sg" },
      // Cloudflare R2 public buckets (logo, uploaded media).
      { protocol: "https", hostname: "*.r2.dev" },
      // R2 custom domain / S3 endpoint.
      { protocol: "https", hostname: "*.r2.cloudflarestorage.com" },
    ],
  },
  async redirects() {
    // Dynamic redirects (from `redirects` DB table) are handled in middleware.
    // /studentlogin: the name people guess for the LMS sign-in (query kept).
    return [{ source: "/studentlogin", destination: "/learnerlogin", permanent: true }];
  },
};

export default nextConfig;
