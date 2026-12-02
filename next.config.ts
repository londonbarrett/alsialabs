import type { NextConfig } from "next"
import createNextIntlPlugin from "next-intl/plugin"

const withNextIntl = createNextIntlPlugin("./lib/i18n/request.ts")

const nextConfig: NextConfig = {
  distDir: process.env.ALSIA_DIST_DIR ?? ".next",
  devIndicators: false,
  experimental: {
    authInterrupts: true,
  },
}

export default withNextIntl(nextConfig)
