<script setup lang="ts">
import { computed, onMounted, ref, watch } from 'vue'

import { useAsyncData } from '~/composables/useAsync'
import { currentTrack, playNextUp, playQueue, player, toggle } from '~/composables/usePlayer'
import { settings } from '~/composables/useSettings'
import CoverArt from '~/components/CoverArt.vue'
import NcIcon from '~/components/NcIcon.vue'
import { getPlaylistDetail } from '~/utils/api'
import type { Track } from '~/utils/api'
import { formatDate, formatDuration } from '~/utils/format'

const props = defineProps<{ id: number }>()
const detail = useAsyncData(() => getPlaylistDetail(props.id), null as Awaited<ReturnType<typeof getPlaylistDetail>> | null)
const query = ref('')
const order = ref<'original' | 'title' | 'duration'>('original')
const expanded = ref(false)
const visibleCount = ref(100)

const playlist = computed(() => detail.data.value?.playlist ?? null)
const tracks = computed(() => detail.data.value?.tracks ?? [])
const collator = new Intl.Collator('zh-CN', { numeric: true })
const catalog = computed(() => {
  const keyword = query.value.trim().toLocaleLowerCase()
  const filtered = keyword
    ? tracks.value.filter(track => [track.name, track.artists, track.album].some(field => field.toLocaleLowerCase().includes(keyword)))
    : tracks.value
  if (order.value === 'original')
    return filtered
  return [...filtered].sort(order.value === 'title'
    ? (first, second) => collator.compare(first.name, second.name)
    : (first, second) => first.duration - second.duration)
})

function playAll(shuffle = false): void {
  if (!tracks.value.length)
    return
  const start = shuffle ? Math.floor(Math.random() * tracks.value.length) : 0
  playQueue(tracks.value, start, shuffle ? 'shuffle' : undefined)
}

function play(track: Track, index: number): void {
  if (currentTrack.value?.id === track.id)
    void toggle()
  else
    playQueue(catalog.value, index)
}

function playRow(event: MouseEvent, track: Track, index: number): void {
  if (!(event.target instanceof Element) || !event.target.closest('a, button'))
    play(track, index)
}

function actionIcon(track: Track): string {
  return currentTrack.value?.id === track.id && player.wantsPlay ? 'pause' : 'play'
}

watch([query, order], () => { visibleCount.value = 100 })
onMounted(detail.run)
</script>

