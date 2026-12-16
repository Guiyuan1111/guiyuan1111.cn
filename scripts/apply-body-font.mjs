#!/usr/bin/env node
// 方正书宋（FZShuSong）文章正文 webfont 的构建期注入器与生成入口。
//
// 只有 fontStyle === 'shusong' 时文章正文才走 FZShuSong（#post-content 上的 font-shusong，
// 见 src/pages/posts/[slug].astro）。每个文章页在构建末尾被注入一条只含该页正文用字的
// @font-face（public/fonts/fzshusong-pages/manifest.json 索引）；子集由 `pnpm gen:bodyfonts`
// 用 Python + fontTools 本地生成并入库，构建 / CI / 部署只需要 Node，不依赖 Python。
//
// 子命令（默认 inject）：
//   node scripts/apply-body-font.mjs            构建末尾注入（pnpm build 调用）
//   node scripts/apply-body-font.mjs --strict   额外要求全部文章页状态为 ok，否则 exit 1
//   node scripts/apply-body-font.mjs check      只分析 dist 与 manifest 的一致性，不是全 ok 就 exit 1
//   node scripts/apply-body-font.mjs generate   dist → TEMP/body-font/chars.json → 调 gen-body-fonts.py
//                                               → public/fonts/fzshusong-pages/（需 python + fontTools + brotli）
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { fileURLToPath } from 'node:url'
import { parse } from 'node-html-parser'

const CONFIG = 'src/config.ts'
const MANIFEST = 'public/fonts/fzshusong-pages/manifest.json'
const DIST_DIR = 'fonts/fzshusong-pages'
const OUT_DIR = 'public/fonts/fzshusong-pages'
const GENERATE_INPUT = 'TEMP/body-font/chars.json'
const SOURCE_FONT = 'scripts/data/FZSSJW.ttf'
const GENERATOR = 'scripts/gen-body-fonts.py'
const FAMILY = 'FZShuSong'
const MARKER = 'data-body-font'

const DROP_TAGS = new Set(['h1', 'h2', 'h3', 'h4', 'h5', 'h6', 'pre', 'code', 'kbd', 'samp', 'script', 'style', 'svg', 'template', 'noscript'])

export function readFontStyle() {
  const src = fs.readFileSync(CONFIG, 'utf8')
  return src.match(/^\s*fontStyle:\s*'(sans|serif|shusong)'/m)?.[1] ?? 'sans'
}

export function* walkHtml(dir) {
  if (!fs.existsSync(dir)) {
    return
  }
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name)
    if (e.isDirectory()) {
      yield* walkHtml(p)
    }
    else if (e.name.endsWith('.html')) {
      yield p
    }
  }
}

/** dist 下所有文章页（posts/ 下的 html），返回相对 dist 的 posix 路径，已排序。 */
export function postPages(dist) {
  const out = []
  const postsDir = path.join(dist, 'posts')
  for (const p of walkHtml(postsDir)) {
    out.push(path.relative(dist, p).replaceAll('\\', '/'))
  }
  return out.sort()
}

function hasClass(node, name) {
  return (node.getAttribute('class') ?? '').split(/\s+/).includes(name)
}

/**
 * 提取 #post-content 里真正由书宋渲染的正文文字：
 * 遇到 #post-copyright 即停（其后是站点界面：装饰线、标签列表）；
 * 跳过标题（markdown.css 重置回 sans）、pre/code/kbd/samp（等宽字体）、
 * script/style/svg/template 与 .no-heti / .katex 子树。
 */
export function bodyText(html) {
  const root = parse(html)
  const content = root.querySelector('#post-content')
  if (!content) {
    return null
  }
  const out = []
  const state = { stop: false }
  const visit = (node) => {
    for (const ch of node.childNodes) {
      if (state.stop) {
        return
      }
      if (ch.nodeType === 3) {
        out.push(ch.text)
        continue
      }
      if (ch.nodeType !== 1) {
        continue
      }
      if (ch.getAttribute('id') === 'post-copyright') {
        state.stop = true
        return
      }
      const tag = ch.rawTagName?.toLowerCase()
      if (DROP_TAGS.has(tag) || hasClass(ch, 'no-heti') || hasClass(ch, 'katex')) {
        continue
      }
      visit(ch)
    }
  }
  visit(content)
  return out.join('')
}

