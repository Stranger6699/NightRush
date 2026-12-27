import type { FrameLimit } from '../game/profile'

export type RenderGrade = 'auto' | 'low' | 'medium' | 'high' | 'ultra'

const pixels = { auto: 2250000, low: 730000, medium: 1250000, high: 2350000, ultra: 4150000 }

// Compare with the original 60 Hz budget. A deliberate lower cap isn't
// GPU pressure, and opting into a high refresh rate shouldn't cost detail.
export function autoBudget(fps: number, limit: FrameLimit, scale: number, msaa: boolean) {
  const rate = fps * (60 / Math.min(limit || 60, 60))
  // Once dropped, leave multisampling off to avoid toggling it every lap.
  if (rate < 49) msaa = false
  if (rate < 45) scale = Math.max(0.61, scale - (rate < 30 ? 0.21 : 0.105))
  if (rate > 57) scale = Math.min(1, scale + 0.065)
  return { scale, msaa }
}

// The adaptive meter starts after the countdown. Keep the first race load
// and the showroom within budget too, before there are any frame timings.
export function renderBudget(quality: RenderGrade, android: boolean, maxMsaa: number, autoMsaa: boolean) {
  if (android && quality === 'auto') return { detail: 'low' as const, pixels: 1280 * 720, samples: 0 }
  const samples =
    quality === 'ultra'
      ? maxMsaa
      : quality === 'high' || (quality === 'auto' && autoMsaa)
        ? Math.min(2, maxMsaa)
        : 0
  return { detail: quality, pixels: pixels[quality], samples }
}

export function renderSize(
  width: number,
  height: number,
  dpr: number,
  pixels: number,
  limit: number,
  scale: number
) {
  const k = Math.min(dpr, 2, Math.sqrt(pixels / width / height), limit / Math.max(width, height)) * scale
  const dimension = (n: number) => Math.max(16, Math.round(n * k * 0.5) * 2)
  return { w: dimension(width), h: dimension(height) }
}
