<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'

import { clearUpcoming, currentTrack, moveToNext, playbackOrder, player, playAt, PLAY_MODES, removeFromQueue, setMode, toggle, upNextIndex } from '~/composables/usePlayer'
import { settings } from '~/composables/useSettings'
import CoverArt from '~/components/CoverArt.vue'
import NcIcon from '~/components/NcIcon.vue'
import QueueRack from '~/components/QueueRack.vue'
import { formatDuration } from '~/utils/format'
import { TRACKS_PER_COLUMN } from '~/utils/queueScene'

defineProps<{ dark: boolean, returnToDeck: boolean }>()
const emit = defineEmits<{ back: [], browse: [path: string] }>()

const LIST_PAGE_SIZE = 80
const root = ref<HTMLElement | null>(null)
const list = ref<HTMLElement | null>(null)
const layoutButton = ref<HTMLButtonElement | null>(null)
const selection = ref(0)
const listPage = ref(0)
const rackOn = computed(() => settings.queueLayout !== 'list')
const tracks = computed(() => playbackOrder.value.map((index, position) => ({ index, position, ...player.queue[index] })))
const active = computed(() => tracks.value[selection.value])
const columnCount = computed(() => Math.ceil(tracks.value.length / TRACKS_PER_COLUMN))
const column = computed(() => Math.floor(selection.value / TRACKS_PER_COLUMN))
const strip = computed(() => tracks.value.slice(Math.max(0, selection.value - 4), selection.value + 5))
const pageCount = computed(() => Math.ceil(tracks.value.length / LIST_PAGE_SIZE))
const pageStart = computed(() => listPage.value * LIST_PAGE_SIZE)
const pageEnd = computed(() => Math.min(pageStart.value + LIST_PAGE_SIZE, tracks.value.length))
const rows = computed(() => tracks.value.slice(pageStart.value, pageEnd.value))
const noUpcoming = computed(() => player.queue.length <= (currentTrack.value ? 1 : 0))
let lastWheel = 0
let stripClick: { index: number, position: number, time: number, x: number, y: number } | undefined

function select(position: number): void {
  selection.value = Math.max(0, Math.min(tracks.value.length - 1, position))
}

function locate(index: number): void {
  const position = playbackOrder.value.indexOf(index)
  select(position)
}

function locateCurrent(): void {
  locate(player.index)
  if (!rackOn.value)
    revealRow(selection.value)
}

function revealRow(position: number): void {
  listPage.value = Math.floor(position / LIST_PAGE_SIZE)
  void nextTick(() => list.value?.querySelector(`[data-position="${position}"]`)?.scrollIntoView({ block: 'nearest' }))
}

function changePage(delta: number): void {
  listPage.value = Math.max(0, Math.min(pageCount.value - 1, listPage.value + delta))
  select(pageStart.value)
  list.value?.scrollTo({ top: 0 })
}

function play(position: number, toggleCurrent = false): void {
  const index = tracks.value[position]?.index
  if (index === undefined)
    return
  select(position)
  if (index === player.index) {
    if (!player.wantsPlay || toggleCurrent)
      void toggle()
  }
  else
    void playAt(index)
}

function toggleLayout(): void {
  stripClick = undefined
  settings.queueLayout = rackOn.value ? 'list' : 'rack'
  if (!rackOn.value)
    revealRow(selection.value)
}

function pickStrip(event: MouseEvent): void {
  if (event.detail && stripClick && tracks.value[stripClick.position]?.index === stripClick.index && event.timeStamp - stripClick.time < 400 && Math.hypot(event.clientX - stripClick.x, event.clientY - stripClick.y) < 7) {
    const { position } = stripClick
    stripClick = undefined
    play(position)
    return
  }
  const target = event.target instanceof Element ? event.target.closest<HTMLButtonElement>('button[data-position]') : null
  const position = Number(target?.dataset.position)
  const track = tracks.value[position]
  stripClick = track && event.detail ? { index: track.index, position, time: event.timeStamp, x: event.clientX, y: event.clientY } : undefined
  if (track) {
    select(position)
    root.value?.focus({ preventScroll: true })
  }
}

