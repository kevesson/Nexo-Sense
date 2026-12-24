import { expect, test } from 'vitest'
import { buildShape, nodesFor, TOTAL } from './brainShape'

test('a rede é sempre a mesma, e todo nó novo nasce ligado aos que já existem', () => {
  const { nodes, edges } = buildShape()
  expect(nodes).toHaveLength(TOTAL)
  expect(buildShape().nodes[300]).toEqual(nodes[300])
  expect(edges.every(([from, to]) => from < to)).toBe(true)
  expect(new Set(edges.map(([, to]) => to)).size).toBe(TOTAL - 1)
  expect(nodes.filter((n) => n.hub).length).toBeGreaterThan(15)
})

test('mais cards, mais pontos', () => {
  const sizes = [0, 1, 2, 10, 100, 400, 1000].map(nodesFor)
  expect(sizes).toEqual([...new Set(sizes)].sort((a, b) => a - b))
  expect(nodesFor(100_000)).toBe(TOTAL)
})
