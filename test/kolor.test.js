import test from 'node:test'
import assert from 'node:assert/strict'
import { COLORS, contrast, shades } from '../src/color.js'

// Trener może wybrać dowolną barwę, także białą i czarną: napisy muszą zostać czytelne
test('kolor trenera: tekst czytelny przy każdej barwie', () => {
  for (const c of [...COLORS.map(([c]) => c).filter(Boolean), '#ffffff', '#000000', '#ffff00', '#0000ff', '#00ff00', '#808080']) {
    const { light, dark } = shades(c)
    for (const bg of ['#ffffff', light['brand-soft'], '#eef0f5']) assert.ok(contrast(light.brand, bg) >= 4.5, `${c} jasny na ${bg}: ${contrast(light.brand, bg)}`)
    for (const bg of ['#17191e', dark['brand-soft']]) assert.ok(contrast(dark.brand, bg) >= 4.5, `${c} ciemny na ${bg}: ${contrast(dark.brand, bg)}`)
    for (const g of light.grad.match(/#[0-9a-f]{6}/g)) assert.ok(contrast(light['on-brand'], g) >= 4.5, `${c} napis na przycisku ${g}: ${contrast(light['on-brand'], g)}`)
  }
})
