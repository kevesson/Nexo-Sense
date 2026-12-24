/** Rede em forma de cérebro. Sempre a mesma: cada card novo só acende mais um pedaço dela. */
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
    if (!inside(x, y)) continue
    const depth = edgeDistance(x, y)
    if (depth < 5 || found.some((n) => Math.hypot(n.x + 300 - x, n.y + 290 - y) < gap)) continue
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
  const nodes = found.sort((a, b) => a.order - b.order).map(({ order: _, ...n }) => n)

  const edges: [number, number][] = []
  nodes.forEach((n, i) => {
    const distance = (m: Node) => Math.hypot(m.x - n.x, m.y - n.y, (m.z - n.z) * 0.5)
    // Centros espalhados puxam as ligações, como nas redes de notas.
    n.hub = i === 0 || !nodes.slice(0, i).some((m) => m.hub && Math.hypot(m.x - n.x, m.y - n.y) < 85)
    const near = nodes
      .slice(0, i)
      .map((m, j) => ({ j, d: distance(m) * (m.hub ? 0.45 : 1) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, n.hub ? 4 : i % 3 === 0 ? 2 : 1)
    for (const { j } of near) edges.push([j, i])
  })
  return { outline, nodes, edges }
}

/** Todo card acrescenta algo: cerca de 4 pontos cada no começo, menos quando a rede está cheia. */
export const nodesFor = (cards: number) => Math.round(45 + (TOTAL - 45) * (1 - Math.exp(-cards / 170)))
