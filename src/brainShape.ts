/** Rede em forma de cérebro. Sempre a mesma: cada card novo acende mais uma ligação dela. */
export interface Node {
  x: number
  y: number
  z: number
  hub: boolean
  phase: number
}

export interface Shape {
  outline: Node[]
  nodes: Node[]
  /** Ligações [de, para], na ordem em que o segundo nó aparece. */
  edges: [number, number][]
}

export const TOTAL = 720
export const LINKS = 1000

// Perfil de um cérebro, com o tronco embaixo, em um quadro de 600 x 600.
const PROFILE = [
  [14, 226], [30, 160], [66, 108], [112, 68], [170, 38], [236, 20], [304, 12], [372, 18], [436, 36], [494, 68],
  [544, 114], [576, 170], [590, 234], [584, 300], [562, 356], [528, 398], [490, 432], [444, 448], [408, 452],
  [388, 492], [382, 540], [366, 566], [350, 540], [340, 490], [316, 446], [282, 420], [232, 416], [184, 396],
  [150, 362], [106, 346], [58, 326], [26, 282],
]

/** Sorteio repetível, para o desenho não mudar a cada abertura. */
function random(seed: number) {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0
    let n = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    n = (n + Math.imul(n ^ (n >>> 7), 61 | n)) ^ n
    return ((n ^ (n >>> 14)) >>> 0) / 4294967296
  }
}

function inside(x: number, y: number): boolean {
  let hit = false
  for (let i = 0, j = PROFILE.length - 1; i < PROFILE.length; j = i++) {
    const [xi, yi] = PROFILE[i]
    const [xj, yj] = PROFILE[j]
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit
  }
  return hit
}

function edgeDistance(x: number, y: number): number {
  return Math.min(
    ...PROFILE.map(([ax, ay], i) => {
      const [bx, by] = PROFILE[(i + 1) % PROFILE.length]
      const [dx, dy] = [bx - ax, by - ay]
      const at = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
      return Math.hypot(x - ax - at * dx, y - ay - at * dy)
    }),
  )
}

export function buildShape(): Shape {
  const next = random(7)
  const outline = PROFILE.flatMap(([x, y], i) => {
    const [bx, by] = PROFILE[(i + 1) % PROFILE.length]
    return [0, 0.5].map((at) => ({
      x: x + (bx - x) * at - 300,
      y: y + (by - y) * at - 290,
      z: 0,
      hub: false,
      phase: next() * 6.28,
    }))
  })

  const found: (Node & { order: number })[] = []
  let gap = 17
  for (let tries = 0; found.length < TOTAL; tries++) {
    if (tries % 4000 === 3999) gap *= 0.92
    const x = next() * 600
    const y = next() * 600
    // Do teste mais barato ao mais caro: são milhares de tentativas.
    if (!inside(x, y)) continue
    if (found.some((n) => (n.x + 300 - x) ** 2 + (n.y + 290 - y) ** 2 < gap * gap)) continue
    const depth = edgeDistance(x, y)
    if (depth < 5) continue
    found.push({
      x: x - 300,
      y: y - 290,
      z: (next() * 2 - 1) * Math.sqrt(depth) * 13,
      hub: false,
      phase: next() * 6.28,
      // Cresce do centro para fora, com alguma irregularidade.
      order: Math.hypot(x - 300, y - 235) * (0.35 + next() * 0.95),
    })
  }
  // Os primeiros pontos ficam afastados e formam um esqueleto; os demais o preenchem.
  found.sort((a, b) => a.order - b.order)
  const skeleton: typeof found = []
  for (const n of found) if (!skeleton.some((m) => flat(m, n) < 52)) skeleton.push(n)
  const nodes: Node[] = [...skeleton, ...found.filter((n) => !skeleton.includes(n))].map(({ order: _, ...n }) => n)

  // Centros espalhados puxam as ligações, como nas redes de notas.
  const near = nodes.map((n, i) => {
    const before = nodes.slice(0, i)
    n.hub = !before.some((m) => m.hub && flat(m, n) < 85)
    return before
      .map((m, j) => ({ j, d: Math.hypot(flat(m, n), (m.z - n.z) * 0.5) * (m.hub ? 0.45 : 1) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, n.hub ? 4 : 2)
      .map(({ j }) => j)
  })

  // Cada ponto tem uma ligação; as extras completam exatamente LINKS.
  const extras = near.map((list, i) => (nodes[i].hub ? Math.max(0, list.length - 1) : 0))
  const others = near.flatMap((list, i) => (!nodes[i].hub && list.length > 1 ? [i] : []))
  const missing = LINKS - (TOTAL - 1) - extras.reduce((sum, n) => sum + n, 0)
  for (let k = 0; k < missing; k++) extras[others[Math.floor((k * others.length) / missing)]] = 1
  const edges = near.flatMap((list, i) => list.slice(0, 1 + extras[i]).map((j): [number, number] => [j, i]))
  return { outline, nodes, edges }
}

const flat = (a: Node, b: Node) => Math.hypot(a.x - b.x, a.y - b.y)

/** Uma ligação por card: nenhuma sem cards, a rede completa com 1.000. */
export const linksFor = (cards: number) => Math.min(cards, LINKS)
