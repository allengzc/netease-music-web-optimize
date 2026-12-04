<script setup lang="ts">
import { computed, onMounted, watch } from 'vue'

import { useAsyncData } from '~/composables/useAsync'
import { settings } from '~/composables/useSettings'
import { playQueue, player } from '~/composables/usePlayer'
import { getAlbumDetail } from '~/utils/api'
import { formatDate } from '~/utils/format'
import { navigate } from '~/utils/router'
import NcIcon from '~/components/NcIcon.vue'
import TrackList from '~/components/TrackList.vue'

const props = defineProps<{ id: number }>()

const album = useAsyncData<Awaited<ReturnType<typeof getAlbumDetail>>>(() => getAlbumDetail(props.id), null)
const currentId = computed(() => player.queue[player.index]?.id ?? 0)

function load(): void {
  void album.run()
}

watch(() => props.id, load)
onMounted(load)
</script>

<template>
  <div class="relative">
    <div v-if="settings.ambientBackground" class="pointer-events-none absolute inset-x-0 top-0 h-400px overflow-hidden">
      <img
        v-if="album.data.value"
        :src="`${album.data.value.cover}?param=800y800`"
        class="h-full w-full scale-110 object-cover opacity-25 blur-[64px]"
        alt=""
      >
      <div class="absolute inset-0 bg-[linear-gradient(180deg,transparent,var(--ncw-bg)_88%)]" />
    </div>

    <div class="ncw-wrap ncw-page relative">
      <template v-if="album.data.value">
        <div class="flex gap-7">
          <img
            :src="`${album.data.value.cover}?param=360y360`"
            class="h-180px w-180px shrink-0 rounded-16px object-cover shadow-[0_20px_50px_rgba(0,0,0,0.35)]"
            alt=""
          >
          <div class="flex min-w-0 flex-1 flex-col justify-center">
            <span class="mb-1.5 inline-flex w-fit rounded-4px border border-[var(--ncw-border-strong)] px-1.5 text-10px text-[var(--ncw-text-2)]">
              专辑
            </span>
            <h1 class="text-26px font-700 leading-tight tracking-tight">{{ album.data.value.name }}</h1>
            <div class="mt-2.5 flex flex-wrap items-center gap-x-3 text-12px text-[var(--ncw-text-3)]">
              <span>{{ album.data.value.artist }}</span>
              <span v-if="album.data.value.publishTime">{{ formatDate(album.data.value.publishTime) }} 发行</span>
              <span>{{ album.data.value.tracks.length }} 首</span>
            </div>
            <div class="mt-4 flex items-center gap-2">
              <button
                class="ncw-pill-primary h-9 px-5"
                :disabled="!album.data.value.tracks.length"
                @click="playQueue(album.data.value.tracks, 0)"
              >
                <NcIcon name="play" :size="14" filled />
                播放全部
              </button>
            </div>
          </div>
        </div>

        <p
          v-if="album.data.value.description"
          class="mt-4 line-clamp-3 max-w-3xl whitespace-pre-line text-12px leading-relaxed text-[var(--ncw-text-3)]"
        >
          {{ album.data.value.description }}
        </p>

        <div class="mt-5">
          <TrackList
            :tracks="album.data.value.tracks"
            :current-id="currentId"
            :playing="player.playing"
            :show-album="false"
            @play="index => album.data.value && playQueue(album.data.value.tracks, index)"
          />
        </div>
      </template>

      <div v-else class="flex gap-7">
        <div class="ncw-skeleton h-180px w-180px rounded-16px" />
        <div class="flex-1 space-y-3 pt-4">
          <div class="ncw-skeleton h-7 w-1/2 rounded" />
          <div class="ncw-skeleton h-4 w-1/3 rounded" />
        </div>
      </div>

      <button class="mt-6 text-12px text-[var(--ncw-text-3)] hover:text-[var(--ncw-text)]" @click="navigate('/')">
        ← 返回发现
      </button>
    </div>
  </div>
</template>
