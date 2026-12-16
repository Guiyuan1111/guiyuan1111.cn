#!/usr/bin/env node
// 纸质感配色对比度门禁：读 src/config.ts 的 color.light / color.dark，按 WCAG 2.x 相对亮度法，
// 把全站用到的每个文字/图标令牌算两遍——纯纸色、纸纹最坏局部——任一项低于阈值即非零退出。
// 用法：node scripts/paper-contrast.mjs     （换纸色/墨色/纹理强度后必须跑）
//
// 「纸纹最坏局部」的口径：文字下方的底色不是纯色，而是纸纹瓦片的某个局部。颗粒在文字下方有暗有亮，
// 取对文字不利的一侧再放宽留余量。百分比按解码后瓦片的实际分布定（分位数见 node scripts/gen-paper-tile.mjs
// --check 的输出；改了瓦片强度要重新量、同步改这两个数）。261216 实测：
//   浅色：变暗 5% 黑。浅色瓦片亮度均值 230.7、标准差 4.39，暗侧 98% / 99% 分位比均值低 10.0 / 12.0 级
//         （4.3% / 5.2% 黑）；5% 黑 = 11.5 级，盖住约 98.9% 的像素
//   暗色：提亮 5% 白。暗色瓦片亮度均值 26.6、标准差 2.96，亮侧 98% / 99% 分位比均值高 6.1 / 7.1 级
//         （2.7% / 3.1% 白）；5% 白 = 11.4 级，盖住约 99.96% 的像素
// 合成在 sRGB（伽马）空间进行，与浏览器一致。
import fs from 'node:fs'
import process from 'node:process'

const WORST = {
  light: { mix: [0, 0, 0], k: 0.05, label: '变暗 5% 黑' },
  dark: { mix: [255, 255, 255], k: 0.05, label: '提亮 5% 白' },
}

// 令牌 → 阈值。alpha 是令牌自身的透明度（UnoCSS 的 c-secondary/80 之类），elemAlpha 是元素再乘的 opacity
const TOKENS = [
  { name: 'primary（标题/强调）', base: 'primary', alpha: 1, min: 4.5 },
  { name: 'secondary（正文）', base: 'secondary', alpha: 1, min: 4.5 },
  { name: 'c-secondary/80（TOC 链接/图注/引用/2xl 目录标题）', base: 'secondary', alpha: 0.80, min: 4.5 },
  { name: 'c-secondary/70（返回按钮图标）', base: 'secondary', alpha: 0.70, min: 3 },
  { name: '署名 c-primary/78 × .86', base: 'primary', alpha: 0.78, elemAlpha: 0.86, min: 4.5 },
  { name: '作者名 c-primary/78', base: 'primary', alpha: 0.78, min: 4.5 },
  { name: '焦点环 primary/.55', base: 'primary', alpha: 0.55, min: 3 },
  // [v1.0.31 正文字体切换] 文章页「默认 / 书宋」开关：未选中 label 是 c-secondary/85，底是父容器 bg-secondary/5；
  // 选中 label 是 c-primary（font-medium 同色），底是 bg-secondary/15 叠在父容器 bg-secondary/5 上。
  { name: '字体开关未选中 c-secondary/85 on secondary/5', base: 'secondary', alpha: 0.85, bgTint: [{ base: 'secondary', alpha: 0.05 }], min: 4.5 },
  { name: '字体开关选中 c-primary on secondary/15×/5', base: 'primary', alpha: 1, bgTint: [{ base: 'secondary', alpha: 0.05 }, { base: 'secondary', alpha: 0.15 }], min: 4.5 },
]

