import type { Card, Media, NexoDB } from './db'
import { t } from './i18n'

export const MAX_BYTES = 8_000_000
export const MAX_SECONDS = 15
const HOUR = 3_600_000

export interface Area {
  x: number
  y: number
  width: number
  height: number
}

/** Reduz a imagem para caber bem no card e na sincronização. */
export async function shrink(source: CanvasImageSource, area: Area, max = 1280): Promise<Blob> {
  const scale = Math.min(1, max / Math.max(area.width, area.height))
  const canvas = document.createElement('canvas')
  canvas.width = Math.max(1, Math.round(area.width * scale))
  canvas.height = Math.max(1, Math.round(area.height * scale))
  const draw = canvas.getContext('2d')!
  draw.fillStyle = '#ffffff'
  draw.fillRect(0, 0, canvas.width, canvas.height)
  draw.drawImage(source, area.x, area.y, area.width, area.height, 0, 0, canvas.width, canvas.height)
  const save = (type: string) => new Promise<Blob | null>((done) => canvas.toBlob(done, type, 0.82))
  // O Safari não grava WebP e devolve PNG, que fica bem maior.
  const webp = await save('image/webp')
  const blob = webp?.type === 'image/webp' ? webp : await save('image/jpeg')
  if (!blob) throw new Error(t('Não consegui abrir este arquivo.'))
  return blob
}

export async function prepareFile(file: Blob, max?: number): Promise<Blob> {
  if (file.type.startsWith('video/')) {
    if (file.size > MAX_BYTES) throw new Error(t('Este vídeo é grande demais. O limite é 8 MB, cerca de 15 segundos.'))
    // Os vídeos do iPhone são MP4 com outro nome.
    return file.type === 'video/quicktime' ? file.slice(0, file.size, 'video/mp4') : file
  }
  let image: ImageBitmap
  try {
    image = await createImageBitmap(file)
  } catch {
    throw new Error(t('Não consegui abrir este arquivo.'))
  }
  const blob = await shrink(image, { x: 0, y: 0, width: image.width, height: image.height }, max)
  image.close()
  return blob
}

/** Guardado como bytes: o Safari já teve falhas com Blob no banco. */
export async function saveMedia(db: NexoDB, blob: Blob): Promise<string> {
  const id = crypto.randomUUID()
  await db.media.add({ id, type: blob.type, bytes: await blob.arrayBuffer(), createdAt: new Date().toISOString() })
  return id
}

export const usedMedia = (cards: Card[]) =>
  new Set(cards.flatMap((c) => [c.frontMedia, c.backMedia]).filter((id) => id !== undefined))

/** Apaga o que nenhum card usa. Poupa os recentes, que podem ser de um card sendo salvo agora. */
export async function cleanMedia(db: NexoDB, now = Date.now()) {
  await db.transaction('rw', db.cards, db.media, async () => {
    const used = usedMedia(await db.cards.toArray())
    const unused = (m: Media) => !used.has(m.id) && now - Date.parse(m.createdAt) > HOUR
    if ((await db.media.toCollection().primaryKeys()).some((id) => !used.has(id))) await db.media.filter(unused).delete()
  })
}

export function toBase64(bytes: Uint8Array): string {
  let binary = ''
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000))
  return btoa(binary)
}

export const fromBase64 = (text: string) => Uint8Array.from(atob(text), (c) => c.charCodeAt(0))
