#!/usr/bin/env node
// Orchestrator: run every benchmark against dist and write a labelled snapshot
// to benchmark/results/<label>.json. Snapshots are committed as before/after evidence.
//
// Usage: node benchmark/run-all.mjs [--label=baseline] [--dist=dist]
import { execSync } from 'node:child_process'
import fs from 'node:fs'
import path from 'node:path'
import process from 'node:process'
import { analyze as analyzeBodyFont } from '../scripts/apply-body-font.mjs'
import { format as formatDeploy, run as runDeployWeight } from './deploy-weight.mjs'
import { run as runFontTraffic } from './font-traffic.mjs'
import { run as runPageWeight } from './page-weight.mjs'

const arg = k => process.argv.find(a => a.startsWith(`--${k}=`))?.split('=').slice(1).join('=')
const label = arg('label') ?? 'latest'
const dist = arg('dist') ?? 'dist'
const pagesManifest = arg('pages-manifest') ?? 'public/fonts/earlysummer-pages/manifest.json'
const bodyManifest = arg('body-manifest') ?? 'public/fonts/fzshusong-pages/manifest.json'

function fontStyle() {
  const src = fs.readFileSync('src/config.ts', 'utf8')
  return src.match(/^\s*fontStyle:\s*'(sans|serif|shusong)'/m)?.[1] ?? 'sans'
}

let gitSha = null
try {
  gitSha = execSync('git rev-parse --short HEAD', { encoding: 'utf8' }).trim()
}
catch {
  gitSha = null
}

const pageWeight = runPageWeight({ dist })
const fontTraffic = runFontTraffic({ dist, pagesManifest, bodyManifest })
const deployWeight = runDeployWeight({ dist })
const out = {
  label,
  date: new Date().toISOString(),
  gitSha,
  pageWeight: { summary: pageWeight.summary, pages: pageWeight.pages },
  fontTraffic: {
    summary: fontTraffic.summary,
    pages: fontTraffic.pages,
    shardPopularity: fontTraffic.shardPopularity,
  },
  deployWeight: { summary: { totalBytes: deployWeight.totalBytes, fileCount: deployWeight.fileCount, byType: deployWeight.byType, probes: deployWeight.probes }, top: deployWeight.top },
}

const file = path.join('benchmark', 'results', `${label}.json`)
fs.mkdirSync(path.dirname(file), { recursive: true })
fs.writeFileSync(file, JSON.stringify(out, null, 2))

const kb = b => (b / 1024).toFixed(1)
console.log(`[${label}] git=${gitSha} pages=${pageWeight.summary.totalPages}`)
console.log(`  page-weight : max=${kb(pageWeight.summary.maxPageGz)}KB(${pageWeight.summary.maxPage}) median=${kb(pageWeight.summary.medianPageGz)}KB`)
console.log(`  font-traffic: shards=${fontTraffic.summary.shardFaceCount} total=${(fontTraffic.summary.shardTotalBytes / 1048576).toFixed(2)}MB pageFontPages=${fontTraffic.summary.pagesWithPageFont} worst=${kb(fontTraffic.summary.worstPageFontBytes)}KB(${fontTraffic.summary.worstPage}) medianTotal=${kb(fontTraffic.summary.medianPageFontBytes)}KB minCov=${fontTraffic.summary.minPageCoveragePct}%`)
console.log(`  body-font   : pages=${fontTraffic.summary.bodyFontPages} worst=${kb(fontTraffic.summary.worstBodyFontBytes)}KB(${fontTraffic.summary.worstBodyFontPage}) median=${kb(fontTraffic.summary.medianBodyFontBytes)}KB${fontTraffic.summary.bodyFontMissing ? ` missing=${fontTraffic.summary.bodyFontMissing}` : ''}`)
console.log(formatDeploy(deployWeight))

