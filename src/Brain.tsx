import { useEffect, useRef } from 'react'
import { buildShape, LINKS, linksFor, type Node, type Shape } from './brainShape'
import { t } from './i18n'
import { loadSettings } from './settings'

let shape: Shape | undefined
const FRAME = 1000 / 30

export function Brain({ cards }: { cards: number }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const target = useRef(0)
  target.current = linksFor(cards)

  useEffect(() => {
    const canvas = ref.current!
    const draw = canvas.getContext('2d')
    if (!draw) return
    const { nodes, edges, outline } = (shape ??= buildShape())
    const moving = loadSettings().animations && !matchMedia('(prefers-reduced-motion: reduce)').matches
    const pulses = Array.from({ length: 26 }, () => ({ edge: -1, at: Math.random() }))
    let shown = moving ? 0 : target.current
    let colors = { a: '', b: '', core: '', glow: false }
    let request = 0
    let last = 0
    let ticks = 0

    function paint(time: number) {
      if (ticks++ % 30 === 0) {
        // Uma vez por segundo: acompanha o tema e o tamanho da tela.
        const css = getComputedStyle(canvas)
        const read = (name: string) => css.getPropertyValue(name).trim()
        colors = { a: read('--brain-a'), b: read('--brain-b'), core: read('--brain-core'), glow: read('--brain-glow') === '1' }
        const size = Math.round(canvas.clientWidth * Math.min(devicePixelRatio, 2))
        if (size && canvas.width !== size) canvas.width = canvas.height = size
      }
      const c = draw!
      const s = time / 1000
      const grown = shown / LINKS
      const scale = (canvas.width / 640) * (0.88 + 0.12 * grown) * (1 + Math.sin(s * 0.9) * 0.012)
      const angle = Math.sin(s * 0.4) * 0.45
      const [cos, sin] = [Math.cos(angle), Math.sin(angle)]
      const place = (n: Node) => {
        const depth = n.z * cos - n.x * sin
        const zoom = 1 + depth / 1600
        return {
          x: (n.x * cos + n.z * sin + Math.sin(s * 0.8 + n.phase) * 2.5) * zoom,
          y: (n.y + Math.cos(s * 0.7 + n.phase * 2) * 2.5) * zoom,
          depth,
        }
      }
      const dot = (x: number, y: number, r: number) => {
        c.moveTo(x + r, y)
        c.arc(x, y, r, 0, 6.2832)
      }

      c.setTransform(1, 0, 0, 1, 0, 0)
      c.clearRect(0, 0, canvas.width, canvas.height)
      c.setTransform(scale, 0, 0, scale, canvas.width / 2, canvas.height / 2)
      c.globalCompositeOperation = colors.glow ? 'lighter' : 'source-over'
      const paintColor = c.createLinearGradient(-300, -200, 300, 250)
      paintColor.addColorStop(0, colors.a)
      paintColor.addColorStop(1, colors.b)
      c.strokeStyle = c.fillStyle = paintColor

      // Contorno discreto, para a forma aparecer mesmo com poucos cards.
      c.globalAlpha = 0.55
      c.lineWidth = 1.3
      c.beginPath()
      outline.forEach((n, i) => {
        const p = place(n)
        if (i) c.lineTo(p.x, p.y)
        else c.moveTo(p.x, p.y)
      })
      c.closePath()
      c.stroke()

      const visible = edges.slice(0, Math.round(shown))
      // As ligações seguem a ordem dos pontos: a última mostra até onde a rede chegou.
      const points = nodes.slice(0, visible.length && visible[visible.length - 1][1] + 1).map(place)
      // Dois planos de profundidade: o fundo mais apagado que a frente.
      for (const front of [false, true]) {
        c.globalAlpha = front ? 0.75 : 0.45
        c.lineWidth = (front ? 1.4 : 1.1) * (1.5 - 0.5 * grown)
        c.beginPath()
        for (const [from, to] of visible) {
          if (points[to].depth > 0 !== front) continue
          c.moveTo(points[from].x, points[from].y)
          c.lineTo(points[to].x, points[to].y)
        }
        c.stroke()
        c.globalAlpha = front ? 0.95 : 0.55
        c.beginPath()
        points.forEach((p, i) => {
          if (!nodes[i].hub && p.depth > 0 === front) dot(p.x, p.y, (front ? 2.8 : 2.1) * (1.5 - 0.5 * grown))
        })
        c.fill()
      }

      const hubs = points.filter((_, i) => nodes[i].hub)
      for (const [radius, alpha] of [[17, 0.12], [10, 0.25], [6, 1]]) {
        c.globalAlpha = alpha
        c.beginPath()
        for (const p of hubs) dot(p.x, p.y, radius)
        c.fill()
      }
      c.fillStyle = colors.core
      c.globalAlpha = 0.95
      c.beginPath()
      for (const p of hubs) dot(p.x, p.y, 2.8)
      // Sinais que correm pelas ligações.
      if (moving && visible.length) {
        for (const pulse of pulses.slice(0, Math.min(visible.length, 3 + Math.floor(grown * 23)))) {
          pulse.at += 0.022
          if (pulse.edge < 0 || pulse.edge >= visible.length || pulse.at >= 1) {
            pulse.edge = Math.floor(Math.random() * visible.length)
            pulse.at = 0
          }
          const [from, to] = visible[pulse.edge]
          const [p, q] = [points[from], points[to]]
          dot(p.x + (q.x - p.x) * pulse.at, p.y + (q.y - p.y) * pulse.at, 2.6)
        }
      }
      c.fill()
    }

    function loop(time: number) {
      request = requestAnimationFrame(loop)
      if (time - last < FRAME - 2) return
      last = time
      const missing = target.current - shown
      shown = Math.abs(missing) < 0.5 ? target.current : shown + missing * 0.035
      paint(time)
    }

    // O navegador já pausa o requestAnimationFrame com o app escondido.
    if (moving) request = requestAnimationFrame(loop)
    else paint(0)
    return () => cancelAnimationFrame(request)
    // Sem movimento, um desenho novo só é preciso quando os cards mudam.
  }, [loadSettings().animations ? 0 : cards])

  return <canvas ref={ref} className="brain" role="img" aria-label={t('Cérebro que cresce com os seus cards')} />
}
