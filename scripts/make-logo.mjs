// Builds the brand SVGs. The wordmark is converted to outlines so it renders
// the same everywhere (GitHub README images cannot load web fonts).
import opentype from 'opentype.js'
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'

const buf = readFileSync(new URL('./GoogleSans-700.woff', import.meta.url))
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength))

const SIZE = 26
const BASE = 34.5
const TEXT_X = 48

function word(text, x) {
  const p = font.getPath(text, x, BASE, SIZE, { kerning: true })
  return { d: p.toPathData(2), width: font.getAdvanceWidth(text, SIZE, { kerning: true }) }
}

// A price tag with a hanging hole, pointing right.
const TAG = 'M14 20 Q14 14 20 14 H50 Q54 14 57 17 L78 40 Q82 44 78 48 L57 71 Q54 74 50 74 H20 Q14 74 14 68 Z'

function mark(id, c) {
  return `<defs><clipPath id="${id}"><path d="${TAG}"/></clipPath></defs>
  <g clip-path="url(#${id})">
    <rect x="0" y="0" width="90" height="34" fill="${c.l1}"/>
    <rect x="0" y="34" width="90" height="20" fill="${c.l2}"/>
    <rect x="0" y="54" width="90" height="40" fill="${c.l3}"/>
  </g>
  <path d="${TAG}" fill="none" stroke="${c.ink}" stroke-width="5" stroke-linejoin="round"/>
  <circle cx="29" cy="44" r="6" fill="${c.badge}" stroke="${c.ink}" stroke-width="4"/>
  <path d="M43 36 H62" stroke="${c.ink}" stroke-width="5" stroke-linecap="round" fill="none" opacity="0.9"/>
  <path d="M43 50 H56" stroke="#FFFFFF" stroke-width="5" stroke-linecap="round" fill="none"/>`
}

const light = { ink: '#111827', l1: '#FFE6CC', l2: '#FB923C', l3: '#C2410C', accent: '#C2410C', badge: '#FFFFFF' }
const dark = { ink: '#F9FAFB', l1: '#FFE6CC', l2: '#FDBA74', l3: '#EA580C', accent: '#FB923C', badge: '#111827' }

function logo(c, id) {
  const a = word('Freelancer', TEXT_X)
  const b = word('Invoice', TEXT_X + a.width + 7)
  const w = Math.ceil(TEXT_X + a.width + 7 + b.width + 3)
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} 50" width="${w * 4}" height="200" fill="none" role="img" aria-label="Freelancer Invoice">
  <title>Freelancer Invoice</title>
  <g transform="translate(-5 -3.2) scale(0.56)">
  ${mark(id, c)}
  </g>
  <path d="${a.d}" fill="${c.ink}"/>
  <path d="${b.d}" fill="${c.accent}"/>
</svg>
`
}

function icon(c, id, bg, border) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="256" height="256" fill="none" role="img" aria-label="Freelancer Invoice">
  <title>Freelancer Invoice</title>
  <rect width="64" height="64" rx="14" fill="${bg}"/>
  <rect x="0.75" y="0.75" width="62.5" height="62.5" rx="13.25" fill="none" stroke="${border}" stroke-opacity="0.14" stroke-width="1.5"/>
  <g transform="translate(6.5 10) scale(0.56)">
  ${mark(id, c)}
  </g>
</svg>
`
}

mkdirSync(new URL('../public/brand/', import.meta.url), { recursive: true })
const out = (f, s) => writeFileSync(new URL('../public/brand/' + f, import.meta.url), s)
out('invoice-logo.svg', logo(light, 'v1'))
out('invoice-logo-light.svg', logo(dark, 'v2'))
out('invoice-icon.svg', icon(light, 'v3', '#FFFFFF', '#111827'))
writeFileSync(new URL('../public/favicon.svg', import.meta.url), icon(light, 'v4', '#FFFFFF', '#111827'))
console.log('logos written')
