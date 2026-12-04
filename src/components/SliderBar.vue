<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{
  value: number
  label: string
  valueText?: string
  disabled?: boolean
}>()

const emit = defineEmits<{ seek: [ratio: number] }>()
const percent = computed(() => Math.max(0, Math.min(1, props.value)) * 100)
</script>

<template>
  <input
    type="range"
    class="ncw-range"
    min="0"
    max="100"
    step="any"
    :value="percent"
    :disabled="disabled"
    :aria-label="label"
    :aria-valuetext="valueText"
    :style="{ '--range-progress': `${percent}%` }"
    @input="emit('seek', Number(($event.target as HTMLInputElement).value) / 100)"
  >
</template>

<style scoped>
.ncw-range {
  display: block;
  width: 100%;
  height: var(--slider-height, 24px);
  margin: 0;
  padding: 0;
  border: 0;
  appearance: none;
  background: transparent;
  cursor: pointer;
  touch-action: pan-y;
}

.ncw-range::-webkit-slider-runnable-track {
  height: var(--slider-line, 3px);
  background: linear-gradient(90deg, var(--ncw-accent) var(--range-progress), var(--ncw-soft-2) var(--range-progress));
}

.ncw-range::-webkit-slider-thumb {
  width: var(--slider-thumb-width, 7px);
  height: var(--slider-thumb-height, 7px);
  margin-top: calc((var(--slider-line, 3px) - var(--slider-thumb-height, 7px)) / 2);
  border-radius: var(--slider-thumb-radius, 1px);
  appearance: none;
  background: var(--slider-knob, var(--ncw-accent));
}

.ncw-range:hover::-webkit-slider-thumb,
.ncw-range:focus-visible::-webkit-slider-thumb {
  box-shadow: 0 0 0 4px var(--ncw-accent-soft);
}

.ncw-range:disabled::-webkit-slider-thumb {
  opacity: 0;
}
</style>
