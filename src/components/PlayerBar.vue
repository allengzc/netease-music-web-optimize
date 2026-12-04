<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

import {
  canNext, canPrevious, currentTrack, modeLabel, next, playbackStatus, player, prev,
  qualityLabel, radio, seek, setVolume, toggle, toggleMute,
} from '~/composables/usePlayer'
import { settings } from '~/composables/useSettings'
import { toast } from '~/composables/useToast'
import { formatClock, formatDuration } from '~/utils/format'
import { LEVELS } from '~/utils/quality'
import type { AudioLevel } from '~/utils/quality'
import CoverArt from './CoverArt.vue'
import NcIcon from './NcIcon.vue'
import SliderBar from './SliderBar.vue'

defineProps<{ expanded: boolean, lyricsActive: boolean, queueActive: boolean }>()
const emit = defineEmits<{ 'toggle-player': [], 'open-lyrics': [], 'open-queue': [] }>()

const panel = ref<'quality' | 'volume' | null>(null)
const options = ref<HTMLElement | null>(null)
const qualityButton = ref<HTMLButtonElement | null>(null)
const volumeButton = ref<HTMLButtonElement | null>(null)
const elapsed = computed(() => formatClock(player.currentTime))
const duration = computed(() => player.duration ? formatClock(player.duration) : formatDuration(currentTrack.value?.duration ?? 0))
const volumeText = computed(() => `${Math.round(player.volume * 100)}%`)
const volumeIcon = computed(() => player.volume ? 'volume' : 'volumeMute')
const playAction = computed(() => player.wantsPlay ? '暂停' : player.error ? '重试播放' : '播放')

async function togglePanel(value: NonNullable<typeof panel.value>): Promise<void> {
  panel.value = panel.value === value ? null : value
  await nextTick()
  if (panel.value)
    options.value?.querySelector<HTMLElement>('.transport-popover [data-selected], .transport-popover input')?.focus()
}

function dismissPanel(restoreFocus = false): void {
  const trigger = panel.value === 'quality' ? qualityButton.value : volumeButton.value
  panel.value = null
  if (restoreFocus)
    trigger?.focus()
}

function pickLevel(level: AudioLevel): void {
  settings.level = level
  dismissPanel(true)
  toast('已更新音质偏好，切歌时生效')
}

function onOutside(event: PointerEvent): void {
  if (panel.value && options.value && !event.composedPath().includes(options.value))
    dismissPanel()
}

function onEscape(event: KeyboardEvent): void {
  if (panel.value) {
    event.preventDefault()
    event.stopPropagation()
    dismissPanel(true)
  }
}

onMounted(() => document.addEventListener('pointerdown', onOutside))
onBeforeUnmount(() => document.removeEventListener('pointerdown', onOutside))
</script>

