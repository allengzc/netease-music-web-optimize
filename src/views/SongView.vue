<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

import { useAsyncData } from '~/composables/useAsync'
import { settings } from '~/composables/useSettings'
import { activeLyricIndex, currentTrack, playNextUp, playTrackNow, player, seekLyric } from '~/composables/usePlayer'
import { getComments, getLyric, getSongDetail } from '~/utils/api'
import type { Track } from '~/utils/api'
import { formatCount, formatDate, formatDuration } from '~/utils/format'
import { parseLyric } from '~/utils/lyric'
import { navigate } from '~/utils/router'
import NcIcon from '~/components/NcIcon.vue'
import Avatar from '~/components/Avatar.vue'

const props = defineProps<{ id: number }>()

const track = useAsyncData<Track | null>(() => getSongDetail(props.id), null)
const lyric = useAsyncData(() => getLyric(props.id), { lrc: '', translation: '' })
const comments = useAsyncData(() => getComments(props.id, 20), { hot: [], total: 0 } as Awaited<ReturnType<typeof getComments>>)

const showAllComments = ref(false)
const lyricBox = ref<HTMLElement | null>(null)

const lines = computed(() => parseLyric(lyric.data.value.lrc, lyric.data.value.translation))
const isCurrent = computed(() => currentTrack.value?.id === props.id)
const activeIndex = computed(() => (isCurrent.value ? activeLyricIndex.value : -1))

function play(): void {
  if (!track.data.value)
    return
  playTrackNow(track.data.value)
}

function queueNext(): void {
  if (track.data.value)
    playNextUp(track.data.value)
}

function load(): void {
  showAllComments.value = false
  void track.run()
  void lyric.run()
  void comments.run()
}

watch(() => props.id, load)
onMounted(load)

function jumpArtist(id?: number): void {
  if (id)
    navigate(`/artist?id=${id}`)
}
</script>

