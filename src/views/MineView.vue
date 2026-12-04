<script setup lang="ts">
import { computed, onBeforeUnmount, ref, watch } from 'vue'

import { currentTrack, playNextUp, playQueue, player, toggle } from '~/composables/usePlayer'
import { getRecentSongs } from '~/utils/api'
import type { AccountInfo, Playlist, RecentPlay } from '~/utils/api'
import { formatDuration } from '~/utils/format'
import { navigate } from '~/utils/router'
import CoverArt from '~/components/CoverArt.vue'
import MediaCard from '~/components/MediaCard.vue'
import NcIcon from '~/components/NcIcon.vue'

defineOptions({ inheritAttrs: false })
const props = defineProps<{ tab: 'collections' | 'recent', account: AccountInfo | null, playlists: Playlist[], loadingPlaylists: boolean, playlistError: boolean }>()
const emit = defineEmits<{ login: [], 'reload-library': [] }>()

const recent = ref<RecentPlay[]>([])
const recentLoading = ref(false)
const recentError = ref('')
let recentRequest: AbortController | null = null

const created = computed(() => props.playlists.filter(item => item.creatorId === props.account?.userId))
const collected = computed(() => props.playlists.filter(item => item.creatorId !== props.account?.userId))
const groups = computed(() => [
  { title: '创建的歌单', items: created.value }, { title: '收藏的歌单', items: collected.value },
].filter(group => group.items.length))
const clock = new Intl.DateTimeFormat('zh-CN', { hour: '2-digit', minute: '2-digit', hour12: false })
const date = new Intl.DateTimeFormat('zh-CN', { month: 'short', day: 'numeric', year: 'numeric' })

const recentGroups = computed(() => {
  const grouped: { date: string, items: { entry: RecentPlay, index: number }[] }[] = []
  recent.value.forEach((entry, index) => {
    const day = entry.playedAt ? date.format(entry.playedAt) : '日期未知'
    if (grouped.at(-1)?.date !== day)
      grouped.push({ date: day, items: [] })
    grouped.at(-1)?.items.push({ entry, index })
  })
  return grouped
})

async function loadRecent(): Promise<void> {
  if (!props.account)
    return
  recentRequest?.abort()
  const request = new AbortController()
  recentRequest = request
  recentLoading.value = true
  recentError.value = ''
  try {
    const entries = await getRecentSongs(request.signal)
    if (request === recentRequest)
      recent.value = entries
  }
  catch (error) {
    if (request === recentRequest)
      recentError.value = error instanceof Error && error.message.startsWith('登录已失效') ? error.message : '无法读取网易云最近播放，请重试。'
  }
  finally {
    if (request === recentRequest) {
      recentRequest = null
      recentLoading.value = false
    }
  }
}

watch(() => [props.account?.userId, props.tab], () => {
  recentRequest?.abort()
  recentRequest = null
  recent.value = []
  recentLoading.value = false
  recentError.value = ''
  if (props.tab === 'recent' && props.account)
    void loadRecent()
}, { immediate: true })
onBeforeUnmount(() => {
  recentRequest?.abort()
  recentRequest = null
})

function playRecent(index: number): void {
  if (recent.value[index]?.track.id === currentTrack.value?.id)
    void toggle()
  else
    playQueue(recent.value.map(entry => entry.track), index)
}
</script>

