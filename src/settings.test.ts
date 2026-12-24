import { expect, test } from 'vitest'
import { cleanSettings } from './settings'

test('mantém o que a versão anterior salvou e completa o resto', () => {
  expect(cleanSettings({ newPerDay: 3, lastBackupAt: '2026-12-24' })).toMatchObject({
    newPerDay: 3,
    lastBackupAt: '2026-12-24',
    minutes: 5,
    sounds: false,
    animations: true,
  })
})

test('valores inválidos voltam ao padrão; sessão livre é válida', () => {
  expect(cleanSettings({ newPerDay: -1, minutes: 7, textSize: 'x', sounds: 'sim' })).toEqual(cleanSettings(null))
  expect(cleanSettings({ minutes: 0 }).minutes).toBe(0)
})
