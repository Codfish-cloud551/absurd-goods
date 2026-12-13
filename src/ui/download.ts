/** FROZEN — PNG export helper shared by poster + receipt. */
export const downloadCanvas = (canvas: HTMLCanvasElement, filename: string): void => {
  canvas.toBlob((blob) => {
    if (!blob) return
    const url = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = url
    a.download = filename
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(url), 1500)
  }, 'image/png')
}

export const isProbablyMobile = (): boolean =>
  window.matchMedia('(pointer: coarse)').matches || window.innerWidth < 820