// ---- regression gate -------------------------------------------------------
// `--assert`          : absolute red lines only (content-growth independent — CI-safe)
// `--assert=<label>`  : additionally compare page-weight/deploy against
//                       benchmark/results/<label>.json with explicit tolerances
const assertArg = process.argv.find(a => a === '--assert' || a.startsWith('--assert='))
if (assertArg) {
  const violations = []
  const mode = fontStyle()

  // absolute red lines (v1.0.17+ policies; zero tolerance)
  if (pageWeight.summary.totalPages === 0) {
    violations.push('no pages built')
  }
  const dw = deployWeight.probes
  if (mode !== 'serif' && dw.earlysummerPages.bytes > 0) {
    violations.push(`${mode} build ships ${kb(dw.earlysummerPages.bytes)}KB of unreferenced serif page fonts (apply-page-fonts cleanup skipped?)`)
  }
  if (mode !== 'shusong' && dw.fzshusongPages.bytes > 0) {
    violations.push(`${mode} build ships ${kb(dw.fzshusongPages.bytes)}KB of unreferenced 书宋 body fonts (apply-body-font cleanup skipped?)`)
  }
  // v1.0.30 shusong: every post page must carry its own injected body face,
  // the subset must match the page's current prose (textHash), and the font
  // must exist in dist. This subsumes "font-traffic min coverage" for the
  // shusong stack — the EarlySummer faces are never consulted in this mode.
  if (mode === 'shusong') {
    let manifest = null
    try {
      manifest = JSON.parse(fs.readFileSync(bodyManifest, 'utf8'))
    }
    catch {}
    const body = analyzeBodyFont(dist, { manifest })
    const notOk = Object.entries(body.pages).filter(([, p]) => p.status !== 'ok')
    if (body.summary.ok === 0) {
      violations.push(`shusong build has no ok post page body fonts (manifest or injection missing?)`)
    }
    if (notOk.length > 0 || body.summary.extra > 0) {
      const counts = Object.entries(body.summary).filter(([k, v]) => k !== 'ok' && v > 0).map(([k, v]) => `${k}=${v}`).join(', ')
      violations.push(`shusong body fonts out of sync on ${notOk.length} post page(s) (${counts}${body.summary.extra ? `, extra=${body.summary.extra}` : ''}) — run \`pnpm build && pnpm gen:bodyfonts\``)
    }
  }
  if (dw.originalUiFonts.bytes > 0) {
    violations.push(`source fonts deployed: ${kb(dw.originalUiFonts.bytes)}KB (Snell/STIX originals belong in src/assets/fonts/)`)
  }
  if (dw.katexLegacyFonts.bytes > 0) {
    violations.push(`katex woff/ttf legacy fonts deployed: ${kb(dw.katexLegacyFonts.bytes)}KB (optimize-dist strip skipped?)`)
  }
  if (dw.orphanAstroAssets.bytes > 0) {
    violations.push(`${dw.orphanAstroAssets.files} unreachable _astro assets deployed: ${kb(dw.orphanAstroAssets.bytes)}KB (optimize-dist sweep skipped or failed)`)
  }
  if (dw.mediaEmbedClosure.files > 0) {
    violations.push(`mermaid runtime closure deployed: ${dw.mediaEmbedClosure.files} chunks ${kb(dw.mediaEmbedClosure.bytes)}KB (MediaEmbed mermaid runtime re-enabled?)`)
  }
  const minCoverageFloor = 95
  // The EarlySummer coverage floor only means something when the serif/ sans
  // cascade actually declares that family for the body. In shusong mode the
  // body is covered by the per-page FZShuSong subsets above.
  if (mode !== 'shusong' && fontTraffic.summary.minPageCoveragePct < minCoverageFloor) {
    violations.push(`font-traffic min page coverage ${fontTraffic.summary.minPageCoveragePct}% < ${minCoverageFloor}% floor (some page's visible chars are not covered by any declared face)`)
  }
  if (pageWeight.summary.lqip && pageWeight.summary.lqip.missingStyle > 0) {
    violations.push(`${pageWeight.summary.lqip.missingStyle}/${pageWeight.summary.lqip.astroWebpImgs} local _astro webp <img> without inline --lqip style (apply-lqip map lookup failed — placeholder silently absent)`)
  }

  // relative drift vs a committed baseline
  const baselineLabel = assertArg.includes('=') ? assertArg.slice('--assert='.length) : null
  if (baselineLabel) {
    const baselinePath = path.join('benchmark', 'results', `${baselineLabel}.json`)
    if (!fs.existsSync(baselinePath)) {
      violations.push(`baseline snapshot not found: ${baselinePath}`)
    }
    else {
      const base = JSON.parse(fs.readFileSync(baselinePath, 'utf8'))
      const drift = (now, before, tol) => now > before * tol
      const bMedian = base.pageWeight?.summary?.medianPageGz
      const bMax = base.pageWeight?.summary?.maxPageGz
      const bDeploy = base.deployWeight?.summary?.totalBytes
      if (bMedian && drift(pageWeight.summary.medianPageGz, bMedian, 1.15)) {
        violations.push(`page-weight median ${kb(pageWeight.summary.medianPageGz)}KB > ${kb(bMedian)}KB baseline × 1.15`)
      }
      if (bMax && drift(pageWeight.summary.maxPageGz, bMax, 1.25)) {
        violations.push(`page-weight max ${kb(pageWeight.summary.maxPageGz)}KB > ${kb(bMax)}KB baseline × 1.25`)
      }
      // Deploy drift compares the footprint WITHOUT the per-article 书宋
      // subsets: those are committed by design (v1.0.30) and scale with the
      // article corpus, not with accidental bloat. Their integrity is guarded
      // by the shusong body-font red lines above and the optimize-dist sweep
      // (unreferenced subset files are deleted from dist).
      const nowBody = dw.fzshusongPages?.bytes ?? 0
      const beforeBody = base.deployWeight?.summary?.probes?.fzshusongPages?.bytes ?? 0
      const nowDeploy = deployWeight.totalBytes - nowBody
      const beforeDeploy = bDeploy - beforeBody
      if (beforeDeploy > 0 && drift(nowDeploy, beforeDeploy, 1.5)) {
        violations.push(`deploy total (excluding 书宋 page subsets) ${(nowDeploy / 1048576).toFixed(2)}MB > ${(beforeDeploy / 1048576).toFixed(2)}MB baseline × 1.5`)
      }
    }
  }

  if (violations.length > 0) {
    console.error(`[assert] REGRESSION — ${violations.length} red-line violation(s):`)
    for (const v of violations) {
      console.error(`  ✗ ${v}`)
    }
    process.exit(1)
  }
  console.log(`[assert] all red lines hold${baselineLabel ? ` (vs baseline ${baselineLabel})` : ''}`)
}
console.log(`  snapshot → ${file}`)
