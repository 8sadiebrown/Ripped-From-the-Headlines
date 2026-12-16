import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  serverExternalPackages: ["@libsql/client", "bcryptjs"],
  poweredByHeader: false,
};

export default nextConfig;
