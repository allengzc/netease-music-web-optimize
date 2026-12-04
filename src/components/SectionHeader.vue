<script setup lang="ts">
import NcIcon from './NcIcon.vue'

withDefaults(defineProps<{
  title: string
  subtitle?: string
  action?: string
}>(), { subtitle: '', action: '' })

const emit = defineEmits<{ more: [] }>()
</script>

<template>
  <div class="mb-4 flex items-end justify-between gap-4">
    <div class="min-w-0">
      <h2 class="text-18px font-700 tracking-tight">{{ title }}</h2>
      <p v-if="subtitle" class="mt-1 truncate text-11px text-[var(--ncw-text-3)]">{{ subtitle }}</p>
    </div>
    <button
      v-if="action"
      class="group flex shrink-0 items-center gap-1 rounded-full px-2.5 py-1 text-11px text-[var(--ncw-text-3)] transition-colors hover:bg-[var(--ncw-soft)] hover:text-[var(--ncw-text)]"
      @click="emit('more')"
    >
      {{ action }}
      <NcIcon name="chevronRight" :size="12" class="transition-transform group-hover:translate-x-0.5" />
    </button>
  </div>
</template>