<template>
  <footer class="transport" aria-label="播放控制" @keydown.esc="onEscape">
    <div class="transport-timeline ncw-mono">
      <SliderBar
        label="播放进度"
        :value="player.duration ? player.currentTime / player.duration : 0"
        :value-text="`${elapsed} / ${duration}`"
        :disabled="!player.duration"
        @seek="ratio => seek(ratio * player.duration)"
      />
    </div>

    <button
      class="transport-track"
      :aria-label="expanded ? '收起播放台' : '打开播放台'"
      :aria-expanded="expanded"
      :title="expanded ? '收起播放台 (L)' : '打开播放台 (L)'"
      @click="emit('toggle-player')"
    >
      <CoverArt :src="currentTrack?.cover" class="transport-art" />
      <span class="transport-track-copy">
        <span class="transport-state ncw-mono"><i :class="{ live: player.playing }" />{{ playbackStatus }}</span>
        <strong>{{ currentTrack?.name || '还没有选歌' }}</strong>
        <span class="transport-artist" :title="player.error || currentTrack?.artists">
          {{ player.error || currentTrack?.artists || '从发现或歌单里选一首' }}
        </span>
      </span>
      <NcIcon class="transport-expand" :name="expanded ? 'chevronDown' : 'expand'" :size="15" />
    </button>

    <div class="transport-controls" role="group" aria-label="播放与切歌">
      <span class="transport-clock ncw-tabular">{{ elapsed }}</span>
      <button class="transport-button" aria-label="上一首" title="上一首 (Shift + ←)" :disabled="!canPrevious" @click="prev()">
        <NcIcon name="prev" :size="19" />
      </button>
      <button class="transport-play" :aria-label="playAction" :title="`${playAction} (空格)`" :disabled="!player.queue.length" @click="toggle()">
        <NcIcon :name="player.wantsPlay ? 'pause' : 'play'" :size="23" />
      </button>
      <button class="transport-button" :aria-label="radio.loading && player.session === 'radio' ? '正在获取漫游推荐' : '下一首'" title="下一首 (Shift + →)" :disabled="!canNext" @click="next()">
        <NcIcon name="next" :size="19" />
      </button>
      <span class="transport-clock ncw-tabular">{{ duration }}</span>
    </div>

    <div ref="options" class="transport-options">
      <div class="transport-anchor output-anchor">
        <button ref="qualityButton" class="transport-quality ncw-mono" :aria-expanded="panel === 'quality'" aria-label="音质设置" title="音质设置" @click="togglePanel('quality')">
          <span>{{ qualityLabel || '音质' }}</span><NcIcon class="quality-caret" name="chevronDown" :size="11" /><NcIcon class="quality-compact-icon" name="sliders" :size="16" />
        </button>
        <section v-if="panel === 'quality'" class="transport-popover quality" aria-label="官方音质偏好">
          <header><strong>音质偏好</strong><span>切歌时生效，不打断当前播放</span></header>
          <button
            v-for="level in LEVELS"
            :key="level.key"
            class="transport-level"
            :data-selected="settings.level === level.key ? '' : undefined"
            :aria-pressed="settings.level === level.key"
            @click="pickLevel(level.key)"
          >
            <span>{{ level.label }}<small>{{ level.desc }}</small></span>
            <NcIcon v-if="settings.level === level.key" name="check" :size="14" />
          </button>
        </section>
      </div>

      <div class="transport-volume">
        <button class="transport-button" :aria-label="player.volume ? '静音' : '取消静音'" :title="`音量 ${volumeText}`" @click="toggleMute">
          <NcIcon :name="volumeIcon" :size="17" />
        </button>
        <SliderBar label="音量" :value="player.volume" :value-text="volumeText" @seek="setVolume" />
      </div>
      <div class="transport-anchor transport-volume-compact">
        <button ref="volumeButton" class="transport-button" aria-label="音量设置" title="音量设置" :aria-expanded="panel === 'volume'" @click="togglePanel('volume')">
          <NcIcon :name="volumeIcon" :size="17" />
        </button>
        <section v-if="panel === 'volume'" class="transport-popover volume" aria-label="音量设置">
          <header><strong>音量</strong><span>{{ volumeText }}</span></header>
          <div>
            <button class="transport-button" :aria-label="player.volume ? '静音' : '取消静音'" @click="toggleMute">
              <NcIcon :name="volumeIcon" :size="17" />
            </button>
            <SliderBar label="音量" :value="player.volume" :value-text="volumeText" @seek="setVolume" />
          </div>
        </section>
      </div>

      <div class="transport-views" role="group" aria-label="播放器页面">
        <button class="transport-button transport-view" :data-active="lyricsActive" aria-label="同步歌词" title="同步歌词 (L)" :aria-pressed="lyricsActive" @click="dismissPanel(); emit('open-lyrics')">
          <NcIcon name="lyrics" :size="18" /><span>歌词</span>
        </button>
        <button class="transport-button transport-view transport-queue" :data-active="queueActive" aria-label="播放队列" :aria-pressed="queueActive" :title="`打开队列与播放模式 (Q) · ${modeLabel}`" @click="dismissPanel(); emit('open-queue')">
          <NcIcon name="queue" :size="18" /><span>队列</span><small v-if="player.queue.length && !queueActive" class="ncw-tabular">{{ player.queue.length }}</small>
        </button>
      </div>
    </div>
  </footer>
</template>

<style scoped>
.transport {
  position: relative;
  z-index: 20;
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr) auto minmax(0, 1fr);
  flex: 0 0 var(--ncw-player-height);
  align-items: center;
  column-gap: 16px;
  padding: 4px clamp(14px, 2.3vw, 36px) 2px;
  background: var(--ncw-player);
}

.transport-timeline { position: absolute; z-index: 1; inset: -7px 0 auto; --slider-height: 16px; --slider-line: 2px; --slider-thumb-width: 3px; --slider-thumb-height: 10px; --slider-thumb-radius: 0; --slider-knob: var(--ncw-text); }
.transport-timeline :deep(input:focus-visible) { outline: none; }
.transport-timeline :deep(input:focus-visible::-webkit-slider-thumb) { box-shadow: 0 0 0 3px var(--ncw-accent); }

.transport-track {
  display: flex;
  width: fit-content;
  max-width: 100%;
  align-items: center;
  gap: 11px;
  text-align: left;
}

.transport-art {
  width: 47px;
  flex: none;
  border: 1px solid var(--ncw-border-strong);
}

.transport-track-copy { display: grid; gap: 1px; }

.transport-track-copy strong,
.transport-artist {
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}

.transport-track-copy strong { font-size: 14px; line-height: 1.25; }
.transport-artist { color: var(--ncw-text-3); font-size: 11px; }
.transport-state { display: flex; align-items: center; gap: 6px; color: var(--ncw-text-3); font-size: 9px; }
.transport-state i { width: 5px; height: 5px; border: 1px solid currentColor; border-radius: 50%; }
.transport-state i.live { border-color: var(--ncw-accent); background: var(--ncw-accent); }
.transport-expand { margin-inline: 3px 6px; color: var(--ncw-text-3); }
.transport-track:hover .transport-expand { color: var(--ncw-accent); }