// Whitespace definition shared with scripts/gen-body-fonts.py (explicit set so
// JS `\s` and Python `isspace()` cannot drift on exotic codepoints).
const WS_RE = /[\t\n\v\f\r \u00A0\u1680\u2000-\u200A\u2028\u2029\u202F\u205F\u3000\uFEFF]/

/** 与 scripts/gen-body-fonts.py 的 text_hash() 相同：非空白码位去重排序后以逗号连接，sha256 前 16 位。 */
export function textHash(text) {
  const cps = [...new Set([...text].filter(c => !WS_RE.test(c)).map(c => c.codePointAt(0)))]
  cps.sort((a, b) => a - b)
  return createHash('sha256').update(cps.join(',')).digest('hex').slice(0, 16)
}

export function loadManifest(file = MANIFEST) {
  if (!fs.existsSync(file)) {
    return null
  }
  return JSON.parse(fs.readFileSync(file, 'utf8'))
}

/** 找已注入的 data-body-font 样式里的字体 URL（没有 / 以别的 URL 出现时返回 null）。 */
function injectedFontUrl(html) {
  const m = new RegExp(`<style[^>]*${MARKER}[^>]*>[\\s\\S]*?url\\(([^)]+)\\)[\\s\\S]*?</style>`).exec(html)
  return m ? m[1].replace(/["']/g, '') : null
}

export function inject(html, file) {
  const style = `<style ${MARKER}>@font-face{font-family:"${FAMILY}";`
    + `src:url("/${DIST_DIR}/${file}")format("woff2");`
    + 'font-display:swap;}</style>'
  // Anchor on the LAST head closer: comments in Head.astro may spell out the
  // head closing tag, and body text always escapes such literals to entities —
  // the final occurrence is the only one guaranteed to be the real </head>.
  const at = html.lastIndexOf('</head>')
  if (at < 0) {
    throw new Error('no head closer found')
  }
  return html.slice(0, at) + style + html.slice(at)
}

/** 给 dist 里每个在 manifest 中有条目、且 dist 里字体文件存在的文章页注入样式。幂等（已注入则跳过）。 */
export function injectAll(dist, { manifest = loadManifest() } = {}) {
  const stats = { injected: 0, already: 0, noFont: 0, unlisted: 0 }
  if (!manifest) {
    return stats
  }
  for (const rel of postPages(dist)) {
    const entry = manifest.pages?.[rel]
    if (!entry) {
      stats.unlisted++
      continue
    }
    const distFont = path.join(dist, DIST_DIR, entry.file)
    if (!fs.existsSync(distFont)) {
      stats.noFont++
      continue
    }
    const hp = path.join(dist, rel)
    const html = fs.readFileSync(hp, 'utf8')
    if (html.includes(MARKER)) {
      stats.already++
      continue
    }
    fs.writeFileSync(hp, inject(html, entry.file))
    stats.injected++
  }
  return stats
}

/** 逐页对账：dist 文章页 × manifest × 注入状态，返回 { summary, pages }。 */
export function analyze(dist, { manifest = loadManifest() } = {}) {
  const pages = {}
  const summary = { ok: 0, stale: 0, missing: 0, unlisted: 0, notInjected: 0, noContent: 0, extra: 0 }
  const list = postPages(dist)
  const seen = new Set(list)
  for (const rel of list) {
    const html = fs.readFileSync(path.join(dist, rel), 'utf8')
    const entry = manifest?.pages?.[rel]
    if (!entry) {
      pages[rel] = { status: 'unlisted' }
      summary.unlisted++
      continue
    }
    if (!fs.existsSync(path.join(dist, DIST_DIR, entry.file))) {
      pages[rel] = { status: 'missing', file: entry.file }
      summary.missing++
      continue
    }
    const text = bodyText(html)
    if (text === null) {
      pages[rel] = { status: 'no-content' }
      summary.noContent++
      continue
    }
    if (entry.textHash !== textHash(text)) {
      pages[rel] = { status: 'stale', file: entry.file }
      summary.stale++
      continue
    }
    if (injectedFontUrl(html) !== `/${DIST_DIR}/${entry.file}`) {
      pages[rel] = { status: 'not-injected', file: entry.file }
      summary.notInjected++
      continue
    }
    pages[rel] = {
      status: 'ok',
      file: entry.file,
      bytes: entry.bytes,
      chars: entry.chars,
      missing: entry.missing,
    }
    summary.ok++
  }
  if (manifest?.pages) {
    for (const rel of Object.keys(manifest.pages)) {
      if (!seen.has(rel)) {
        summary.extra++
      }
    }
  }
  return { summary, pages }
}

function removeDistFonts(dist, mode) {
  const distPages = path.join(dist, DIST_DIR)
  if (!fs.existsSync(distPages)) {
    console.log(`[body-font] fontStyle=${mode} — body fonts only used in shusong mode; nothing injected`)
    return
  }
  let bytes = 0
  let files = 0
  for (const e of fs.readdirSync(distPages, { withFileTypes: true })) {
    if (e.isDirectory()) {
      continue
    }
    bytes += fs.statSync(path.join(distPages, e.name)).size
    files++
  }
  fs.rmSync(distPages, { recursive: true, force: true })
  console.log(`[body-font] fontStyle=${mode} — removed ${files} unreferenced body fonts from dist (-${(bytes / 1048576).toFixed(2)}MB deploy weight)`)
}

function cmdInject({ dist, strict }) {
  const mode = readFontStyle()
  if (mode !== 'shusong') {
    removeDistFonts(dist, mode)
    return 0
  }
  const manifest = loadManifest()
  if (!manifest) {
    console.warn(`[body-font] no manifest at ${MANIFEST} — nothing injected `
      + '(run `pnpm gen:bodyfonts` after a build to generate)')
    return strict ? 1 : 0
  }
  const stats = injectAll(dist, { manifest })
  // manifest.json / README.md live in public/ for source control and tooling;
  // pages only fetch the hashed woff2 the injected style names, so keep the
  // index out of dist.
  for (const extra of ['manifest.json', 'README.md']) {
    fs.rmSync(path.join(dist, DIST_DIR, extra), { force: true })
  }
  const { summary } = analyze(dist, { manifest })
  const problems = summary.stale + summary.missing + summary.unlisted + summary.notInjected + summary.noContent + summary.extra
  const extra = [
    summary.stale && `${summary.stale} stale`,
    summary.missing && `${summary.missing} missing`,
    summary.unlisted && `${summary.unlisted} unlisted`,
    summary.notInjected && `${summary.notInjected} not-injected`,
    summary.noContent && `${summary.noContent} no-content`,
    summary.extra && `${summary.extra} extra`,
  ].filter(Boolean)
  console.log(`[body-font] injected ${stats.injected} page faces (${stats.already} already, ${stats.noFont} missing fonts); ${summary.ok} ok${extra.length ? `, ${extra.join(', ')}` : ''}${problems ? ' — run `pnpm build && pnpm gen:bodyfonts` to refresh' : ''}`)
  return strict && problems ? 1 : 0
}

function cmdCheck({ dist }) {
  const mode = readFontStyle()
  if (mode !== 'shusong') {
    const stray = fs.existsSync(path.join(dist, DIST_DIR))
    if (stray) {
      console.error(`[body-font] fontStyle=${mode} but dist ships ${DIST_DIR}/ (injector cleanup skipped?)`)
      return 1
    }
    console.log(`[body-font] fontStyle=${mode} — body fonts not used; dist clean`)
    return 0
  }
  const manifest = loadManifest()
  if (!manifest) {
    console.error(`[body-font] no manifest at ${MANIFEST}`)
    return 1
  }
  const { summary, pages } = analyze(dist, { manifest })
  for (const [rel, info] of Object.entries(pages)) {
    if (info.status !== 'ok') {
      console.error(`  ${info.status.padEnd(12)} ${rel}${info.file ? ` (${info.file})` : ''}`)
    }
  }
  const total = Object.keys(pages).length
  const problems = total - summary.ok
  if (problems > 0 || summary.extra > 0) {
    console.error(`[body-font] check FAILED: ${problems}/${total} post pages not ok${summary.extra ? `, ${summary.extra} extra manifest entries` : ''}`)
    return 1
  }
  const sizes = Object.values(pages).map(p => p.bytes).sort((a, b) => a - b)
  const kb = b => (b / 1024).toFixed(1)
  console.log(`[body-font] check passed: ${summary.ok}/${total} post pages ok, min=${kb(sizes[0])}KB median=${kb(sizes[Math.floor(sizes.length / 2)])}KB max=${kb(sizes.at(-1))}KB`)
  return 0
}

function cmdGenerate({ dist }) {
  if (!fs.existsSync(path.join(dist, 'posts'))) {
    console.error(`[body-font] ${dist}/posts not found — run \`pnpm build\` first`)
    return 1
  }
  if (!fs.existsSync(SOURCE_FONT)) {
    console.error(`[body-font] source font not found: ${SOURCE_FONT}`)
    return 1
  }
  const pages = []
  for (const rel of postPages(dist)) {
    const text = bodyText(fs.readFileSync(path.join(dist, rel), 'utf8'))
    if (text === null) {
      console.error(`[body-font] ${rel}: no #post-content found`)
      return 1
    }
    // U+0020 is always included so word spaces inside Latin text / inline
    // elements never have to fall back to the next family.
    pages.push({ page: rel, text: `${text} ` })
  }
  fs.mkdirSync(path.dirname(GENERATE_INPUT), { recursive: true })
  fs.writeFileSync(GENERATE_INPUT, JSON.stringify({ pages }))
  let result = spawnSync('python', ['-I', '-X', 'utf8', GENERATOR, '--chars', GENERATE_INPUT, '--font', SOURCE_FONT, '--out', OUT_DIR], { stdio: 'inherit' })
  if (result.error?.code === 'ENOENT') {
    result = spawnSync('python3', ['-I', '-X', 'utf8', GENERATOR, '--chars', GENERATE_INPUT, '--font', SOURCE_FONT, '--out', OUT_DIR], { stdio: 'inherit' })
  }
  fs.rmSync(GENERATE_INPUT, { force: true })
  try {
    fs.rmdirSync(path.dirname(GENERATE_INPUT))
  }
  catch {}
  if (result.error) {
    console.error(`[body-font] cannot run generator: ${result.error.message} (needs python + fontTools + brotli)`)
    return 1
  }
  if (result.status !== 0) {
    return result.status ?? 1
  }
  const manifest = loadManifest(path.join(OUT_DIR, 'manifest.json'))
  const sizes = Object.values(manifest.pages).map(p => p.bytes).sort((a, b) => a - b)
  const kb = b => (b / 1024).toFixed(1)
  console.log(`[body-font] generated ${sizes.length} page subsets: `
    + `min=${kb(sizes[0])}KB median=${kb(sizes[Math.floor(sizes.length / 2)])}KB max=${kb(sizes.at(-1))}KB `
    + `total=${kb(sizes.reduce((a, b) => a + b, 0))}KB → ${OUT_DIR}`)
  return 0
}

const invokedDirectly = process.argv[1]
  && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)
if (invokedDirectly) {
  const cmd = process.argv.slice(2).find(a => !a.startsWith('--')) ?? 'inject'
  const dist = process.argv.find(a => a.startsWith('--dist='))?.slice('--dist='.length) ?? 'dist'
  const strict = process.argv.includes('--strict')
  let code = 0
  if (cmd === 'inject') {
    code = cmdInject({ dist, strict })
  }
  else if (cmd === 'check') {
    code = cmdCheck({ dist })
  }
  else if (cmd === 'generate') {
    code = cmdGenerate({ dist })
  }
  else {
    console.error(`[body-font] unknown command: ${cmd} (inject | check | generate)`)
    code = 1
  }
  process.exitCode = code
}
