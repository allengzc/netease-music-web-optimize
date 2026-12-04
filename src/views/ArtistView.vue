<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'

import { useAsyncData } from '~/composables/useAsync'
import { settings } from '~/composables/useSettings'
import { playQueue, player } from '~/composables/usePlayer'
import { getArtist, getArtistTopSongs } from '~/utils/api'
import type { Track } from '~/utils/api'
import { formatCount } from '~/utils/format'
import { navigate } from '~/utils/router'
import NcIcon from '~/components/NcIcon.vue'
import TrackList from '~/components/TrackList.vue'

const props = defineProps<{ id: number }>()

const artist = useAsyncData<Awaited<ReturnType<typeof getArtist>>>(() => getArtist(props.id), null)
const songs = useAsyncData<Track[]>(() => getArtistTopSongs(props.id, 50), [])
const currentId = computed(() => player.queue[player.index]?.id ?? 0)

function load(): void {
  void artist.run()
  void songs.run()
}

watch(() => props.id, load)
onMounted(load)
</script>

<template>
  <div class="relative">
    <div v-if="settings.ambientBackground" class="pointer-events-none absolute inset-x-0 top-0 h-360px overflow-hidden">
      <img
        v-if="artist.data.value"
        :src="`${artist.data.value.picUrl}?param=800y800`"
        class="h-full w-full scale-110 object-cover opacity-20 blur-[72px]"
        alt=""
      >
      <div class="absolute inset-0 bg-[linear-gradient(180deg,transparent,var(--ncw-bg)_90%)]" />
    </div>

    <div class="ncw-wrap ncw-page relative">
      <template v-if="artist.data.value">
        <div class="flex items-center gap-7">
          <img
            :src="`${artist.data.value.picUrl}?param=320y320`"
            class="h-160px w-160px shrink-0 rounded-full object-cover shadow-[0_20px_50px_rgba(0,0,0,0.4)]"
            alt=""
          >
          <div class="min-w-0">
            <span class="inline-flex w-fit rounded-4px border border-[var(--ncw-border-strong)] px-1.5 text-10px text-[var(--ncw-text-2)]">
              歌手
            </span>
            <h1 class="mt-1.5 text-26px font-700 leading-tight tracking-tight">{{ artist.data.value.name }}</h1>
            <p class="mt-2 flex items-center gap-3 text-12px text-[var(--ncw-text-3)]">
              <span>{{ formatCount(artist.data.value.musicSize) }} 首单曲</span>
              <span>{{ artist.data.value.albumSize }} 张专辑</span>
            </p>
            <p v-if="artist.data.value.briefDesc" class="mt-2 line-clamp-2 max-w-xl text-12px leading-relaxed text-[var(--ncw-text-3)]">
              {{ artist.data.value.briefDesc }}
            </p>
            <div class="mt-4 flex items-center gap-2">
              <button
                class="ncw-pill-primary h-9 px-5"
                :disabled="!songs.data.value.length"
                @click="playQueue(songs.data.value, 0)"
              >
                <NcIcon name="play" :size="14" filled />
                播放热门
              </button>
            </div>
          </div>
        </div>

        <div class="mt-7">
          <h2 class="mb-3 text-16px font-700">热门单曲</h2>
          <TrackList
            :tracks="songs.data.value"
            :current-id="currentId"
            :playing="player.playing"
            @play="index => playQueue(songs.data.value, index)"
          />
        </div>
      </template>

      <div v-else class="flex items-center gap-7">
        <div class="ncw-skeleton h-160px w-160px rounded-full" />
        <div class="flex-1 space-y-3">
          <div class="ncw-skeleton h-7 w-1/3 rounded" />
          <div class="ncw-skeleton h-4 w-1/4 rounded" />
        </div>
      </div>

      <button class="mt-6 text-12px text-[var(--ncw-text-3)] hover:text-[var(--ncw-text)]" @click="navigate('/')">
        ← 返回发现
      </button>
    </div>
  </div>
</template>