<template>
  <div class="ncw-wrap ncw-page playlist-page">
    <div v-if="detail.loading.value && !playlist" class="playlist-pending" role="status" aria-label="加载歌单">
      <div class="ncw-skeleton playlist-loading-art" />
      <div><div class="ncw-skeleton h-7 w-3/5 rounded" /><div class="ncw-skeleton mt-3 h-3 w-2/5 rounded" /></div>
    </div>

    <div v-else-if="detail.error.value || !playlist" class="playlist-empty" role="status">
      <NcIcon name="folder" :size="30" />
      <h1>无法打开歌单</h1>
      <p>歌单可能已删除、设为私密，或网易云暂时无法连接。</p>
      <button class="ncw-chrome-button" @click="detail.run">重新加载</button>
    </div>

    <div v-else class="album-folder">
      <header class="playlist-header" :class="{ 'with-ambience': settings.ambientBackground }">
        <div class="playlist-jacket"><CoverArt :src="playlist.cover" :size="480" class="playlist-sleeve" /></div>
        <div class="playlist-intro">
          <div class="playlist-kind">歌单 <span aria-hidden="true">/</span> 网易云音乐</div>
          <h1>{{ playlist.name }}</h1>
          <div class="playlist-byline"><strong>{{ playlist.creator }}</strong><span v-if="playlist.createTime">{{ formatDate(playlist.createTime) }}</span></div>
          <div class="playlist-actions">
            <button class="playlist-play" :disabled="!tracks.length" @click="playAll()"><NcIcon name="play" :size="17" /> 播放全部</button>
            <button class="ncw-chrome-button" :disabled="!tracks.length" @click="playAll(true)"><NcIcon name="shuffle" :size="16" /> 随机播放</button>
          </div>
          <div v-if="playlist.description" class="playlist-description">
            <p :class="{ clipped: !expanded }">{{ playlist.description }}</p>
            <button v-if="playlist.description.length > 34 || playlist.description.includes('\n')" :aria-expanded="expanded" @click="expanded = !expanded">{{ expanded ? '收起简介' : '展开简介' }} <NcIcon name="chevronDown" :size="13" /></button>
          </div>
        </div>
      </header>

      <section class="playlist-catalog" aria-labelledby="playlist-tracks-title">
        <header class="catalog-toolbar">
          <div><h2 id="playlist-tracks-title">曲目</h2><span>{{ query.trim() ? `${catalog.length} 首匹配` : `${tracks.length} 首` }}</span></div>
          <label class="catalog-search"><NcIcon name="search" :size="16" /><input v-model="query" type="search" placeholder="搜索歌单内曲目" aria-label="搜索歌单内曲目"></label>
          <label class="catalog-sort"><NcIcon name="sort" :size="14" /><select v-model="order" aria-label="歌单排序"><option value="original">歌单顺序</option><option value="title">按歌名</option><option value="duration">按时长</option></select><NcIcon name="chevronDown" :size="12" class="catalog-sort-arrow" /></label>
        </header>

        <table v-if="catalog.length" class="catalog-table" aria-labelledby="playlist-tracks-title">
          <colgroup><col class="catalog-number"><col><col class="catalog-album"><col class="catalog-duration"><col class="catalog-action"></colgroup>
          <thead><tr><th scope="col" class="center" aria-label="序号">#</th><th scope="col" :aria-sort="order === 'title' ? 'ascending' : undefined">歌曲</th><th scope="col" class="album-column">专辑</th><th scope="col" class="numeric" :aria-sort="order === 'duration' ? 'ascending' : undefined">时长</th><th scope="col" class="center">操作</th></tr></thead>
          <tbody>
            <tr v-for="(track, index) in catalog.slice(0, visibleCount)" :key="`${track.id}-${index}`" :data-current="currentTrack?.id === track.id" @dblclick="playRow($event, track, index)">
              <td class="center">
                <button class="catalog-play ncw-mono" :aria-label="`${actionIcon(track) === 'pause' ? '暂停' : '播放'} ${track.name}`" @click="play(track, index)">
                  <span v-if="currentTrack?.id === track.id && player.playing" class="ncw-bars"><span /><span /><span /></span>
                  <span v-else class="catalog-seq">{{ String(index + 1).padStart(2, '0') }}</span>
                  <NcIcon :name="actionIcon(track)" :size="15" class="catalog-play-icon" />
                </button>
              </td>
              <td>
                <div class="catalog-song">
                  <CoverArt :src="track.cover" :size="76" :lazy="index >= 16" />
                  <div>
                    <div class="catalog-title-line">
                      <a class="catalog-name" :href="`#/song?id=${track.id}`" :title="track.name">{{ track.name }}</a>
                      <span v-if="track.fee === 1 || track.fee === 4" class="catalog-badge" title="需要相应权限">VIP</span>
                    </div>
                    <a v-if="track.artistIds[0]" class="catalog-artist" :href="`#/artist?id=${track.artistIds[0]}`" :title="track.artists">{{ track.artists }}</a>
                    <span v-else class="catalog-artist">{{ track.artists }}</span>
                  </div>
                </div>
              </td>
              <td class="album-column">
                <a v-if="track.albumId" class="catalog-album-link" :href="`#/album?id=${track.albumId}`" :title="track.album">{{ track.album }}</a>
                <span v-else class="catalog-album-link">{{ track.album || '—' }}</span>
              </td>
              <td class="numeric ncw-mono">{{ formatDuration(track.duration) }}</td>
              <td class="center"><button class="catalog-queue" :aria-label="`下一首播放：${track.name}`" title="下一首播放" @click="playNextUp(track)"><NcIcon name="queueNext" :size="17" /></button></td>
            </tr>
          </tbody>
        </table>

        <p v-else class="catalog-empty">{{ query.trim() ? '没有找到符合条件的歌曲。' : '歌单还没有曲目。' }}</p>
        <footer v-if="visibleCount < catalog.length" class="catalog-more"><button class="ncw-chrome-button" @click="visibleCount += 100">显示更多 · 还有 {{ catalog.length - visibleCount }} 首</button></footer>
      </section>
    </div>
  </div>