function readPalette() {
  const src = fs.readFileSync(new URL('../src/config.ts', import.meta.url), 'utf8')
  const block = (key) => {
    const start = src.indexOf(`${key}: {`)
    if (start < 0)
      throw new Error(`src/config.ts 里找不到 ${key}: {`)
    let depth = 0
    for (let i = src.indexOf('{', start); i < src.length; i++) {
      if (src[i] === '{')
        depth++
      else if (src[i] === '}' && --depth === 0)
        return src.slice(start, i + 1)
    }
    throw new Error(`src/config.ts 的 ${key} 块没有闭合`)
  }
  const pick = (text, name) => {
    const m = text.match(new RegExp(`${name}:\\s*'oklch\\(([^)]+)\\)'`))
    if (!m)
      throw new Error(`找不到 ${name} 的 oklch 值`)
    // parseFloat 而不是 Number：亮度带百分号（'25%'）
    const [L, C, h] = m[1].trim().split(/\s+/).map(v => Number.parseFloat(v))
    return [L / 100, C, h]
  }
  return {
    light: ['background', 'primary', 'secondary'].map(k => pick(block('light'), k)),
    dark: ['background', 'primary', 'secondary'].map(k => pick(block('dark'), k)),
  }
}

function srgbEncode(v) {
  return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
}

function oklchToSrgb([L, C, h]) {
  const a = C * Math.cos((h * Math.PI) / 180)
  const b = C * Math.sin((h * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ]
  const gamut = lin.every(v => v >= -0.0005 && v <= 1.0005)
  return { rgb: lin.map(v => Math.min(1, Math.max(0, srgbEncode(v)))), gamut }
}

function toLin(c) {
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}
function luminance({ rgb }) {
  return 0.2126 * toLin(rgb[0]) + 0.7152 * toLin(rgb[1]) + 0.0722 * toLin(rgb[2])
}
function ratio(x, y) {
  const a = luminance(x)
  const b = luminance(y)
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)
}
function over(fg, bg, alpha) {
  return { rgb: fg.rgb.map((v, i) => v * alpha + bg.rgb[i] * (1 - alpha)) }
}
function hex({ rgb }) {
  return `#${rgb.map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('')}`
}

let failed = 0
const palette = readPalette()
for (const mode of ['light', 'dark']) {
  const [bgL, pL, sL] = palette[mode]
  const bg = oklchToSrgb(bgL)
  const ink = { primary: oklchToSrgb(pL), secondary: oklchToSrgb(sL) }
  const worst = over({ rgb: WORST[mode].mix.map(v => v / 255) }, bg, WORST[mode].k)
  process.stdout.write(`\n== ${mode}  纸 ${hex(bg)}  primary ${hex(ink.primary)}  secondary ${hex(ink.secondary)}  最坏局部 ${hex(worst)}（${WORST[mode].label}） ==\n`)
  if (![bg, ink.primary, ink.secondary].every(c => c.gamut)) {
    process.stdout.write('  !! 有颜色超出 sRGB 色域，实际显示会被裁剪，下列数字失真\n')
    failed++
  }
  for (const t of TOKENS) {
    const a = t.alpha * (t.elemAlpha ?? 1)
    // bgTint：背景先叠一层或多层半透明底色（例如开关容器的 bg-secondary/5），文字再叠在其上
    let flatBg = bg
    let texturedBg = worst
    for (const tint of t.bgTint ?? []) {
      flatBg = over(ink[tint.base], flatBg, tint.alpha)
      texturedBg = over(ink[tint.base], texturedBg, tint.alpha)
    }
    const flat = ratio(over(ink[t.base], flatBg, a), flatBg)
    const textured = ratio(over(ink[t.base], texturedBg, a), texturedBg)
    const ok = flat >= t.min && textured >= t.min
    if (!ok)
      failed++
    process.stdout.write(`  ${ok ? 'PASS' : 'FAIL'}  ${t.name.padEnd(38)}  纯纸 ${flat.toFixed(2).padStart(5)}  纸纹最坏 ${textured.toFixed(2).padStart(5)}  阈值 ≥${t.min}
`)
  }
}
process.stdout.write(failed ? `\n[paper-contrast] FAIL：${failed} 项不达标\n` : '\n[paper-contrast] all tokens pass\n')
process.exitCode = failed ? 1 : 0
