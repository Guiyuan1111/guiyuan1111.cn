#!/usr/bin/env node
// Deploy-footprint benchmark (zero-dependency): walks a built dist/ and reports
// total and per-type bytes, the largest files, and probes for known classes of
// dead deploy weight. Page-load cost is page-weight.mjs's job; this measures the
// other axis — what gets uploaded to the CDN on every deploy.
//
// Probes (bytes of assets no page will ever fetch, by construction):
//   - earlysummerPages  page-level serif subsets when fontStyle!='serif' (they
//                       are only injected into pages in serif builds)
//   - fzshusongPages    per-article 方正书宋 subsets when fontStyle!='shusong'
//                       (they are only injected into post pages in shusong builds)
//   - originalUiFonts   Snell/STIX source fonts kept next to their subsets
//   - katexLegacyFonts  KaTeX woff/ttf fallbacks (woff2 covers every browser
//                       that can execute KaTeX)
//   - mediaEmbedClosure MediaEmbed's mermaid lazy-import closure (file count +
//                       bytes). rehype-mermaid only emits <pre class="mermaid">
//                       markers at build time; the chunk graph exists solely for
//                       content no page uses, so it must be 0 after the runtime
//                       is disabled (non-zero => alarm)
//   - sounds            disabled SoundEffect WAVs (kept: documented restore path)
//   - orphanAstroAssets unreachable-by-reference-closure _astro files (must be 0
//                       after the optimize-dist sweep; >0 means sweep skipped)
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { summarize as reachabilitySummary } from './reachability.mjs'

const FONT_EXT = new Set(['.woff2', '.woff', '.ttf', '.otf'])
const IMAGE_EXT = new Set(['.png', '.webp', '.jpg', '.jpeg', '.svg', '.gif', '.avif'])
const arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.slice(k.length + 3)
const jsonOut = arg('json')

function fontStyle() {
  const src = fs.readFileSync('src/config.ts', 'utf8')
  return src.match(/^\s*fontStyle:\s*'(sans|serif|shusong)'/m)?.[1] ?? 'sans'
}

function* walk(dir) {
  if (!fs.existsSync(dir)) {
    return
  }
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      yield* walk(p)
    }
    else {
      yield p
    }
  }
}

function dirBytes(dir) {
  let total = 0
  let files = 0
  for (const p of walk(dir)) {
    total += fs.statSync(p).size
    files++
  }
  return { bytes: total, files }
}

// MediaEmbed 入口的懒加载闭包（只算 mermaid 分支）。rehype-mermaid 的
// strategy: 'pre-mermaid' 只把 markdown 的 ```mermaid 变成 <pre class="mermaid">
// 标记，真正渲染靠 MediaEmbed.astro 里的 `await import('mermaid')`；这段运行时一旦
// 被注释停用，闭包必须恰好为空，所以本探针 dead: true（非零即报警）。
// YouTube 那半的 lite-youtube-embed 是活依赖（页面有 lite-youtube 才懒加载），
// 不属于 mermaid 死重，故只以入口直接 import 中 basename 含 mermaid 的 chunk 做种子。
const JS_IMPORT_PATTERNS = [
  /\bimport\s*\(\s*["']([^"']+)["']\s*\)/g, // 动态 import('./x.js')
  /\bfrom\s*["']([^"']+)["']/g, // 静态 from './x.js'
  /\bimport\s*["']([^"']+)["']/g, // 副作用 import './x.js'
]

function importTargets(file) {
  if (!/\.(?:js|mjs)$/.test(file) || !fs.existsSync(file)) {
    return []
  }
  const text = fs.readFileSync(file, 'utf8')
  const out = new Set()
  for (const re of JS_IMPORT_PATTERNS) {
    for (const m of text.matchAll(re)) {
      const spec = m[1]
      if (!spec.startsWith('.')) {
        continue
      }
      const target = path.resolve(path.dirname(file), spec)
      if (target !== file && fs.existsSync(target)) {
        out.add(target)
      }
    }
  }
  return [...out]
}

