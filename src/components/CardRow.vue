<script setup lang="ts">
import { ref } from 'vue'

import NcIcon from './NcIcon.vue'

withDefaults(defineProps<{ arrowOffset?: string }>(), { arrowOffset: '-14px' })

const track = ref<HTMLElement | null>(null)

function scrollBy(dir: 1 | -1): void {
  const el = track.value
  if (!el)
    return
  el.scrollBy({
    left: dir * Math.max(320, el.clientWidth * 0.82),
    behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
  })
}
</script>

<template>
  <div class="ncw-row-hover relative">
    <div ref="track" class="ncw-xscroll flex gap-4 pb-1">
      <slot />
    </div>

    <button
      class="ncw-iconbtn absolute top-[38%] left-0 z-10 h-9 w-9 -translate-x-1/2 bg-[var(--ncw-elevated)] opacity-0 shadow-[var(--ncw-shadow)] transition-opacity duration-200 ncw-row-hover-show"
      aria-label="上一页"
      @click="scrollBy(-1)"
    >
      <NcIcon name="chevronLeft" :size="18" />
    </button>
    <button
      class="ncw-iconbtn absolute top-[38%] right-0 z-10 h-9 w-9 translate-x-1/2 bg-[var(--ncw-elevated)] opacity-0 shadow-[var(--ncw-shadow)] transition-opacity duration-200 ncw-row-hover-show"
      aria-label="下一页"
      @click="scrollBy(1)"
    >
      <NcIcon name="chevronRight" :size="18" />
    </button>
  </div>
</template>
