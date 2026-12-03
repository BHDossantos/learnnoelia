/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  experimental: { serverActions: { bodySizeLimit: "5mb" } },
  // Clean, store-friendly URLs for the legal pages (App Store / Play ask for a
  // privacy policy URL; shorter is better).
  // Baseline security headers. No page of this site is meant to be framed by
  // another site, so SAMEORIGIN is safe; mic/camera stay allowed for this
  // origin (pronunciation practice, voice submissions, live tutoring).
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=()" },
        ],
      },
    ];
  },
  async redirects() {
    return [
      { source: "/privacy", destination: "/legal/privacy", permanent: true },
      { source: "/terms", destination: "/legal/terms", permanent: true },
    ];
  },
};
export default nextConfig;
