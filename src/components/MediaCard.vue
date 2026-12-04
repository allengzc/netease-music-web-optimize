<script setup lang="ts">
import { formatCount } from '~/utils/format'
import CoverArt from './CoverArt.vue'
import NcIcon from './NcIcon.vue'

const props = withDefaults(defineProps<{
  name: string
  cover?: string
  meta?: string
  playCount?: number
  round?: boolean
  badge?: string
}>(), { cover: '', meta: '', playCount: 0, round: false, badge: '' })

const emit = defineEmits<{ play: [] }>()
</script>

<template>
  <div class="ncw-card relative">
    <button
      class="block w-full text-left"
      @click="emit('play')"
    >
      <div
        class="relative aspect-square overflow-hidden bg-[var(--ncw-soft)] shadow-[0_8px_24px_rgba(0,0,0,0.18)] transition-transform duration-300 ncw-card-hover-lift"
        :class="round ? 'rounded-full' : 'rounded-12px'"
      >
        <CoverArt :src="cover" :size="360" lazy class="h-full w-full transition duration-500 ncw-card-hover-zoom" />
        <div class="absolute inset-0 bg-gradient-to-t from-black/55 via-black/0 to-black/0 opacity-0 transition-opacity duration-300 ncw-card-hover-show" />

        <span
          v-if="playCount"
          class="absolute left-2 top-2 flex items-center gap-1 rounded-full bg-black/45 px-2 py-[2px] text-10px font-500 text-white backdrop-blur-sm"
        >
          <NcIcon name="play" :size="9" filled />
          {{ formatCount(playCount) }}
        </span>

        <span
          v-if="badge"
          class="absolute right-2 top-2 rounded-full bg-[var(--ncw-accent)] px-2 py-[2px] text-10px font-600 text-[var(--ncw-on-accent)]"
        >{{ badge }}</span>

        <span
          class="absolute bottom-2 right-2 grid h-9 w-9 translate-y-2 place-items-center rounded-full bg-[var(--ncw-accent)] text-[var(--ncw-on-accent)] opacity-0 shadow-[var(--ncw-shadow)] transition-all duration-300 ncw-card-hover-slide ncw-card-hover-show"
        >
          <NcIcon name="arrowRight" :size="16" />
        </span>
      </div>

      <p class="mt-2 line-clamp-2 text-13px font-500 leading-[18px] text-[var(--ncw-text)] transition-colors ncw-card-hover-accent">
        {{ name }}
      </p>
      <p v-if="meta" class="mt-1 truncate text-11px text-[var(--ncw-text-3)]">
        {{ meta }}
      </p>
    </button>
  </div>
</template>
