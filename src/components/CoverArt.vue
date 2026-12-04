<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import NcIcon from './NcIcon.vue'

const props = withDefaults(defineProps<{ src?: string, size?: number, lazy?: boolean }>(), { size: 128 })
const failed = ref(false)
const url = computed(() => {
  if (!props.src)
    return ''
  try {
    const image = new URL(props.src, location.origin)
    if (image.hostname.endsWith('.music.126.net'))
      image.searchParams.set('param', `${props.size}y${props.size}`)
    return image.href
  }
  catch {
    return ''
  }
})

watch(url, () => { failed.value = false })
</script>

<template>
  <span class="ncw-art" aria-hidden="true">
    <NcIcon name="music" class="ncw-art-icon" />
    <img v-if="url && !failed" :src="url" :loading="lazy ? 'lazy' : undefined" alt="" @error="failed = true">
  </span>
</template>

<style scoped>
.ncw-art {
  position: relative;
  display: grid;
  overflow: hidden;
  place-items: center;
  aspect-ratio: 1;
  background: var(--ncw-soft-2);
  color: var(--ncw-text-3);
}

.ncw-art-icon {
  width: 38%;
  height: auto;
}

.ncw-art img {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  object-fit: cover;
}
</style>
