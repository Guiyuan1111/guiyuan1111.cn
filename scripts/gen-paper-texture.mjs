#!/usr/bin/env node
// 纸纹瓦片生成器：把颗粒 / 帘纹 / 透印五张内联 SVG 纹理写进 src/styles/paper-tiles.css。
// 用法：node scripts/gen-paper-texture.mjs   （改下方 P 里的参数后重跑即可，产物勿手改）
// 消费方是 src/styles/paper.css；逐层含义、配色与对比度口径见 note/paper-texture.md。
//
// 强度怎么定：不以观感为准，以测量为准（261215 教训：缩略看图会低估颗粒强度，第一版颗粒比参考图粗 2.5 倍）。
// 另一条教训：feColorMatrix 的 alpha 行在系数缩小时行为不成比例（矩阵里写 0.11 的增益，实测并非 0.11 倍），
// 所以矩阵一律保持 1 倍系数、阈值固定 0.5（噪声 R 通道的实测均值），强度只用 <rect opacity> 控制——
// 这是普通合成，线性且可预期。标定数据见 note/paper-texture.md。
import { Buffer } from 'node:buffer'
import fs from 'node:fs'
import process from 'node:process'
import { fileURLToPath } from 'node:url'

// ── 可调参数 ───────────────────────────────────────────────────────────────
const P = {
  // 颗粒：各向同性高频 fractalNoise。opacity=0.11 → 亮度标准差约 2 级灰阶（参考图为 3–4 级，含透印）
  grain: { size: 256, freq: '0.9', oct: 2, seed: 11, opacity: 0.11 },
  // 帘纹：x 低频、y 高频的各向异性噪声 → 约 2px 高、近百像素长的横向短纤维。
  // 原型期强度 4 倍于此（且矩阵带偏置）时整页像拉丝金属/木纹，现只剩隐约一层
  fiber: { w: 512, h: 128, freq: '0.011,0.42', oct: 2, seed: 3, opacity: 0.05 },
  // 透印：两张小瓦片叠出「背面文字」。单张大瓦片（880×2000）在高 DPR 下光栅化内存达数十 MB，
  // 故拆成两张尺寸互质的（水平周期 lcm 11,172px、垂直 47,880px，实际不可见重复），行距取 28 / 30 互相错开。
  // opacity 是整层强度；行是抽象的伪文字条，不是真文字
  show: [
    { w: 196, h: 504, pitch: 28, opacity: 0.025, seed: 20261215 },
    { w: 228, h: 570, pitch: 30, opacity: 0.025, seed: 19980817 },
  ],
}

const OUT = new URL('../src/styles/paper-tiles.css', import.meta.url)

