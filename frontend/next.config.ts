import type { NextConfig } from "next";

const hosted =
  process.env.VERCEL === "1" ||
  process.env.NEXT_PUBLIC_DEPLOYMENT_TARGET === "hosted";
if (hosted) {
  const endpoint = process.env.NEXT_PUBLIC_API_BASE_URL;
  const url = endpoint ? new URL(endpoint) : null;
  if (
    !url ||
    url.protocol !== "https:" ||
    !url.hostname.includes(".") ||
    url.hostname === "localhost" ||
    url.hostname.startsWith("127.") ||
    url.username ||
    url.password ||
    url.pathname !== "/" ||
    url.search ||
    url.hash
  ) {
    throw new Error(
      "Hosted builds require NEXT_PUBLIC_API_BASE_URL set to the backend HTTPS origin.",
    );
  }
}
const nextConfig: NextConfig = {
  devIndicators: false,
  env: { NEXT_PUBLIC_DEPLOYMENT_TARGET: hosted ? "hosted" : "local" },
};
export default nextConfig;