</template>

<style scoped>
.playlist-page { padding-top: clamp(21px, 4.4vh, 52px); }
.album-folder { display: grid; grid-template-columns: minmax(173px, 23%) minmax(0, 1fr); align-items: start; gap: clamp(17px, 3vw, 50px); }
.playlist-header { min-width: 0; }
.playlist-jacket { position: relative; margin: 0 5px 17px 0; }
.playlist-jacket::before { position: absolute; inset: 6px -5px -5px 7px; border: 1px solid var(--ncw-border-strong); background: var(--ncw-panel); content: ''; }
.playlist-sleeve { width: 100%; border: 1px solid var(--ncw-border-strong); }
.playlist-header.with-ambience .playlist-jacket { box-shadow: 0 13px 26px var(--ncw-dock-shadow); }
.playlist-kind { display: flex; align-items: center; gap: 6px; color: var(--ncw-text-3); font-size: 11px; }
.playlist-kind span { color: var(--ncw-accent); }
.playlist-intro h1 { margin: 5px 0 10px; font-size: clamp(20px, 2.16vw, 31px); line-height: 1.22; font-weight: 680; letter-spacing: -.022em; overflow-wrap: anywhere; }
.playlist-byline { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 10px; color: var(--ncw-text-2); font-size: 12px; }
.playlist-byline strong { font-weight: 590; }
.playlist-byline span { color: var(--ncw-text-3); }
.playlist-actions { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 16px; }
.playlist-actions button { display: inline-flex; min-height: 35px; align-items: center; gap: 5px; padding-inline: 8px; border-radius: 0; font-size: 12px; }
.playlist-play { background: var(--ncw-text); color: var(--ncw-bg); font-weight: 640; }
.playlist-play:hover:not(:disabled) { background: var(--ncw-accent); color: var(--ncw-on-accent); }
.playlist-description { display: grid; justify-items: start; gap: 5px; margin-top: 17px; padding-top: 12px; border-top: 1px solid var(--ncw-border-strong); color: var(--ncw-text-2); font-size: 12px; }
.playlist-description p { margin: 0; white-space: pre-line; overflow-wrap: anywhere; }
.playlist-description p.clipped { display: -webkit-box; overflow: hidden; -webkit-box-orient: vertical; -webkit-line-clamp: 4; }
.playlist-description button { display: inline-flex; min-height: 30px; align-items: center; gap: 4px; color: var(--ncw-text-3); font-size: 11px; }
.playlist-description button:hover { color: var(--ncw-accent); }
.playlist-description button[aria-expanded='true'] svg { transform: rotate(180deg); }
.playlist-catalog { border-top: 2px solid var(--ncw-border-strong); }
.catalog-toolbar { display: flex; min-height: 61px; flex-wrap: wrap; align-items: center; gap: 9px; padding: 9px 0; }
.catalog-toolbar > div { display: flex; flex: 1; align-items: baseline; gap: 7px; white-space: nowrap; }
.catalog-toolbar h2 { margin: 0; font-size: 20px; font-weight: 650; }
.catalog-toolbar > div > span { color: var(--ncw-text-3); font-size: 11px; }
.catalog-search, .catalog-sort { display: flex; min-height: 34px; align-items: center; gap: 6px; padding-inline: 8px; border: 1px solid var(--ncw-border-strong); color: var(--ncw-text-2); font-size: 12px; }
.catalog-search:focus-within, .catalog-sort:focus-within { border-color: var(--ncw-accent); }
.catalog-search input { width: clamp(114px, 13vw, 172px); padding: 4px 0; }
.catalog-search input:focus-visible, .catalog-sort select:focus-visible { outline: none; }
.catalog-sort { position: relative; }
.catalog-sort select { appearance: none; padding: 6px 18px 6px 0; border: 0; background: var(--ncw-bg); color: var(--ncw-text); cursor: pointer; }
.catalog-sort-arrow { position: absolute; right: 7px; pointer-events: none; }
.catalog-table { width: 100%; border-spacing: 0; table-layout: fixed; }
.catalog-number { width: 44px; }
.catalog-album { width: 25%; }
.catalog-duration { width: 58px; }
.catalog-action { width: 56px; }
.catalog-table thead th { position: sticky; z-index: 2; top: 0; height: 35px; padding: 0 10px; border-block: 1px solid var(--ncw-border-strong); background: color-mix(in srgb, var(--ncw-panel) 84%, var(--ncw-bg)); color: var(--ncw-text-3); text-align: left; font-size: 12px; font-weight: 580; white-space: nowrap; }
.catalog-table thead th[aria-sort] { color: var(--ncw-accent); }
.catalog-table td { height: 49px; padding: 2px 10px; border-bottom: 1px solid var(--ncw-border); color: var(--ncw-text-3); font-size: 12px; }
.catalog-table .center { padding-inline: 4px; text-align: center; }
.catalog-table .numeric { text-align: right; }
.catalog-table tbody tr:hover td, .catalog-table tbody tr:focus-within td { background: var(--ncw-soft); }
.catalog-table tbody tr[data-current='true'] td { background: var(--ncw-accent-soft); }
.catalog-table tbody tr[data-current='true'] td:first-child { box-shadow: inset 2px 0 var(--ncw-accent); }
.catalog-play, .catalog-queue { display: inline-grid; width: 33px; height: 32px; place-items: center; color: var(--ncw-text-2); }
.catalog-play-icon { display: none; }
.catalog-table tbody tr:hover .catalog-play :is(.catalog-seq,.ncw-bars), .catalog-play:focus-visible :is(.catalog-seq,.ncw-bars) { display: none; }
.catalog-table tbody tr:hover .catalog-play-icon, .catalog-play:focus-visible .catalog-play-icon { display: block; }
.catalog-play:hover, .catalog-queue:hover { background: var(--ncw-soft-2); color: var(--ncw-accent); }
.catalog-song { display: flex; align-items: center; gap: 9px; }
.catalog-song .ncw-art { width: 32px; flex: none; border: 1px solid var(--ncw-border); }
.catalog-song > div { min-width: 0; }
.catalog-name, .catalog-artist, .catalog-album-link { display: block; width: fit-content; max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.catalog-title-line { display: flex; align-items: center; gap: 6px; }
.catalog-name { color: var(--ncw-text); font-size: 13px; font-weight: 600; }
.catalog-badge { flex: none; padding-inline: 3px; border: 1px solid var(--ncw-border-strong); color: var(--ncw-text-3); font-size: 9px; }
.catalog-artist { color: var(--ncw-text-3); font-size: 11px; }
.catalog-table a:hover { color: var(--ncw-accent); text-decoration: underline; }
.catalog-table tbody tr[data-current='true'] .catalog-name { color: var(--ncw-accent); }
.catalog-more, .catalog-empty { margin: 0; padding: 12px; color: var(--ncw-text-3); text-align: center; font-size: 12px; }
.playlist-pending { display: grid; grid-template-columns: minmax(76px, 20%) minmax(0, 1fr); align-items: center; gap: 15px; }
.playlist-loading-art { width: 100%; aspect-ratio: 1; border-radius: 6px; }
.playlist-empty { display: grid; min-height: 170px; place-content: center; justify-items: center; gap: 6px; padding: 14px; border: 1px solid var(--ncw-border-strong); border-radius: 6px; background: var(--ncw-panel); color: var(--ncw-text-2); text-align: center; }
.playlist-empty :is(p,h1) { margin: 0; }
.playlist-empty svg { color: var(--ncw-accent); }
.playlist-empty h1 { color: var(--ncw-text); font-size: 17px; }
@media (max-width: 1080px) { .catalog-album { width: 20%; } .catalog-number { width: 36px; } .catalog-action { width: 41px; } .catalog-table :is(th,td) { padding-inline: 5px; } }
</style>
