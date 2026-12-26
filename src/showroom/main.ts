import { createApp } from 'vue'
import Studio from './Studio.vue'
import './studio.css'

const references = JSON.parse(document.getElementById('reference-data')?.textContent || '{}')
createApp(Studio, { references }).mount('#app')
