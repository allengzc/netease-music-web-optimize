<script setup lang="ts">
import { onMounted } from 'vue'

import { useAsyncData } from '~/composables/useAsync'
import { getToplists } from '~/utils/api'
import type { Playlist } from '~/utils/api'
import { formatCount } from '~/utils/format'
import { navigate } from '~/utils/router'
import NcIcon from '~/components/NcIcon.vue'

const lists = useAsyncData<Playlist[]>(getToplists, [])

onMounted(() => void lists.run())
</script>

<template>
  <div class="ncw-page">
    <div class="ncw-wrap">
      <div class="mb-6">
        <h1 class="text-24px font-700 tracking-tight">排行榜</h1>
        <p class="mt-1 text-12px text-[var(--ncw-text-3)]">
          官方榜单实时更新，点开即可播放全部
        </p>
      </div>

      <div v-if="lists.data.value.length" class="grid grid-cols-2 gap-5 lg:grid-cols-3 xl:grid-cols-4">
        <button
          v-for="(item, index) in lists.data.value"
          :key="item.id"
          class="group flex items-center gap-4 rounded-16px border border-[var(--ncw-border)] bg-[var(--ncw-card)] p-3 text-left transition-all duration-300 hover:-translate-y-0.5 hover:border-[var(--ncw-border-strong)]"
          @click="navigate(`/playlist?id=${item.id}`)"
        >
          <div class="relative h-24 w-24 shrink-0 overflow-hidden rounded-12px">
            <img :src="`${item.cover}?param=200y200`" class="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105" :alt="item.name">
            <span class="absolute left-1 top-1 rounded-4px bg-black/50 px-1 text-10px font-600 text-white">
              {{ index + 1 }}
            </span>
          </div>
          <div class="min-w-0 flex-1">
            <p class="truncate text-14px font-600">{{ item.name }}</p>
            <p class="mt-0.5 text-11px text-[var(--ncw-text-3)]">
              {{ item.updateFrequency || '实时更新' }}
            </p>
            <p class="mt-2 flex items-center gap-1 text-11px text-[var(--ncw-text-3)]">
              <NcIcon name="play" :size="10" filled />
              {{ formatCount(item.playCount) }}
            </p>
          </div>
          <NcIcon name="chevronRight" :size="16" class="text-[var(--ncw-text-3)] transition-transform group-hover:translate-x-0.5" />
        </button>
      </div>

      <div v-else class="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div v-for="i in 8" :key="i" class="ncw-skeleton h-32 rounded-16px" />
      </div>
    </div>
  </div>
</template>
