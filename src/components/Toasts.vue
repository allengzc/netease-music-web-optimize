<script setup lang="ts">
import { toasts } from '~/composables/useToast'
import NcIcon from './NcIcon.vue'
</script>

<template>
  <div class="toast-stack" role="status">
    <TransitionGroup name="ncw-rise">
      <div
        v-for="item in toasts"
        :key="item.id"
        class="toast-message"
        :data-warn="item.kind === 'warn'"
      >
        <NcIcon
          :name="item.kind === 'warn' ? 'close' : 'check'"
          :size="14"
        />
        <span>{{ item.text }}</span>
      </div>
    </TransitionGroup>
  </div>
</template>

<style scoped>
.toast-stack { position: absolute; z-index: 60; right: clamp(16px, 4.05vw, 80px); bottom: calc(var(--ncw-player-height) + 67px); display: grid; max-width: min(360px, 80vw); justify-items: end; gap: 6px; pointer-events: none; }
.toast-message { display: flex; align-items: center; gap: 8px; padding: 8px 11px; border: 1px solid var(--ncw-border-strong); border-left: 2px solid var(--ncw-text-2); background: var(--ncw-elevated); color: var(--ncw-text); font-size: 12px; }
.toast-message[data-warn='true'] { border-left-color: var(--ncw-accent); }
.toast-message[data-warn='true'] svg { color: var(--ncw-accent); }
</style>
