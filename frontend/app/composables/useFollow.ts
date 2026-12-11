type Offset = { x: number, y: number }

// Shares what this browser sees, and can follow what someone else sees.
// A view is the center of the screen in canvas coordinates plus the zoom,
// so it fits any screen size.
export function useFollow(offset: Ref<Offset>, scale: Ref<number>) {
  const { peers, shareView } = usePresence()
  const followingId = ref<string | null>(null)
  const followed = computed(() => peers.value.find(peer => peer.id === followingId.value))

  watch([offset, scale], () => {
    shareView((window.innerWidth / 2 - offset.value.x) / scale.value, (window.innerHeight / 2 - offset.value.y) / scale.value, scale.value)
  }, { immediate: true })

  // Whenever the followed person's view changes, this browser shows the same.
  watch(() => followed.value?.view, (view) => {
    if (!view) return
    scale.value = view.scale
    offset.value = { x: window.innerWidth / 2 - view.x * view.scale, y: window.innerHeight / 2 - view.y * view.scale }
  })

  // Whoever is followed may leave the board.
  watch(followed, (peer) => {
    if (!peer) followingId.value = null
  })

  function follow(peerId: string) {
    followingId.value = peerId
  }

  function stopFollowing() {
    followingId.value = null
  }

  return { followingId: readonly(followingId), follow, stopFollowing }
}
