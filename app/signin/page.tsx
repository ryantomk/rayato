import { configured, localDemo } from '../runtime'
import Access from './access'
export const dynamic = 'force-dynamic'
export default async function SignIn({ searchParams }: { searchParams: Promise<{ link?: string }> }) {
  const expired = (await searchParams).link === 'expired'
  return <Access demo={localDemo} configured={configured && !!process.env.SITE_URL} expired={expired} />
}
