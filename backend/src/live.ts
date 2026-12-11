import type { WSContext } from 'hono/ws'
import { type Command, queueSave } from './save-queue.js'
import type { Member } from './storage.js'
import { upgradeWebSocket } from './websocket.js'

// Only these fields may be changed. Everything else in a command is dropped,
// otherwise a command with "board_id" would move the object onto another board.
const EDITABLE = ['x', 'y', 'width', 'height', 'rotation', 'text', 'fontSize', 'bold', 'color']

function pickEditable(fields: Record<string, unknown>) {
  return Object.fromEntries(Object.entries(fields).filter(([key]) => EDITABLE.includes(key)))
}

// Turns a message from the browser into a command, or undefined if it is not a valid one.
function toCommand({ type, id, object, changes }: Record<string, any>): Command | undefined {
  if (type === 'create' && typeof object?.id === 'string' && typeof object.type === 'string') {
    return { type, object: { ...pickEditable(object), id: object.id, type: object.type } }
  }
  if (type === 'update' && typeof id === 'string' && typeof changes === 'object' && changes) {
    return { type, id, changes: pickEditable(changes) }
  }
  if (type === 'delete' && typeof id === 'string') return { type, id }
  return undefined
}

const isNumber = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value)

// Someone who has the board open right now: one per connection, so one per browser tab.
// Where their cursor is, what they selected and what they see (center and zoom) is only
// kept here while they are connected; none of it is saved.
type Peer = {
  id: string
  user: Member
  cursor?: { x: number; y: number }
  selectedId?: string | null
  view?: { x: number; y: number; scale: number }
}

// One room per board: everyone who has that board open right now.
const rooms = new Map<string, Map<WSContext, Peer>>()

function broadcast(boardId: string, message: object, except: WSContext) {
  const text = JSON.stringify(message)
  for (const ws of rooms.get(boardId)?.keys() ?? []) {
    if (ws !== except) ws.send(text)
  }
}

// An object someone selected is theirs until they select something else or leave.
function lockedByOther(boardId: string, objectId: string, ws: WSContext) {
  return [...(rooms.get(boardId) ?? [])].some(([other, peer]) => other !== ws && peer.selectedId === objectId)
}

// For the overview: who is on this board right now (each person once, even with several tabs).
export function onlineUserIds(boardId: string) {
  return [...new Set([...(rooms.get(boardId)?.values() ?? [])].map(peer => peer.user.id))]
}

// What only concerns the people on the board right now; it goes to the others, not to the database.
function onPresence(boardId: string, ws: WSContext, peer: Peer, message: Record<string, any>) {
  const { type, x, y, scale, objectId } = message
  if (type === 'cursor' && isNumber(x) && isNumber(y)) {
    peer.cursor = { x, y }
    broadcast(boardId, { type, id: peer.id, x, y }, ws)
  }
  if (type === 'view' && isNumber(x) && isNumber(y) && isNumber(scale)) {
    peer.view = { x, y, scale }
    broadcast(boardId, { type, id: peer.id, x, y, scale }, ws)
  }
  if (type === 'select' && (objectId === null || typeof objectId === 'string')) {
    if (objectId && lockedByOther(boardId, objectId, ws)) return
    peer.selectedId = objectId
    broadcast(boardId, { type, id: peer.id, objectId }, ws)
  }
}

// The live connection of a board. Login and membership were already checked by the
// middleware during the handshake, which also stored who this is (c.get('user')).
export const live = upgradeWebSocket((c) => {
  const boardId = c.req.param('id')!
  const peer: Peer = { id: crypto.randomUUID(), user: c.get('user') as Member }
  return {
    // Newcomers learn who is already there; everyone else learns who came.
    onOpen(_event, ws) {
      if (!rooms.has(boardId)) rooms.set(boardId, new Map())
      const room = rooms.get(boardId)!
      ws.send(JSON.stringify({ type: 'welcome', id: peer.id, peers: [...room.values()] }))
      broadcast(boardId, { type: 'join', peer }, ws)
      room.set(ws, peer)
    },
    onMessage(event, ws) {
      let message
      try {
        message = JSON.parse(String(event.data))
      }
      catch {
        return
      }
      if (typeof message !== 'object' || !message) return
      const command = toCommand(message)
      if (!command) return onPresence(boardId, ws, peer, message)
      // Only one person edits an object at a time: whoever has it selected.
      const objectId = command.type === 'create' ? command.object.id : command.id
      if (lockedByOther(boardId, objectId, ws)) return
      queueSave(boardId, command)
      broadcast(boardId, command, ws)
    },
    // Leaving also releases whatever this person had selected.
    onClose(_event, ws) {
      const room = rooms.get(boardId)
      room?.delete(ws)
      if (room?.size === 0) rooms.delete(boardId)
      broadcast(boardId, { type: 'leave', id: peer.id }, ws)
    },
  }
})
