<script setup lang="ts">
import { computed } from 'vue'

import type { AccountInfo, Playlist } from '~/utils/api'
import { currentRoute, navigate } from '~/utils/router'
import NcIcon from './NcIcon.vue'

const props = defineProps<{
  account: AccountInfo | null
  playlists: Playlist[]
  loadingPlaylists?: boolean
}>()

const emit = defineEmits<{ 'open-settings': [], 'open-radio': [] }>()

interface NavItem {
  key: string
  label: string
  icon: string
  path: string
}

const NAV: NavItem[] = [
  { key: 'home', label: '发现', icon: 'sparkles', path: '/' },
  { key: 'daily', label: '每日推荐', icon: 'calendar', path: '/daily' },
  { key: 'toplist', label: '排行榜', icon: 'chart', path: '/discover/toplist' },
  { key: 'radio', label: '私人漫游', icon: 'radio', path: '/radio' },
  { key: 'search', label: '搜索', icon: 'search', path: '/search' },
]

const activeName = computed(() => currentRoute.value.name)

const myPlaylists = computed(() => props.playlists.slice(0, 100))
</script>

<template>
  <aside class="library-sidebar">
    <!-- 品牌 -->
    <div class="library-brand">
      <div class="library-emblem">
        <NcIcon name="wave" :size="20" />
      </div>
      <div><strong>声场档案</strong><span class="ncw-mono">SIGNAL ARCHIVE</span></div>
    </div>

    <!-- 主导航 -->
    <div class="library-heading ncw-mono">01 / 浏览</div>
    <nav class="library-nav" aria-label="浏览音乐">
      <button
        v-for="item in NAV"
        :key="item.key"
        class="library-link"
        :aria-current="activeName === item.key ? 'page' : undefined"
        :aria-label="item.label"
        :title="item.label"
        @click="item.key === 'radio' ? emit('open-radio') : navigate(item.path)"
      >
        <NcIcon :name="item.icon" :size="17" />
        <span>{{ item.label }}</span>
      </button>
    </nav>

    <div class="library-heading ncw-mono">02 / 我的</div>

    <nav class="library-nav" aria-label="个人音乐库">
      <button
        class="library-link"
        :aria-current="activeName === 'mine' ? 'page' : undefined"
        aria-label="我的音乐"
        title="我的音乐"
        @click="navigate('/my')"
      >
        <NcIcon name="heart" :size="17" />
        <span class="flex-1 text-left">我的音乐</span>
        <span v-if="account" class="library-count ncw-mono">{{ playlists.length }}</span>
      </button>
    </nav>

    <!-- 歌单列表 -->
    <div class="library-heading library-playlists-head ncw-mono">
      <span>我的歌单</span>
      <button
        class="ncw-iconbtn h-6 w-6"
        aria-label="查看我的歌单"
        @click="navigate('/my')"
      >
        <NcIcon name="chevronRight" :size="13" />
      </button>
    </div>

    <div class="library-playlists ncw-scroll mt-1 min-h-0 flex-1 px-3 pb-3">
      <div v-if="!account" class="px-2 py-3 text-11px leading-relaxed text-[var(--ncw-text-3)]">
        登录后可同步你的歌单
      </div>
      <template v-else>
        <div v-if="loadingPlaylists" class="space-y-2 px-2 py-2">
          <div v-for="i in 5" :key="i" class="ncw-skeleton h-8 rounded-lg" />
        </div>
        <button
          v-for="item in myPlaylists"
          :key="item.id"
          class="group flex w-full items-center gap-2.5 rounded-8px px-2 py-1.5 text-left transition-colors hover:bg-[var(--ncw-soft)]"
          @click="navigate(`/playlist?id=${item.id}`)"
        >
          <img
            :src="`${item.cover}?param=64y64`"
            :alt="item.name"
            loading="lazy"
            class="h-8 w-8 shrink-0 rounded-6px object-cover"
          >
          <span class="truncate text-12px text-[var(--ncw-text-2)] group-hover:text-[var(--ncw-text)]">
            {{ item.name }}
          </span>
        </button>
      </template>
    </div>

    <!-- 底部 -->
    <div class="library-footer">
      <button
        class="library-link"
        aria-label="设置"
        title="设置"
        :aria-current="activeName === 'settings' ? 'page' : undefined"
        @click="emit('open-settings')"
      >
        <NcIcon name="gear" :size="17" />
        <span>设置</span>
      </button>
    </div>
  </aside>
</template>

<style scoped>
.library-sidebar { display: flex; width: 206px; min-height: 0; flex: none; flex-direction: column; border-right: 1px solid var(--ncw-border); background: var(--ncw-panel); }
.library-brand { display: flex; height: 67px; flex: none; align-items: center; gap: 10px; padding-inline: 15px; border-bottom: 1px solid var(--ncw-border); }
.library-emblem { display: grid; width: 34px; height: 34px; flex: none; place-items: center; border: 1px solid var(--ncw-accent); border-radius: 5px; background: var(--ncw-accent-soft); color: var(--ncw-accent); }
.library-brand strong, .library-brand span { display: block; white-space: nowrap; }
.library-brand strong { font-size: 15px; font-weight: 750; letter-spacing: .12em; }
.library-brand span { color: var(--ncw-text-3); font-size: 9px; letter-spacing: .1em; }
.library-heading { display: flex; align-items: center; justify-content: space-between; margin: 16px 15px 6px; color: var(--ncw-text-3); font-size: 10px; letter-spacing: .1em; }
.library-nav { display: grid; flex: none; gap: 3px; padding-inline: 9px; }
.library-link { display: flex; width: 100%; height: 38px; align-items: center; gap: 9px; padding-inline: 9px; border: 1px solid transparent; border-left-width: 2px; border-radius: 0 5px 5px 0; color: var(--ncw-text-2); text-align: left; font-size: 13px; white-space: nowrap; }
.library-link:hover { background: var(--ncw-soft); color: var(--ncw-text); }
.library-link[aria-current] { border-left-color: var(--ncw-accent); background: var(--ncw-accent-soft); color: var(--ncw-accent); font-weight: 600; }
.library-count { color: var(--ncw-text-3); font-size: 10px; }
.library-footer { flex: none; margin-top: auto; padding: 7px 9px; border-top: 1px solid var(--ncw-border); }

@media (max-width: 1000px) {
  .library-sidebar { width: 58px; }
  .library-brand { justify-content: center; padding-inline: 0; }
  .library-brand > div:not(.library-emblem), .library-heading, .library-playlists, .library-link span { display: none; }
  .library-nav { padding: 7px 6px 0; }
  .library-link { justify-content: center; padding: 0; }
  .library-footer { padding-inline: 6px; }
}

@media (max-width: 620px) {
  .library-sidebar { order: 1; width: 100%; height: 42px; flex-direction: row; align-items: center; justify-content: space-evenly; gap: 2px; padding-inline: 7px; border: 0; border-top: 1px solid var(--ncw-border); }
  .library-brand { display: none; }
  .library-nav { display: contents; }
  .library-footer { margin: 0; padding: 0; border: 0; }
  .library-link { width: 39px; height: 33px; border: 0; border-radius: 5px; }
}
</style>
