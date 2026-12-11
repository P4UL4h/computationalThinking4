import type { BoardObject, Corner, GestureMode, Rect } from '~/types/canvas-object'

// Resizing from a north or west corner moves the object so the opposite corner stays put.
function resizedRect(corner: Corner, start: Rect, dx: number, dy: number, keepSquare: boolean): Rect {
  let width = Math.max(MIN_OBJECT_SIZE, snapToGrid(start.width + (corner.endsWith('e') ? dx : -dx)))
  let height = Math.max(MIN_OBJECT_SIZE, snapToGrid(start.height + (corner.startsWith('s') ? dy : -dy)))
  if (keepSquare) width = height = Math.max(width, height)
  return {
    width,
    height,
    x: corner.endsWith('w') ? start.x + start.width - width : start.x,
    y: corner.startsWith('n') ? start.y + start.height - height : start.y,
  }
}

// The angle (in degrees) of a point as seen from a center; 0 is to the right, clockwise like the screen.
function angle(centerX: number, centerY: number, x: number, y: number) {
  return Math.atan2(y - centerY, x - centerX) * 180 / Math.PI
}

// Turns pointer movement into board state changes while an object is dragged, resized or rotated.
export function useObjectGesture(scale: Ref<number>) {
  const { moveObject, resizeObject, rotateObject } = useBoard()

  function start(event: PointerEvent, object: BoardObject, mode: GestureMode) {
    const startX = event.clientX
    const startY = event.clientY
    const origin = { ...object }
    const keepSquare = object.type === 'circle'
    const rotation = 'rotation' in object ? (object.rotation ?? 0) : 0
    // Rotating turns around the center of the object on screen. A rotated element keeps its center,
    // so the center of its bounding box is the right one.
    const box = (event.target as HTMLElement).closest('[data-object-frame]')!.getBoundingClientRect()
    const centerX = box.left + box.width / 2
    const centerY = box.top + box.height / 2
    const startAngle = angle(centerX, centerY, startX, startY)

    function onPointerMove(moveEvent: PointerEvent) {
      if (mode === 'rotate') {
        const turned = angle(centerX, centerY, moveEvent.clientX, moveEvent.clientY) - startAngle
        rotateObject(object.id, Math.round(rotation + turned) % 360)
        return
      }
      const dx = (moveEvent.clientX - startX) / scale.value
      const dy = (moveEvent.clientY - startY) / scale.value
      if (mode === 'move') return moveObject(object.id, snapToGrid(origin.x + dx), snapToGrid(origin.y + dy))
      // On a rotated object, resizing follows its own sides: turn the pointer movement back by its rotation.
      const radians = -rotation * Math.PI / 180
      const localX = dx * Math.cos(radians) - dy * Math.sin(radians)
      const localY = dx * Math.sin(radians) + dy * Math.cos(radians)
      resizeObject(object.id, resizedRect(mode, origin, localX, localY, keepSquare))
    }

    function onPointerUp() {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerUp)
    }

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerUp)
  }

  return { start }
}
