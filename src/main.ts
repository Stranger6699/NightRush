import { createApp, watchEffect } from 'vue'
import { initDesktop } from './desktop'
import { isEnglish, t } from './i18n'
import './style.css'
import App from './App.vue'
import './responsive.css'

watchEffect(() => {
  document.documentElement.lang = isEnglish.value ? 'en' : 'zh-CN'
  document.title = t('极夜狂飙 · NIGHTRUSH', 'NightRush')
})
await initDesktop()
createApp(App).mount('#app')
