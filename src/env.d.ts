interface Window {
  nightDesktop?: {
    toggleFullscreen(): Promise<boolean>
    isFullscreen(): Promise<boolean>
    onFullscreenChange?(listener: (enabled: boolean) => void): () => void
    quit(): void
    savePhoto(pngDataUrl: string): Promise<string | null>
  }
}