<template>
  <section class="ncw-wrap ncw-page collection" aria-labelledby="collection-title">
    <header class="collection-head">
      <h1 id="collection-title">我的音乐</h1>
    </header>

    <div v-if="!account" class="collection-empty"><NcIcon name="user" :size="30" /><h2>登录后同步你的音乐库</h2><p>使用网易云官方登录，回来即可查看歌单与最近播放。</p><button class="ncw-chrome-button" @click="emit('login')">登录网易云音乐 <NcIcon name="arrowRight" :size="14" /></button></div>

    <template v-else>
      <nav class="collection-tabs" aria-label="我的音乐分类">
        <a href="#/my" :aria-current="tab === 'collections' ? 'page' : undefined"><NcIcon name="folder" :size="16" /> 我的歌单</a>
        <a href="#/my/recent" :aria-current="tab === 'recent' ? 'page' : undefined"><NcIcon name="clock" :size="16" /> 最近播放</a>
      </nav>

      <div v-if="tab === 'collections'" class="collection-body">
        <div v-if="loadingPlaylists" class="collection-empty" role="status">正在同步歌单…</div>
        <div v-else-if="playlistError" class="collection-empty" role="status"><p>网易云歌单暂时无法读取。</p><button class="ncw-chrome-button" @click="emit('reload-library')">重新加载</button></div>
        <div v-else-if="!groups.length" class="collection-empty"><NcIcon name="folder" :size="26" /><p>网易云暂时没有返回歌单。</p></div>
        <section v-for="group in groups" v-else :key="group.title" class="collection-group"><h2>{{ group.title }} <small>{{ group.items.length }}</small></h2><div class="collection-cards"><MediaCard v-for="playlist in group.items" :key="playlist.id" :name="playlist.name" :cover="playlist.cover" :meta="`${playlist.trackCount} 首`" @play="navigate(`/playlist?id=${playlist.id}`)" /></div></section>
      </div>

      <section v-else class="history-sheet" aria-label="网易云播放记录">
        <header><h2>播放记录</h2><button class="ncw-chrome-button" :disabled="recentLoading" @click="loadRecent"><NcIcon name="refresh" :size="14" /> 刷新记录</button></header>
        <div v-if="recentError" class="collection-empty" role="status"><p>{{ recentError }}</p><div class="history-retry"><button class="ncw-chrome-button" @click="loadRecent">重试</button><button v-if="recentError.startsWith('登录已失效')" class="ncw-chrome-button" @click="emit('login')">重新登录</button></div></div>
        <div v-else-if="recentLoading && !recent.length" class="collection-empty" role="status">正在读取网易云播放记录…</div>
        <div v-else-if="!recent.length" class="collection-empty"><NcIcon name="clock" :size="26" /><p>网易云还没有返回最近的歌曲记录。</p></div>
        <section v-for="group in recentGroups" v-else :key="group.date" class="history-group">
          <h3>{{ group.date }}</h3>
          <ol>
            <li v-for="{ entry, index } in group.items" :key="`${entry.track.id}-${index}`" :data-current="entry.track.id === currentTrack?.id">
              <span class="history-time ncw-mono">{{ entry.playedAt ? clock.format(entry.playedAt) : '—' }}</span>
              <button class="history-song" :aria-label="`${entry.track.id === currentTrack?.id && player.wantsPlay ? '暂停' : '播放'} ${entry.track.name}`" @click="playRecent(index)"><CoverArt :src="entry.track.cover" :size="72" lazy /><span><strong>{{ entry.track.name }}</strong><small>{{ entry.track.artists }}</small></span><NcIcon :name="entry.track.id === currentTrack?.id && player.wantsPlay ? 'pause' : 'play'" :size="15" /></button>
              <span class="history-length ncw-mono">{{ formatDuration(entry.track.duration) }}</span>
              <button class="ncw-iconbtn history-add" :aria-label="`下一首播放：${entry.track.name}`" title="下一首播放" @click="playNextUp(entry.track)"><NcIcon name="queueNext" :size="17" /></button>
            </li>
          </ol>
        </section>
      </section>
    </template>
  </section>
</template>

<style scoped>
.collection { padding-top: clamp(20px, 4vw, 45px); }
.collection-head { margin-bottom: 17px; }
.collection-head h1 { margin: 4px 0; font-size: clamp(28px, 2.9vw, 42px); font-weight: 700; line-height: 1.12; letter-spacing: -.024em; }
.collection-tabs { display: flex; gap: 10px; margin-bottom: 13px; border-bottom: 1px solid var(--ncw-border-strong); }
.collection-tabs a { display: flex; align-items: center; gap: 6px; padding: 6px 7px; border-bottom: 2px solid transparent; color: var(--ncw-text-2); font-size: 13px; }
.collection-tabs a[aria-current='page'] { border-color: var(--ncw-accent); color: var(--ncw-accent); }
.collection-empty { display: grid; min-height: 130px; place-content: center; justify-items: center; gap: 7px; padding: 15px; color: var(--ncw-text-3); text-align: center; font-size: 12px; }
.collection > .collection-empty { border: 1px solid var(--ncw-border); border-radius: 7px; background: var(--ncw-panel); }
.collection-empty svg { color: var(--ncw-accent); }
.collection-empty :is(h2,p) { margin: 0; }
.collection-empty h2 { color: var(--ncw-text); font-size: 16px; }
.collection-group h2 { margin: 12px 0 8px; font-size: 15px; }
.collection-group h2 small { color: var(--ncw-text-3); }
.collection-cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(130px, 45%), 1fr)); gap: 15px; }
.history-sheet { border-top: 2px solid var(--ncw-border-strong); }
.history-sheet > header { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 11px 13px; border-bottom: 1px solid var(--ncw-border); }
.history-sheet h2 { margin: 1px 0 0; font-size: 16px; }
.history-retry { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
.history-group h3 { margin: 0; padding: 6px 12px; border-bottom: 1px solid var(--ncw-border); background: var(--ncw-card); color: var(--ncw-text-2); font-size: 11px; }
.history-group ol { margin: 0; padding: 0; list-style: none; }
.history-group li { display: grid; min-height: 46px; grid-template-columns: 37px minmax(0, 1fr) 35px 30px; align-items: center; gap: 8px; padding-inline: 10px; border-bottom: 1px solid var(--ncw-border); }
.history-group li[data-current='true'] { background: var(--ncw-accent-soft); }
.history-song { display: flex; align-items: center; gap: 7px; padding-block: 4px; text-align: left; }
.history-song .ncw-art { width: 31px; flex: none; border-radius: 4px; }
.history-song > span:not(.ncw-art) { display: grid; flex: 1; }
.history-song :is(strong,small) { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.history-song strong { font-size: 12px; }
.history-song small, .history-time, .history-length { color: var(--ncw-text-3); font-size: 10px; }
.history-song svg { color: var(--ncw-accent); }
.history-length { text-align: right; }
.history-add { width: 30px; height: 32px; }
</style>