function changeMode(mode: typeof PLAY_MODES[number]['key']): void {
  const index = active.value?.index ?? player.index
  setMode(mode)
  locate(index)
  revealRow(selection.value)
}

function playNext(index: number): void {
  moveToNext(index)
  locate(upNextIndex.value)
  revealRow(selection.value)
}

function remove(index: number): void {
  const keep = active.value?.index
  removeFromQueue(index)
  if (keep === undefined || keep === index)
    select(selection.value)
  else
    locate(keep > index ? keep - 1 : keep)
}

function changeColumn(delta: number): void {
  const target = Math.max(0, Math.min(columnCount.value - 1, column.value + delta))
  if (target !== column.value)
    select(target * TRACKS_PER_COLUMN + selection.value % TRACKS_PER_COLUMN)
}

function wheel(event: WheelEvent): void {
  if (event.ctrlKey || event.metaKey || !tracks.value.length || Math.max(Math.abs(event.deltaX), Math.abs(event.deltaY)) < 6)
    return
  event.preventDefault()
  const now = performance.now()
  if (now - lastWheel < 90)
    return
  lastWheel = now
  if (Math.abs(event.deltaX) > Math.abs(event.deltaY) || event.shiftKey)
    changeColumn(Math.sign(event.deltaX || event.deltaY))
  else
    select(selection.value + Math.sign(event.deltaY))
}

function onKeys(event: KeyboardEvent): void {
  if (event.altKey || event.ctrlKey || event.metaKey || event.shiftKey)
    return
  if (event.key === 'Tab' && event.target === root.value && Boolean(tracks.value.length)) {
    event.preventDefault()
    toggleLayout()
    layoutButton.value?.focus({ preventScroll: true })
    return
  }
  if (!rackOn.value || !tracks.value.length || !(event.target instanceof Element))
    return
  if (event.target === root.value || event.target.closest('.queue-strip')) {
    switch (event.key) {
      case 'ArrowUp': select(selection.value - 1); break
      case 'ArrowDown': select(selection.value + 1); break
      case 'ArrowLeft': changeColumn(-1); break
      case 'ArrowRight': changeColumn(1); break
      case 'Home': select(0); break
      case 'End': select(tracks.value.length - 1); break
      case 'Enter': play(selection.value); break
      default: return
    }
    event.preventDefault()
    event.stopPropagation()
    root.value?.focus({ preventScroll: true })
  }
}

watch(currentTrack, locateCurrent)
watch(() => tracks.value.length, () => {
  select(selection.value)
  listPage.value = Math.max(0, Math.min(listPage.value, pageCount.value - 1))
})
onMounted(() => {
  locateCurrent()
  root.value?.focus({ preventScroll: true })
})
</script>

