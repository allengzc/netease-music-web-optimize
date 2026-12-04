<script setup lang="ts">
import { computed, onMounted } from 'vue'

import { useAsyncData } from '~/composables/useAsync'
import { currentTrack, playQueue, player } from '~/composables/usePlayer'
import { getNewSongs, getPersonalizedPlaylists, getToplists } from '~/utils/api'
import type { Playlist, Track } from '~/utils/api'
import { navigate } from '~/utils/router'
import CardRow from '~/components/CardRow.vue'
import MediaCard from '~/components/MediaCard.vue'
import NcIcon from '~/components/NcIcon.vue'
import SectionHeader from '~/components/SectionHeader.vue'
import TrackList from '~/components/TrackList.vue'

const emit = defineEmits<{ 'open-player': [] }>()
const playlists = useAsyncData<Playlist[]>(getPersonalizedPlaylists, [])
const newSongs = useAsyncData<Track[]>(async () => (await getNewSongs()).map(item => item.track), [])
const toplists = useAsyncData<Playlist[]>(getToplists, [])
const newest = computed(() => newSongs.data.value.slice(0, 12))

function playNewest(): void {
  playQueue(newest.value)
  emit('open-player')
}

onMounted(() => {
  void playlists.run()
  void newSongs.run()
  void toplists.run()
})
</script>

<template>
  <div class="ncw-wrap ncw-page discover-page">
    <h1>发现音乐</h1>

    <section class="discover-section">
      <SectionHeader title="推荐歌单" :action="playlists.error.value ? '重试' : ''" @more="playlists.run()" />
      <CardRow v-if="playlists.data.value.length">
        <div v-for="item in playlists.data.value" :key="item.id" class="discover-sleeve">
          <MediaCard :name="item.name" :cover="item.cover" :play-count="item.playCount" @play="navigate(`/playlist?id=${item.id}`)" />
        </div>
      </CardRow>
      <div v-else-if="playlists.loading.value" class="discover-placeholder" role="status" aria-label="加载推荐歌单">
        <div v-for="index in 7" :key="index" class="discover-sleeve"><div class="ncw-skeleton aspect-square rounded-lg" /></div>
      </div>
      <p v-else class="discover-empty">{{ playlists.error.value ? '推荐歌单暂时加载失败。' : '暂时没有推荐歌单。' }}</p>
    </section>

    <section class="discover-section">
      <div class="discover-song-head">
        <h2>最新音乐</h2>
        <button v-if="newest.length" class="ncw-chrome-button" @click="playNewest"><NcIcon name="play" :size="15" /> 播放最新音乐</button>
        <button v-else-if="newSongs.error.value" class="ncw-chrome-button" @click="newSongs.run()">重试</button>
      </div>
      <div v-if="newest.length" class="discover-songs">
        <TrackList :tracks="newest.slice(0, 6)" :current-id="currentTrack?.id" :playing="player.playing" :show-album="false" hide-header @play="index => playQueue(newest, index)" />
        <TrackList v-if="newest.length > 6" :tracks="newest.slice(6)" :current-id="currentTrack?.id" :playing="player.playing" :show-album="false" :offset="6" hide-header @play="index => playQueue(newest, index + 6)" />
      </div>
      <div v-else-if="newSongs.loading.value" class="discover-songs" role="status" aria-label="加载最新音乐">
        <div v-for="index in 6" :key="index" class="ncw-skeleton h-11 rounded-lg" />
      </div>
      <p v-else class="discover-empty">{{ newSongs.error.value ? '新歌暂时加载失败。' : '暂时没有新歌。' }}</p>
    </section>

    <section class="discover-section">
      <SectionHeader title="排行榜" :action="toplists.error.value ? '重试' : '查看全部'" @more="toplists.error.value ? toplists.run() : navigate('/discover/toplist')" />
      <CardRow v-if="toplists.data.value.length">
        <div v-for="item in toplists.data.value.slice(0, 8)" :key="item.id" class="discover-sleeve">
          <MediaCard :name="item.name" :cover="item.cover" :meta="item.updateFrequency" @play="navigate(`/playlist?id=${item.id}`)" />
        </div>
      </CardRow>
      <div v-else-if="toplists.loading.value" class="discover-placeholder" role="status" aria-label="加载排行榜">
        <div v-for="index in 6" :key="index" class="discover-sleeve"><div class="ncw-skeleton aspect-square rounded-lg" /></div>
      </div>
      <p v-else class="discover-empty">{{ toplists.error.value ? '排行榜暂时加载失败。' : '暂时没有排行榜。' }}</p>
    </section>
  </div>
</template>

<style scoped>
.discover-page { padding-top: clamp(18px, 4vh, 40px); }
.discover-page > h1 { margin: 0 0 17px; font-size: clamp(29px, 3.3vw, 43px); font-weight: 740; letter-spacing: -.045em; line-height: 1.16; }
.discover-section + .discover-section { margin-top: clamp(25px, 4vh, 46px); }
.discover-sleeve { width: clamp(118px, 12vw, 177px); flex: none; }
.discover-placeholder { display: flex; gap: 16px; overflow: hidden; }
.discover-songs { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); column-gap: 21px; }
.discover-song-head { display: flex; align-items: center; justify-content: space-between; gap: 9px; margin-bottom: 6px; }
.discover-song-head h2 { margin: 0; font-size: 20px; font-weight: 670; }
.discover-empty { margin: 0; padding-block: 12px; color: var(--ncw-text-3); font-size: 12px; }
</style>
