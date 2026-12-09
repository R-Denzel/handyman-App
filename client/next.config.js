/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
}

// `npm run build:mobile` sets MOBILE_BUILD=1: export plain static files into out/
// for the iOS and Android apps (Capacitor). The web build is unchanged.
if (process.env.MOBILE_BUILD === '1') {
  nextConfig.output = 'export'
  nextConfig.images = { unoptimized: true }
  nextConfig.trailingSlash = true
}

module.exports = nextConfig
