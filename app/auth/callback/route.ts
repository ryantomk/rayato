import { cookies } from 'next/headers'
import { authClient, localDemo } from '../../runtime'

function finish(location: string) {
  // Drop the short-lived authorization code even when the exchange fails.
  return new Response(null, {
    status: 303,
    headers: {
      Location: location,
      'Cache-Control': 'private, no-store',
      'Referrer-Policy': 'no-referrer',
    },
  })
}

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams
  const code = params.get('code')
  const flowId = params.get('sb_flow_id')
  const jar = await cookies()
  const intent = jar.get('rayato-return')?.value
  const destination = intent === 'manage' || intent === 'book' || intent === 'bag' ? intent : 'menu'
  const retry = '/signin?link=expired#' + destination
  if (
    localDemo ||
    params.has('error') ||
    !code ||
    code.length > 512 ||
    params.getAll('code').length !== 1 ||
    (flowId !== null && !/^[a-zA-Z0-9_-]{8,64}$/.test(flowId))
  )
    return finish(retry)
  try {
    const client = await authClient()
    const { data, error } = await client.auth.exchangeCodeForSession(
      code,
      flowId ? { flowId } : undefined,
    )
    if (error || !data.session) return finish(retry)
    jar.set('rayato-return', '', { path: '/auth/callback', maxAge: 0, httpOnly: true, sameSite: 'lax' })
    return finish(destination === 'manage' ? '/dashboard' : '/#' + destination)
  } catch {
    return finish(retry)
  }
}
