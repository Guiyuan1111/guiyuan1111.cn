#!/usr/bin/env node
// 仿纸质背景瓦片生成器：从 scripts/paper/source.webp（一张实拍纸纹）中心裁一小块，去掉大尺度明暗，
// 按 src/config.ts 的纸色归一，再镜像拼成无缝瓦片，写出两张图片（勿手改）：
//   src/styles/paper-tile-light.webp   浅色纸
//   src/styles/paper-tile-dark.webp    暗色纸（同一段纹理，只取亮度起伏，叠在深色纸上）
//
// 用法：node scripts/gen-paper-tile.mjs           重写两张瓦片
//       node scripts/gen-paper-tile.mjs --check   只校验现有瓦片与配色是否同步（CI 用）。图片编码在不同平台的
//                                                 libvips 下不保证逐字节一致，所以比的是均值色与亮度标准差；
//                                                 同时打印尾部偏离的分位数，paper-contrast.mjs 的「最坏局部」口径以此为据
// 换纸色、换源图、改下面的 P 之后都要重跑，再跑一次 scripts/paper-contrast.mjs。
//
// 为什么要高通：实拍图有缓慢的明暗起伏，直接平铺会看出周期。减掉一张大半径模糊图，只剩纤维颗粒。
// 为什么要镜像：实拍图四边不连续（左右边缘相差约 4.7 级、上下 7.7 级），镜像拼接的四条边天然对齐。
// 为什么要闭环：WebP 压缩会吃掉一部分颗粒（质量 80 时标准差掉约三成），也会让均值色偏移 1~2 级，
//               所以编码→解码→量→修正，直到解码后的结果对上目标。
import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import sharp from 'sharp'

