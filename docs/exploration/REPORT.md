# 网易云音乐 Web 优化插件 — 前期探索报告

> 目标：做一个类似 [BewlyCat](https://github.com/keleus/BewlyCat)（BewlyBewly 的 B 站美化扩展）的网易云音乐网页版插件。
> 本报告全部结论来自实测（真实 Chromium 渲染 + 真实接口请求），不是文档推测。
> 探测脚本与截图见 `docs/exploration/`。

---

## 0. 一句话结论

**可行，而且比 B 站那套好下手**：网易云网页版没有前端框架、没有深色模式、布局固定 980px、字号 12px，**留白巨大**；
同时它的大多数 JSON 接口可以「同源直接 GET」拿到数据，`weapi` 加密函数还挂在 `window.asrsea` 上可以直接复用。

但它的骨架和 B 站完全不同：**顶层 frame（顶栏 + 播放条）+ iframe（所有内容页）+ 服务端渲染的 jQuery 页面**。
所以「BewlyBewly 那种把主页整个换成自己的 SPA」在这里要么做得很重（全站重写），要么拆成**增强层 → 外壳替换**两步走。

---

## 1. 参考项目 BewlyCat 拆解（可复用的部分）

| 维度 | BewlyCat 的做法 | 对网易云是否适用 |
| --- | --- | --- |
| 构建 | 不用 WXT 插件体系，自己写 `vite.config.ui.ts`（UI 应用）+ `vite.config.inject.ts`（MAIN world 注入）+ `tsdown`（background），`scripts/prepare.ts` 生成 manifest | ✅ 直接照抄，Vite 8 + Vue 3 + UnoCSS |
| 技术栈 | Vue 3 + Pinia + UnoCSS + vue-i18n + webextension-polyfill，`package.json` 里 `manifest_version: 3` | ✅ 同栈 |
| 注入方式 | `contentScripts/index.ts`（2215 行）用 `attachShadow({mode:'open'})` 建宿主，`createApp(App).mount(root)` 挂自己的应用 | ✅ 网易云更需要（原生样式污染极重） |
| 双 world | manifest 里两条 content_script：`index.global.js`（isolated）+ `inject.global.js`（`world: 'MAIN'`） | ✅ **关键**：MAIN world 才能摸到 `window.asrsea`、`window.player` |
| 跨 frame | `all_frames: true` + `constants/globalEvents.ts` 的事件名 + postMessage 协议 | ✅ 网易云是 frame + iframe，必须这么做 |
| 路由 | 自己监听 `popstate`/`hashchange`（`scheduleUrlChangeCheck`），不引 vue-router，按 URL 切 View | ✅ 网易云同时有 `#/xxx` 和 `/xxx` 两套 URL |
| 数据 | 全部走 background 消息 → 后台 `fetch`（`utils/api.ts` → `background/messageListeners/api/*`），带缓存（`apiResponseCache.ts`）、超时（`requestTimeout.ts`）、失败诊断 | ⚠️ 网易云**不需要**绕 CORS：同源 fetch 即可，能少一层 |
| 权限 | `storage/scripting/cookies/declarativeNetRequest` + `host_permissions` | ✅ 基本一致 |
| 产物 | `extension/`（Chrome/Edge）、`extension-firefox/`、Safari 转换脚本、CI 自动构建 | ✅ 可照搬 |

**代码规模参考**：564 个文件、`contentScripts/index.ts` 2200+ 行、`TopBar.vue` 875 行 —— 这个量级说明「Bewly 式全站替换」是个多月工程，不是一两天的活。

---

## 2. 网易云网页版现状（实测）

### 2.1 双 frame 结构（最关键的约束）

```
https://music.163.com/            ← 顶层 frame
├─ #g-topbar        黑色顶栏：发现音乐 / 我的音乐 / 关注 / 商城 / 音乐人 / 云推歌 / 下载客户端 / 搜索框 / 登录
├─ #g_nav2          导航
├─ #g_iframe        内容区 iframe（几乎全屏）
│   └─ https://music.163.com/discover | /playlist?id= | /song?id= | /search?keyword= | /artist?id= | ...
│        └─ 里面还有一层红条导航：#g_nav（推荐/排行榜/歌单/播客/歌手/新碟上架）
└─ #g_player        底部播放条：prev / play / next / 收藏 / 分享 / 音量 / 播放模式 / 音质 / 播放列表面板
```

- `document.domain = "music.163.com"`（站点自己在 head 里设置），frame 与 iframe **同源**，但 content script 仍建议各自注入 + postMessage 总线。
- URL 有两套等价形式：`/#/playlist?id=3778678`（顶层 hash）和 `/playlist?id=3778678`（iframe 真实路径）。
  站点用 `GUtil.getPathAndHash()` 把 `#/` 换成 `/m/` 处理，扩展要两种都认。
- **双层导航**（黑顶栏 + iframe 内红导航）是视觉上最难看的地方，也是重构收益最大的地方。

### 2.2 页面技术栈：2013 年的 jQuery + 服务端渲染

| 指标 | 实测值 |
| --- | --- |
| 首页 HTML | 151 KB（服务端直出，SSG） |
| 歌单页 HTML | 512 KB（**内含隐藏的完整歌曲列表** `#song-list-pre-cache > ul.f-hide`，JS 再拉详情渲染表格） |
| 主 bundle | `core.js` 696 KB + `frame.js` 209 KB（jQuery + NEJ 模块系统，变量名全部混淆） |
| CSS | 173 KB，`@media` 只有 `-webkit-min-device-pixel-ratio`，**零响应式断点** |
| 布局 | `.g-wrap` 固定 **980px** 居中，`body` 字体 **12px**，背景 `#f5f5f5`，主色 `#C20C0C` 写死 |
| 深色模式 | **不存在**（`prefers-color-scheme` 出现 0 次） |
| 评论/歌单表格 | 原生 `<table class="m-table">`，100 行/页，无虚拟滚动 |
| 播放器 | 顶层 frame 的 `#g_player`，`data-action` 驱动（prev/play/next/mode/volume/like/share/panel/audioQuality） |

截图（1440×900 真实渲染）：
- `legacy-home.png` 首页：右侧「下载客户端 / 黑胶VIP / 入驻歌手」占掉 1/4 屏宽
- `playlist.png` 歌单页：左侧「喜欢这个歌单的人」头像墙 + 右侧「相关推荐 / 多端下载」两栏全是噪音
- `song.png` 歌曲页：**歌词要手动点开**，无 MV 嵌入，评论区在页面最底部
- `toplist.png`、`search.png` 榜单页 / 搜索结果页

### 2.3 新版 Web 播放器（`/st/webplayer`）—— 有，但需要登录

- `https://music.163.com/st/webplayer` 是一个 **React SPA**（`<div id="root">` + `hybrid/app.js` + `@cloudmusic-desktop/vendors-rudio`），从桌面端代码库搬过来的。
- **未登录会 302 到 `/#/login?targetUrl=.../st/webplayer`**，匿名完全进不去；`/`、`/discover`、`/playlist` 等路径仍然是老版页面。
- `/webplayer`、`/st/discover` 都是 302 / 404，说明新版只暴露了这一个入口。
- 影响：**插件的主战场仍然是老版站点**；新版可以作为「登录用户可选目标」后续跟进，但匿名态下无法验证。

### 2.4 数据层：比自己实现一套便宜得多（实测）

同源 `fetch` + 站点 cookie（`MUSIC_U`）即可，**不需要绕 CORS、不需要另建后台代理**。

匿名可直接用（实测 200 + 有数据）：

| 接口 | 用途 |
| --- | --- |
| `GET /api/personalized/playlist?limit=N` | 推荐歌单 |
| `GET /api/personalized/newsong?limit=N` | 推荐新歌 |
| `GET /api/toplist/detail` | 全部榜单 |
| `GET /api/v6/playlist/detail?id=` / `/api/playlist/detail?id=` | 歌单详情（含 tracks 前若干首） |
| `GET /api/v3/song/detail?c=[{"id":...}]` | 歌曲详情（批量） |
| `GET /api/song/lyric?id=&lv=1&kv=1&tv=-1` | 歌词（含翻译/罗马音） |
| `GET /api/v1/resource/comments/R_SO_4_{id}?limit=` | 评论（热评 + 分页） |
| `GET /api/cloudsearch/pc?s=&type=&limit=` | 搜索（单曲/歌手/专辑/歌单…） |
| `GET /api/artist/{id}` / `GET /api/album/{id}` | 歌手 / 专辑详情 |
| `GET /api/radio/get` | 私人 FM（**匿名也有数据**） |
| `GET /api/nuser/account/get` | 登录态探测（匿名返回 `profile: null`） |
| `GET /api/song/enhance/player/url?ids=[...]&br=320000` | 播放地址 |

需要登录 / 需加密：
- `GET /api/v1/discovery/recommend/songs`（每日推荐）匿名返回空数组
- `POST /weapi/*`：评论分页、云盘、每日推荐、登录相关 —— **加密函数就在页面上**：

```js
// core.js 里实测存在，MAIN world 可直接调用
window.asrsea(json, presetKey, presetKey2, presetKey3) // → { encText, encSecKey }  (weapi)
window.ecnonasr(...)                                     // (eapi)
```

- 播放地址受版权标记限制（实测）：`fee=0` 的曲子匿名返回 200 + `m701.music.126.net` 直链；`fee=1`（VIP 曲）返回 `code:-110`、`url:null`。
  → **自建播放器能播免费曲；VIP 曲必须依赖站点自身播放器 + 登录 cookie。**

### 2.5 播放器可控性

- `window.player`（顶层 frame）实测暴露：`addTo` / `tipPlay` / `getPlaying` / `pause` / `setLike` / `hotkeys`，
  `getPlaying()` 返回 `{ track: <完整歌曲对象>, playing: <bool> }` —— 拿「当前播放歌曲」很方便。
- 但 `play/next/prev/setVolume` **不在这个门面上**，内部实现藏在混淆的 `nm.x.*` 模块里。
  → 想「精确控制」官方播放器，最稳的兜底是**模拟点击 `#g_player` 里的 `data-action` 按钮**（play/prev/next/mode/volume）。
- 注意 `window.player` 只在顶层 frame；在 iframe 里要通过 `top.player` 或让顶层 frame 的脚本代理。

---

## 3. 三条技术路线（含取舍）

| | A. 增强层（In-place） | B. 外壳替换（Bewly 式） | C. 自建播放器 + 自建页面 |
| --- | --- | --- | --- |
| 做法 | 保留官方 DOM，注入 CSS + 少量功能补丁 | 隐藏官方顶栏/iframe/播放条，顶层挂自己的 Vue SPA；数据走同源 API；播放仍交给官方（隐藏或保留播放条） | 完全自己的应用：`<audio>` + `/api/song/enhance/player/url` + 全部页面自绘 |
| 视觉收益 | 中高（深色、宽屏、卡片重绘） | **最高**（彻底摆脱 2013 年观感） | 最高 |
| 工作量 | 小（2–3 周可出可用版） | 大（1–2 个月起） | 很大，且要自己处理 VIP/版权/音质 |
| 稳定性 | 高（不抢 DOM，站点改版最多修选择器） | 中（官方 iframe 仍在，只是不显示；路由要自己接管） | 低（版权/风控/加密全自己扛） |
| 登录/VIP | 完全不受影响 | 不受影响（仍用官方播放器） | **会损失 VIP 曲目** |
| 典型产品 | Stylus 主题 / 油猴脚本级别 | BewlyBewly | YesPlayMusic（第三方客户端，非插件） |

**推荐：A 先落地，再演进到 B；C 只做「自建播放条 UI + 官方音频」的混合体，不碰版权逻辑。**

理由是网易云的 iframe 架构让「B 的播放条」成为唯一的硬骨头：
内容区换成自己的 SPA 很干净，但播放条一旦自建，VIP/版权就掉进自己的坑里。
最划算的形态是 **内容区接管 + 播放条保留官方（用 CSS 重绘外观，用 data-action 点击驱动 + getPlaying 读状态）**。

---

## 4. 功能清单（按 BewlyCat 对标）

### MVP（增强层，1 个可安装扩展）
1. **深色模式**：全套 token 重写（站点零 `prefers-color-scheme`，等于白纸），跟随系统 + 手动切换 + 定时切换
2. **宽屏布局**：980px → 自适应（内容区 `min(1440px, 100vw)`），歌单/榜单改 CSS Grid 卡片流
3. **卡片重绘**：歌单/歌手/新碟/榜单封面统一圆角 + hover 浮起 + 悬浮播放按钮
4. **播放条重构**：大封面、滚动歌词、进度拖拽、音量/音质/倍速、播放列表面板美化
5. **快捷键体系**：空格播放暂停、`←/→` 快退快进、`↑/↓` 音量、`M` 静音、`L` 喜欢、`Shift+←/→` 切歌（官方只给了 `p`/`ctrl+←→`）
6. **噪音清理**：下载客户端横幅、黑胶 VIP 推广、直播/广告位、右侧多端下载、外链播放器入口
7. **设置页**：独立 tab（照 BewlyCat `options_ui` + `open_in_tab`），每个功能可单独开关

### 进阶（外壳替换）
8. 自建首页（每日推荐 / 推荐歌单 / 榜单 / 新碟，卡片网格 + 横向滚动）
9. 歌单页 / 专辑页自绘（虚拟滚动、批量播放、批量收藏）
10. 歌曲页（歌词逐行滚动 + 评论区树状 + 相似歌曲）
11. 搜索页（聚合结果 + 即时搜索）
12. 我的音乐（歌单 / 收藏 / 播放历史 / 云盘）
13. **沉浸式歌词页**（全屏封面 + 逐行歌词 + 环境光，对标 BewlyCat 的「视频环境光」）
14. 私人 FM 独立页（匿名也有数据，适合做「随便听听」）
15. 迷你播放器 / 桌面歌词窗口
16. 本地听歌统计、歌单备份（纯本地，不碰账号）

### 明确不做（对标 BewlyCat README 的红线）
- 不做客户端封装（只优化网页版）
- 不做下载、不绕 VIP、不破解版权限制
- 不代登录（复用站点自身 cookie）

---

## 5. 风险与坑

1. **双 frame**：注入点要分三类（顶层 / iframe / 登录页），跨 frame 用 postMessage，别忘了 `all_frames: true` 与 `match_about_blank`（站点有多个 `about:blank` 广告 iframe）。
2. **路由双写**：`#/discover` 与 `/discover` 等价，顶层 hash 变化会驱动 iframe 导航；扩展接管 UI 后必须自己维护一套 URL → View 映射，并保持后退/前进可用。
3. **iframe 内还有红条导航**（`#g_nav`），它在 iframe 里而不在顶层 —— 隐藏/替换时别只处理顶层。
4. **`weapi` 加密**：`window.asrsea` 能用，但只能在 MAIN world 调；站点改算法就要跟进（`NeteaseCloudMusicApi` 是长期参考实现）。
5. **VIP / 版权**：`fee=1` 曲目匿名 `code:-110`。自建播放器必须优雅降级（提示「仅 VIP」并回退到官方播放器），否则用户体验断崖。
6. **新版 SPA 的不确定性**：`/st/webplayer` 需登录才能进，无法在匿名态验证；如果网易把它设为默认入口，插件要重新适配（React SPA，反而更好注入）。
7. **合规**：网易云对「客户端封装 / 去广告」敏感，插件定位必须是「网页版使用体验优化」，README 里也要写清。
8. **本仓库现状**：`/Users/allen` 整个 home 是 git 仓库，当前目录还没有独立 repo —— 建议尽快 `git init` 一个独立仓库，避免和 home 仓库互相污染。

---

## 6. 建议的工程骨架

```
netease-music-web-optimize/
├─ package.json                  # pnpm + Vue3 + Vite + UnoCSS + Pinia
├─ src/
│  ├─ manifest.ts                # MV3：all_frames + 两条 content_script（isolated / MAIN）
│  ├─ contentScripts/
│  │  ├─ index.ts                # 顶层 frame：挂 Shadow DOM 外壳、路由、跨 frame 总线
│  │  ├─ frameBridge.ts          # iframe 侧：上报路由 / DOM 状态
│  │  └─ features/               # 单项增强（darkMode / wideLayout / hotkeys / noiseFilter…）
│  ├─ inject/                    # MAIN world：window.asrsea 封装、window.player 桥
│  ├─ components/                # PlayerBar / Dock / Cards / Settings
│  ├─ views/                     # Home / Playlist / Song / Search / Mine（阶段二）
│  ├─ utils/api.ts               # 同源 fetch 封装（无需后台代理）
│  └─ styles/                    # 深色 token、适配官方 DOM 的覆盖样式
└─ docs/exploration/             # 本报告 + 截图
```

manifest 关键点（照 BewlyCat 改）：
```jsonc
{
  "manifest_version": 3,
  "permissions": ["storage", "scripting", "cookies"],
  "host_permissions": ["*://music.163.com/*", "*://*.music.126.net/*"],
  "content_scripts": [
    { "matches": ["*://music.163.com/*"], "js": ["content.js"], "run_at": "document_start", "all_frames": true },
    { "matches": ["*://music.163.com/*"], "js": ["inject.js"], "run_at": "document_start", "all_frames": true, "world": "MAIN" }
  ]
}
```

---

## 7. 待决定

1. **形态**：A 增强层先行 / 直接上 B 外壳替换 / 先做原型验证链路
2. **范围**：首页优先 / 歌单+歌曲页优先 / 播放条优先
3. **浏览器**：只 Chrome/Edge，还是也要 Firefox（Safari 建议不做）

---

## 8. 落地进展（本次已实现）

按「B 外壳替换 + 全量范围 + 仅 Chrome/Edge」的方向，已经跑通一条完整的可安装链路（WXT 0.21 + Vue 3 + UnoCSS，产物 167 KB）：

**已验证可用**（真实 Chromium 加载扩展实测，无页面报错）

| 能力 | 验证方式 |
| --- | --- |
| 接管首页 / 歌单 / 歌曲 / 搜索 / 榜单 / 专辑 / 歌手页 | 七个路由逐一截图，`title` 与列表条数正确 |
| 播放（自建 `<audio>` + 官方接口） | `audio.currentTime` 递增、`duration` 正确、进度条走字 |
| 歌词 / 队列 / 设置面板 | 面板截图 + 定位校验，Esc 可关闭 |
| 深浅色切换 | `data-theme` 属性 + 截图比对 |
| 页面零报错 | `pageerror` 监听：改 `visibility:hidden` + 保留 iframe 占位后清零 |

**实现要点（踩到的坑，值得记住）**

1. `body { display: none }` 会让站点自己的播放条几何测量变成 0，抛出 `volume` NaN 错误 → 改用 `visibility: hidden` 保留布局。
2. 直接删 `#g_iframe` 会让站点脚本 `contentWindow` 取到 null 报错 → 改成 `about:blank` + 劫持 `src` setter，既不报错又不加载内容页。
3. `/api/song/enhance/player/url/v1` **必须带 `encodeType`**，否则返回 `{"msg":"参数错误","code":400}`。
4. 该接口偶发返回「两份 JSON 拼接」的响应体，`JSON.parse` 会炸 → 需要容错解析（`parseJsonLoose`）。
5. 接口返回的音频 / 封面地址是 `http://`，https 页面下会被混合内容策略拦 → 统一 `toHttps()`。
6. TrackList 的行点击必须先把当前列表装进队列再播（`playFromList`），否则在搜索页点歌会「点了没反应」。
7. Shadow DOM 里 `rem` 会跟随站点 `html` 字号缩放 → UnoCSS 用 `postprocess` 把 rem 换算成 px。

**还没做 / 下一轮候选**

- 每日推荐（需登录）、私人 FM 独立页、云盘
- 评论区树状展示、回复、点赞
- MV / 视频播放
- 歌单详情页虚拟滚动（现在 200 首全量渲染，长歌单要补）
- 本地歌单 / 收藏同步、听歌统计
- 桌面歌词窗口、迷你播放器
- `/st/webplayer`（新版 SPA，需登录）适配
- Firefox / Safari 构建

---

## 9. 第二轮：按客户端风格重做（当前状态）

用户反馈三件事：① 右上角头像不显示；② 点「我的」会跳到 `#/my/m/music/playlist?id=...`，有突然刷新的感觉；③ 界面「有点丑」，参考客户端重做。另要求评估 [Suxiaoqinx/Netease_url](https://github.com/Suxiaoqinx/Netease_url) 的接口能否用上。

### 9.1 两个 bug 的根因

| bug | 复现方式 | 根因 | 修复 |
| --- | --- | --- | --- |
| 头像 404 | 登录后右上角空白 | `profile.avatarUrl` 已是完整 URL，代码又拼 `https://p1.music.126.net/${avatarUrl}` | 直接用返回值 + `?param=` 压图；`@error` 回退首字母 |
| 「我的」跳两下 | 点侧栏我的音乐，地址栏变成 `#/my/m/music/playlist?id=...` | 接管了 UI 但站点 `frame.js` 还在监听 `hashchange`，把它认为不规范的 `#/my` 规范化 | ① MAIN world 守卫脚本在页面脚本前拦掉 `hashchange`/`popstate` 注册；② 路由只解析地址栏，解析结果不变则不重渲染 |

验证：守卫装上后，页面世界注册的 `hashchange` 监听不会触发（`page-world hashchange listener fired = false`），点「我的」停在 `#/my`；即便地址被改写成 `/my/*` 变体，解析结果仍是 mine，不会重挂载。

### 9.2 视觉重构要点

- 布局对齐客户端：232px 侧栏（品牌 + 主导航 + 我的音乐 + 创建的歌单 + 设置）、64px 顶栏（前进后退 / 搜索 / 主题 / 头像菜单）、80px 播放条。
- 首页：问候语 + 4 张入口卡（每日推荐 / 私人漫游 / 排行榜 / 我的歌单）、推荐歌单横向滚动（悬浮才出现左右箭头）、最新音乐双栏、排行榜卡片。
- 歌单 / 专辑 / 歌手 / 歌曲页：封面取色的模糊背景 + 渐隐，标题层级 26px/700，胶囊按钮。
- 播放页：330px 唱片（纹路用 `repeating-radial-gradient`）+ 唱臂（播放时摆入）+ 右侧歌词（当前行 20px 高亮、其余 45% 透明）+ 底部进度 / 音量 / 音质。
- 交互：卡片 hover 抬升 + 封面缩放 + 播放按钮浮现；行 hover 出现播放图标；当前行用并行动画条表示；全部用 CSS 变量控制，深浅色只切一套 token。
- 修掉的问题：`group` 类被用在整行容器导致「鼠标划过一行、所有卡片标题一起变红」；`display:contents` 宿主不参与命中测试，改成 `position:fixed` 容器；输入框保留浏览器默认边框。

### 9.3 音质与解析服务

- 官方 `/api/song/enhance/player/url/v1` 实测档位：匿名最高 `exhigh`（320 kbps），传 `lossless` / `hires` / `jymaster` 都会被降级 —— 说明档位由账号权限决定，接口本身支持。
- Netease_url 用的是 `eapi/song/enhance/player/url/v1` + 自带黑胶 Cookie，才有真无损。它开了 `Access-Control-Allow-Origin: *`，且 `http://127.0.0.1` 属于可信来源，**内容脚本可以直接请求**，不需要后台代理。
- 集成方式（设置里可关）：官方接口 → 若档位低于目标或无地址 → 请求解析服务 `POST {base}/song {url, level, type:"json"}` → 拿到地址就用，并在 UI 标注「解析服务」。
- 联调用本地 mock 服务（`/health` + `/song`，CORS + `Access-Control-Allow-Private-Network`）验证通过：开关持久化、健康检查、播放档位从「极高」升级为「无损」、播放页出现「解析服务 · 无损」标记。

### 9.4 其它顺手修的

- `<audio>` 不再挂进 `body`（会被站点播放器逻辑接管，首次播放主线程卡 ~3.9s），改为脱离文档的 `Audio` 对象。
- URL 缓存 8 分钟；音质 / 解析服务设置一变即失效。
- 播放队列总时长改成「13 小时 13 分」这种写法。
- 长歌单分批渲染（先 200 首，可继续加载）。

### 9.5 还没做

- 登录态下「我喜欢的音乐」（`/api/likelist` 在 web 端已 404，需要 weapi）与「最近播放」（`/api/v1/play/record` 需登录，已按空状态处理）。
- 评论翻页 / 回复 / 点赞，MV 播放，云盘，桌面歌词。
- 歌单广场、歌手详情分页。
