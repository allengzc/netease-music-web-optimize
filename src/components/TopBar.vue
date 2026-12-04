<script setup lang="ts">
import { nextTick, onBeforeUnmount, onMounted, ref, useId, watch } from 'vue'

import { playQueue } from '~/composables/usePlayer'
import { searchSongs } from '~/utils/api'
import type { AccountInfo, Track } from '~/utils/api'
import { navigate } from '~/utils/router'
import Avatar from './Avatar.vue'
import CoverArt from './CoverArt.vue'
import NcIcon from './NcIcon.vue'

const props = defineProps<{
  account: AccountInfo | null
  dark: boolean
}>()

const emit = defineEmits<{
  'toggle-theme': []
  'open-settings': []
  'refresh-account': []
  'login': []
}>()

const keyword = ref('')
const focused = ref(false)
const suggesting = ref(false)
const suggestions = ref<Track[]>([])
const selected = ref(-1)
const suggestionsId = useId()
const inputEl = ref<HTMLInputElement | null>(null)
const menuOpen = ref(false)

let timer: ReturnType<typeof setTimeout> | undefined
let token = 0

watch(keyword, (value) => {
  clearTimeout(timer)
  const mine = ++token
  const query = value.trim()
  suggestions.value = []
  selected.value = -1
  suggesting.value = Boolean(query)
  if (!query)
    return
  timer = setTimeout(async () => {
    try {
      const tracks = await searchSongs(query, 6)
      if (mine === token)
        suggestions.value = tracks
    }
    catch {}
    finally {
      if (mine === token)
        suggesting.value = false
    }
  }, 240)
})

function closeSuggestions(): void {
  selected.value = -1
  focused.value = false
}

function submit(): void {
  const q = keyword.value.trim()
  if (!q)
    return
  menuOpen.value = false
  closeSuggestions()
  navigate(`/search?keyword=${encodeURIComponent(q)}`)
}

function pick(index: number): void {
  if (!suggestions.value[index])
    return
  playQueue(suggestions.value, index)
  closeSuggestions()
  inputEl.value?.blur()
}

function onSearchKey(event: KeyboardEvent): void {
  if (event.isComposing)
    return
  if (event.key === 'Escape' && focused.value) {
    event.stopPropagation()
    closeSuggestions()
    return
  }
  if (['ArrowDown', 'ArrowUp'].includes(event.key) && suggestions.value.length) {
    event.preventDefault()
    focused.value = true
    const count = suggestions.value.length
    selected.value = event.key === 'ArrowDown'
      ? (selected.value + 1) % count
      : (selected.value <= 0 ? count - 1 : selected.value - 1)
  }
  if (event.key === 'Enter') {
    event.preventDefault()
    if (focused.value && selected.value >= 0)
      pick(selected.value)
    else
      submit()
  }
}

function goBack(): void {
  history.back()
}

function goForward(): void {
  history.forward()
}

async function onGlobalFocus(): Promise<void> {
  await nextTick()
  focused.value = true
  inputEl.value?.focus()
}

function onDocClick(e: MouseEvent): void {
  const path = e.composedPath()
  if (!path.some(el => el instanceof HTMLElement && el.dataset.ncwTopbar === '1')) {
    closeSuggestions()
    menuOpen.value = false
  }
}

function onSearchBlur(event: FocusEvent): void {
  const area = event.currentTarget as HTMLElement
  if (!(event.relatedTarget instanceof Node) || !area.contains(event.relatedTarget))
    closeSuggestions()
}

onMounted(() => {
  window.addEventListener('ncw:focus-search', onGlobalFocus)
  document.addEventListener('click', onDocClick)
})

onBeforeUnmount(() => {
  window.removeEventListener('ncw:focus-search', onGlobalFocus)
  document.removeEventListener('click', onDocClick)
  clearTimeout(timer)
  token++
})
</script>

