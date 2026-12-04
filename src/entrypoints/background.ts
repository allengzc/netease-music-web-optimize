import { browser } from 'wxt/browser'
import { defineBackground } from 'wxt/utils/define-background'

const HOME_URL = 'https://music.163.com/'

export default defineBackground(() => {
  // 点插件图标：已有网易云标签页就切过去，否则新开一个
  browser.action.onClicked.addListener(async () => {
    const tabs = await browser.tabs.query({ url: '*://music.163.com/*' })
    if (tabs.length && tabs[0].id != null) {
      await browser.tabs.update(tabs[0].id, { active: true })
      if (tabs[0].windowId != null)
        await browser.windows.update(tabs[0].windowId, { focused: true })
      return
    }
    await browser.tabs.create({ url: HOME_URL })
  })
})