// 入口以 HTML 里的实际引用为准（chunk hash 每次构建都变，不能硬编码文件名）
function findMediaEmbedEntry(dist) {
  for (const p of walk(dist)) {
    if (!p.endsWith('.html')) {
      continue
    }
    const m = fs.readFileSync(p, 'utf8').match(/\/_astro\/(MediaEmbed[^"'\s]+\.js)/)
    if (m) {
      // 绝对路径：importTargets 解析出来的依赖是绝对路径，seen 里必须同形才能挡住
      // mermaid.core 静态 import 回入口形成的环（否则入口会被再遍历一次，带进 YouTube chunk）
      return path.resolve(dist, '_astro', m[1])
    }
  }
  return null
}

function mediaEmbedMermaidClosure(dist) {
  const entry = findMediaEmbedEntry(dist)
  if (!entry || !fs.existsSync(entry)) {
    return { present: false, dead: true, bytes: 0, files: 0 }
  }
  // 入口对 mermaid.core 有两次同名动态 import（初始化 + 主题重渲染），Set 去重且
  // 入口自身不计入闭包；mermaid.core 会静态 import 回入口，seen 同时挡住这个环。
  const seeded = importTargets(entry).filter(t => /mermaid/i.test(path.basename(t)))
  const seen = new Set([entry, ...seeded])
  const queue = [...seeded]
  let bytes = 0
  let files = 0
  while (queue.length) {
    const f = queue.pop()
    files++
    bytes += fs.statSync(f).size
    for (const t of importTargets(f)) {
      if (seen.has(t)) {
        continue
      }
      seen.add(t)
      queue.push(t)
    }
  }
  return { present: files > 0, dead: true, bytes, files }
}

export function run({ dist = 'dist' } = {}) {
  const mode = fontStyle()
  const byType = {}
  const files = []
  for (const p of walk(dist)) {
    const size = fs.statSync(p).size
    const ext = path.extname(p).toLowerCase()
    const rel = path.relative(dist, p).replaceAll('\\', '/')
    const type = ext === '.html'
      ? 'html'
      : ext === '.css'
        ? 'css'
        : ext === '.js' || ext === '.mjs'
          ? 'js'
          : FONT_EXT.has(ext)
            ? 'font'
            : IMAGE_EXT.has(ext)
              ? 'image'
              : 'other'
    byType[type] = (byType[type] ?? 0) + size
    files.push({ file: rel, bytes: size, type })
  }
  const totalBytes = files.reduce((a, f) => a + f.bytes, 0)
  const top = [...files].sort((a, b) => b.bytes - a.bytes).slice(0, 12)
  const reach = reachabilitySummary(dist)

  const sans = mode !== 'serif'
  const sumMatch = (re) => {
    const hits = files.filter(f => re.test(f.file))
    return { present: hits.length > 0, dead: true, bytes: hits.reduce((a, f) => a + f.bytes, 0) }
  }
  const sumDir = (rel, dead) => {
    const r = dirBytes(path.join(dist, rel))
    return { present: r.files > 0, dead, bytes: r.bytes }
  }
  const probes = {
    mode,
    // page-level serif subsets are only injected into pages in serif builds
    earlysummerPages: sumDir('fonts/earlysummer-pages', sans),
    // per-article 方正书宋 subsets are only injected into post pages in shusong builds
    fzshusongPages: sumDir('fonts/fzshusong-pages', mode !== 'shusong'),
    originalUiFonts: sumMatch(/^fonts\/(?:Snell-[A-Za-z]+-SF|STIX(?:-Italic)?-VF)\.woff2$/),
    katexLegacyFonts: sumMatch(/KaTeX_.+\.(?:ttf|woff)$/),
    mediaEmbedClosure: mediaEmbedMermaidClosure(dist),
    // disabled SoundEffect WAVs are intentionally kept (documented restore path)
    sounds: { ...sumDir('sounds', false), dead: false },
    // text-level reference closure over _astro: anything here is fetched by no
    // page and imported by no chunk — the optimize-dist sweep must have removed it
    orphanAstroAssets: {
      present: reach.orphans > 0,
      dead: true,
      bytes: reach.orphanBytes,
      files: reach.orphanFiles,
    },
  }

  return { totalBytes, fileCount: files.length, byType, top, probes }
}

export function format(res) {
  const kb = b => (b / 1024).toFixed(1)
  const mb = b => (b / 1048576).toFixed(2)
  const lines = []
  lines.push(`  deploy-size : total=${mb(res.totalBytes)}MB files=${res.fileCount}`)
  for (const [t, b] of Object.entries(res.byType).sort((a, b) => b[1] - a[1])) {
    lines.push(`    ${t.padEnd(6)} ${mb(b)}MB`)
  }
  const dead = Object.entries(res.probes).filter(([k, v]) => k !== 'mode' && v.dead && v.bytes > 0)
  if (dead.length) {
    lines.push(`    dead-weight probes: ${dead.map(([k, v]) => `${k}=${kb(v.bytes)}KB`).join('  ')}`)
  }
  else {
    lines.push('    dead-weight probes: none flagged')
  }
  return lines.join('\n')
}

if (import.meta.url === `file://${process.argv[1].replaceAll('\\', '/')}`) {
  const dist = arg('dist') ?? 'dist'
  const res = run({ dist })
  console.log(format(res))
  if (jsonOut) {
    fs.writeFileSync(jsonOut, JSON.stringify(res, null, 2))
    console.log(`  snapshot → ${jsonOut}`)
  }
  process.exit(0)
}
