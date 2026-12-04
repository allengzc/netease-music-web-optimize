<script setup lang="ts">
import { computed, ref, watch } from 'vue'

const props = withDefaults(defineProps<{
  src?: string
  name?: string
  size?: number
  vip?: boolean
  round?: boolean
}>(), { src: '', name: '', size: 32, vip: false, round: true })

const broken = ref(false)
watch(() => props.src, () => {
  broken.value = false
})

/** 头像 URL 有时带 param 参数，统一压到目标尺寸 */
const url = computed(() => {
  if (!props.src || broken.value)
    return ''
  const raw = props.src.replace(/^http:\/\//i, 'https://')
  if (raw.includes('music.126.net'))
    return `${raw.split('?')[0]}?param=${props.size * 2}y${props.size * 2}`
  return raw
})

const initial = computed(() => (props.name || '云').trim().slice(0, 1).toUpperCase())
</script>

<template>
  <div
    class="relative shrink-0 overflow-hidden bg-[var(--ncw-soft-2)]"
    :class="round ? 'rounded-full' : 'rounded-10px'"
    :style="{ width: `${size}px`, height: `${size}px` }"
  >
    <img
      v-if="url"
      :src="url"
      :alt="name"
      loading="lazy"
      class="h-full w-full object-cover"
      @error="broken = true"
    >
    <div
      v-else
      class="grid h-full w-full place-items-center bg-[linear-gradient(135deg,var(--ncw-accent),#ff8a5c)] font-600 text-white"
      :style="{ fontSize: `${Math.max(10, size * 0.42)}px` }"
    >
      {{ initial }}
    </div>
    <span
      v-if="vip"
      class="absolute bottom-0 left-1/2 -translate-x-1/2 translate-y-[2px] rounded-[3px] bg-[var(--ncw-accent)] px-1 text-[9px] font-600 leading-[12px] text-white"
    >VIP</span>
  </div>
</template>
