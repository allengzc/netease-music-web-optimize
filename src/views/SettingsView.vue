<script setup lang="ts">
import { computed, ref } from 'vue'

import { settings } from '~/composables/useSettings'
import { LEVELS, LEVEL_MAP } from '~/utils/quality'
import { resolverHealth } from '~/utils/resolver'
import NcIcon from '~/components/NcIcon.vue'
import Switch from '~/components/Switch.vue'

defineOptions({ inheritAttrs: false })
const sections = [
  { id: 'appearance', label: '外观', icon: 'sun' },
  { id: 'audio', label: '播放与音质', icon: 'sliders' },
  { id: 'shortcuts', label: '快捷键', icon: 'list' },
] as const
const themes = [['auto', '跟随系统', 'disc'], ['light', '浅色', 'sun'], ['dark', '深色', 'moon']] as const
const accents = [
  ['#e9b768', '琥珀'], ['#ec4141', '云音乐红'], ['#ff7a45', '日落橙'], ['#f7c948', '明黄'],
  ['#52c41a', '叶绿'], ['#1677ff', '湖蓝'], ['#9254de', '鸢尾紫'], ['#13c2c2', '青瓷'],
] as const
const widths = [['紧凑', 1200], ['标准', 1440], ['宽屏', 1680], ['铺满', 0]] as const
const shortcuts = [
  ['播放或暂停', '空格'], ['快退或快进 5 秒', '← / →'], ['切换上一首或下一首', 'Shift + ← / →'],
  ['调节音量（普通页面）', '↑ / ↓'], ['同步歌词', 'L'], ['打开或返回播放队列', 'Q'],
  ['唱片架选曲或换列', '↑ / ↓ 或 ← / →'], ['队列中播放选中的曲目', 'Enter'], ['唱片架／列表（队列获得焦点时）', 'Tab'],
  ['聚焦搜索', '/'], ['关闭菜单或返回播放台的上一级', 'Esc'],
] as const

const selected = ref<typeof sections[number]['id']>('appearance')
const testing = ref(false)
const health = ref<{ ok: boolean, message: string, address: string } | null>(null)
const connection = computed(() => health.value?.address === settings.resolverUrl.trim() ? health.value : null)

async function testResolver(): Promise<void> {
  const address = settings.resolverUrl.trim()
  testing.value = true
  health.value = null
  try {
    health.value = { ...await resolverHealth(address), address }
  }
  finally {
    testing.value = false
  }
}
</script>