.transport-controls,
.transport-options,
.transport-volume { display: flex; align-items: center; }
.transport-controls { justify-content: center; gap: clamp(8px, 1.5vw, 23px); }
.transport-clock { min-width: 36px; color: var(--ncw-text-2); text-align: center; font-size: 11px; }
.transport-options { justify-content: flex-end; gap: 8px; }
.transport-anchor { position: relative; }
.transport-volume { width: 110px; gap: 2px; }
.transport-volume-compact { display: none; }
.transport-views { display: flex; flex: none; align-items: center; gap: 3px; margin-left: 4px; padding-left: 7px; border-left: 1px solid var(--ncw-border-strong); }

.transport-button,
.transport-play {
  display: inline-grid;
  width: 36px;
  height: 36px;
  flex: none;
  place-items: center;
  border-radius: 1px;
  color: var(--ncw-text-2);
  transition: background 150ms, color 150ms, transform 150ms;
}

.transport-button:hover:not(:disabled),
.transport-button[data-active='true'] { background: var(--ncw-soft); color: var(--ncw-accent); }

.transport-play {
  width: 41px;
  height: 41px;
  background: var(--ncw-text);
  color: var(--ncw-player);
}

.transport-play:hover:not(:disabled) { background: var(--ncw-accent); color: var(--ncw-on-accent); }
.transport-play:active:not(:disabled) { transform: scale(.97); }
.transport-quality, .transport-queue { white-space: nowrap; }

.transport-quality {
  display: flex;
  height: 28px;
  align-items: center;
  gap: 5px;
  padding: 0 7px;
  border: 1px solid var(--ncw-border-strong);
  color: var(--ncw-text-2);
  font-size: 10px;
}

.transport-quality:hover, .transport-quality[aria-expanded='true'] { border-color: var(--ncw-accent); color: var(--ncw-accent); }
.transport-view { display: flex; width: auto; gap: 5px; padding-inline: 7px; font-size: 11px; }
.transport-queue small { color: var(--ncw-text-3); font-size: 9px; }
.quality-compact-icon { display: none; }

.transport-popover {
  position: absolute;
  right: 0;
  bottom: calc(100% + 17px);
  width: 238px;
  max-width: calc(100vw - 125px);
  max-height: calc(100dvh - var(--ncw-player-height) - 10px);
  overflow-y: auto;
  padding: 6px;
  border: 1px solid var(--ncw-border-strong);
  background: var(--ncw-elevated);
  box-shadow: var(--ncw-shadow);
}

.transport-popover header { display: grid; gap: 2px; padding: 7px 9px; border-bottom: 1px solid var(--ncw-border); font-size: 12px; }
.transport-popover header span, .transport-popover small { display: block; color: var(--ncw-text-3); font-size: 10px; }
.transport-popover.volume { width: 175px; }
.transport-popover.volume > div, .transport-popover.volume header { display: flex; justify-content: space-between; align-items: center; gap: 5px; }
.transport-popover.volume > div { padding-right: 8px; }

.transport-level {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 7px;
  padding: 5px 9px;
  text-align: left;
  font-size: 12px;
}

.transport-level:hover, .transport-level[data-selected] { background: var(--ncw-soft); }
.transport-level svg { color: var(--ncw-accent); }

@media (max-width: 830px) {
  .transport-volume { display: none; }
  .transport-volume-compact { display: block; }
  .transport-options { gap: 3px; }
}

@media (max-width: 970px) {
  .transport-view > span { display: none; }
}

@media (max-width: 620px) {
  .transport { grid-template: minmax(0, 1fr) 41px / minmax(0, 1fr) auto; column-gap: 5px; padding-bottom: 5px; }
  .transport-controls { grid-column: 1 / -1; grid-row: 2; gap: clamp(13px, 6vw, 31px); }
  .transport-play { height: 36px; width: 52px; }
  .transport-track { gap: 8px; }
  .transport-art { width: 35px; }
  .transport-state, .transport-expand { display: none; }
  .transport-track-copy strong { font-size: 12px; }
  .transport-options { grid-column: 2; grid-row: 1; }
  .transport-views { gap: 1px; margin-left: 1px; padding-left: 3px; }
  .transport-view { gap: 3px; padding-inline: 6px; }
  .transport-quality { width: 30px; justify-content: center; padding: 0; }
  .transport-quality > span, .quality-caret { display: none; }
  .quality-compact-icon { display: block; }
  .output-anchor { position: static; }
  .transport-popover.quality { right: 10px; bottom: calc(100% + 4px); max-width: calc(100vw - 20px); }
}
</style>
