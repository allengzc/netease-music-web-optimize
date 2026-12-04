<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import { createQueueScene, TRACKS_PER_COLUMN } from '~/utils/queueScene'
import type { QueueSceneTrack } from '~/utils/queueScene'
import CoverArt from './CoverArt.vue'

const props = defineProps<{ tracks: QueueSceneTrack[], selected: number, dark: boolean }>()
const emit = defineEmits<{ select: [position: number], play: [position: number] }>()
const host = ref<HTMLElement | null>(null)
const available = ref(false)
let scene: Awaited<ReturnType<typeof createQueueScene>>
let gesture: { id: number, x: number, y: number, position: number, axis?: 'column' | 'track' } | undefined
let lastPick: { position: number, time: number, x: number, y: number } | undefined
let ignoreClick = false

const fallback = computed(() => props.tracks[props.selected])

function point(event: MouseEvent): void {
  if (ignoreClick) {
    ignoreClick = false
    lastPick = undefined
    return
  }
  if (lastPick && event.timeStamp - lastPick.time < 400 && Math.hypot(event.clientX - lastPick.x, event.clientY - lastPick.y) < 7) {
    const { position } = lastPick
    lastPick = undefined
    emit('play', position)
    return
  }
  const position = scene?.pick(event.clientX, event.clientY) ?? -1
  lastPick = position >= 0 ? { position, time: event.timeStamp, x: event.clientX, y: event.clientY } : undefined
  if (lastPick)
    emit('select', position)
}

function move(event: PointerEvent): void {
  if (gesture?.id === event.pointerId) {
    const horizontal = gesture.x - event.clientX
    const vertical = gesture.y - event.clientY
    if (!gesture.axis && Math.hypot(horizontal, vertical) > 9) {
      gesture.axis = Math.abs(horizontal) > Math.abs(vertical) * 1.3 ? 'column' : 'track'
      host.value?.setPointerCapture(event.pointerId)
      if (host.value)
        host.value.style.cursor = 'grabbing'
    }
    if (gesture.axis) {
      const distance = gesture.axis === 'column' ? Math.round(horizontal / 205) * TRACKS_PER_COLUMN : Math.round(vertical / 35)
      const position = Math.max(0, Math.min(props.tracks.length - 1, gesture.position + distance))
      if (position !== props.selected)
        emit('select', position)
      return
    }
  }
  const position = scene?.pick(event.clientX, event.clientY) ?? -1
  scene?.hover(position)
  if (host.value)
    host.value.style.cursor = position >= 0 ? 'pointer' : 'grab'
}

function startDrag(event: PointerEvent): void {
  if (event.button !== 0)
    return
  ignoreClick = false
  gesture = { id: event.pointerId, x: event.clientX, y: event.clientY, position: props.selected }
}

function stopDrag(event: PointerEvent): void {
  if (gesture?.id !== event.pointerId)
    return
  ignoreClick = Boolean(gesture.axis)
  gesture = undefined
  if (host.value)
    host.value.style.cursor = 'grab'
}

function sync(): void {
  scene?.update(props.tracks, props.selected, props.dark)
}

function recover(): void {
  available.value = false
  const oldScene = scene
  scene = undefined
  oldScene?.destroy()
}

onMounted(async () => {
  if (!host.value)
    return
  try {
    const candidate = await createQueueScene(host.value)
    if (!host.value?.isConnected || !candidate) {
      candidate?.destroy()
      return
    }
    scene = candidate
    available.value = true
    sync()
  }
  catch { recover() }
})
watch(() => [props.tracks, props.selected, props.dark], sync)
onBeforeUnmount(recover)
</script>

<template>
  <div class="rack-stage" :data-webgl="available" aria-hidden="true">
    <div ref="host" class="rack-camera" @click="point" @pointerdown="startDrag" @pointermove="move" @pointerup="stopDrag" @pointercancel="stopDrag" @lostpointercapture="stopDrag" @pointerleave="scene?.hover(-1); stopDrag($event)" @webglcontextlost.capture="recover" />
    <div v-if="!available && fallback" class="rack-fallback">
      <CoverArt :src="fallback.cover" :size="512" />
    </div>
    <div class="rack-atmosphere" />
  </div>
</template>

<style scoped>
.rack-stage, .rack-camera, .rack-fallback, .rack-atmosphere { position: absolute; inset: 0; }
.rack-stage { background: var(--queue-atmosphere); }
.rack-camera { cursor: grab; user-select: none; }
.rack-camera > :deep(canvas) { display: block; filter: saturate(.89); }
.rack-atmosphere {
  pointer-events: none;
  background:
    linear-gradient(180deg, var(--queue-edge), var(--queue-mist) 14%, transparent 35% 72%, var(--queue-edge)),
    linear-gradient(90deg, transparent 33%, var(--queue-mist) 57%, var(--queue-edge)),
    radial-gradient(ellipse 50% 60% at 29% 53%, transparent 24%, var(--queue-periphery) 100%);
}
.rack-fallback { display: grid; width: 53%; place-items: center; pointer-events: none; }
.rack-fallback .ncw-art { width: min(64%, 44vh, 440px); border: 1px solid var(--ncw-border-strong); outline: 1px solid var(--ncw-border); outline-offset: 9px; box-shadow: 0 16px 40px var(--ncw-dock-shadow); }
</style>
