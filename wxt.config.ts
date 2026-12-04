import UnoCSS from 'unocss/vite'
import { defineConfig } from 'wxt'

// 只做 Chrome / Edge：background 用 service worker，content script 走 MV3。
export default defineConfig({
  srcDir: 'src',
  modules: ['@wxt-dev/module-vue'],
  manifest: {
    name: '网易云音乐 Web 优化',
    description: '网易云音乐的声场档案：全页 3D 唱片架、同步歌词、可编辑队列与刷新续播。',
    permissions: ['storage'],
    host_permissions: [
      '*://music.163.com/*',
      '*://*.music.126.net/*',
    ],
    web_accessible_resources: [{ resources: ['rhine/archive-cassette.glb'], matches: ['*://music.163.com/*'] }],
    action: {
      default_title: '网易云音乐 Web 优化',
    },
  },
  vite: () => ({
    plugins: [UnoCSS()],
  }),
})
