<script setup lang="ts">
import type { Peer } from '~/composables/usePresence'

// Top right on the board: everyone else who is here, each person once, in their cursor color.
// A click follows them (or stops following, if it is the one already followed).
const props = defineProps<{ followingId: string | null }>()
const emit = defineEmits<{ follow: [peerId: string], stop: [] }>()
const { peers } = usePresence()

// Someone with several tabs open is shown once; following them follows their first tab.
const people = computed(() => {
  const seen = new Set<string>()
  return peers.value.filter(peer => !seen.has(peer.user.id) && seen.add(peer.user.id)) as Peer[]
})

function onClick(peer: Peer) {
  if (peer.id === props.followingId) emit('stop')
  else emit('follow', peer.id)
}
</script>

<template>
  <div v-if="people.length" class="fixed right-6 top-6 z-10 flex -space-x-2">
    <button
      v-for="peer in people"
      :key="peer.id"
      type="button"
      :title="peer.id === followingId ? `Du folgst ${peer.user.name}` : `${peer.user.name} folgen`"
      class="relative rounded-full bg-white p-0.5 transition-transform hover:z-10 hover:scale-110"
      :style="{ boxShadow: `0 0 0 ${peer.id === followingId ? 4 : 2}px ${peerColor(peer.user.id)}` }"
      @click="onClick(peer)"
    >
      <img v-if="peer.user.avatarUrl" referrerpolicy="no-referrer" :src="peer.user.avatarUrl" :alt="peer.user.name" class="size-8 rounded-full">
      <span v-else class="flex size-8 items-center justify-center rounded-full bg-muted text-sm">{{ peer.user.name[0] }}</span>
    </button>
  </div>
</template>
