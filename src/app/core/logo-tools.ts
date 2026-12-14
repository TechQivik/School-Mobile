// School logo helpers: shrink any image to a small JPEG (what the report card PDF can print) and find its main colours.
const loadImage = (src: string) => new Promise<HTMLImageElement>((resolve, reject) => { const i = new Image(); i.onload = () => resolve(i); i.onerror = () => reject(new Error('This image could not be opened. Please use a PNG or JPG file.')); i.src = src })
const readUrl = (file: File) => new Promise<string>((resolve, reject) => { const r = new FileReader(); r.onload = () => resolve(String(r.result)); r.onerror = () => reject(new Error('Could not read the file.')); r.readAsDataURL(file) })

/** Any image file -> square-fitted JPEG data URL on a white background (max 400 px, ≤ ~250 KB). */
export async function logoToJpeg(file: File): Promise<string> {
  if (!/^image\//.test(file.type)) throw new Error('Please choose an image file (PNG or JPG).')
  if (file.size > 8 * 1024 * 1024) throw new Error('The image is too large (max 8 MB).')
  const img = await loadImage(await readUrl(file))
  const size = Math.min(400, Math.max(img.width, img.height))
  const c = document.createElement('canvas'); c.width = c.height = size
  const g = c.getContext('2d')!; g.fillStyle = '#ffffff'; g.fillRect(0, 0, size, size)
  const s = Math.min(size / img.width, size / img.height), w = img.width * s, h = img.height * s
  g.drawImage(img, (size - w) / 2, (size - h) / 2, w, h)
  let q = 0.9, url = c.toDataURL('image/jpeg', q)
  while (url.length > 330000 && q > 0.4) { q -= 0.1; url = c.toDataURL('image/jpeg', q) }
  return url
}

const hex = ([r, g, b]: number[]) => '#' + [r, g, b].map(v => v.toString(16).padStart(2, '0')).join('')
/** Main colours of the logo (ignores white / near-grey background), most used first. */
export async function logoColors(dataUrl: string, count = 4): Promise<string[]> {
  const img = await loadImage(dataUrl)
  const c = document.createElement('canvas'); c.width = c.height = 64
  const g = c.getContext('2d')!; g.drawImage(img, 0, 0, 64, 64)
  const px = g.getImageData(0, 0, 64, 64).data
  const buckets = new Map<string, { n: number; r: number; g: number; b: number }>()
  for (let i = 0; i < px.length; i += 4) {
    const [r, gg, b, a] = [px[i], px[i + 1], px[i + 2], px[i + 3]]
    if (a < 128) continue
    const max = Math.max(r, gg, b), min = Math.min(r, gg, b)
    if (max > 235 && min > 220) continue            // white background
    if (max - min < 18 && max > 60) continue        // greys
    const key = [r, gg, b].map(v => Math.round(v / 32) * 32).join(',')
    const e = buckets.get(key) || { n: 0, r: 0, g: 0, b: 0 }
    e.n++; e.r += r; e.g += gg; e.b += b; buckets.set(key, e)
  }
  return [...buckets.values()].sort((a, b) => b.n - a.n).slice(0, count).map(e => hex([Math.round(e.r / e.n), Math.round(e.g / e.n), Math.round(e.b / e.n)]))
}