// SVG → CSS 可用的 data URI：单引号包裹属性，只转义 % < > # 与空格
function enc(svg) {
  const s = svg
    .replace(/"/g, '\'')
    .replace(/[\r\n]/g, '')
    .replace(/\s{2,}/g, ' ')
    .trim()
  return `url("data:image/svg+xml,${s
    .replace(/%/g, '%25')
    .replace(/</g, '%3C')
    .replace(/>/g, '%3E')
    .replace(/#/g, '%23')
    .replace(/ /g, '%20')}")`
}

// 同一张 fractalNoise 的 R 通道以 0.5 为界拆成互补的两张 alpha 图：
//   亮斑（白）A = (0.5−R)+，暗斑（黑）A = (R−0.5)+；R≈0.5 处两者皆透明，底色不变
function speckle(id, freq, oct, seed) {
  return `<filter id='${id}' x='0' y='0' width='100%' height='100%'>
  <feTurbulence type='fractalNoise' baseFrequency='${freq}' numOctaves='${oct}' seed='${seed}' stitchTiles='stitch' result='t'/>
  <feColorMatrix in='t' values='0 0 0 0 1 0 0 0 0 1 0 0 0 0 1 -1 0 0 0 0.5' result='l'/>
  <feColorMatrix in='t' values='0 0 0 0 0 0 0 0 0 0 0 0 0 0 0 1 0 0 0 -0.5' result='d'/>
  <feComposite in='d' in2='l' operator='over'/>
</filter>`
}

const grainSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${P.grain.size}" height="${P.grain.size}">
${speckle('g', P.grain.freq, P.grain.oct, P.grain.seed)}
<rect width="100%" height="100%" filter="url(#g)" opacity="${P.grain.opacity}"/>
</svg>`

const fiberSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="${P.fiber.w}" height="${P.fiber.h}">
${speckle('f', P.fiber.freq, P.fiber.oct, P.fiber.seed)}
<rect width="100%" height="100%" filter="url(#f)" opacity="${P.fiber.opacity}"/>
</svg>`

// 确定性伪随机（mulberry32）：同一 seed 每次生成同一张瓦片
function mulberry32(a) {
  return () => {
    a |= 0
    a = (a + 0x6D2B79F5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

// 透印瓦片：按段落排伪文字条（每隔几段空一行），全部行合并进一条 <path> 再整体高斯模糊。
// 行首/行尾在瓦片两侧 inset 内随机收口、不环绕边界：跨越边界的条在接缝处模糊核会「看到」透明，
// 留下约 2px 的淡缺口（261215 实测）。上下各留 ≥20px 空白，同理避免横向接缝。
function showSvg({ w, h, pitch, opacity, seed }, id) {
  const rnd = mulberry32(seed)
  // 条高约为行距的 45%：再高就像色带，不像「透出来的文字」
  const lh = Math.round(pitch * 0.45)
  const blur = 1.2
  const inset = 6
  // 深浅两档：背面各行的墨量本就不同，全一样深会像条纹
  const strong = []
  const weak = []
  let y = 24
  while (y + lh < h - 24) {
    const n = 2 + Math.floor(rnd() * 3)
    for (let i = 0; i < n && y + lh < h - 24; i++) {
      const last = i === n - 1
      const x1 = inset + rnd() * (w * 0.16)
      const x2 = last ? x1 + (w - 2 * inset) * (0.2 + rnd() * 0.45) : (w - inset - rnd() * (w * 0.16))
      // 每行拆成 2–5 段，段间留 3px，模拟字词与标点后的空隙
      const segs = 2 + Math.floor(rnd() * 3.4)
      const len = x2 - x1
      const lines = rnd() < 0.6 ? strong : weak
      let off = 0
      for (let s = 0; s < segs; s++) {
        const wSeg = s === segs - 1 ? (len - off) : ((len - off) * (0.12 + rnd() * 0.22))
        const a = Math.round(Math.max(inset, x1 + off))
        const b = Math.round(Math.min(w - inset, x1 + off + wSeg))
        if (b - a >= 6)
          lines.push(`M${a} ${y + Math.round(lh / 2)}h${b - a}`)
        off += wSeg + 3
        if (off >= len)
          break
      }
      y += pitch
    }
    y += pitch
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">
<filter id='${id}' x="-4%" y="-4%" width="108%" height="108%"><feGaussianBlur stdDeviation="${blur}"/></filter>
<g filter="url(#${id})" stroke="#000" stroke-width="${lh}">
<path opacity="${opacity}" d="${strong.join('')}"/>
<path opacity="${(opacity * 0.6).toFixed(3)}" d="${weak.join('')}"/>
</g>
</svg>`
}

const shows = P.show.map((s, i) => showSvg(s, `s${i}`))
const css = `/* 由 scripts/gen-paper-texture.mjs 生成，勿手改——改参数请改脚本顶部的 P 后重跑。
 * 五张内联 SVG 纹理瓦片；消费方与逐层说明见 src/styles/paper.css。 */
html.paper {
  --paper-grain: ${enc(grainSvg)};
  --paper-fiber: ${enc(fiberSvg)};
  --paper-show-a: ${enc(shows[0])};
  --paper-show-b: ${enc(shows[1])};
}
`
fs.writeFileSync(OUT, css)
process.stdout.write(`[gen-paper-texture] wrote ${fileURLToPath(OUT)} (${Buffer.byteLength(css)} bytes)\n`)
