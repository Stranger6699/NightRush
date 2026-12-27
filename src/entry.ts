import { mountMobileViewport } from './viewport'

// Load the game exactly once, inside the final viewport.
if (!mountMobileViewport()) await import('./main')
