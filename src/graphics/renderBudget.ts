export type RenderGrade = 'auto' | 'low' | 'medium' | 'high' | 'ultra'

const pixels = { auto: 2250000, low: 730000, medium: 1250000, high: 2350000, ultra: 4150000 }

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
