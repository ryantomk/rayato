import { localDemo } from '../runtime'
import Access from './access'
export const dynamic = 'force-dynamic'
export default function SignIn() {
  return <Access demo={localDemo} configured={!!process.env.SUPABASE_SECRET_KEY} />
}
