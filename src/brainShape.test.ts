import { expect, test } from 'vitest'
import { buildShape, LINKS, linksFor, TOTAL } from './brainShape'

test('uma ligação por card: nenhuma sem cards, completa com 1.000', () => {
  expect([0, 1, 2, 50, 999, 1000, 5000].map(linksFor)).toEqual([0, 1, 2, 50, 999, 1000, 1000])
  expect(buildShape().edges).toHaveLength(LINKS)
})

test('a rede é sempre a mesma, e cada ligação nova parte do que já existe', () => {
  const { nodes, edges } = buildShape()
  expect(nodes).toHaveLength(TOTAL)
  expect(buildShape()).toEqual({ ...buildShape(), nodes, edges })
  expect(edges[0]).toEqual([0, 1])
  let known = 0
  for (const [from, to] of edges) {
    expect(from).toBeLessThan(to)
    expect(to - known).toBeLessThanOrEqual(1)
    known = to
  }
  expect(known).toBe(TOTAL - 1)
  expect(new Set(edges.map(String)).size).toBe(LINKS)
})
