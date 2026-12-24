import type { NexoDB } from './db'

export const wallpapers = [
  { id: 'none', label: 'Nenhum' },
  { id: 'nexo', label: 'Nexo' },
  { id: 'sea', label: 'Mar' },
  { id: 'sunset', label: 'Pôr do sol' },
  { id: 'forest', label: 'Floresta' },
  { id: 'dots', label: 'Pontos' },
  { id: 'custom', label: 'Minha imagem' },
] as const

export type Wallpaper = (typeof wallpapers)[number]['id']

const KEY = 'nexo-sense:wallpaper'
let url: string | undefined

export function loadWallpaper(): Wallpaper {
  const saved = localStorage.getItem(KEY)
  return wallpapers.find((w) => w.id === saved)?.id ?? 'none'
}

/** O papel de parede é deste aparelho: não entra no backup nem na sincronização. */
export async function applyWallpaper(db: NexoDB, wallpaper: Wallpaper, image?: Blob) {
  const root = document.documentElement
  if (image) await db.local.put({ id: 'wallpaper', type: image.type, bytes: await image.arrayBuffer() })
  localStorage.setItem(KEY, wallpaper)
  if (wallpaper === 'custom') {
    const saved = await db.local.get('wallpaper')
    if (!saved || loadWallpaper() !== 'custom') return
    if (url) URL.revokeObjectURL(url)
    url = URL.createObjectURL(new Blob([saved.bytes], { type: saved.type }))
    root.style.setProperty('--wallpaper', `url("${url}")`)
  } else root.style.removeProperty('--wallpaper')
  root.dataset.wallpaper = wallpaper
}
