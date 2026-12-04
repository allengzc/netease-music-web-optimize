<script setup lang="ts">
import { computed } from 'vue'

/**
 * 统一的线性图标集（24 网格 / 1.8 描边），少量实心图标单独标记。
 * 不引第三方图标库，避免为几十个图标拉进几百 KB 的图标集。
 */
const props = withDefaults(defineProps<{
  name: string
  size?: number | string
  filled?: boolean
  stroke?: number
}>(), { size: 18, filled: false, stroke: 1.8 })

interface IconDef {
  d: string
  filled?: boolean
  extra?: string
}

const ICONS: Record<string, IconDef> = {
  home: { d: 'M3.5 10.2 12 3.5l8.5 6.7V20a1.5 1.5 0 0 1-1.5 1.5h-4.2v-6.2H9.2v6.2H5A1.5 1.5 0 0 1 3.5 20z' },
  compass: { d: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M15.8 8.2 13.6 14l-5.4 2.1 2.1-5.8z', extra: '' },
  sparkles: { d: 'M12 3.5 13.8 8.4 18.7 10.2 13.8 12 12 16.9 10.2 12 5.3 10.2 10.2 8.4z M18.5 15.5l.9 2.2 2.1.8-2.1.9-.9 2.1-.9-2.1-2.1-.9 2.1-.8z' },
  chart: { d: 'M4 20V13 M9.3 20V7 M14.7 20v-5 M20 20V10 M2.5 20.5h19' },
  calendar: { d: 'M6 5.5h12a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-11a2 2 0 0 1 2-2z M8 3.5v4 M16 3.5v4 M4 10h16 M8.5 15h2 M14 15h1.5' },
  search: { d: 'M11 4a7 7 0 1 0 0 14 7 7 0 0 0 0-14z M16.2 16.2 21 21' },
  heart: { d: 'M12 20.3s-7.8-4.6-7.8-10a4.4 4.4 0 0 1 7.8-2.8A4.4 4.4 0 0 1 19.8 10c0 5.4-7.8 10.3-7.8 10.3z' },
  heartFilled: { d: 'M12 20.3s-7.8-4.6-7.8-10a4.4 4.4 0 0 1 7.8-2.8A4.4 4.4 0 0 1 19.8 10c0 5.4-7.8 10.3-7.8 10.3z', filled: true },
  clock: { d: 'M12 3.2a8.8 8.8 0 1 0 0 17.6 8.8 8.8 0 0 0 0-17.6z M12 7.6V12l3.4 2' },
  play: { d: 'M8 5.2v13.6L19 12z', filled: true },
  pause: { d: 'M7.5 4.8h3.2v14.4H7.5z M13.3 4.8h3.2v14.4h-3.2z', filled: true },
  prev: { d: 'M6 5h2v14H6z M18.5 5.3v13.4L9.4 12z', filled: true },
  next: { d: 'M16 5h2v14h-2z M5.5 5.3v13.4L14.6 12z', filled: true },
  shuffle: { d: 'M3 6h3c5 0 5 12 11 12h4m-4-4 4 4-4 4M3 18h3c1.7 0 3-1.5 4-3.3m4-5.4C15 7.5 16 6 18 6h3m-4-4 4 4-4 4' },
  repeat: { d: 'M17 3.5l3 3-3 3 M4 11v-.6A4 4 0 0 1 8 6.4h12 M7 20.5l-3-3 3-3 M20 13v.6a4 4 0 0 1-4 4H4' },
  repeatOne: { d: 'M17 3.5l3 3-3 3 M4 11v-.6A4 4 0 0 1 8 6.4h12 M7 20.5l-3-3 3-3 M20 13v.6a4 4 0 0 1-4 4H4 M11.3 10.4l1.5-.9v4.6' },
  volume: { d: 'M11 4.8 6.4 8.6H3v6.8h3.4L11 19.2z M15.2 8.9a4.4 4.4 0 0 1 0 6.2 M18.2 6a8.5 8.5 0 0 1 0 12' },
  volumeMute: { d: 'M11 4.8 6.4 8.6H3v6.8h3.4L11 19.2z M16 9.5l5 5 M21 9.5l-5 5' },
  queue: { d: 'M3.5 6.5h17 M3.5 12h11 M3.5 17.5h11 M18 14.5l3.5 3-3.5 3z' },
  queueNext: { d: 'M3.5 5.5h13 M3.5 11h8 M3.5 16.5h6 M16.5 10v10 M12 15h9' },
  sequence: { d: 'M3.5 6h17 M3.5 12h10 M3.5 18h10 M17.5 13l3 2.5-3 2.5z' },
  lyrics: { d: 'M5 4.5h14v12H12l-4 3v-3H5z M8 8.5h8 M8 12h5' },
  sliders: { d: 'M7 4v5 M7 13v7 M12 4v9 M12 17v3 M17 4v2 M17 10v10 M4.5 9h5v4h-5z M9.5 13h5v4h-5z M14.5 6h5v4h-5z' },
  filter: { d: 'M4 5.5h16l-6 7v5l-4 1v-6z' },
  sort: { d: 'M8 4v16 M4 8l4-4 4 4 M16 20V4 M12 16l4 4 4-4' },
  list: { d: 'M8 6h12 M8 12h12 M8 18h12 M4 6h.1 M4 12h.1 M4 18h.1' },
  disc: { d: 'M12 3.2a8.8 8.8 0 1 0 0 17.6 8.8 8.8 0 0 0 0-17.6z M12 9.6a2.4 2.4 0 1 0 0 4.8 2.4 2.4 0 0 0 0-4.8z' },
  radio: { d: 'M4.2 18.4a10 10 0 0 1 0-12.8 M19.8 5.6a10 10 0 0 1 0 12.8 M7.6 15.4a5.6 5.6 0 0 1 0-6.8 M16.4 8.6a5.6 5.6 0 0 1 0 6.8 M12 10.6a1.8 1.8 0 1 0 0 3.6 1.8 1.8 0 0 0 0-3.6z' },
  folder: { d: 'M3.5 7.5A1.5 1.5 0 0 1 5 6h4l2 2h8a1.5 1.5 0 0 1 1.5 1.5V18A1.5 1.5 0 0 1 19 19.5H5A1.5 1.5 0 0 1 3.5 18z' },
  plus: { d: 'M12 5v14 M5 12h14' },
  close: { d: 'M18 6 6 18 M6 6l12 12' },
  chevronLeft: { d: 'm14.5 18.5-6.5-6.5 6.5-6.5' },
  chevronRight: { d: 'm9.5 5.5 6.5 6.5-6.5 6.5' },
  chevronDown: { d: 'm5.5 9 6.5 6.5L18.5 9' },
  arrowLeft: { d: 'M20 12H4.5 M11 5.5 4.5 12l6.5 6.5' },
  arrowRight: { d: 'M4 12h15.5 M13 5.5 19.5 12 13 18.5' },
  arrowUp: { d: 'M12 20V4.5 M5.5 11 12 4.5l6.5 6.5' },
  arrowDown: { d: 'M12 4v15.5 M5.5 13l6.5 6.5 6.5-6.5' },
  gear: { d: 'M12 9a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M19.1 14.6a1.6 1.6 0 0 0 .3 1.8l.1.1a1.9 1.9 0 1 1-2.7 2.7l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.4v.3a1.9 1.9 0 1 1-3.8 0v-.2a1.6 1.6 0 0 0-1-1.4 1.6 1.6 0 0 0-1.8.3l-.1.1a1.9 1.9 0 1 1-2.7-2.7l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.4-1H3a1.9 1.9 0 1 1 0-3.8h.2a1.6 1.6 0 0 0 1.4-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1A1.9 1.9 0 1 1 6.9 4.2l.1.1a1.6 1.6 0 0 0 1.8.3H9a1.6 1.6 0 0 0 1-1.4V3a1.9 1.9 0 1 1 3.8 0v.2a1.6 1.6 0 0 0 1 1.4 1.6 1.6 0 0 0 1.8-.3l.1-.1a1.9 1.9 0 1 1 2.7 2.7l-.1.1a1.6 1.6 0 0 0-.3 1.8V9a1.6 1.6 0 0 0 1.4 1h.3a1.9 1.9 0 1 1 0 3.8h-.2a1.6 1.6 0 0 0-1.4 1z' },
  sun: { d: 'M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z M12 2.5v2 M12 19.5v2 M2.5 12h2 M19.5 12h2 M5.2 5.2l1.4 1.4 M17.4 17.4l1.4 1.4 M18.8 5.2l-1.4 1.4 M6.6 17.4l-1.4 1.4' },
  moon: { d: 'M20.5 13.5A8.6 8.6 0 1 1 10.5 3.5a6.8 6.8 0 0 0 10 10z' },
  more: { d: 'M6 12a1 1 0 1 0 0 .01z M12 12a1 1 0 1 0 0 .01z M18 12a1 1 0 1 0 0 .01z', extra: 'fill' },
  download: { d: 'M12 3.5v11 M7.5 10.5 12 15l4.5-4.5 M4.5 20h15' },
  external: { d: 'M14 4.5h5.5V10 M19 5 11 13 M18 14.5V19a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 19V7.5A1.5 1.5 0 0 1 5 6h4.5' },
  refresh: { d: 'M20.5 12a8.5 8.5 0 1 1-2.6-6.1 M20.5 4v5h-5' },
  check: { d: 'm4.5 12.5 5 5 10-11' },
  user: { d: 'M12 4.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6z M4.5 20.2c0-3.6 3.4-6.2 7.5-6.2s7.5 2.6 7.5 6.2' },
  music: { d: 'M9 18.2V6.4l10-2v11.6 M9 18.2a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0z M19 16a2.4 2.4 0 1 1-4.8 0 2.4 2.4 0 0 1 4.8 0z' },
  wave: { d: 'M3 12h2.5l2-5 3 10 3-13 2.5 8 1.5-3H21' },
  speed: { d: 'M12 4.5a8.5 8.5 0 0 0-8.5 8.5H12z M12 13h8.5A8.5 8.5 0 0 0 12 4.5' },
  expand: { d: 'M8.5 4H4v4.5 M15.5 4H20v4.5 M20 15.5V20h-4.5 M8.5 20H4v-4.5' },
  minus: { d: 'M5 12h14' },
  stack: { d: 'M12 3.5 21 8l-9 4.5L3 8z M3 12l9 4.5 9-4.5 M3 16l9 4.5 9-4.5' },
}

const icon = computed(() => ICONS[props.name] ?? ICONS.music)
const filled = computed(() => props.filled || icon.value.filled)
</script>

<template>
  <svg
    :width="props.size"
    :height="props.size"
    viewBox="0 0 24 24"
    :fill="filled ? 'currentColor' : 'none'"
    :stroke="filled ? 'none' : 'currentColor'"
    :stroke-width="props.stroke"
    stroke-linecap="round"
    stroke-linejoin="round"
    aria-hidden="true"
    class="shrink-0"
  >
    <path :d="icon.d" />
    <circle v-if="icon.extra === 'fill'" cx="6" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle v-if="icon.extra === 'fill'" cx="12" cy="12" r="1.4" fill="currentColor" stroke="none" />
    <circle v-if="icon.extra === 'fill'" cx="18" cy="12" r="1.4" fill="currentColor" stroke="none" />
  </svg>
</template>
