<script setup lang="ts">
import { computed } from 'vue'

import { playNextUp, player, toggle } from '~/composables/usePlayer'
import type { Track } from '~/utils/api'
import { formatDuration } from '~/utils/format'
import { navigate } from '~/utils/router'
import CoverArt from './CoverArt.vue'
import NcIcon from './NcIcon.vue'

const props = withDefaults(defineProps<{
  tracks: Track[]
  currentId?: number
  playing?: boolean
  showAlbum?: boolean
  showArtist?: boolean
  showCover?: boolean
  hideHeader?: boolean
  /** 行内序号从几开始 */
  offset?: number
}>(), {
  currentId: 0,
  playing: false,
  showAlbum: true,
  showArtist: false,
  showCover: true,
  hideHeader: false,
  offset: 0,
})

const emit = defineEmits<{
  play: [index: number]
}>()

const columns = computed(() => {
  if (props.showArtist && props.showAlbum)
    return '34px minmax(0, 2.4fr) minmax(0, 1.2fr) minmax(0, 1.6fr) 47px 32px'
  if (props.showArtist)
    return '34px minmax(0, 2.6fr) minmax(0, 1.4fr) 47px 32px'
  if (props.showAlbum)
    return '34px minmax(0, 2.8fr) minmax(0, 1.8fr) 47px 32px'
  return '34px minmax(0, 1fr) 39px 32px'
})

function isCurrent(track: Track): boolean {
  return track.id === props.currentId
}

function openSong(track: Track): void {
  navigate(`/song?id=${track.id}`)
}

function openAlbum(track: Track): void {
  if (track.albumId)
    navigate(`/album?id=${track.albumId}`)
}

function play(track: Track, index: number): void {
  if (isCurrent(track))
    void toggle()
  else
    emit('play', index)
}
</script>

<template>
  <div class="w-full" :style="{ '--track-columns': columns }">
    <div
      v-if="!hideHeader"
      class="track-grid sticky top-0 z-10 mb-1 border-b border-[var(--ncw-border)] bg-[color-mix(in_srgb,var(--ncw-bg)_86%,transparent)] pb-2 pt-1 text-11px font-500 uppercase tracking-wide text-[var(--ncw-text-3)] backdrop-blur-xl"
    >
      <span class="text-center">#</span>
      <span>标题</span>
      <span v-if="showArtist" class="track-detail">歌手</span>
      <span v-if="showAlbum" class="track-detail">专辑</span>
      <span class="text-right"><NcIcon name="clock" :size="14" class="ml-auto" /></span>
      <span />
    </div>

    <div class="pb-2">
      <div
        v-for="(track, index) in tracks"
        :key="`${track.id}-${index}`"
        class="track-grid group relative cursor-pointer rounded-lg py-[6px] transition-colors duration-150"
        :class="isCurrent(track) ? 'bg-[var(--ncw-accent-soft)]' : 'hover:bg-[var(--ncw-soft)]'"
        :data-track-id="track.id"
        @click="play(track, index)"
      >
        <!-- 序号 / 播放按钮 -->
        <button class="flex h-8 items-center justify-center rounded" :aria-label="`${isCurrent(track) && player.wantsPlay ? '暂停' : '播放'} ${track.name}`" @click.stop="play(track, index)">
          <span
            v-if="isCurrent(track) && playing"
            class="ncw-bars"
          ><span /><span /><span /></span>
          <span
            v-else
            class="ncw-tabular text-12px text-[var(--ncw-text-3)] group-hover:hidden"
            :class="isCurrent(track) ? 'text-[var(--ncw-accent)]' : ''"
          >{{ String(index + 1 + offset).padStart(2, '0') }}</span>
          <NcIcon
            v-if="!(isCurrent(track) && playing)"
            name="play"
            :size="13"
            filled
            class="hidden text-[var(--ncw-text)] group-hover:block"
          />
        </button>

        <!-- 标题 -->
        <div class="flex min-w-0 items-center gap-2.5">
          <CoverArt
            v-if="showCover"
            :src="track.cover"
            :size="80"
            lazy
            class="h-9 w-9 shrink-0 rounded-6px"
          />
          <div class="min-w-0">
            <div class="flex min-w-0 items-center gap-1.5">
              <button
                class="truncate text-13px font-500 leading-[18px] hover:underline"
                :class="isCurrent(track) ? 'text-[var(--ncw-accent)]' : 'text-[var(--ncw-text)]'"
                @click.stop="openSong(track)"
              >
                {{ track.name }}
              </button>
              <span
                v-if="track.mvId"
                class="shrink-0 rounded-[3px] border border-[var(--ncw-accent)] px-1 text-[9px] font-600 leading-[13px] text-[var(--ncw-accent)]"
              >MV</span>
              <span
                v-if="track.fee === 1 || track.fee === 4"
                class="shrink-0 rounded-[3px] bg-[var(--ncw-soft-2)] px-1 text-[9px] font-600 leading-[13px] text-[var(--ncw-text-2)]"
              >VIP</span>
            </div>
            <p
              class="mt-0.5 truncate text-11px text-[var(--ncw-text-3)]"
              :class="{ 'track-mobile-artist': showArtist }"
            >
              {{ track.artists }}
            </p>
          </div>
        </div>

        <!-- 歌手 -->
        <button
          v-if="showArtist"
          class="track-detail truncate text-left text-12px text-[var(--ncw-text-2)] hover:text-[var(--ncw-text)] hover:underline"
          @click.stop="track.artistIds[0] && navigate(`/artist?id=${track.artistIds[0]}`)"
        >
          {{ track.artists }}
        </button>

        <!-- 专辑 -->
        <button
          v-if="showAlbum"
          class="track-detail truncate text-left text-12px text-[var(--ncw-text-3)] hover:text-[var(--ncw-text-2)] hover:underline"
          @click.stop="openAlbum(track)"
        >
          {{ track.album }}
        </button>

        <span class="ncw-tabular text-right text-12px text-[var(--ncw-text-3)]">
          {{ formatDuration(track.duration) }}
        </span>

        <button
          class="ncw-iconbtn track-add h-8 w-8"
          :aria-label="`下一首播放：${track.name}`"
          title="下一首播放"
          @click.stop="playNextUp(track)"
        >
          <NcIcon name="queueNext" :size="16" />
        </button>
      </div>
    </div>
  </div>
</template>

<style scoped>
.track-grid { display: grid; grid-template-columns: var(--track-columns); align-items: center; gap: 9px; padding-inline: 6px; }
.track-mobile-artist { display: none; }
.track-add { opacity: .72; }
.track-grid:hover .track-add, .track-add:focus-visible { opacity: 1; }
@media (max-width: 720px) {
  .track-grid { grid-template-columns: 29px minmax(0, 1fr) 36px 32px; gap: 6px; padding-inline: 3px; }
  .track-detail { display: none; }
  .track-mobile-artist { display: block; }
}
</style>