<template>
  <div class="relative">
    <div v-if="settings.ambientBackground" class="pointer-events-none absolute inset-x-0 top-0 h-460px overflow-hidden">
      <img
        v-if="track.data.value"
        :src="`${track.data.value.cover}?param=800y800`"
        class="h-full w-full scale-110 object-cover opacity-25 blur-[64px]"
        alt=""
      >
      <div class="absolute inset-0 bg-[linear-gradient(180deg,transparent,var(--ncw-bg)_86%)]" />
    </div>

    <div class="ncw-wrap ncw-page relative">
      <!-- 歌曲信息 -->
      <div v-if="track.data.value" class="song-head flex gap-8">
        <button
          class="song-art group relative h-200px w-200px shrink-0 overflow-hidden rounded-full shadow-[0_24px_60px_rgba(0,0,0,0.4)]"
          :aria-label="isCurrent && player.wantsPlay ? '暂停' : '播放'"
          @click="play"
        >
          <img
            :src="`${track.data.value.cover}?param=400y400`"
            class="h-full w-full object-cover"
            :class="isCurrent && player.playing ? 'ncw-spin' : ''"
            alt=""
          >
          <span class="absolute inset-0 grid place-items-center bg-black/35 text-white opacity-0 transition-opacity group-hover:opacity-100">
            <NcIcon :name="isCurrent && player.playing ? 'pause' : 'play'" :size="34" filled />
          </span>
          <span class="absolute inset-0 rounded-full ring-1 ring-white/10" />
        </button>

        <div class="flex min-w-0 flex-1 flex-col justify-center">
          <span class="mb-1.5 inline-flex w-fit rounded-4px border border-[var(--ncw-border-strong)] px-1.5 text-10px text-[var(--ncw-text-2)]">
            单曲
          </span>
          <h1 class="text-26px font-700 leading-tight tracking-tight">{{ track.data.value.name }}</h1>

          <div class="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-12px text-[var(--ncw-text-3)]">
            <button
              v-for="(name, i) in track.data.value.artists.split(' / ')"
              :key="name"
              class="hover:text-[var(--ncw-text)]"
              @click="jumpArtist(track.data.value?.artistIds[i])"
            >
              {{ name }}
            </button>
            <button
              v-if="track.data.value.albumId"
              class="hover:text-[var(--ncw-text)]"
              @click="navigate(`/album?id=${track.data.value?.albumId}`)"
            >
              《{{ track.data.value.album }}》
            </button>
            <span>{{ formatDuration(track.data.value.duration) }}</span>
          </div>

          <div class="mt-4 flex flex-wrap items-center gap-2">
            <button class="ncw-pill-primary h-9 px-5" @click="play">
              <NcIcon :name="isCurrent && player.wantsPlay ? 'pause' : 'play'" :size="14" filled />
              {{ isCurrent && player.wantsPlay ? '暂停' : '播放' }}
            </button>
            <button class="ncw-pill-ghost h-9 px-4" @click="queueNext">
              <NcIcon name="queueNext" :size="16" />
              下一首播放
            </button>
          </div>
        </div>
      </div>

      <div v-else class="flex gap-8">
        <div class="ncw-skeleton h-200px w-200px rounded-full" />
        <div class="flex-1 space-y-3 pt-6">
          <div class="ncw-skeleton h-7 w-1/2 rounded" />
          <div class="ncw-skeleton h-4 w-1/3 rounded" />
        </div>
      </div>

      <!-- 歌词 + 评论 -->
      <div class="song-content mt-8 grid grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)] items-start gap-8">
        <!-- 歌词 -->
        <section class="rounded-16px border border-[var(--ncw-border)] bg-[var(--ncw-card)] p-5">
          <h2 class="mb-3 text-14px font-600">
            歌词
            <span v-if="lyric.data.value.translation" class="ml-1.5 text-11px font-400 text-[var(--ncw-text-3)]">含翻译</span>
          </h2>
          <div
            ref="lyricBox"
            class="ncw-scroll max-h-400px space-y-2.5 pr-2"
            :class="lines.length ? '' : 'py-8'"
          >
            <template v-if="lines.length">
              <button
                v-for="(line, index) in lines"
                :key="`${line.time}-${index}`"
                class="block w-full rounded-lg px-2 py-1 text-left transition-colors"
                :class="index === activeIndex ? 'bg-[var(--ncw-accent-soft)]' : 'hover:bg-[var(--ncw-soft)]'"
                :aria-current="index === activeIndex ? 'true' : undefined"
                :disabled="!isCurrent || !player.duration"
                @click="seekLyric(line.time)"
              >
                <span
                  class="text-13px leading-relaxed"
                  :class="index === activeIndex ? 'font-600 text-[var(--ncw-accent)]' : 'text-[var(--ncw-text-2)]'"
                >{{ line.text || '♪' }}</span>
                <span
                  v-if="line.translation && settings.lyricTranslation"
                  class="mt-0.5 block text-11px text-[var(--ncw-text-3)]"
                >{{ line.translation }}</span>
              </button>
            </template>
            <p v-else class="text-center text-12px text-[var(--ncw-text-3)]">
              纯音乐 / 暂无歌词
            </p>
          </div>
        </section>

        <!-- 评论 -->
        <section class="rounded-16px border border-[var(--ncw-border)] bg-[var(--ncw-card)] p-5">
          <h2 class="mb-3 flex items-center justify-between text-14px font-600">
            热门评论
            <span class="text-11px font-400 text-[var(--ncw-text-3)]">
              {{ formatCount(comments.data.value.total) }} 条
            </span>
          </h2>

          <div class="space-y-4">
            <div
              v-for="item in (showAllComments ? comments.data.value.hot : comments.data.value.hot.slice(0, 6))"
              :key="item.id"
              class="flex gap-2.5"
            >
              <Avatar :src="item.user.avatarUrl" :name="item.user.nickname" :size="30" />
              <div class="min-w-0 flex-1">
                <div class="flex items-center gap-2">
                  <span class="truncate text-12px text-[var(--ncw-text-2)]">{{ item.user.nickname }}</span>
                  <span class="shrink-0 text-10px text-[var(--ncw-text-3)]">{{ formatDate(item.time) }}</span>
                </div>
                <p class="mt-1 whitespace-pre-line text-12px leading-relaxed text-[var(--ncw-text)]">
                  {{ item.content }}
                </p>
                <div class="mt-1 flex items-center gap-1 text-10px text-[var(--ncw-text-3)]">
                  <NcIcon name="heart" :size="11" />
                  {{ formatCount(item.likedCount) }}
                </div>
              </div>
            </div>

            <p v-if="!comments.loading.value && !comments.data.value.hot.length" class="py-6 text-center text-12px text-[var(--ncw-text-3)]">
              还没有评论
            </p>
          </div>

          <button
            v-if="comments.data.value.hot.length > 6 && !showAllComments"
            class="mt-4 w-full rounded-8px py-2 text-12px text-[var(--ncw-text-3)] transition-colors hover:bg-[var(--ncw-soft)] hover:text-[var(--ncw-text)]"
            @click="showAllComments = true"
          >
            展开全部 {{ comments.data.value.hot.length }} 条
          </button>
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
@media (max-width: 620px) {
  .song-head { gap: 13px; }
  .song-art { width: clamp(74px, 24vw, 110px); height: auto; aspect-ratio: 1; align-self: flex-start; }
  .song-head h1 { font-size: 20px; overflow-wrap: anywhere; }
  .song-head button { padding-inline: 9px; }
  .song-content { grid-template-columns: minmax(0, 1fr); gap: 13px; }
}
</style>
