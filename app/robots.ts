export default function robots() {
  const url = process.env.SITE_URL
  return url?.startsWith('https://') &&
    process.env.RAYATO_MODE === 'orders' &&
    process.env.VERCEL_ENV !== 'preview' &&
    (!process.env.CONTEXT || process.env.CONTEXT === 'production')
    ? {
        rules: { userAgent: '*', allow: '/', disallow: ['/api/', '/signin'] },
        sitemap: new URL('/sitemap.xml', url).href,
      }
    : { rules: { userAgent: '*', disallow: '/' } }
}