<template>
  <section class="ncw-wrap ncw-page preferences" aria-labelledby="settings-title">
    <header class="preferences-head">
      <h1 id="settings-title">设置</h1>
    </header>

    <div class="preferences-layout">
      <nav class="preferences-menu" aria-label="设置类别">
        <button v-for="section in sections" :key="section.id" :aria-pressed="selected === section.id" @click="selected = section.id">
          <NcIcon :name="section.icon" :size="17" /><strong>{{ section.label }}</strong><NcIcon name="chevronRight" :size="14" />
        </button>
      </nav>

      <section v-if="selected === 'appearance'" class="preference-panel" aria-labelledby="appearance-title">
        <header><h2 id="appearance-title">外观</h2></header>
        <div class="preference-row stacked">
          <div><h3>界面主题</h3><p>选择适合环境光线的配色。</p></div>
          <div class="theme-options" role="group" aria-label="界面主题">
            <button v-for="[value, label, icon] in themes" :key="value" :data-theme-option="value" :aria-pressed="settings.theme === value" @click="settings.theme = value">
              <span class="theme-sample" aria-hidden="true"><i /><b /><em /></span>
              <span><NcIcon :name="icon" :size="15" /> {{ label }} <NcIcon v-if="settings.theme === value" name="check" :size="15" /></span>
            </button>
          </div>
        </div>
        <div class="preference-row">
          <div><h3>强调色</h3><p>用于高亮当前曲目、按钮与进度。</p></div>
          <div class="accent-options" role="group" aria-label="强调色">
            <button v-for="[color, label] in accents" :key="color" :style="{ '--swatch': color }" :aria-label="label" :title="label" :aria-pressed="settings.accent === color" @click="settings.accent = color"><span /></button>
          </div>
        </div>
        <div class="preference-row">
          <div><h3>内容宽度</h3><p>只影响浏览内容，播放控制始终填满窗口。</p></div>
          <div class="preference-segment" role="group" aria-label="内容宽度">
            <button v-for="[label, width] in widths" :key="width" :aria-pressed="settings.contentWidth === width" @click="settings.contentWidth = width">{{ label }}</button>
          </div>
        </div>
        <div class="preference-row stacked switch-row">
          <Switch v-model="settings.ambientBackground" label="封面氛围背景" hint="在播放台和详情页使用封面做柔和背景" />
          <Switch v-model="settings.lyricTranslation" label="显示歌词翻译" hint="曲目有翻译时，显示在原文下方" />
        </div>
      </section>

      <section v-else-if="selected === 'audio'" class="preference-panel" aria-labelledby="audio-title">
        <header><h2 id="audio-title">播放与音质</h2></header>
        <div class="preference-row stacked">
          <div><h3>网易云音质偏好</h3><p>切歌时生效；实际音质取决于曲目和账号权限。</p></div>
          <div class="preference-levels" role="group" aria-label="网易云音质偏好">
            <button v-for="level in LEVELS" :key="level.key" :aria-pressed="settings.level === level.key" @click="settings.level = level.key"><span><strong>{{ level.label }}</strong><small>{{ level.desc }}</small></span><NcIcon v-if="settings.level === level.key" name="check" :size="16" /></button>
          </div>
        </div>
        <div class="preference-row stacked switch-row">
          <Switch v-model="settings.resolverEnabled" label="使用自定义高音质服务" hint="可选；只连接你信任、并使用有权访问账号的服务" />
          <label class="preference-field"><span>服务地址</span><input v-model="settings.resolverUrl" type="url" placeholder="http://127.0.0.1:5000" spellcheck="false" autocomplete="off"></label>
          <div class="connection-row"><button class="ncw-chrome-button" :disabled="testing || !settings.resolverUrl.trim()" @click="testResolver">{{ testing ? '测试中…' : '测试连接' }}</button><span v-if="connection" :data-ok="connection.ok" role="status">{{ connection.message }}</span></div>
          <label class="preference-field"><span>服务音质 · {{ LEVEL_MAP[settings.resolverLevel].desc }}</span><select v-model="settings.resolverLevel"><option v-for="level in LEVELS.slice(2)" :key="level.key" :value="level.key">{{ level.label }}</option></select></label>
        </div>
      </section>

      <section v-else class="preference-panel" aria-labelledby="shortcuts-title">
        <header><h2 id="shortcuts-title">快捷键</h2></header>
        <dl class="shortcut-sheet"><div v-for="[label, keys] in shortcuts" :key="label"><dt>{{ label }}</dt><dd><kbd>{{ keys }}</kbd></dd></div></dl>
      </section>
    </div>
  </section>
</template>

