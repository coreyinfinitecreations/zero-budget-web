/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Apple reads this file to let the iOS app use this site's passkeys.
  async headers() {
    return [{ source: '/.well-known/apple-app-site-association', headers: [{ key: 'Content-Type', value: 'application/json' }] }];
  },
};

module.exports = nextConfig;
