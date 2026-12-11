import type { BoardObject, ObjectTemplate, Rect, StyleChanges, TextObject } from '~/types/canvas-object'
import type { Command } from './useLive'

const TEXT_DEFAULTS = { text: '', fontSize: FONT_SIZES.M, bold: false }

// Starting attributes of a new object, per variant. Only variants with text get text attributes.
const DEFAULTS: Record<BoardObject['type'], Rect & Partial<TextObject> & { rotation?: number }> = {
  'sticky-note': { x: 0, y: 0, width: GRID_SIZE * 8, height: GRID_SIZE * 8, rotation: 0, ...TEXT_DEFAULTS },
  'text': { x: 0, y: 0, width: GRID_SIZE * 10, height: GRID_SIZE * 3, ...TEXT_DEFAULTS },
  'circle': { x: 0, y: 0, width: GRID_SIZE * 6, height: GRID_SIZE * 6 },
}

type ObjectChanges = Partial<Rect> & StyleChanges & { text?: string, rotation?: number }

// The board state is the single source of truth for which objects exist and what they look like.
// Components only read it; every change is a command. Own commands are applied right away
// and sent to the others (useLive); commands of the others arrive there and are applied the same way.
// credentials: the backend only lets members of the board in, so it needs the login cookies.
export function useBoard() {
  const api = $fetch.create({ baseURL: useRuntimeConfig().public.apiBase, credentials: 'include' })
  const live = useLive()
  const presence = usePresence()
  const objects = useState<BoardObject[]>('objects', () => [])

  // Opens a board. The live connection comes first, so no change of the others gets lost
  // while the objects are loading: those are applied on top once the objects are there.
  async function load(id: string) {
    let loaded = false
    const early: Command[] = []
    await live.connect(id, command => (loaded ? apply(command) : early.push(command)), presence.receive)
    objects.value = await api<BoardObject[]>(`/boards/${id}/objects`)
    loaded = true
    early.forEach(apply)
  }

  function leave() {
    live.disconnect()
    presence.reset()
  }

  // Applying a command twice does no harm, so the early commands above may already be in the loaded objects.
  function apply(command: Command) {
    if (command.type === 'create') {
      objects.value = [...objects.value.filter(object => object.id !== command.object.id), command.object]
    }
    if (command.type === 'update') {
      objects.value = objects.value.map(object => (object.id === command.id ? ({ ...object, ...command.changes } as BoardObject) : object))
    }
    if (command.type === 'delete') {
      objects.value = objects.value.filter(object => object.id !== command.id)
    }
  }

  // An own change: shown here right away, and immediately sent to everyone else on the board.
  function run(command: Command) {
    apply(command)
    live.send(command)
  }

  function insert(object: BoardObject) {
    run({ type: 'create', object })
  }

  function addObject(template: ObjectTemplate, centerX: number, centerY: number) {
    const defaults = DEFAULTS[template.type]
    const id = crypto.randomUUID()
    const x = snapToGrid(centerX - defaults.width / 2)
    const y = snapToGrid(centerY - defaults.height / 2)
    insert({ ...defaults, ...template, id, x, y } as BoardObject)
    return id
  }

  // Works for every variant: the copy keeps all attributes except the id.
  function addCopy(source: BoardObject) {
    const id = crypto.randomUUID()
    insert({ ...source, id })
    return id
  }

  function removeObject(id: string) {
    run({ type: 'delete', id })
  }

  // Every change is sent at once, so the others see it live; the backend decides when to save.
  function updateObject(id: string, changes: ObjectChanges) {
    run({ type: 'update', id, changes: changes as Partial<BoardObject> })
  }

  function moveObject(id: string, x: number, y: number) {
    updateObject(id, { x, y })
  }

  function resizeObject(id: string, rect: Rect) {
    updateObject(id, rect)
  }

  function rotateObject(id: string, rotation: number) {
    updateObject(id, { rotation })
  }

  function updateText(id: string, text: string) {
    updateObject(id, { text })
  }

  function updateStyle(id: string, changes: StyleChanges) {
    updateObject(id, changes)
  }

  return { objects: readonly(objects), load, leave, addObject, addCopy, removeObject, moveObject, resizeObject, rotateObject, updateText, updateStyle }
}
