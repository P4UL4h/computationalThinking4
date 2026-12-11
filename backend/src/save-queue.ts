import { type BoardObject, deleteObject, insertObject, updateObject } from './storage.js'

// What a client sends over the live connection, and what the others receive.
export type Command =
  | { type: 'create'; object: BoardObject }
  | { type: 'update'; id: string; changes: Record<string, unknown> }
  | { type: 'delete'; id: string }

// Commands go to the other clients right away, but to the database only every SAVE_INTERVAL.
// Until then only the latest state of each object waits here: dragging a sticky note
// sends dozens of updates, but the database gets one.
const SAVE_INTERVAL = 300
const pending = new Map<string, { boardId: string; command: Command }>()

export function queueSave(boardId: string, command: Command) {
  const id = command.type === 'create' ? command.object.id : command.id
  // The board is part of the key, so a command on one board can never mix with another board.
  const key = `${boardId}/${id}`
  const queued = pending.get(key)?.command
  if (command.type === 'update' && queued?.type === 'delete') return
  if (command.type === 'update' && queued?.type === 'create') {
    command = { type: 'create', object: { ...queued.object, ...command.changes } }
  }
  else if (command.type === 'update' && queued?.type === 'update') {
    command = { ...command, changes: { ...queued.changes, ...command.changes } }
  }
  else if (command.type === 'delete' && queued?.type === 'create') {
    // Created and deleted before it was ever saved: the database never needs to know.
    pending.delete(key)
    return
  }
  pending.set(key, { boardId, command })
}

async function write({ boardId, command }: { boardId: string; command: Command }) {
  try {
    if (command.type === 'create') await insertObject(boardId, command.object)
    if (command.type === 'update') await updateObject(boardId, command.id, command.changes)
    if (command.type === 'delete') await deleteObject(boardId, command.id)
  }
  catch (error) {
    console.error('Saving failed:', error)
  }
}

// Writes everything that is waiting. One write after the other, so an update never
// overtakes the create of the same object.
let saving = Promise.resolve()
export function flush() {
  saving = saving.then(async () => {
    const batch = [...pending.values()]
    pending.clear()
    await Promise.all(batch.map(write))
  })
  return saving
}

setInterval(flush, SAVE_INTERVAL)
