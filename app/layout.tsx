import './globals.css'
import type { Metadata } from 'next'
import { defaults, mapUrl } from './kitchen'

const base = new URL(process.env.SITE_URL || 'http://localhost:3000')
const indexable =
  process.env.RAYATO_MODE === 'orders' &&
  process.env.VERCEL_ENV !== 'preview' &&
  (!process.env.CONTEXT || process.env.CONTEXT === 'production') &&
  base.protocol === 'https:'
const title = 'Rayato | Kuzhi Mandi, Grills & Fresh Juices in Kochi'
const description =
  'Explore the Rayato menu, request a table or order for pickup and dine-in. Open 8 AM to 11 PM with free delivery within 15 km.'
export const metadata: Metadata = {
  metadataBase: base,
  title,
  description,
  icons: { icon: '/favicon.svg' },
  alternates: { canonical: '/' },
  robots: { index: indexable, follow: indexable },
  openGraph: { title, description, url: '/', images: ['/mandi.webp'], locale: 'en_IN' },
}
const restaurant = {
  '@context': 'https://schema.org',
  '@type': 'Restaurant',
  name: 'Rayato',
  url: base.href,
  image: new URL('/mandi.webp', base).href,
  telephone: '+' + defaults.whatsapp,
  hasMap: mapUrl,
  address: {
    '@type': 'PostalAddress',
    addressLocality: 'Kochi',
    addressRegion: 'Kerala',
    addressCountry: 'IN',
  },
  hasMenu: new URL('/#menu', base).href,
  servesCuisine: ['Mandi', 'Grills'],
}
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        {indexable && (
          <script
            type="application/ld+json"
            dangerouslySetInnerHTML={{ __html: JSON.stringify(restaurant).replace(/</g, '\\u003c') }}
          />
        )}
        {children}
      </body>
    </html>
  )
}
