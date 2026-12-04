<script setup lang="ts">
import { computed, nextTick, ref, watch } from 'vue'

import {
  activeLyricIndex, currentTrack, loadCurrentLyric, lyricOffset, player, seekLyric, setLyricOffset,
} from '~/composables/usePlayer'
import { settings } from '~/composables/useSettings'
import { formatClock } from '~/utils/format'
import NcIcon from './NcIcon.vue'

const scroller = ref<HTMLElement | null>(null)
const following = ref(true)
const hasTranslation = computed(() => player.lyric.some(line => line.translation))

function centerLine(smooth: boolean): void {
  const area = scroller.value
  const line = area?.querySelector<HTMLElement>('[aria-current="true"]')
  if (!area || !line)
    return
  const motion = smooth && !matchMedia('(prefers-reduced-motion: reduce)').matches
  area.scrollTo({ top: line.offsetTop + line.offsetHeight / 2 - area.clientHeight * 0.42, behavior: motion ? 'smooth' : 'instant' })
}

function follow(): void {
  following.value = true
  centerLine(true)
}

function toggleFollow(): void {
  if (following.value)
    following.value = false
  else
    follow()
}

async function jump(time: number): Promise<void> {
  seekLyric(time)
  await nextTick()
  follow()
}

function onScrollKey(event: KeyboardEvent): void {
  if (['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End'].includes(event.key) && !event.shiftKey) {
    event.stopPropagation()
    following.value = false
  }
}

watch(scroller, (element, _, cleanUp) => {
  if (!element)
    return
  const resize = new ResizeObserver(() => {
    element.style.setProperty('--lyric-pad-start', `${Math.max(0, element.clientHeight * 0.42 - 22)}px`)
    element.style.setProperty('--lyric-pad-end', `${Math.max(0, element.clientHeight * 0.58 - 22)}px`)
    if (following.value)
      centerLine(false)
  })
  resize.observe(element)
  cleanUp(() => resize.disconnect())
}, { flush: 'post' })

watch(() => currentTrack.value?.id, () => {
  following.value = true
  scroller.value?.scrollTo({ top: 0, behavior: 'instant' })
}, { flush: 'post' })

watch(activeLyricIndex, () => {
  if (following.value)
    centerLine(true)
}, { flush: 'post' })

watch(() => settings.lyricTranslation, () => {
  if (following.value)
    centerLine(false)
}, { flush: 'post' })
</script>

<template>
  <section class="lyric-panel" aria-label="同步歌词">
    <template v-if="player.lyric.length && !player.lyricLoading">
      <div class="lyric-tools">
        <button v-if="hasTranslation" class="ncw-chrome-button" :aria-pressed="settings.lyricTranslation" @click="settings.lyricTranslation = !settings.lyricTranslation">翻译</button>
        <button class="ncw-chrome-button" :aria-pressed="following" title="切换歌词跟随" @click="toggleFollow">
          {{ following ? '跟随中' : '回到当前句' }}
        </button>
      </div>
      <div
        ref="scroller"
        class="lyric-scroll ncw-scroll"
        tabindex="0"
        aria-label="逐句歌词，选择一行可跳转"
        @wheel.passive="following = false"
        @touchmove.passive="following = false"
        @keydown="onScrollKey"
      >
        <div class="lyric-lines">
          <button
            v-for="(line, index) in player.lyric"
            :key="`${line.time}-${index}`"
            class="lyric-line"
            :aria-current="index === activeLyricIndex ? 'true' : undefined"
            :disabled="!player.duration"
            @click="jump(line.time)"
          >
            <span class="lyric-time ncw-mono">{{ formatClock(line.time) }}</span>
            <span><strong>{{ line.text || '♪' }}</strong><small v-if="settings.lyricTranslation && line.translation">{{ line.translation }}</small></span>
          </button>
        </div>
      </div>
      <div class="lyric-calibration">
        <span title="正值让歌词提前出现，负值让歌词延后">歌词校准</span>
        <button class="ncw-chrome-button" aria-label="歌词延后半秒" title="歌词延后半秒" :disabled="lyricOffset <= -10" @click="setLyricOffset(lyricOffset - 0.5)"><NcIcon name="minus" :size="13" /></button>
        <button class="lyric-offset ncw-mono" aria-label="重置歌词校准" title="重置歌词校准" @click="setLyricOffset(0)">{{ lyricOffset > 0 ? '+' : '' }}{{ lyricOffset.toFixed(1) }}s</button>
        <button class="ncw-chrome-button" aria-label="歌词提前半秒" title="歌词提前半秒" :disabled="lyricOffset >= 10" @click="setLyricOffset(lyricOffset + 0.5)"><NcIcon name="plus" :size="13" /></button>
      </div>
    </template>
    <div v-else class="lyric-empty" role="status">
      <NcIcon name="lyrics" :size="29" :stroke="1.2" />
      <strong>{{ player.lyricLoading ? '正在载入歌词' : player.lyricError ? '歌词加载失败' : '暂无同步歌词' }}</strong>
      <button v-if="player.lyricError" class="ncw-chrome-button" @click="loadCurrentLyric()">重试</button>
      <span v-else-if="!player.lyricLoading">这首曲目没有提供逐句歌词。</span>
    </div>
  </section>