const P = {
  unique: 192, // 唯一内容边长（源图像素）；瓦片是它的 2 倍见方
  sigma: 12, // 高通用的大尺度模糊半径：比它大的明暗起伏被去掉
  quality: 80, // WebP 质量；颗粒靠它保住，80 时浅色约 9KB、暗色约 6KB
  sdLight: 4.4, // 浅色瓦片的亮度标准差（源图原尺度实测 4.4）
  sdDark: 3.0, // 暗色瓦片的亮度标准差（深色纸上颗粒更显，取小一些）
  maxPasses: 6, // 闭环最多几轮
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SOURCE = path.join(ROOT, 'scripts/paper/source.webp')
const OUT = {
  light: path.join(ROOT, 'src/styles/paper-tile-light.webp'),
  dark: path.join(ROOT, 'src/styles/paper-tile-dark.webp'),
}

function readPalette() {
  const src = fs.readFileSync(path.join(ROOT, 'src/config.ts'), 'utf8')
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
  const pick = (text) => {
    const m = text.match(/background:\s*'oklch\(([^)]+)\)'/)
    if (!m)
      throw new Error('找不到 background 的 oklch 值')
    const [L, C, h] = m[1].trim().split(/\s+/).map(v => Number.parseFloat(v))
    return [L / 100, C, h]
  }
  return { light: pick(block('light')), dark: pick(block('dark')) }
}

function srgbEncode(v) {
  return v <= 0.0031308 ? v * 12.92 : 1.055 * v ** (1 / 2.4) - 0.055
}

function oklchToSrgb([L, C, h]) {
  const a = C * Math.cos((h * Math.PI) / 180)
  const b = C * Math.sin((h * Math.PI) / 180)
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3
  const s = (L - 0.0894841775 * a - 1.2914855488 * b) ** 3
  const lin = [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186149 * m + 1.707614701 * s,
  ]
  return lin.map(v => 255 * Math.min(1, Math.max(0, srgbEncode(v))))
}

// 三个通道各自的均值，以及亮度的标准差
function measure(buf) {
  const n = buf.length / 3
  const sum = [0, 0, 0]
  let y = 0
  let y2 = 0
  for (let i = 0; i < buf.length; i += 3) {
    for (let c = 0; c < 3; c++)
      sum[c] += buf[i + c]
    const v = (buf[i] + buf[i + 1] + buf[i + 2]) / 3
    y += v
    y2 += v * v
  }
  const meanY = y / n
  return { mean: sum.map(v => v / n), sd: Math.sqrt(y2 / n - meanY * meanY) }
}

function hex(rgb) {
  return `#${rgb.map(v => Math.round(v).toString(16).padStart(2, '0')).join('')}`
}

// 尾部偏离：比均值暗 / 亮到 98%、99% 分位各是多少级。均匀颗粒的文字对比度由尾部决定，不看均值
function tails(buf) {
  const n = buf.length / 3
  const y = new Float64Array(n)
  let sum = 0
  for (let i = 0; i < n; i++) {
    y[i] = (buf[i * 3] + buf[i * 3 + 1] + buf[i * 3 + 2]) / 3
    sum += y[i]
  }
  const mean = sum / n
  y.sort()
  const q = p => y[Math.min(n - 1, Math.floor(p * n))]
  return { dark: [mean - q(0.01), mean - q(0.02)], light: [q(0.98) - mean, q(0.99) - mean] }
}

const tailLine = t => `偏离均值：暗侧 99% / 98% 分位 ${t.dark.map(v => v.toFixed(1)).join(' / ')} 级；亮侧 98% / 99% 分位 ${t.light.map(v => v.toFixed(1)).join(' / ')} 级`

// 镜像 2×2：左上是原块，右上左右翻转，下面上下翻转
function render(hpRGB, hpL, mean, gain, lumaOnly) {
  const U = P.unique
  const T = 2 * U
  const out = Buffer.alloc(T * T * 3)
  for (let y = 0; y < T; y++) {
    const sy = y < U ? y : 2 * U - 1 - y
    for (let x = 0; x < T; x++) {
      const sx = x < U ? x : 2 * U - 1 - x
      const si = sy * U + sx
      for (let c = 0; c < 3; c++) {
        const d = lumaOnly ? hpL[si] * gain : hpRGB[si * 3 + c] * gain
        out[(y * T + x) * 3 + c] = Math.max(0, Math.min(255, Math.round(mean[c] + d)))
      }
    }
  }
  return out
}

async function encode(buf) {
  const T = 2 * P.unique
  const webp = await sharp(buf, { raw: { width: T, height: T, channels: 3 } })
    .webp({ quality: P.quality, effort: 6 })
    .toBuffer()
  const { data } = await sharp(webp).raw().toBuffer({ resolveWithObject: true })
  return { webp, ...measure(data), tails: tails(data) }
}

function renderAndEncode(hpRGB, hpL, mean, gain, lumaOnly) {
  return encode(render(hpRGB, hpL, mean, gain, lumaOnly))
}

async function calibrate(hpRGB, hpL, target, sd, lumaOnly) {
  let mean = [...target]
  let gain = sd / measure(render(hpRGB, hpL, [128, 128, 128], 1, lumaOnly)).sd
  let out
  for (let pass = 1; pass <= P.maxPasses; pass++) {
    out = await renderAndEncode(hpRGB, hpL, mean, gain, lumaOnly)
    const meanOk = out.mean.every((v, i) => Math.abs(v - target[i]) <= 0.3)
    const sdOk = Math.abs(out.sd - sd) <= 0.05
    if (meanOk && sdOk)
      return { ...out, passes: pass }
    mean = mean.map((v, i) => v + (target[i] - out.mean[i]))
    gain *= sd / out.sd
  }
  return { ...out, passes: P.maxPasses }
}

async function main() {
  const check = process.argv.includes('--check')
  const palette = readPalette()
  const target = { light: oklchToSrgb(palette.light), dark: oklchToSrgb(palette.dark) }
  const sdOf = { light: P.sdLight, dark: P.sdDark }

  if (check) {
    let failed = 0
    for (const mode of ['light', 'dark']) {
      const file = OUT[mode]
      if (!fs.existsSync(file)) {
        process.stdout.write(`FAIL  ${mode}  找不到 ${path.relative(ROOT, file)}\n`)
        failed++
        continue
      }
      const { data } = await sharp(file).raw().toBuffer({ resolveWithObject: true })
      const m = measure(data)
      const meanErr = Math.max(...m.mean.map((v, i) => Math.abs(v - target[mode][i])))
      const sdErr = Math.abs(m.sd - sdOf[mode])
      const ok = meanErr <= 1 && sdErr <= 0.25
      if (!ok)
        failed++
      process.stdout.write(`${ok ? 'PASS' : 'FAIL'}  ${mode.padEnd(5)} 均值 ${hex(m.mean)}（配色 ${hex(target[mode])}，最大偏差 ${meanErr.toFixed(2)}）  标准差 ${m.sd.toFixed(2)}（目标 ${sdOf[mode]}）\n`)
      process.stdout.write(`          ${tailLine(tails(data))}\n`)
    }
    process.stdout.write(failed ? '\n[gen-paper-tile] FAIL：瓦片与配色不同步，重跑 node scripts/gen-paper-tile.mjs\n' : '\n[gen-paper-tile] tiles in sync\n')
    process.exitCode = failed ? 1 : 0
    return
  }

  const { data: src, info } = await sharp(SOURCE).removeAlpha().raw().toBuffer({ resolveWithObject: true })
  const U = P.unique
  const left = Math.round((info.width - U) / 2)
  const top = Math.round((info.height - U) / 2)
  const crop = await sharp(src, { raw: { width: info.width, height: info.height, channels: info.channels } })
    .extract({ left, top, width: U, height: U })
    .raw()
    .toBuffer()
  const low = await sharp(crop, { raw: { width: U, height: U, channels: 3 } }).blur(P.sigma).raw().toBuffer()
  // 高通：以 0 为中心的起伏，RGB 各通道一份、亮度一份
  const hpRGB = new Float32Array(U * U * 3)
  const hpL = new Float32Array(U * U)
  for (let i = 0; i < U * U; i++) {
    let l = 0
    for (let c = 0; c < 3; c++) {
      hpRGB[i * 3 + c] = crop[i * 3 + c] - low[i * 3 + c]
      l += hpRGB[i * 3 + c]
    }
    hpL[i] = l / 3
  }
  for (const mode of ['light', 'dark']) {
    const r = await calibrate(hpRGB, hpL, target[mode], sdOf[mode], mode === 'dark')
    fs.writeFileSync(OUT[mode], r.webp)
    process.stdout.write(`[gen-paper-tile] ${mode.padEnd(5)} → ${path.relative(ROOT, OUT[mode])}  ${(r.webp.length / 1024).toFixed(1)}KB  均值 ${hex(r.mean)}  标准差 ${r.sd.toFixed(2)}  ${r.passes} 轮收敛\n`)
    process.stdout.write(`                 ${tailLine(r.tails)}\n`)
  }
  if (info.channels !== 3)
    process.stdout.write(`（源图是 ${info.channels} 通道，已按去掉 alpha 处理）\n`)
}

await main()
