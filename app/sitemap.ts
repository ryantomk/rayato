export default function sitemap() {
  const url = process.env.SITE_URL
  return url?.startsWith('https://') &&
    process.env.RAYATO_MODE === 'orders' &&
    process.env.VERCEL_ENV !== 'preview' &&
    (!process.env.CONTEXT || process.env.CONTEXT === 'production')
    ? [{ url }]
    : []
}
