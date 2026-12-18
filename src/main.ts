import { createApp } from 'vue'
import { initDesktop } from './desktop'
import './style.css'
import App from './App.vue'
import './responsive.css'

await initDesktop()
createApp(App).mount('#app')
