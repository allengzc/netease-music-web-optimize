<script setup lang="ts">
import { computed } from 'vue'

import { currentTrack, next, player, qualityLabel, radio, startRadio } from '~/composables/usePlayer'
import { settings } from '~/composables/useSettings'
import CoverArt from './CoverArt.vue'
import DiscCase from './DiscCase.vue'
import LyricsPanel from './LyricsPanel.vue'
import NcIcon from './NcIcon.vue'

const emit = defineEmits<{ close: [], browse: [path: string] }>()
defineProps<{ dark: boolean }>()
const tab = defineModel<'lyric' | 'record'>('tab', { required: true })
const artistId = computed(() => currentTrack.value?.artistIds[0])
const audioSpec = computed(() => [
  qualityLabel.value,
  player.format.toUpperCase(),
  player.currentBr > 0 ? `${Math.round(player.currentBr / 1000)} kbps` : '',
].filter(Boolean).join(' · '))
</script>

<template>
  <section class="focus-deck" aria-label="声场播放台">
    <CoverArt v-if="settings.ambientBackground && currentTrack?.cover" :src="currentTrack.cover" :size="96" class="focus-ambient" />

    <header class="focus-head">
      <button data-ncw-focus-entry class="focus-return" @click="emit('close')">
        <NcIcon name="arrowLeft" :size="16" /> 返回浏览 <kbd>Esc</kbd>
      </button>
      <div v-if="radio.loading || player.session === 'radio' || radio.error" class="focus-wordmark" role="status"><NcIcon name="radio" :size="18" /><span>{{ radio.loading ? '正在获取漫游推荐' : '私人漫游' }}</span></div>
    </header>

    <div class="focus-inner">
      <DiscCase :track="currentTrack" :dark="dark" class="focus-visual" />

      <article class="focus-record">
        <div class="record-head">
          <h1 :title="currentTrack?.name">{{ currentTrack?.name || '等待第一首歌' }}</h1>
          <p v-if="currentTrack" class="record-artist" :title="currentTrack.artists">{{ currentTrack.artists || '未知歌手' }}</p>
          <div v-if="radio.error" class="record-radio-error" role="status"><span>{{ radio.error }}</span><button class="ncw-chrome-button" @click="player.session === 'radio' ? next() : startRadio()">重试漫游</button></div>
        </div>

        <template v-if="currentTrack">
          <div class="record-tabs" role="group" aria-label="播放台内容">
            <button :aria-pressed="tab === 'lyric'" @click="tab = 'lyric'">同步歌词</button>
            <button :aria-pressed="tab === 'record'" @click="tab = 'record'">曲目信息</button>
          </div>

          <LyricsPanel v-if="tab === 'lyric'" />
          <section v-else class="record-details ncw-scroll" aria-label="曲目信息">
            <dl>
              <div><dt>专辑 / ALBUM</dt><dd>{{ currentTrack.album || '未知专辑' }}</dd></div>
              <div><dt>音质 / QUALITY</dt><dd>{{ audioSpec || '尚未获取' }}</dd></div>
              <div><dt>音源 / SOURCE</dt><dd>{{ player.source === 'resolver' ? '自定义解析服务' : player.source === 'official' ? '网易云音乐' : '未载入' }}</dd></div>
            </dl>
            <div class="record-links">
              <button class="ncw-chrome-button" @click="emit('browse', `/song?id=${currentTrack.id}`)">歌曲详情 <NcIcon name="external" :size="13" /></button>
              <button v-if="artistId" class="ncw-chrome-button" @click="emit('browse', `/artist?id=${artistId}`)">歌手 <NcIcon name="arrowRight" :size="13" /></button>
              <button v-if="currentTrack.albumId" class="ncw-chrome-button" @click="emit('browse', `/album?id=${currentTrack.albumId}`)">专辑 <NcIcon name="arrowRight" :size="13" /></button>
            </div>
          </section>
        </template>
        <div v-else class="record-empty">
          <NcIcon name="disc" :size="37" :stroke="1.1" />
          <p>{{ radio.loading ? '正在连接网易云私人漫游…' : player.queue.length ? '曲目已入列，按下底栏播放键开始。' : '从发现、搜索或歌单选一首歌。' }}</p>
          <button v-if="!radio.loading && !player.queue.length && !radio.error" class="ncw-chrome-button" @click="emit('browse', '/')">去发现音乐 <NcIcon name="arrowRight" :size="15" /></button>
        </div>
      </article>
    </div>

  </section>
