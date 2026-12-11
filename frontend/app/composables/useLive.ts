import type { BoardObject } from '~/types/canvas-object'
import type { PresenceMessage, PresenceUpdate } from './usePresence'

// Changes to the objects; they go over the live connection in both directions. Same shape as in the backend.
// Next to them, presence messages (cursors, selections, who comes and goes) use the same connection.
export type Command =
  | { type: 'create', object: BoardObject }
  | { type: 'update', id: string, changes: Partial<BoardObject> }
  | { type: 'delete', id: string }

// The only place in the frontend that knows the WebSocket. Only one board is open at a time,
// so there is one connection for the whole app.
let socket: WebSocket | null = null
const COMMANDS = ['create', 'update', 'delete']

export function useLive() {
  const wsBase = useRuntimeConfig().public.apiBase.replace(/^http/, 'ws')

  // Opens the connection to a board; resolves once it is open. The browser sends the
  // login cookies with the handshake, so the backend knows who connects.
  // Every command someone else sends to this board goes to onCommand, everything about who is there to onPresence.
  function connect(boardId: string, onCommand: (command: Command) => void, onPresence: (message: PresenceMessage) => void) {
    disconnect()
    const ws = new WebSocket(`${wsBase}/boards/${boardId}/live`)
    socket = ws
    ws.onmessage = (event) => {
      const message = JSON.parse(event.data)
      if (COMMANDS.includes(message.type)) onCommand(message)
      else onPresence(message)
    }
    return new Promise<void>((resolve, reject) => {
      ws.onopen = () => resolve()
      ws.onerror = () => reject(new Error('Live connection to the board failed'))
    })
  }

  function send(message: Command | PresenceUpdate) {
    if (socket?.readyState === WebSocket.OPEN) socket.send(JSON.stringify(message))
  }

  function disconnect() {
    socket?.close()
    socket = null
  }

  return { connect, send, disconnect }
}