<template>
  <section ref="root" class="queue-deck" :class="{ 'queue-list-mode': !rackOn }" :data-light="!dark" aria-labelledby="queue-title" tabindex="-1" @keydown="onKeys">
    <div v-if="rackOn && tracks.length" class="stage-input" @wheel="wheel" @click.self="root?.focus()">
      <QueueRack :tracks="tracks" :selected="selection" :dark="dark" @select="select($event); root?.focus()" @play="play" />
    </div>

    <header class="queue-head">
      <div><h1 id="queue-title">播放队列</h1><p>SIGNAL ARCHIVE / NETEASE</p></div>
      <nav aria-label="队列导航">
        <button @click="emit('browse', '/')">发现音乐 <NcIcon name="arrowRight" :size="14" /></button>
        <button @click="emit('browse', '/search')">音乐搜索 <NcIcon name="search" :size="14" /></button>
        <button @click="emit('browse', '/my')">我的音乐 <NcIcon name="heart" :size="14" /></button>
        <button @click="emit('browse', '/settings')">设置 <NcIcon name="gear" :size="15" /></button>
      </nav>
    </header>

    <div class="queue-actions">
      <button class="back-link" aria-label="返回" @click="emit('back')"><NcIcon name="arrowLeft" :size="16" /> {{ returnToDeck ? '返回播放台' : '返回上一页' }} <kbd>Esc</kbd></button>
      <button v-if="rackOn && active" @click="emit('browse', `/song?id=${active.id}`)">曲目详情 <NcIcon name="external" :size="13" /></button>
      <button v-if="rackOn && active" @click="locateCurrent(); root?.focus({ preventScroll: true })">定位当前 <NcIcon name="disc" :size="14" /></button>
    </div>

    <template v-if="tracks.length">
      <div v-if="rackOn && active" class="queue-selector" @wheel="wheel">
        <ol class="queue-strip" aria-label="唱片架选曲" @click="pickStrip">
          <li v-for="track in strip" :key="track.index" :class="{ selected: track.position === selection }" :style="{ gridRow: track.position - selection + 5 }">
            <button :data-position="track.position" :aria-label="`选择 ${track.name}`" :aria-current="track.position === selection ? 'true' : undefined" :title="track.name">
              <span>{{ track.name }}</span><i v-if="track.index === player.index" aria-label="当前播放" /><NcIcon v-else-if="track.index === upNextIndex && player.mode !== 'repeatOne'" name="next" :size="13" />
            </button>
          </li>
        </ol>
        <div class="queue-ruler" aria-hidden="true"><span v-for="mark in 9" :key="mark" :class="{ selected: mark === 5 }"><i v-if="mark === 5" /></span></div>
      </div>

      <section v-else class="queue-sheet" aria-label="曲目清单">
        <header class="sheet-head"><h2>曲目清单 <small class="ncw-mono">{{ tracks.length }}</small></h2><button :disabled="noUpcoming" title="保留当前曲目" @click="clearUpcoming">清空待播</button></header>
        <nav class="queue-modes" aria-label="播放模式">
          <button v-for="mode in PLAY_MODES" :key="mode.key" :disabled="player.session === 'radio'" :aria-pressed="player.mode === mode.key" :title="player.session === 'radio' ? '漫游按推荐顺序播放' : mode.help" @click="changeMode(mode.key)"><NcIcon :name="mode.icon" :size="16" /> {{ mode.label }}</button>
        </nav>
        <div ref="list" class="queue-list-scroll ncw-scroll">
          <div class="sheet-row sheet-columns" aria-hidden="true"><span>#</span><span>曲目</span><span>时长</span><span>操作</span></div>
          <ol class="sheet-tracks">
            <li v-for="track in rows" :key="`${track.id}-${track.index}`" class="sheet-row sheet-track" :aria-current="track.index === player.index ? 'true' : undefined" :data-position="track.position">
              <span class="sheet-number ncw-mono"><span v-if="track.index === player.index && player.playing" class="ncw-bars"><span /><span /><span /></span><span v-else>{{ String(track.position + 1).padStart(2, '0') }}</span></span>
              <button class="sheet-title" :aria-label="`${track.index === player.index && player.wantsPlay ? '暂停' : '播放'} ${track.name}`" @focus="select(track.position)" @click="play(track.position, true)">
                <CoverArt :src="track.cover" :size="64" :lazy="track.position >= pageStart + 15" /><span><strong>{{ track.name }}</strong><small><em v-if="track.index === upNextIndex && player.mode !== 'repeatOne'">下一首 · </em>{{ track.artists }}</small></span><NcIcon :name="track.index === player.index && player.wantsPlay ? 'pause' : 'play'" :size="14" />
              </button>
              <span class="sheet-duration ncw-mono">{{ formatDuration(track.duration) }}</span>
              <span class="sheet-tools">
                <button v-if="track.index !== player.index" :aria-label="`将 ${track.name} 设为下一首`" title="设为下一首" :disabled="track.index === upNextIndex" @click="playNext(track.index)"><NcIcon name="queueNext" :size="16" /></button>
                <button v-if="track.index !== player.index" :aria-label="`移出 ${track.name}`" title="移出队列" @click="remove(track.index)"><NcIcon name="close" :size="15" /></button>
              </span>
            </li>
          </ol>
        </div>
      </section>

      <footer class="queue-foot" :class="{ 'rack-foot': rackOn }">
        <div v-if="rackOn" class="queue-index ncw-tabular"><span>TRACK / SELECT</span><div><strong>{{ String(selection + 1).padStart(2, '0') }}</strong><span>/</span><span>{{ tracks.length }}</span></div></div>
        <div v-else-if="pageCount > 1" class="sheet-pagination">
          <button aria-label="上一页曲目" :disabled="listPage === 0" @click="changePage(-1)"><NcIcon name="chevronLeft" :size="16" /></button>
          <span class="ncw-tabular">{{ pageStart + 1 }}–{{ pageEnd }} / {{ tracks.length }}</span>
          <button aria-label="下一页曲目" :disabled="listPage >= pageCount - 1" @click="changePage(1)"><NcIcon name="chevronRight" :size="16" /></button>
        </div>
        <div v-else-if="player.session === 'radio'" class="queue-hint">私人漫游 · 播完自动接上推荐</div>
        <div v-else />
        <div v-if="rackOn" class="rack-instructions">
          <span class="queue-hint"><kbd>↑ ↓</kbd> 选片 <kbd>← →</kbd> 换列 <kbd>Enter</kbd> 播放</span>
          <div class="queue-steppers">
            <button aria-label="上一首选片" :disabled="selection === 0" @click="select(selection - 1); root?.focus()"><NcIcon name="arrowUp" :size="17" /></button>
            <div class="queue-ticks" aria-hidden="true"><i v-for="tick in Math.min(TRACKS_PER_COLUMN, tracks.length - column * TRACKS_PER_COLUMN)" :key="tick" :class="{ now: tick - 1 === selection % TRACKS_PER_COLUMN }" /></div>
            <button aria-label="下一首选片" :disabled="selection >= tracks.length - 1" @click="select(selection + 1); root?.focus()"><NcIcon name="arrowDown" :size="17" /></button>
            <div v-if="columnCount > 1" class="column-controls">
              <button aria-label="上一列" :disabled="column === 0" @click="changeColumn(-1); root?.focus()"><NcIcon name="arrowLeft" :size="17" /></button>
              <span class="ncw-tabular">列 {{ String(column + 1).padStart(2, '0') }} / {{ String(columnCount).padStart(2, '0') }}</span>
              <button aria-label="下一列" :disabled="column >= columnCount - 1" @click="changeColumn(1); root?.focus()"><NcIcon name="arrowRight" :size="17" /></button>
            </div>
          </div>
        </div>
        <div v-else class="queue-hint"><button v-if="currentTrack" @click="locateCurrent">定位当前曲目</button></div>
        <div class="queue-footer-actions">
          <button v-if="rackOn && active && (active.index !== player.index || !player.wantsPlay)" class="queue-play" aria-label="播放选中曲目" @click="play(selection)"><NcIcon name="play" :size="15" /> 播放选中曲目</button>
          <button ref="layoutButton" class="queue-layout" :aria-label="rackOn ? '切换到列表' : '切换到唱片架'" @click="toggleLayout(); root?.focus()"><NcIcon :name="rackOn ? 'list' : 'stack'" :size="16" /> {{ rackOn ? '列表' : '唱片架' }} <kbd>Tab</kbd></button>
        </div>
      </footer>
    </template>

    <div v-else class="queue-empty"><NcIcon name="list" :size="35" :stroke="1.15" /><h2>队列还是空的</h2><button class="ncw-chrome-button" @click="emit('browse', '/')">去发现音乐 <NcIcon name="arrowRight" :size="15" /></button></div>
  </section>
