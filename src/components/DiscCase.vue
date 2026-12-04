<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'

import type { Track } from '~/utils/api'
import { createQueueScene } from '~/utils/queueScene'
import CoverArt from './CoverArt.vue'
import NcIcon from './NcIcon.vue'

const props = defineProps<{ track: Track | null, dark: boolean }>()
const showCover = ref(false)
const stage = ref<HTMLElement | null>(null)
const available = ref(false)
const tracks = computed(() => props.track ? [props.track] : [])
let scene: Awaited<ReturnType<typeof createQueueScene>>
let gesture: { id: number, startX: number, startY: number } | null = null

function startTurn(event: PointerEvent): void {
  if (!scene || showCover.value || event.button !== 0 || !stage.value || !props.track)
    return
  stage.value.setPointerCapture(event.pointerId)
  gesture = { id: event.pointerId, startX: event.clientX, startY: event.clientY }
  stage.value.dataset.dragging = 'true'
}

function turn(event: PointerEvent): void {
  if (gesture?.id === event.pointerId)
    scene?.turn((gesture.startX - event.clientX) / 150, (event.clientY - gesture.startY) / 160)
}

function finishTurn(): void {
  gesture = null
  stage.value?.removeAttribute('data-dragging')
  scene?.turn(0, 0)
}

function sync(): void {
  scene?.update(tracks.value, 0, props.dark)
}

function release(): void {
  const oldScene = scene
  scene = undefined
  available.value = false
  oldScene?.destroy()
}

onMounted(async () => {
  if (!stage.value)
    return
  try {
    const candidate = await createQueueScene(stage.value, true)
    if (!stage.value?.isConnected || !candidate) {
      candidate?.destroy()
      return
    }
    scene = candidate
    available.value = true
    sync()
  }
  catch { release() }
})
watch(() => [props.track, props.dark], sync)
onBeforeUnmount(release)
</script>

<template>
  <figure class="case-figure" :data-webgl="available">
    <div class="case-display" aria-hidden="true">
      <div ref="stage" class="case-stage" :data-cover="showCover || !track" @pointerdown="startTurn" @pointermove="turn" @pointerup="finishTurn" @pointercancel="finishTurn" @lostpointercapture="finishTurn" @webglcontextlost.capture="release" />
      <div v-if="showCover || !available || !track" class="case-flat">
        <CoverArt :src="track?.cover" :size="600" />
      </div>
    </div>
    <figcaption v-if="track" class="case-caption">
      <div class="case-catalog">
        <strong class="ncw-tabular">{{ track.id }}</strong>
        <span>网易云曲库编号</span>
      </div>
      <button v-if="track.cover && available" type="button" :aria-pressed="showCover" @click="showCover = !showCover">
        <NcIcon :name="showCover ? 'disc' : 'expand'" :size="15" /> {{ showCover ? '查看唱片' : '查看封面' }}
      </button>
    </figcaption>
  </figure>
</template>

<style scoped>
.case-figure { position: relative; display: grid; min-height: 0; grid-template-rows: minmax(0, 1fr); margin: 0; }
.case-display { position: relative; isolation: isolate; }
.case-stage, .case-flat { position: absolute; inset: 0; }
.case-stage { cursor: grab; user-select: none; mask-image: linear-gradient(transparent 1%, #000 13%, #000 79%, transparent 100%), linear-gradient(90deg, transparent, #000 4% 96%, transparent); mask-composite: intersect; }
.case-stage[data-dragging] { cursor: grabbing; }
.case-stage[data-cover='true'] { visibility: hidden; }
.case-stage > :deep(canvas) { display: block; }
.case-flat { display: grid; place-items: center; pointer-events: none; }
.case-flat .ncw-art { width: min(73%, 57vh, 520px); outline: 1px solid var(--ncw-border-strong); outline-offset: 7px; box-shadow: 0 16px 50px var(--ncw-dock-shadow); }
.case-caption { position: absolute; right: 2%; bottom: 7px; left: 0; display: flex; align-items: end; justify-content: space-between; gap: 8px; color: var(--ncw-text-2); pointer-events: none; }
.case-catalog { display: grid; }
.case-catalog strong { color: var(--ncw-text); font-size: clamp(17px, 2.05vw, 30px); font-weight: 500; line-height: 1; letter-spacing: -.025em; }
.case-catalog span { margin-top: 5px; color: var(--ncw-text-3); font-size: 11px; }
.case-caption button { display: inline-flex; min-height: 32px; align-items: center; gap: 7px; padding: 3px 7px; border: 1px solid transparent; border-bottom-color: var(--ncw-border-strong); color: var(--ncw-text-2); font-size: 12px; pointer-events: auto; }
.case-caption button:hover { border-color: var(--ncw-border-strong); color: var(--ncw-accent); }
</style>
