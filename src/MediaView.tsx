import { useLiveQuery } from 'dexie-react-hooks'
import { useEffect, useState } from 'react'
import { db } from './db'
import { t } from './i18n'

function useUrl(blob?: Blob) {
  const [url, setUrl] = useState<string>()
  useEffect(() => {
    if (!blob) return
    const next = URL.createObjectURL(blob)
    setUrl(next)
    return () => {
      URL.revokeObjectURL(next)
    }
  }, [blob])
  return blob && url
}

/** Mostra a imagem ou o vídeo guardado (id) ou ainda não salvo (Blob). */
export function MediaView({ media, small }: { media: string | Blob; small?: boolean }) {
  const id = typeof media === 'string' ? media : undefined
  const saved = useLiveQuery(async () => {
    const found = id && (await db.media.get(id))
    return found ? new Blob([found.bytes], { type: found.type }) : null
  }, [id])
  const blob = typeof media === 'string' ? (saved ?? undefined) : media
  const url = useUrl(blob)

  if (id && saved === null) return <p className="soft media-missing">{t('A imagem chega na próxima sincronização.')}</p>
  if (!url || !blob) return null
  const className = small ? 'media small' : 'media'
  const video = blob.type.startsWith('video/')
  if (video && small) {
    // O trecho #t=0.1 faz o iPhone mostrar uma imagem do vídeo em vez de um quadro vazio.
    return (
      <span className="media small video-thumb" role="img" aria-label={t('Vídeo do card')}>
        <video src={`${url}#t=0.1`} muted playsInline preload="auto" />
      </span>
    )
  }
  return video ? (
    <video className={className} src={url} controls playsInline preload="metadata" aria-label={t('Vídeo do card')} />
  ) : (
    <img className={className} src={url} alt={t('Imagem do card')} />
  )
}