</template>

<style scoped>
.queue-deck {
  --queue-atmosphere: var(--ncw-stage);
  --queue-mist: #121d2374;
  --queue-edge: #121c21f0;
  --queue-periphery: #111b209e;
  --queue-text: #edf0e8;
  --queue-muted: #b8bdb0;
  --queue-row-h: clamp(23px, min(4.58vh, 5.8cqh), 47px);
  --queue-active-h: clamp(35px, min(7.2vh, 9.5cqh), 74px);
  --queue-gutter: clamp(25px, 4.05vw, 80px);
  --queue-top: clamp(26px, 7.9vh, 110px);
  position: absolute;
  z-index: 35;
  inset: 0;
  display: grid;
  grid-template-rows: auto minmax(0, 1fr) auto;
  isolation: isolate;
  padding: var(--queue-top) var(--queue-gutter) 17px;
  overflow: clip;
  background: var(--queue-atmosphere);
  color: var(--queue-text);
}
.queue-deck[data-light='true'] { --queue-mist: #e8e3d987; --queue-edge: #e8e3d9f7; --queue-periphery: #e8e3d99a; --queue-text: #202a24; --queue-muted: #4a544a; }
.queue-deck:focus { outline: none; }
.stage-input { position: absolute; z-index: -1; inset: 0; }
.queue-head { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; pointer-events: none; }
.queue-head h1 { margin: 0; font-size: clamp(28px, 2.7vw, 47px); font-weight: 710; letter-spacing: -.025em; line-height: 1.07; }
.queue-head p { margin: 5px 0 0; color: var(--queue-muted); font-size: 11px; font-weight: 510; letter-spacing: .093em; }
.queue-head nav, .queue-actions { display: flex; pointer-events: auto; }
.queue-head nav { width: min(44%, 705px); justify-content: space-between; gap: 9px; padding-top: 4px; }
.queue-head button, .queue-actions button { display: inline-flex; min-height: 28px; align-items: center; gap: 6px; font-size: 13px; font-weight: 620; white-space: nowrap; }
.queue-head button:hover, .queue-actions button:hover, .queue-hint button:hover { color: var(--ncw-accent); }
.queue-actions { position: absolute; z-index: 1; top: calc(var(--queue-top) + clamp(64px, 5.2vw, 87px)); left: var(--queue-gutter); width: max-content; flex-direction: column; align-items: start; gap: 4px; }
.queue-actions button:not(:first-child) { color: var(--queue-muted); }
.queue-deck kbd { padding: 1px 4px; border: 1px solid color-mix(in srgb, var(--queue-muted) 39%, transparent); color: var(--queue-muted); font-size: 10px; font-weight: 500; }
.queue-selector { display: grid; width: min(44%, 705px); min-height: 0; justify-self: end; align-self: stretch; grid-template-columns: minmax(0, 1fr) 17px; align-content: center; container-type: size; transform: translateY(-8px); }
.queue-strip, .queue-ruler { display: grid; min-height: 0; grid-template-rows: repeat(4, var(--queue-row-h)) var(--queue-active-h) repeat(4, var(--queue-row-h)); }
.queue-strip { margin: 0; padding: 0; list-style: none; }
.queue-strip li { display: flex; min-width: 0; }
.queue-strip button { display: flex; width: 100%; min-height: 0; align-items: center; gap: 9px; padding-block: 3px; color: var(--queue-muted); text-align: left; font-size: clamp(14px, 1.5vw, 26px); font-weight: 590; line-height: 1.15; transition: color 140ms; }
.queue-strip button::after { min-width: 6px; flex: 1; border-top: 1px solid color-mix(in srgb, var(--queue-muted) 17%, transparent); content: ''; }
.queue-strip button span { max-width: calc(100% - 32px); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.queue-strip button :is(i,svg) { order: 1; margin-right: 8px; }
.queue-strip button i { width: 6px; height: 6px; flex: none; background: var(--ncw-accent); }
.queue-strip button:hover { color: var(--queue-text); }
.queue-strip .selected button::after { border-color: color-mix(in srgb, var(--ncw-accent) 60%, transparent); }
.queue-strip .selected button { color: var(--queue-text); font-size: clamp(17px, 1.8vw, 31px); font-weight: 710; }
.queue-ruler { width: 13px; border-right: 1px solid color-mix(in srgb, var(--queue-muted) 52%, transparent); }
.queue-ruler > span { position: relative; }
.queue-ruler > span::before { position: absolute; top: 50%; right: 0; width: 7px; border-top: 1px solid color-mix(in srgb, var(--queue-muted) 46%, transparent); content: ''; }
.queue-ruler .selected::before { width: 100%; border-color: var(--ncw-accent); }
.queue-ruler i { position: absolute; top: calc(50% - 5px); right: -4px; width: 8px; height: 10px; border: 1px solid var(--ncw-accent); border-top: 0; background: var(--queue-atmosphere); }
.queue-ruler i::after { position: absolute; top: 2px; left: 10px; border: 3px solid transparent; border-right: 5px solid var(--ncw-accent); content: ''; }
.queue-foot { display: grid; min-height: 56px; grid-template-columns: minmax(0, 1fr) auto minmax(0, 1fr); align-items: end; gap: 8px; pointer-events: none; }
.queue-foot button { pointer-events: auto; }
.queue-index { display: grid; align-content: center; line-height: 1.12; }
.queue-index > span { color: var(--queue-muted); font-size: 10px; letter-spacing: .11em; }
.queue-index > div { display: flex; align-items: baseline; gap: 8px; margin-top: 3px; }
.queue-index strong { font-size: clamp(24px, 3.4vw, 51px); font-weight: 500; }
.queue-index div span { color: var(--queue-muted); font-size: 13px; }
.rack-instructions { display: grid; gap: 5px; }
.rack-instructions > span { justify-self: center; white-space: nowrap; }
.queue-hint kbd { margin-left: 5px; padding-inline: 2px; border: 0; }
.queue-steppers, .column-controls { display: flex; align-items: center; gap: 6px; }
.queue-steppers button { display: grid; width: 33px; height: 34px; place-items: center; }
.queue-steppers button:hover:not(:disabled) { background: var(--ncw-soft); color: var(--ncw-accent); }
.queue-ticks { display: flex; min-width: 15px; height: 31px; align-items: center; gap: clamp(4px, .75vw, 14px); padding-inline: 2px; }
.queue-ticks i { width: 1px; height: 6px; background: var(--queue-muted); opacity: .56; }
.queue-ticks i.now { height: 14px; background: var(--ncw-accent); opacity: 1; }
.column-controls { margin-left: 14px; padding-left: 9px; border-left: 1px solid color-mix(in srgb, var(--queue-muted) 35%, transparent); }
.column-controls span { color: var(--queue-muted); font-size: 12px; white-space: nowrap; }
.queue-footer-actions { display: flex; justify-content: flex-end; gap: 6px; }
.queue-footer-actions button { display: flex; min-height: 34px; align-items: center; gap: 6px; padding: 4px 8px; border: 1px solid transparent; border-bottom-color: color-mix(in srgb, var(--queue-muted) 46%, transparent); font-size: 12px; font-weight: 620; white-space: nowrap; }
.queue-footer-actions button:hover { border-color: var(--ncw-border-strong); color: var(--ncw-accent); }
.queue-play svg { color: var(--ncw-accent); }
.queue-list-mode { --queue-atmosphere: var(--ncw-bg); grid-template-rows: auto auto minmax(0, 1fr) auto; }
.queue-list-mode .queue-actions { position: static; flex-direction: row; margin-top: 10px; }
.queue-list-mode .queue-head, .queue-list-mode .queue-actions, .queue-sheet, .queue-list-mode .queue-foot { width: min(100%, 1250px); margin-inline: auto; }
.queue-sheet { display: grid; min-height: 0; grid-template-rows: auto auto minmax(0, 1fr); margin-top: 11px; }
.sheet-head { display: flex; min-height: 44px; align-items: center; justify-content: space-between; gap: 10px; }
.sheet-head h2 { margin: 0; font-size: 15px; }
.sheet-head small { margin-left: 7px; color: var(--ncw-text-3); font-size: 12px; }
.sheet-head button, .queue-hint { color: var(--ncw-text-3); font-size: 12px; }
.sheet-head button:hover:not(:disabled) { color: var(--ncw-accent); }
.queue-modes { display: grid; grid-template-columns: repeat(4, 1fr); gap: 4px; margin-bottom: 7px; border-top: 2px solid var(--ncw-border-strong); padding-top: 9px; }
.queue-modes button { display: flex; min-height: 34px; align-items: center; gap: 7px; padding: 5px 9px; color: var(--ncw-text-2); font-size: 12px; }
.queue-modes button:hover:not(:disabled) { background: var(--ncw-soft-2); }
.queue-modes button[aria-pressed='true'] { background: var(--ncw-text); color: var(--ncw-bg); }
.queue-list-scroll { overflow-y: auto; scroll-padding-top: 32px; scrollbar-gutter: stable; }
.sheet-row { display: grid; grid-template-columns: 36px minmax(0, 1fr) 65px 86px; align-items: center; gap: 9px; padding-inline: 8px; }
.sheet-columns { position: sticky; z-index: 1; top: 0; min-height: 32px; border-block: 1px solid var(--ncw-border-strong); background: var(--ncw-bg); color: var(--ncw-text-3); font-size: 11px; }
.sheet-row > :first-child, .sheet-row > :last-child { text-align: center; }
.sheet-row > :nth-child(3) { text-align: right; }
.sheet-tracks { margin: 0; padding: 0; list-style: none; }
.sheet-track { min-height: 47px; border-bottom: 1px solid var(--ncw-border); }
.sheet-track:hover { background: var(--ncw-soft); }
.sheet-track[aria-current] { background: var(--ncw-accent-soft); box-shadow: inset 2px 0 var(--ncw-accent); }
.sheet-title { display: flex; min-height: 37px; align-items: center; gap: 8px; text-align: left; }
.sheet-title .ncw-art { width: 31px; flex: none; border: 1px solid var(--ncw-border); }
.sheet-title > span:not(.ncw-art) { display: grid; }
.sheet-title :is(strong,small) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.sheet-title strong { color: var(--ncw-text); font-size: 13px; }
.sheet-title small, .sheet-number, .sheet-duration { color: var(--ncw-text-3); font-size: 11px; }
.sheet-title em { color: var(--ncw-accent); font-style: normal; }
.sheet-title svg { visibility: hidden; color: var(--ncw-accent); }
.sheet-title:hover svg, .sheet-title:focus-visible svg, .sheet-track[aria-current] svg { visibility: visible; }
.sheet-tools { display: flex; justify-content: flex-end; gap: 2px; }
.sheet-tools button { display: grid; width: 33px; height: 31px; place-items: center; color: var(--ncw-text-2); }
.sheet-tools button:hover:not(:disabled) { background: var(--ncw-soft-2); color: var(--ncw-accent); }
.sheet-pagination { display: flex; align-items: center; gap: 5px; color: var(--ncw-text-3); font-size: 12px; }
.sheet-pagination button { display: grid; width: 32px; height: 32px; place-items: center; }
.sheet-pagination button:hover:not(:disabled) { background: var(--ncw-soft-2); color: var(--ncw-accent); }
.queue-empty { display: grid; align-self: center; justify-items: center; gap: 10px; color: var(--queue-muted); }
.queue-empty h2 { margin: 0; font-size: 16px; }
@media (max-height: 640px) { .queue-deck { --queue-top: 23px; } .queue-selector { transform: none; } .queue-foot { min-height: 39px; } .rack-instructions > span { display: none; } }
@media (max-width: 1060px) { .queue-head nav { width: auto; gap: 19px; } .queue-head nav svg { display: none; } .queue-play { font-size: 11px; } }
</style>
