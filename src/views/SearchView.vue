<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

import { useAsyncData } from '~/composables/useAsync'
import { playQueue, player } from '~/composables/usePlayer'
import { search } from '~/utils/api'
import type { SearchResult } from '~/utils/api'
import { formatCount } from '~/utils/format'
import { navigate } from '~/utils/router'
import MediaCard from '~/components/MediaCard.vue'
import NcIcon from '~/components/NcIcon.vue'
import TrackList from '~/components/TrackList.vue'

const props = defineProps<{ keyword: string }>()

const active = ref<'songs' | 'playlists' | 'artists'>('songs')
const result = useAsyncData<SearchResult>(
  () => search(props.keyword),
  { songs: [], playlists: [], artists: [] },
)

const tabs = computed(() => [
  { key: 'songs' as const, label: '单曲', count: result.data.value.songs.length },
  { key: 'playlists' as const, label: '歌单', count: result.data.value.playlists.length },
  { key: 'artists' as const, label: '歌手', count: result.data.value.artists.length },
])

const currentId = computed(() => player.queue[player.index]?.id ?? 0)

function load(): void {
  if (!props.keyword)
    return
  active.value = 'songs'
  void result.run()
}

function focusSearch(): void {
  window.dispatchEvent(new Event('ncw:focus-search'))
}

watch(() => props.keyword, load)
onMounted(load)
</script>

<template>
  <div class="ncw-page">
    <div class="ncw-wrap">
      <div class="mb-5">
        <p class="text-12px text-[var(--ncw-text-3)]">搜索结果</p>
        <h1 class="mt-1 text-24px font-700 tracking-tight">
          {{ keyword || '搜索' }}
        </h1>
      </div>

      <div v-if="!keyword" class="grid justify-items-center gap-3 rounded-lg border border-[var(--ncw-border)] py-15 text-center text-[var(--ncw-text-2)]">
        <NcIcon name="search" :size="29" :stroke="1.4" />
        <p>输入歌名、歌手或歌单。搜索建议里的歌曲可以直接播放。</p>
        <button class="ncw-chrome-button" @click="focusSearch">开始搜索</button>
      </div>
      <template v-else>
      <div class="mb-4 flex items-center gap-1 border-b border-[var(--ncw-border)] pb-1">
        <button
          v-for="tab in tabs"
          :key="tab.key"
          class="relative rounded-8px px-3 py-1.5 text-13px transition-colors"
          :class="active === tab.key ? 'font-600 text-[var(--ncw-text)]' : 'text-[var(--ncw-text-3)] hover:text-[var(--ncw-text-2)]'"
          :aria-pressed="active === tab.key"
          @click="active = tab.key"
        >
          {{ tab.label }}
          <span class="ml-1 text-11px font-400 text-[var(--ncw-text-3)]">{{ tab.count }}</span>
          <span
            v-if="active === tab.key"
            class="absolute inset-x-2 -bottom-[5px] h-[2px] rounded-full bg-[var(--ncw-accent)]"
          />
        </button>
      </div>

      <!-- 单曲 -->
      <div v-if="result.loading.value" class="space-y-2" role="status" aria-label="搜索中">
        <div v-for="index in 5" :key="index" class="ncw-skeleton h-10 rounded-lg" />
      </div>
      <div v-else-if="result.error.value" class="grid justify-items-center gap-3 py-10 text-[var(--ncw-text-2)]" role="status">
        搜索暂时失败，请稍后再试。
        <button class="ncw-chrome-button" @click="result.run()">重试</button>
      </div>
      <template v-else-if="active === 'songs'">
        <TrackList
          v-if="result.data.value.songs.length"
          :tracks="result.data.value.songs"
          :current-id="currentId"
          :playing="player.playing"
          show-artist
          @play="index => playQueue(result.data.value.songs, index)"
        />
        <p v-else-if="!result.loading.value" class="py-16 text-center text-13px text-[var(--ncw-text-3)]">
          没有找到相关单曲
        </p>
      </template>

      <!-- 歌单 -->
      <template v-else-if="active === 'playlists'">
        <div v-if="result.data.value.playlists.length" class="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-4 lg:grid-cols-6 xl:grid-cols-7">
          <div v-for="item in result.data.value.playlists" :key="item.id">
            <MediaCard
              :name="item.name"
              :cover="item.cover"
              :meta="`${item.trackCount} 首 · ${formatCount(item.playCount)} 次播放`"
              @play="navigate(`/playlist?id=${item.id}`)"
            />
          </div>
        </div>
        <p v-else-if="!result.loading.value" class="py-16 text-center text-13px text-[var(--ncw-text-3)]">
          没有找到相关歌单
        </p>
      </template>

      <!-- 歌手 -->
      <template v-else>
        <div v-if="result.data.value.artists.length" class="grid grid-cols-3 gap-6 sm:grid-cols-4 lg:grid-cols-6">
          <div
            v-for="item in result.data.value.artists"
            :key="item.id"
            class="group cursor-pointer text-center"
            @click="navigate(`/artist?id=${item.id}`)"
          >
            <div class="mx-auto w-full max-w-140px overflow-hidden rounded-full bg-[var(--ncw-soft)] transition-transform duration-300 group-hover:-translate-y-1">
              <img :src="`${item.picUrl}?param=280y280`" class="aspect-square w-full object-cover" :alt="item.name">
            </div>
            <p class="mt-2.5 truncate text-13px font-500 group-hover:text-[var(--ncw-accent)]">{{ item.name }}</p>
            <p class="mt-0.5 text-11px text-[var(--ncw-text-3)]">{{ item.albumSize }} 张专辑</p>
          </div>
        </div>
        <p v-else-if="!result.loading.value" class="py-16 text-center text-13px text-[var(--ncw-text-3)]">
          没有找到相关歌手
        </p>
      </template>
      </template>
    </div>
  </div>
</template>
