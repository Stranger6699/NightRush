import { onUnmounted, ref } from 'vue'

// Use one section at a time on phones and in short windows. Keep the user's
// selection if rotating the device makes room for both sections side by side.
export function useCompactMenu() {
  const layout = matchMedia('(max-width: 929px), (max-height: 649px)')
  const compact = ref(layout.matches)
  const resize = () => {
    compact.value = layout.matches
  }
  layout.addEventListener('change', resize)
  onUnmounted(() => layout.removeEventListener('change', resize))
  return compact
}