</template>

<style scoped>
.focus-deck {
  position: absolute;
  z-index: 35;
  inset: 0;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr);
  overflow: clip;
  isolation: isolate;
  background: radial-gradient(ellipse at 25% 45%, var(--ncw-deck-glow), transparent 64%), var(--ncw-stage);
}

.focus-ambient {
  position: absolute;
  z-index: -2;
  inset: 1% 33% 0 -15%;
  aspect-ratio: auto;
  opacity: .15;
  filter: blur(95px) saturate(.55);
  mask-image: radial-gradient(ellipse, #000 20%, transparent 70%);
  pointer-events: none;
}

.focus-head, .focus-inner { width: min(100%, 1660px); margin-inline: auto; padding-inline: clamp(25px, 4.8vw, 82px); }
.focus-head { display: flex; min-height: clamp(58px, 10vh, 104px); justify-content: space-between; align-items: center; gap: 12px; }
.focus-return { display: flex; min-height: 32px; align-items: center; gap: 7px; color: var(--ncw-text-2); font-size: 13px; font-weight: 610; }
.focus-return:hover { color: var(--ncw-accent); }
.focus-wordmark { display: flex; align-items: center; gap: 10px; color: var(--ncw-text-3); font-size: 10px; letter-spacing: .15em; white-space: nowrap; }
.focus-wordmark svg { color: var(--ncw-accent); }
.focus-wordmark span { color: var(--ncw-text); font-size: 12px; font-weight: 700; }
.focus-return kbd { padding: 1px 4px; border: 1px solid var(--ncw-border-strong); color: var(--ncw-text-3); font-size: 10px; }

.focus-inner { display: grid; min-height: 0; grid-template-columns: minmax(0, 1.06fr) minmax(0, 1fr); gap: clamp(20px, 4.5vw, 72px); padding-bottom: clamp(20px, 4vh, 40px); }
.focus-record {
  --record-padding: 2px;
  position: relative;
  display: flex;
  min-height: 0;
  flex-direction: column;
  padding-top: clamp(14px, 3.5vh, 38px);
}

.record-head { padding: 14px var(--record-padding) 16px; border-top: 2px solid var(--ncw-border-strong); }
.record-head h1 { display: -webkit-box; margin: 0; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 2; font-size: clamp(23px, 2.35vw, 38px); line-height: 1.12; font-weight: 680; letter-spacing: -.034em; overflow-wrap: anywhere; }
.record-artist { margin: 6px 0 0; overflow: hidden; color: var(--ncw-text-2); font-size: clamp(12px, 1.25vw, 16px); text-overflow: ellipsis; white-space: nowrap; }
.record-radio-error { display: flex; flex-wrap: wrap; align-items: center; gap: 7px; margin-top: 8px; color: var(--ncw-accent); font-size: 12px; }

.record-tabs { display: flex; flex: none; gap: 24px; padding-inline: var(--record-padding); border-bottom: 1px solid var(--ncw-border-strong); }
.record-tabs button { display: flex; min-height: 34px; align-items: center; padding: 3px 1px; border-bottom: 2px solid transparent; color: var(--ncw-text-3); font-size: 12px; white-space: nowrap; }
.record-tabs button[aria-pressed='true'] { border-bottom-color: var(--ncw-accent); color: var(--ncw-text); }
.record-tabs button:hover { color: var(--ncw-text); }

.record-details { min-height: 0; flex: 1; padding: 12px var(--record-padding); }
.record-details dl { display: grid; grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr); margin: 0; }
.record-details dl div { padding: 10px 8px 10px 0; border-bottom: 1px solid var(--ncw-border); }
.record-details dt { color: var(--ncw-text-3); font-size: 10px; }
.record-details dd { margin: 4px 0 0; overflow-wrap: anywhere; font-size: 14px; }
.record-links { display: flex; flex-wrap: wrap; gap: 7px; margin-block: 14px; }
.record-empty { display: grid; flex: 1; place-content: center; justify-items: center; gap: 10px; padding: 16px; color: var(--ncw-text-2); text-align: center; font-size: 13px; }
.record-empty > svg { color: var(--ncw-accent); }
.record-empty p { margin: 0; }
@media (max-height: 555px) {
  .focus-head { min-height: 45px; }
  .focus-record { padding-top: 0; }
  .record-head h1 { -webkit-line-clamp: 1; }
  .record-head { padding-block: 8px; }
}
</style>
