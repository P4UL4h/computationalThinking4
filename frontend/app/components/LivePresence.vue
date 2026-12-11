<script setup lang="ts">
import type { BoardObject } from '~/types/canvas-object'

// Lies inside the canvas, so everything here is placed in canvas coordinates.
// Cursors and name tags are scaled back by 1/scale, so they keep their size when zooming.
const props = defineProps<{ objects: readonly BoardObject[], scale: number }>()
const { peers } = usePresence()

// What the others selected gets a frame in their color: it is locked for everyone else.
const selections = computed(() => peers.value.flatMap((peer) => {
  const object = props.objects.find(object => object.id === peer.selectedId)
  return object ? [{ peer, object, rotation: 'rotation' in object ? (object.rotation ?? 0) : 0 }] : []
}))
</script>

<template>
  <div
    v-for="{ peer, object, rotation } in selections"
    :key="`selection-${peer.id}`"
    class="pointer-events-none absolute"
    :style="{
      left: `${object.x}px`,
      top: `${object.y}px`,
      width: `${object.width}px`,
      height: `${object.height}px`,
      rotate: `${rotation}deg`,
      outline: `${2 / scale}px solid ${peerColor(peer.user.id)}`,
    }"
  >
    <span
      class="absolute bottom-full left-0 origin-bottom-left whitespace-nowrap rounded px-1.5 py-0.5 text-xs text-white"
      :style="{ background: peerColor(peer.user.id), scale: 1 / scale }"
    >{{ peer.user.name }}</span>
  </div>

  <div
    v-for="peer in peers.filter(peer => peer.cursor)"
    :key="`cursor-${peer.id}`"
    class="pointer-events-none absolute left-0 top-0 origin-top-left transition-transform duration-75"
    :style="{ transform: `translate(${peer.cursor!.x}px, ${peer.cursor!.y}px) scale(${1 / scale})` }"
  >
    <svg width="18" height="18" viewBox="0 0 18 18" class="drop-shadow">
      <path d="M1 1 L1 15 L5 11 L8 17 L10.5 16 L7.5 10 L13 10 Z" :fill="peerColor(peer.user.id)" stroke="white" stroke-width="1.5" />
    </svg>
    <span class="ml-3 whitespace-nowrap rounded px-1.5 py-0.5 text-xs text-white" :style="{ background: peerColor(peer.user.id) }">
      {{ peer.user.name }}
    </span>
  </div>
</template>