</template>

<style scoped>
.lyric-panel { display: flex; flex: 1; min-height: 0; flex-direction: column; }
.lyric-tools, .lyric-calibration { display: flex; min-height: 38px; flex: none; align-items: center; justify-content: flex-end; gap: 6px; padding-inline: var(--record-padding); color: var(--ncw-text-3); font-size: 11px; }
.lyric-tools .ncw-chrome-button, .lyric-calibration .ncw-chrome-button { min-height: 27px; padding: 1px 7px; border-color: transparent; border-radius: 0; font-size: 11px; }
.lyric-tools .ncw-chrome-button[aria-pressed='true'] { border-bottom-color: var(--ncw-border-strong); background: transparent; color: var(--ncw-text-2); }
.lyric-scroll { position: relative; flex: 1; min-height: 0; overflow-anchor: none; overscroll-behavior: contain; scrollbar-gutter: stable; mask-image: linear-gradient(transparent, #000 22px, #000 calc(100% - 29px), transparent); }
.lyric-lines { padding: var(--lyric-pad-start, 20px) calc(var(--record-padding) - 4px) var(--lyric-pad-end, 20px) var(--record-padding); }

.lyric-line {
  display: grid;
  width: 100%;
  grid-template-columns: minmax(0, 1fr) 36px;
  align-items: start;
  gap: 10px;
  padding: clamp(8px, 1.3vh, 15px) 0;
  color: var(--ncw-text-3);
  text-align: left;
}

.lyric-line strong { display: block; font-size: clamp(16px, 1.85vw, 29px); font-weight: 600; line-height: 1.25; letter-spacing: -.018em; overflow-wrap: anywhere; }
.lyric-line small { display: block; margin-top: 4px; color: var(--ncw-text-3); font-size: 12px; }
.lyric-time { grid-column: 2; grid-row: 1; justify-self: end; margin-top: .5em; color: var(--ncw-text-3); font-size: 11px; opacity: 0; }
.lyric-line > span:last-child { grid-column: 1; grid-row: 1; }
.lyric-line:is(:hover,:focus-visible,[aria-current]) { color: var(--ncw-text); }
.lyric-line[aria-current] strong { font-weight: 740; }
.lyric-line[aria-current] small { color: var(--ncw-text-2); }
.lyric-line:is(:hover,:focus-visible,[aria-current]) .lyric-time { opacity: 1; }
.lyric-line[aria-current] .lyric-time { color: var(--ncw-accent); }
.lyric-calibration { border-top: 1px solid var(--ncw-border); }
.lyric-calibration > span { margin-right: auto; }
.lyric-offset { min-width: 43px; padding: 4px 2px; color: var(--ncw-text-2); }
.lyric-offset:hover { color: var(--ncw-accent); }
.lyric-empty { display: grid; flex: 1; place-content: center; justify-items: center; gap: 6px; padding: 12px; color: var(--ncw-text-3); text-align: center; font-size: 12px; }
.lyric-empty strong { color: var(--ncw-text-2); font-size: 14px; font-weight: 600; }
.lyric-empty svg { margin-bottom: 6px; }
</style>