<style scoped>
.preferences { padding-top: clamp(20px, 3.6vw, 48px); }
.preferences-head { margin-bottom: 23px; }
.preferences-head h1 { margin: 4px 0; font-size: clamp(28px, 2.9vw, 42px); font-weight: 700; line-height: 1.1; letter-spacing: -.024em; }
.preferences-layout { display: grid; grid-template-columns: minmax(142px, 210px) minmax(0, 1fr); align-items: start; gap: clamp(10px, 2vw, 22px); }
.preferences-menu { display: grid; gap: 3px; border-top: 2px solid var(--ncw-border-strong); padding-top: 7px; }
.preferences-menu button { display: flex; min-height: 42px; align-items: center; gap: 7px; padding: 4px 7px; border: 1px solid transparent; border-left-width: 2px; color: var(--ncw-text-2); text-align: left; white-space: nowrap; }
.preferences-menu button strong { flex: 1; font-size: 12px; font-weight: 570; }
.preferences-menu button:hover { background: var(--ncw-soft); }
.preferences-menu button[aria-pressed='true'] { border-left-color: var(--ncw-accent); background: var(--ncw-accent-soft); color: var(--ncw-accent); }
.preference-panel { --panel-pad: clamp(10px, 2.2vw, 27px); min-width: 0; border-top: 2px solid var(--ncw-border-strong); background: var(--ncw-panel); }
.preference-panel > header { padding: 14px var(--panel-pad) 11px; border-bottom: 1px solid var(--ncw-border); }
.preference-panel h2 { margin: 1px 0 0; font-size: 22px; font-weight: 680; }
.preference-row { display: flex; min-height: 66px; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 8px 14px; padding: 13px var(--panel-pad); border-bottom: 1px solid var(--ncw-border); }
.preference-row:last-child { border-bottom: 0; }
.preference-row.stacked { display: grid; justify-content: stretch; gap: 9px; }
.preference-row h3 { margin: 0; font-size: 13px; font-weight: 620; }
.preference-row p { margin: 2px 0 0; color: var(--ncw-text-3); font-size: 11px; }
.theme-options, .preference-levels { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
.theme-options button, .preference-levels button { min-width: 0; padding: 6px; border: 1px solid var(--ncw-border-strong); text-align: left; }
.theme-options button > span:last-child { display: flex; flex-wrap: wrap; align-items: center; gap: 5px; padding-top: 4px; font-size: 11px; }
.theme-options button > span:last-child svg:last-child:not(:first-child) { margin-left: auto; color: var(--ncw-accent); }
.theme-options button[aria-pressed='true'], .preference-levels button[aria-pressed='true'], .preference-segment button[aria-pressed='true'] { border-color: var(--ncw-accent); background: var(--ncw-accent-soft); color: var(--ncw-text); }
.theme-sample { display: grid; height: 43px; grid-template: 1fr 1fr / 1fr 3fr; gap: 4px; padding: 5px; border: 1px solid var(--ncw-border); background: #122019; }
.theme-sample i { grid-row: 1 / 3; background: #324336; }
.theme-sample b { background: #e9b768; }
.theme-sample em { background: #506256; }
[data-theme-option='auto'] .theme-sample { background: linear-gradient(100deg, #122019 49%, #e6e7d8 51%); }
[data-theme-option='light'] .theme-sample { background: #e6e7d8; }
[data-theme-option='light'] .theme-sample i { background: #b8bdab; }
[data-theme-option='light'] .theme-sample b { background: #a57c40; }
[data-theme-option='light'] .theme-sample em { background: #c7cbbe; }
.accent-options, .preference-segment { display: flex; flex-wrap: wrap; gap: 4px; }
.accent-options button { display: grid; width: 27px; height: 27px; place-items: center; border: 1px solid transparent; border-radius: 5px; }
.accent-options button[aria-pressed='true'] { border-color: var(--ncw-text-2); }
.accent-options span { width: 17px; aspect-ratio: 1; border-radius: 3px; background: var(--swatch); }
.preference-segment button { padding: 4px 8px; border: 1px solid var(--ncw-border); border-radius: 4px; color: var(--ncw-text-2); font-size: 11px; }
.preference-levels button { display: flex; min-height: 47px; align-items: center; justify-content: space-between; gap: 5px; padding-inline: 9px; }
.preference-levels strong, .preference-levels small { display: block; }
.preference-levels strong { font-size: 12px; }
.preference-levels small { color: var(--ncw-text-3); font-size: 10px; }
.preference-levels svg { color: var(--ncw-accent); }
.switch-row { gap: 12px !important; }
.preference-field { display: grid; gap: 5px; color: var(--ncw-text-2); font-size: 11px; }
.preference-field :is(input,select) { min-height: 34px; padding: 5px 8px; border: 1px solid var(--ncw-border-strong); border-radius: 4px; background: var(--ncw-elevated); color: var(--ncw-text); font-size: 12px; }
.connection-row { display: flex; align-items: center; gap: 9px; color: var(--ncw-text-3); font-size: 11px; }
.connection-row [data-ok='false'] { color: var(--ncw-accent); }
.shortcut-sheet { margin: 0; padding: 0 var(--panel-pad); }
.shortcut-sheet div { display: flex; min-height: 42px; align-items: center; justify-content: space-between; gap: 9px; border-bottom: 1px solid var(--ncw-border); font-size: 12px; }
.shortcut-sheet div:last-child { border: 0; }
.shortcut-sheet dd { margin: 0; }
.shortcut-sheet kbd { padding: 3px 6px; border: 1px solid var(--ncw-border-strong); border-radius: 4px; color: var(--ncw-text-2); font-size: 11px; white-space: nowrap; }
@media (max-width: 660px) {
  .preferences-layout { grid-template-columns: minmax(0, 1fr); }
  .preferences-menu { grid-template-columns: repeat(3, minmax(0, 1fr)); }
  .preferences-menu button { min-height: 33px; gap: 4px; }
  .preferences-menu button > span, .preferences-menu button > svg:last-child { display: none; }
  .preference-levels { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
