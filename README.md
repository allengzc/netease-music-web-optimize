# 声场档案 · 网易云音乐 Web 优化

为 [网易云音乐网页版](https://music.163.com) 打造的浏览器播放器。以深绿、琥珀和唱片盒为主视觉，浏览、搜索、播放、歌词和队列都在同一个标签页完成。

![播放队列：Rhine 光学唱片盒与全页选片](docs/exploration/signal-archive-queue.png)

| 歌单 | 设置 |
| --- | --- |
| ![歌单曲目表](docs/exploration/signal-archive-playlist.png) | ![独立设置页](docs/exploration/signal-archive-settings.png) |

[浅色唱片架](docs/exploration/signal-archive-queue-light.png) · [队列清单](docs/exploration/signal-archive-queue-list.png) · [私人漫游播放台](docs/exploration/signal-archive-radio-player.png)

全页选片参考 [Rhine Music Database](https://github.com/Rhine-Music-Database/Rhine-Music-Database) 的 Tab Mode。唱片架和播放台共用 Rhine 原版[光学盒模型](https://github.com/Rhine-Music-Database/Rhine-Music-Database/blob/5b07eb076ad3cef4bed594b1fe9844820fd6abd1/Assets/models/archive-cassette.glb)，保留 [MIT 许可和作者署名](public/rhine/LICENSE.txt)。斜俯视浏览、正面检视、选片波纹、局部光照和封面映射在网页端实现。截图中的曲目信息与封面来自网易云音乐。

## 开始使用

1. 从 [GitHub Releases](https://github.com/allengzc/netease-music-web-optimize/releases/latest) 下载 `*-chrome.zip` 并解压。在 Chrome / Edge 的扩展程序管理页开启开发者模式，选择「加载已解压的扩展程序」，选中包含 `manifest.json` 的文件夹。也可以本地运行 `pnpm build`，选中 `.output/chrome-mv3`。
2. 打开或刷新 [网易云音乐](https://music.163.com)。旧版已用同一目录加载的，先在扩展程序页面点「重新加载」。
3. 从发现页、搜索或歌单选歌。点击底部封面或歌名进入播放台，点「曲目信息」看实际音质与来源。

## 主要操作

| 入口 | 操作 |
| --- | --- |
| 发现与搜索 | 一键播放最新音乐；`/` 聚焦搜索，`↑` `↓` 选择建议，`Enter` 播放所选建议。未选建议时按 `Enter` 看全部结果。 |
| 声场播放台 | 点底栏封面进入。可拖动检视唱片盒，点「查看封面」打开平面封面；点底栏「歌词」或按 `L` 进入歌词。 |
| 同步歌词 | 点一句跳转；手动滚动时暂停跟随，点「回到当前句」恢复。支持即时切换翻译、每曲以 0.5 秒校准并记住偏移。 |
| 播放队列 | 点底栏「队列」或按 `Q` 进入全页唱片架。拖动、滚动或用 `↑` `↓` 选片，用 `←` `→` 换列。单击只选片，双击或 `Enter` 播放。队列舞台获得焦点时可用 `Tab` 切换列表，也可点右下角。列表支持翻页、定位当前、排至下一首、移出队列和切换播放模式。 |
| 歌单 | 封套和曲目表并排。搜索歌名、歌手或专辑，按歌名或时长排序。点行首或双击曲目行的空白处播放，点行尾设为下一首。滚动时保留表头。 |
| 播放控制 | `空格` 播放 / 暂停，`←` `→` 快退 / 快进 5 秒，`Shift + ←` / `Shift + →` 切歌，`↑` `↓` 调音量。底栏分开摆放切歌、音量与音质、歌词与队列。 |
| 私人漫游 | 点导航直接进入播放台，不经过中间页。已登录时按网易云账号推荐，未登录时也可听访客推荐。播到最后一首会自动取下一批。 |
| 最近播放 | 从「我的音乐」或账号菜单进入，按日期和时间显示网易云账号返回的歌曲记录。 |
| 设置 | 在外观、播放与音质、快捷键三个类别间切换。深色、浅色、强调色和内容宽度自动保存。 |

`Esc` 优先关闭眼前的菜单。播放台、队列、歌单和设置都可用浏览器后退；从播放台打开队列，按 `Q` 或 `Esc` 返回原标签。

## 0.4.0 改动

- **全页 3D 选片**：多列光学盒、暖色局部灯光和磨砂折射，选中时升起并露出封面。播放台可拖动检视同一款唱片盒。浏览器不支持 WebGL 时改用平面封面，仍可选片和编辑清单。
- **同标签页续播**：刷新保留曲目、待播顺序、随机顺序、播放模式、进度和播放／暂停状态，不保存音源 URL。若浏览器阻止自动播放，点一次播放从原进度继续。
- **接口对齐**：私人漫游用 `/api/v1/radio/get`，最近播放用 `/api/play-record/song/list`，不再用听歌排行充当历史。
- **浏览不中断**：打开设置、浏览队列和返回原歌单，不会切歌或重置已输入的歌单筛选。

## 音源与音质

扩展复用网易云音乐登录态，默认使用同源播放地址。音源是否可用及实际音质取决于地区和账号权限；不会代登录，也不会绕过授权。需要登录时打开网易云官方登录页，回来后自动刷新账号状态。

可选的「高音质解析服务」兼容 [Netease_url](https://github.com/Suxiaoqinx/Netease_url)，请仅连接自己信任、使用自己有权访问的账号运行的实例。启动服务后在设置填写地址（默认 `http://127.0.0.1:5000`），测试连接并启用。扩展先查询网易云接口，再按设置决定是否使用服务；公网服务请使用 HTTPS。音质偏好在切歌时生效，不会打断当前播放。

## 开发

使用 Node.js 24 和 `package.json` 指定的 pnpm 版本。

```bash
pnpm install
pnpm dev        # 开发模式，Chrome
pnpm typecheck  # Vue / TypeScript 检查
pnpm build      # .output/chrome-mv3
pnpm zip        # 可分发的 Chrome / Edge 压缩包
```

基于 WXT、Vue 3、UnoCSS、Three.js 与 TypeScript。界面挂载在 Shadow DOM 内，使用独立 HTML 音频元素和系统媒体控件。`src/components/NowPlaying.vue` 是播放台，`src/utils/queueScene.ts` 渲染唱片架，`src/composables/usePlayer.ts` 管理音源、进度与队列。新版网易云 Web 播放器（`/st/webplayer`）和官方登录页仍保持原样。

## 发布

GitHub Actions 会在推送 `main` 或提交拉取请求时检查类型并验证扩展包，ZIP 可在对应的运行记录下载。发布时先更新 `package.json` 的版本并提交，再推送同版本标签（如 `v0.4.0`）。标签构建通过后会自动创建 Release 并上传同一次构建的 ZIP。若存在 `.github/release-notes/<标签>.md`，发布时使用该说明。
