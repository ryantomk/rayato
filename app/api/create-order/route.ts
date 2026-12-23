import { checkout } from '../kitchen/checkout'
export const dynamic = 'force-dynamic'
export const POST = (req: Request) => checkout(req, 'create')
