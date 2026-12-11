import { createNodeWebSocket } from '@hono/node-ws'
import { Hono } from 'hono'

// The one Hono app of the backend. It is created here and not in index.ts, because the
// WebSocket helper needs it, and the board routes need the helper before index.ts is done.
export const app = new Hono()
export const { upgradeWebSocket, injectWebSocket } = createNodeWebSocket({ app })
