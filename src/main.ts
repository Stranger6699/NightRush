import { createApp, watchEffect } from 'vue'
import { initDesktop } from './desktop'
import { isEnglish, t } from './i18n'
import { displayDocument } from './viewport'
import './style.css'
import App from './App.vue'
import './responsive.css'

const display = displayDocument()
watchEffect(() => {
  display.documentElement.lang = document.documentElement.lang = isEnglish.value ? 'en' : 'zh-CN'
  display.title = document.title = t('极夜狂飙 · NIGHTRUSH', 'NightRush')
})
await initDesktop()
createApp(App).mount('#app')
