<script setup lang="ts">
defineProps<{
  modelValue: boolean
  label?: string
  hint?: string
}>()

const emit = defineEmits<{ 'update:modelValue': [value: boolean] }>()
</script>

<template>
  <button
    class="flex w-full items-center justify-between gap-4 py-1 text-left"
    role="switch"
    :aria-checked="modelValue"
    @click="emit('update:modelValue', !modelValue)"
  >
    <span class="min-w-0">
      <span class="block text-12px text-[var(--ncw-text-2)]">{{ label }}</span>
      <span v-if="hint" class="mt-0.5 block text-10px text-[var(--ncw-text-3)]">{{ hint }}</span>
    </span>
    <span
      class="relative h-[20px] w-[36px] shrink-0 rounded-full transition-colors duration-200"
      :class="modelValue ? 'bg-[var(--ncw-accent)]' : 'bg-[var(--ncw-soft-2)]'"
    >
      <span
        class="absolute top-[2px] h-[16px] w-[16px] rounded-full bg-white shadow transition-transform duration-200"
        :class="modelValue ? 'translate-x-[18px]' : 'translate-x-[2px]'"
      />
    </span>
  </button>
</template>
