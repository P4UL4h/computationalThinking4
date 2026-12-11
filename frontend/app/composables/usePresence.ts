import type { Member } from '~/types/board'

// Someone else who has this board open right now (one per browser tab).
// cursor and view are in canvas coordinates, so they mean the same spot for everyone, whatever their zoom.
export interface Peer {
  id: string
  user: Member
  cursor?: { x: number, y: number }
  selectedId?: string | null
  view?: { x: number, y: number, scale: number }
}

// What this browser tells the others. The server adds who sent it.
export type PresenceUpdate =
  | { type: 'cursor', x: number, y: number }
  | { type: 'select', objectId: string | null }
  | { type: 'view', x: number, y: number, scale: number }

// What the server tells this browser about the others.
export type PresenceMessage =
  | { type: 'welcome', id: string, peers: Peer[] }
  | { type: 'join', peer: Peer }
  | { type: 'leave', id: string }
  | { type: 'cursor', id: string, x: number, y: number }
  | { type: 'select', id: string, objectId: string | null }
  | { type: 'view', id: string, x: number, y: number, scale: number }

// Every person keeps the same color on every board and in every browser.
const COLORS = ['#e11d48', '#2563eb', '#16a34a', '#d97706', '#7c3aed', '#0891b2']
export function peerColor(userId: string) {
  const hash = [...userId].reduce((sum, char) => sum + char.charCodeAt(0), 0)
  return COLORS[hash % COLORS.length]!
}

let lastView = ''

// Who else is on the board, where their cursor is, what they selected and what they see.
// It is never saved: it only exists while everyone is connected.
export function usePresence() {
  const live = useLive()
  const peers = useState<Peer[]>('peers', () => [])

  function receive(message: PresenceMessage) {
    if (message.type === 'welcome') peers.value = message.peers
    else if (message.type === 'join') peers.value = [...peers.value, message.peer]
    else if (message.type === 'leave') peers.value = peers.value.filter(peer => peer.id !== message.id)
    else peers.value = peers.value.map(peer => (peer.id === message.id ? changed(peer, message) : peer))
  }

  function changed(peer: Peer, message: PresenceMessage): Peer {
    if (message.type === 'cursor') return { ...peer, cursor: { x: message.x, y: message.y } }
    if (message.type === 'select') return { ...peer, selectedId: message.objectId }
    if (message.type === 'view') return { ...peer, view: { x: message.x, y: message.y, scale: message.scale } }
    return peer
  }

  function reset() {
    peers.value = []
    lastView = ''
  }

  function moveCursor(x: number, y: number) {
    live.send({ type: 'cursor', x, y })
  }

  function select(objectId: string | null) {
    live.send({ type: 'select', objectId })
  }

  // Only sent when it really changed: two people following each other would otherwise
  // keep sending the same view back and forth.
  function shareView(x: number, y: number, scale: number) {
    const view = { type: 'view' as const, x: Math.round(x), y: Math.round(y), scale: Math.round(scale * 100) / 100 }
    const key = JSON.stringify(view)
    if (key === lastView) return
    lastView = key
    live.send(view)
  }

  // The other person who has this object selected; while they do, it is locked for everyone else.
  function lockedBy(objectId: string) {
    return peers.value.find(peer => peer.selectedId === objectId)
  }

  return { peers: readonly(peers), receive, reset, moveCursor, select, shareView, lockedBy }
}
