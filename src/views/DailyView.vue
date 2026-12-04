<script setup lang="ts">
import { computed, onMounted } from 'vue'

import { useAsyncData } from '~/composables/useAsync'
import { playQueue, player } from '~/composables/usePlayer'
import { getDailyRecommendSongs } from '~/utils/api'
import type { AccountInfo, Track } from '~/utils/api'
import { navigate } from '~/utils/router'
import NcIcon from '~/components/NcIcon.vue'
import TrackList from '~/components/TrackList.vue'

const props = defineProps<{ account: AccountInfo | null }>()

const daily = useAsyncData<Track[]>(getDailyRecommendSongs, [])

const dateText = computed(() => {
  const now = new Date()
  return `${now.getMonth() + 1} 月 ${now.getDate()} 日`
})

onMounted(() => void daily.run())
</script>

<template>
  <div class="ncw-page">
    <div class="ncw-wrap">
      <div class="flex items-end justify-between">
        <div>
          <p class="text-11px tracking-[2px] text-[var(--ncw-text-3)]">DAILY MIX</p>
          <h1 class="mt-1.5 text-28px font-700 tracking-tight">每日推荐</h1>
          <p class="mt-1.5 text-12px text-[var(--ncw-text-3)]">{{ dateText }} · 每天 6:00 更新</p>
        </div>
        <button
          v-if="daily.data.value.length"
          class="ncw-pill-primary h-9 px-5"
          @click="playQueue(daily.data.value, 0)"
        >
          <NcIcon name="play" :size="14" filled />
          播放全部
        </button>
      </div>

      <div v-if="!props.account" class="mt-8 flex flex-col items-center gap-3 rounded-20px border border-[var(--ncw-border)] bg-[var(--ncw-card)] py-16">
        <p class="text-14px font-600">登录后可查看每日推荐</p>
        <p class="text-12px text-[var(--ncw-text-3)]">每日推荐会根据你的口味每天更新</p>
        <button class="ncw-pill-primary h-9 px-5" @click="navigate('/my')">
          去登录
        </button>
      </div>

      <div v-else class="mt-6">
        <TrackList
          v-if="daily.data.value.length"
          :tracks="daily.data.value"
          :current-id="player.queue[player.index]?.id ?? 0"
          :playing="player.playing"
          @play="index => playQueue(daily.data.value, index)"
        />
        <div v-else-if="daily.loading.value" class="space-y-2">
          <div v-for="i in 8" :key="i" class="ncw-skeleton h-12 rounded-lg" />
        </div>
        <p v-else class="py-16 text-center text-13px text-[var(--ncw-text-3)]">
          今天还没有推荐，稍后再来看看
        </p>
      </div>
    </div>
  </div>
</template>