<template>
  <header
    data-ncw-topbar="1"
    class="library-topbar relative z-30 flex h-67px shrink-0 items-center gap-3 border-b border-[var(--ncw-border)] bg-[var(--ncw-glass)] px-4 backdrop-blur-2xl"
  >
    <div class="library-history flex items-center gap-1">
      <button class="ncw-iconbtn h-8 w-8" aria-label="后退" @click="goBack()">
        <NcIcon name="arrowLeft" :size="17" />
      </button>
      <button class="ncw-iconbtn h-8 w-8" aria-label="前进" @click="goForward()">
        <NcIcon name="arrowRight" :size="17" />
      </button>
    </div>

    <!-- 搜索 -->
    <div class="library-search relative flex-1 max-w-420px" @focusout="onSearchBlur">
      <div
        class="flex h-9 items-center gap-2 rounded-full border px-3.5 transition-all duration-200"
        :class="focused
          ? 'border-transparent bg-[var(--ncw-soft-2)] ring-1 ring-[var(--ncw-accent)]'
          : 'border-transparent bg-[var(--ncw-soft)]'"
      >
        <NcIcon name="search" :size="15" class="text-[var(--ncw-text-3)]" />
        <input
          ref="inputEl"
          v-model="keyword"
          class="h-full w-full bg-transparent text-13px outline-none"
          placeholder="搜索歌曲、歌手、歌单"
          aria-label="搜索歌曲、歌手、歌单"
          role="combobox"
          aria-autocomplete="list"
          :aria-expanded="focused && Boolean(keyword.trim())"
          :aria-controls="focused && keyword.trim() ? suggestionsId : undefined"
          :aria-activedescendant="focused && selected >= 0 ? `${suggestionsId}-${selected}` : undefined"
          @focus="focused = true"
          @input="focused = true"
          @keydown="onSearchKey"
        >
        <kbd
          v-if="!keyword"
          class="shrink-0 rounded-4px border border-[var(--ncw-border-strong)] px-1.5 text-10px text-[var(--ncw-text-3)]"
        >/</kbd>
        <button
          v-else
          class="ncw-iconbtn h-5 w-5"
          aria-label="清空"
          @click="keyword = ''; onGlobalFocus()"
        >
          <NcIcon name="close" :size="12" />
        </button>
      </div>

      <!-- 即时建议 -->
      <div
        v-if="focused && keyword.trim()"
        class="absolute left-0 right-0 top-11 overflow-hidden rounded-14px border border-[var(--ncw-border)] bg-[var(--ncw-elevated)] p-1.5 shadow-[var(--ncw-shadow)]"
      >
        <div v-if="suggesting && !suggestions.length" class="space-y-1 p-2">
          <div v-for="i in 3" :key="i" class="ncw-skeleton h-9 rounded-lg" />
        </div>
        <div :id="suggestionsId" role="listbox" aria-label="可直接播放的歌曲">
          <button
            v-for="(track, index) in suggestions"
            :id="`${suggestionsId}-${index}`"
            :key="track.id"
            role="option"
            :aria-selected="selected === index"
            tabindex="-1"
            class="search-option flex w-full items-center gap-2.5 rounded-10px px-2 py-1.5 text-left hover:bg-[var(--ncw-soft)]"
            @click="pick(index)"
          >
            <CoverArt :src="track.cover" :size="64" class="w-8 shrink-0 rounded-6px" />
            <span class="min-w-0 flex-1">
              <span class="block truncate text-12px font-500">{{ track.name }}</span>
              <span class="block truncate text-10px text-[var(--ncw-text-3)]">{{ track.artists }}</span>
            </span>
            <NcIcon name="play" :size="14" class="text-[var(--ncw-accent)]" />
          </button>
        </div>
        <button
          v-if="!suggesting || suggestions.length"
          class="mt-1 flex w-full items-center justify-between gap-2 rounded-10px px-2 py-2 text-11px text-[var(--ncw-text-3)] hover:bg-[var(--ncw-soft)]"
          @click="submit"
        >
          <span class="truncate">查看「{{ keyword.trim() }}」的全部结果</span>
          <span>↵</span>
        </button>
      </div>
    </div>

    <div class="library-spacer flex-1" />

    <!-- 右侧 -->
    <button
      class="ncw-iconbtn h-9 w-9"
      :aria-label="dark ? '切换到浅色' : '切换到深色'"
      @click="emit('toggle-theme')"
    >
      <NcIcon :name="dark ? 'sun' : 'moon'" :size="17" />
    </button>

    <template v-if="props.account">
      <button
        class="library-account flex h-9 items-center gap-2 rounded-full py-0 pl-1 pr-2.5 transition-colors hover:bg-[var(--ncw-soft)]"
        aria-label="账号菜单"
        :aria-expanded="menuOpen"
        @click="menuOpen = !menuOpen"
      >
        <Avatar :src="account?.avatarUrl" :name="account?.nickname" :size="28" :vip="(account?.vipType ?? 0) > 0" />
        <span class="account-name max-w-96px truncate text-12px font-500">{{ account?.nickname }}</span>
        <NcIcon name="chevronDown" :size="12" class="text-[var(--ncw-text-3)]" />
      </button>

      <div
        v-if="menuOpen"
        class="absolute right-4 top-14 w-52 overflow-hidden rounded-12px border border-[var(--ncw-border)] bg-[var(--ncw-elevated)] p-1.5 shadow-[var(--ncw-shadow)]"
        @click="menuOpen = false"
      >
        <button
          class="flex w-full items-center gap-2.5 rounded-8px px-2.5 py-2 text-12px hover:bg-[var(--ncw-soft)]"
          @click="navigate('/my')"
        >
          <NcIcon name="user" :size="15" /> 我的音乐
        </button>
        <button
          class="flex w-full items-center gap-2.5 rounded-8px px-2.5 py-2 text-12px hover:bg-[var(--ncw-soft)]"
          @click="navigate('/my/recent')"
        >
          <NcIcon name="clock" :size="15" /> 最近播放
        </button>
        <button
          class="flex w-full items-center gap-2.5 rounded-8px px-2.5 py-2 text-12px hover:bg-[var(--ncw-soft)]"
          @click="emit('refresh-account')"
        >
          <NcIcon name="refresh" :size="15" /> 刷新登录态
        </button>
        <button
          class="flex w-full items-center gap-2.5 rounded-8px px-2.5 py-2 text-12px hover:bg-[var(--ncw-soft)]"
          @click="emit('open-settings')"
        >
          <NcIcon name="gear" :size="15" /> 设置
        </button>
        <div class="my-1 h-px bg-[var(--ncw-border)]" />
        <button
          class="flex w-full items-center gap-2.5 rounded-8px px-2.5 py-2 text-12px text-[var(--ncw-text-3)] hover:bg-[var(--ncw-soft)]"
          @click="navigate('/')"
        >
          <NcIcon name="external" :size="15" /> 回到发现
        </button>
      </div>
    </template>

    <button
      v-else
      class="ncw-pill-outline h-8"
      @click="emit('login')"
    >
      登录
    </button>
  </header>
</template>

<style scoped>
.search-option[aria-selected='true'] { background: var(--ncw-accent-soft); }
@media (max-width: 620px) {
  .library-topbar { height: 55px; gap: 6px; padding-inline: 10px; }
  .library-history, .library-spacer, .account-name { display: none; }
  .library-account { gap: 2px; padding: 0 2px; }
  .library-search { max-width: none; }
}
</style>
