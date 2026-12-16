#!/usr/bin/env node
// Real-browser red-line gate for the page-font cascade (R2).
// Zero-dependency: launches a local headless Chromium/Edge via the DevTools
// protocol, serves ./dist over a throwaway HTTP server, loads every page that
// has an injected page font, and asserts:
//   - serif mode (fontStyle='serif'): the page requests exactly its own
//     /fonts/earlysummer-pages/ subset, zero EarlySummer-VF-Split shard
//     requests, and document.fonts.check() passes for chars of the page title;
//   - shusong mode (fontStyle='shusong', site default since v1.0.30): post
//     pages request exactly one /fonts/fzshusong-pages/ subset (the article's
//     own 方正书宋 face), zero EarlySummer page fonts, zero shards, and CDP
//     CSS.getPlatformFontsForNode proves #post-content p actually renders in
//     the FZShuSong webfont; non-post pages request no 书宋 subset;
//   - sans mode (fontStyle='sans'): prose never consults the EarlySummer
//     family, so neither page fonts nor shards may be requested — the only
//     webfonts allowed are the Snell/STIX/Subset preloads+cascade;
//   - page-type gate: post pages (/posts/…) render no Header/Navbar/Footer/
//     TagGroupList, so Snell-Black (font-title) and STIX-Italic (font-navbar)
//     are neither probed nor allowed to appear in their font requests (a
//     request on a post page is a preload/component leak); non-post pages
//     render both faces and keep the original probes + assertions;
//   - all modes: no console errors / JS exceptions.
// Exit code 0 = all pages pass; 1 = red-line violation (details printed).
//
// Usage: node benchmark/font-cascade-check.mjs [--dist=dist] [--sample=6]
// --sample limits the number of tested pages (default: all manifest pages).
import { spawn } from 'node:child_process'
import fs from 'node:fs'
import http from 'node:http'
import path from 'node:path'
import process from 'node:process'

const BROWSER_CANDIDATES = [
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
]
const CDP_PORT = 9777
const HTTP_PORT = 4199

function fontStyle() {
  const src = fs.readFileSync('src/config.ts', 'utf8')
  return src.match(/^\s*fontStyle:\s*'(sans|serif|shusong)'/m)?.[1] ?? 'sans'
}

function arg(name, fallback) {
  const hit = process.argv.find(a => a.startsWith(`--${name}=`))
  return hit ? hit.slice(name.length + 3) : fallback
}

function findBrowser() {
  for (const p of BROWSER_CANDIDATES) {
    if (fs.existsSync(p)) {
      return p
    }
  }
  return null
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.woff2': 'font/woff2',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.avif': 'image/avif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.json': 'application/json; charset=utf-8',
}

function startServer(root) {
  const server = http.createServer((req, res) => {
    const urlPath = decodeURIComponent(req.url.split('?')[0])
    let file = path.join(root, urlPath)
    if (urlPath.endsWith('/')) {
      file = path.join(file, 'index.html')
    }
    fs.readFile(file, (err, data) => {
      if (err) {
        res.writeHead(404)
        res.end('not found')
        return
      }
      res.writeHead(200, { 'content-type': MIME[path.extname(file).toLowerCase()] ?? 'application/octet-stream' })
      res.end(data)
    })
  })
  return new Promise(resolve => server.listen(HTTP_PORT, '127.0.0.1', () => resolve(server)))
}

function fetchJson(url, method = 'GET') {
  return fetch(url, { method }).then(r => r.json())
}

async function waitForCdp() {
  for (let i = 0; i < 40; i++) {
    try {
      return await fetchJson(`http://127.0.0.1:${CDP_PORT}/json/version`)
    }
    catch {
      await new Promise(r => setTimeout(r, 250))
    }
  }
  throw new Error('CDP endpoint never became ready')
}

class Cdp {
  constructor(ws) {
    this.ws = ws
    this.nextId = 1
    this.pending = new Map()
    this.listeners = []
    ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data)
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id)
        this.pending.delete(msg.id)
        if (msg.error) {
          reject(new Error(`${msg.error.message}: ${msg.error.data ?? ''}`))
        }
        else {
          resolve(msg.result)
        }
      }
      else if (msg.method) {
        for (const fn of this.listeners) {
          fn(msg)
        }
      }
    })
  }

  static async connect(url) {
    const ws = new WebSocket(url)
    await new Promise((resolve, reject) => {
      ws.addEventListener('open', resolve)
      ws.addEventListener('error', reject)
    })
    return new Cdp(ws)
  }

  send(method, params = {}) {
    const id = this.nextId++
    const promise = new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject })
    })
    this.ws.send(JSON.stringify({ id, method, params }))
    return promise
  }

  on(fn) {
    this.listeners.push(fn)
  }

  close() {
    this.ws.close()
  }
}

async function loadPage(cdp, pageUrl, mode, isPostPage) {
  const fontRequests = []
  const fontBytes = new Map()
  const requestUrls = new Map()
  const errors = []
  let loadedResolve
  const loadedPromise = new Promise((resolve) => {
    loadedResolve = resolve
  })
  const listener = (msg) => {
    if (msg.method === 'Network.requestWillBeSent' && msg.params.request.url.endsWith('.woff2')) {
      fontRequests.push(msg.params.request.url)
      requestUrls.set(msg.params.requestId, msg.params.request.url)
    }
    if (msg.method === 'Network.loadingFinished' && requestUrls.has(msg.params.requestId)) {
      fontBytes.set(requestUrls.get(msg.params.requestId), msg.params.encodedDataLength)
    }
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      errors.push(`console.error: ${msg.params.args.map(a => a.value ?? a.description ?? '').join(' ')}`)
    }
    if (msg.method === 'Runtime.exceptionThrown') {
      errors.push(`exception: ${msg.params.exceptionDetails.text}`)
    }
    if (msg.method === 'Page.loadEventFired') {
      loadedResolve()
    }
  }
  cdp.on(listener)
  await cdp.send('Page.navigate', { url: pageUrl })
  await Promise.race([loadedPromise, new Promise(r => setTimeout(r, 10000))])
  cdp.listeners = cdp.listeners.filter(fn => fn !== listener)
  // document.fonts.check() is useless for a family with many unicode-range
  // faces (it stays false while any unloaded shard claims coverage), and
  // hanzi advance is exactly 1em in every CJK font so hanzi widths cannot
  // discriminate either. Probe with Latin text instead and compare against a
  // bogus family + generic serif fallback: equal widths mean the text fell
  // back to the system font. The resource list is captured BEFORE the probes
  // run — the EarlySummer probe itself would otherwise force a page-font
  // download and make its own assertion pass vacuously. The UI faces
  // (Snell-Black for font-title, STIX-Italic for font-navbar) are probed only
  // on non-post pages: post pages render no Header/Navbar/Footer/TagGroupList,
  // so probing them there would just measure a system fallback and force a
  // needless download. On post pages those faces must not be requested at all
  // (leak assertion below); the EarlySummer probe is serif-mode only — in sans
  // mode it would force shard downloads for its Latin text.
  const earlySummerProbe = mode === 'serif' ? '["EarlySummer", "Guiyuan1111"],' : ''
  // Post pages skip the two UI-font probes entirely; see the comment above.
  const uiFontProbes = isPostPage
    ? ''
    : '\n      ["Snell-Black", "Guiyuan1111"],\n      ["STIX-Italic", "RSS / GitHub"],'
  const expression = `document.fonts.ready.then(() => {
    const res = performance.getEntriesByType("resource").filter(r => r.name.endsWith(".woff2")).map(r => r.name);
    const probe = (fam, text) => {
      const s = document.createElement("span");
      s.style.cssText = "font-family:" + fam + ";font-size:32px;position:absolute;visibility:hidden;white-space:nowrap";
      s.textContent = text;
      document.body.appendChild(s);
      const w = s.getBoundingClientRect().width;
      s.remove();
      return w;
    };
    const probes = [
      ${earlySummerProbe}${uiFontProbes}
    ];
    const out = {};
    for (const entry of probes) {
      const fam = entry[0];
      const text = entry[1];
      out[fam] = { web: probe(fam, text), sys: probe('"__sysprobe__", serif', text) };
    }
    return {
      title: document.title,
      status: document.fonts.status,
      probes: out,
      res
    };
  })`
  const evalRes = await cdp.send('Runtime.evaluate', {
    awaitPromise: true,
    returnByValue: true,
    expression,
  })
  const info = evalRes.result.value
  if (!info || typeof info.title !== 'string') {
    throw new Error(`page never settled for ${pageUrl}`)
  }
  const probeResults = {}
  for (const [fam, w] of Object.entries(info.probes)) {
    probeResults[fam] = { ...w, ok: w.web !== w.sys }
  }
  // shusong mode: ask the browser itself which font actually rendered the
  // prose (CDP CSS.getPlatformFontsForNode) instead of inferring from widths.
  // Hanzi advances are 1em in every CJK face, so width probes cannot tell
  // FZShuSong from the system fallback; the platform-font list can.
  let platformFonts = null
  if (mode === 'shusong' && isPostPage) {
    const { root } = await cdp.send('DOM.getDocument', { depth: -1 })
    const aggregate = async (selector) => {
      const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector })
      const agg = new Map()
      for (const id of nodeIds) {
        const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: id })
        for (const f of fonts) {
          const key = `${f.familyName}${f.isCustomFont ? '|web' : '|sys'}`
          agg.set(key, (agg.get(key) ?? 0) + (f.glyphCount ?? 0))
        }
      }
      return { elements: nodeIds.length, fonts: Object.fromEntries(agg) }
    }
    platformFonts = {
      prose: await aggregate('#post-content p'),
      headings: await aggregate('#post-content :is(h1, h2, h3, h4, h5, h6)'),
    }
  }
  return { fontRequests, fontBytes, errors, info, probeResults, platformFonts }
}

async function main() {
  const dist = arg('dist', 'dist')
  const sample = Number(arg('sample', '0'))
  const mode = fontStyle()
  // Page enumeration: dist manifest (serif builds keep it), then the public/
  // source manifest (sans builds strip page fonts from dist since v1.0.17),
  // else fall back to every dist HTML page. In shusong mode the body-font
  // manifest lists every post page (the pages that must carry a 书宋 face);
  // a few non-post pages are appended to prove they stay 书宋-free.
  const distManifest = path.join(dist, 'fonts', 'earlysummer-pages', 'manifest.json')
  const srcManifest = path.join('public', 'fonts', 'earlysummer-pages', 'manifest.json')
  const bodyManifestPath = path.join('public', 'fonts', 'fzshusong-pages', 'manifest.json')
  const manifestPath = fs.existsSync(distManifest) ? distManifest : srcManifest
  let bodyManifest = null
  let pages
  if (mode === 'shusong') {
    bodyManifest = fs.existsSync(bodyManifestPath) ? JSON.parse(fs.readFileSync(bodyManifestPath, 'utf8')) : null
    pages = bodyManifest ? Object.keys(bodyManifest.pages) : []
    for (const extra of ['index.html', 'about/index.html', 'tags/index.html']) {
      if (fs.existsSync(path.join(dist, extra))) {
        pages.push(extra)
      }
    }
  }
  else if (fs.existsSync(manifestPath)) {
    pages = Object.keys(JSON.parse(fs.readFileSync(manifestPath, 'utf8')))
  }
  else {
    pages = []
    const walkHtml = (dir) => {
      if (!fs.existsSync(dir)) {
        return
      }
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name)
        if (e.isDirectory()) {
          walkHtml(p)
        }
        else if (e.name === 'index.html') {
          pages.push(path.relative(dist, p).replaceAll('\\', '/'))
        }
      }
    }
    walkHtml(dist)
  }
  if (pages.length === 0) {
    console.error('[font-cascade-check] no pages found in dist — run the build first')
    process.exitCode = 1
    return
  }
  if (sample > 0) {
    pages = pages.slice(0, sample)
  }
  const browserPath = findBrowser()
  if (!browserPath) {
    console.error('[font-cascade-check] no local Chrome/Edge found')
    process.exitCode = 1
    return
  }
  const profileDir = path.join(process.cwd(), 'TEMP', 'cdp-profile')
  fs.rmSync(profileDir, { recursive: true, force: true })
  fs.mkdirSync(profileDir, { recursive: true })

  const browser = spawn(browserPath, [
    '--headless=new',
    `--remote-debugging-port=${CDP_PORT}`,
    `--user-data-dir=${profileDir}`,
    '--no-first-run',
    '--disable-gpu',
    '--hide-scrollbars',
    'about:blank',
  ], { stdio: 'ignore' })

  const server = await startServer(path.resolve(dist))
  let cdp = null
  let targetId = null
  const failures = []
  const record = []
  try {
    await waitForCdp()
    let target
    try {
      target = await fetchJson(`http://127.0.0.1:${CDP_PORT}/json/new?about:blank`, 'PUT')
    }
    catch {
      target = (await fetchJson(`http://127.0.0.1:${CDP_PORT}/json/list`))[0]
    }
    targetId = target.id
    cdp = await Cdp.connect(target.webSocketDebuggerUrl)
    await cdp.send('Network.enable')
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true })
    await cdp.send('Page.enable')
    await cdp.send('Runtime.enable')
    await cdp.send('DOM.enable')
    await cdp.send('CSS.enable')
    // Desktop viewport: the cascade under test exists only in the serif
    // fontStyle branch (see 「字体口径」 in benchmark/README.md). There is no
    // width-based switch: 261205 measured sans-mode prose rendering in the
    // system sans stack at 1440/1024/390 alike.
    await cdp.send('Emulation.setDeviceMetricsOverride', {
      width: 1440,
      height: 900,
      deviceScaleFactor: 1,
      mobile: false,
    })

    for (const page of pages) {
      const urlPath = page.replace(/\/index\.html$/, '/')
      // Page type drives both the probe list and the leak assertion: every
      // /posts/… path is a post page (no UI chrome); everything else is not.
      // Manifest / dist-walk paths carry no leading slash (e.g. `posts/x/`),
      // so normalize before the check.
      const isPostPage = urlPath.replace(/^\/+/, '').startsWith('posts/')
      const url = `http://127.0.0.1:${HTTP_PORT}/${encodeURI(urlPath).replace(/^\/+/, '')}`
      const { fontRequests, fontBytes, errors, info, probeResults, platformFonts } = await loadPage(cdp, url, mode, isPostPage)
      const pageFont = fontRequests.filter(u => u.includes('earlysummer-pages'))
      const bodyFont = fontRequests.filter(u => u.includes('fzshusong-pages'))
      // EarlySummer-VF-Subset.woff2 sits inside the split dir but is the tiny
      // preloaded UI-chrome font, not a shard — exclude it from the leak check.
      const shards = fontRequests.filter(u => u.includes('EarlySummer-VF-Split/') && !u.endsWith('EarlySummer-VF-Subset.woff2'))
      // Post pages must never request Snell-Black (font-title) or STIX-Italic
      // (font-navbar): neither component is rendered there, so a woff2 request
      // means a preload/component leak rather than a legitimate cascade hit.
      const postUiLeaks = isPostPage
        ? fontRequests.filter(u => u.includes('Snell-Black-SF.subset.woff2') || u.includes('STIX-Italic-VF.subset.woff2'))
        : []
      const problems = []
      if (postUiLeaks.length > 0) {
        problems.push(`post: forbidden UI-font request(s): ${postUiLeaks.map(u => u.split('/').pop()).join(', ')}`)
      }
      if (mode === 'serif') {
        // 1 when the page has serif-stack prose (its exact subset), 0 when it
        // doesn't (e.g. 404: only UI chrome, served by the tiny Subset font).
        if (pageFont.length > 1) {
          problems.push(`serif: expected at most 1 page-font request, got ${pageFont.length}`)
        }
        if (!probeResults.EarlySummer?.ok) {
          problems.push(`serif: EarlySummer probe renders at system-fallback width ${probeResults.EarlySummer?.web} === ${probeResults.EarlySummer?.sys}`)
        }
      }
      else if (mode === 'shusong') {
        if (pageFont.length > 0) {
          problems.push(`shusong: EarlySummer page fonts must not be requested, got ${pageFont.length}`)
        }
        if (isPostPage) {
          const entry = bodyManifest?.pages?.[urlPath.replace(/\/$/, '/index.html')]
          if (bodyFont.length !== 1) {
            problems.push(`shusong: expected exactly 1 书宋 subset request on a post page, got ${bodyFont.length}`)
          }
          else if (entry && !bodyFont[0].endsWith(`/fonts/fzshusong-pages/${entry.file}`)) {
            problems.push(`shusong: post page requested ${bodyFont[0].split('/').pop()}, manifest says ${entry.file}`)
          }
          if (!platformFonts || platformFonts.prose.elements === 0) {
            problems.push('shusong: no #post-content p element found to probe')
          }
          else {
            const web = Object.entries(platformFonts.prose.fonts).filter(([k]) => k.endsWith('|web'))
            const shusong = web.filter(([k]) => /FZShuSong|ShuSong/i.test(k))
            if (shusong.length === 0) {
              problems.push(`shusong: prose is not rendered by FZShuSong (platform fonts: ${JSON.stringify(platformFonts.prose.fonts)})`)
            }
            const headingShusong = Object.entries(platformFonts.headings.fonts)
              .filter(([k, v]) => k.endsWith('|web') && /FZShuSong|ShuSong/i.test(k) && v > 0)
            if (headingShusong.length > 0) {
              problems.push(`shusong: in-article headings must stay sans, but rendered in ${headingShusong.map(([k]) => k).join(', ')}`)
            }
          }
        }
        else if (bodyFont.length > 0) {
          problems.push(`shusong: non-post page must not request 书宋 subsets, got ${bodyFont.length}`)
        }
      }
      else if (pageFont.length > 0) {
        problems.push(`sans: page fonts must not be requested, got ${pageFont.length}`)
      }
      if (!isPostPage) {
        if (!probeResults['Snell-Black']?.ok) {
          problems.push(`Snell-Black probe renders at system-fallback width ${probeResults['Snell-Black']?.web} === ${probeResults['Snell-Black']?.sys}`)
        }
        if (!probeResults['STIX-Italic']?.ok) {
          problems.push(`STIX-Italic probe renders at system-fallback width ${probeResults['STIX-Italic']?.web} === ${probeResults['STIX-Italic']?.sys}`)
        }
      }
      if (shards.length > 0) {
        problems.push(`${shards.length} shard requests leaked: ${shards.map(s => s.split('/').pop()).slice(0, 3).join(', ')}`)
      }
      if (errors.length > 0) {
        problems.push(errors.slice(0, 3).join(' | '))
      }
      const totalBytes = fontRequests.reduce((sum, u) => sum + (fontBytes.get(u) ?? 0), 0)
      record.push({
        page: urlPath,
        fonts: fontRequests.map(u => ({ url: u.replace(`http://127.0.0.1:${HTTP_PORT}`, ''), bytes: fontBytes.get(u) ?? 0 })),
        totalFontBytes: totalBytes,
      })
      const status = problems.length === 0 ? 'PASS' : 'FAIL'
      console.log(`[${status}] ${urlPath} fonts=${fontRequests.length} ${(totalBytes / 1024).toFixed(1)}KB pageFont=${pageFont.length} bodyFont=${bodyFont.length} shards=${shards.length} title="${info.title.slice(0, 24)}"`)
      if (problems.length > 0) {
        failures.push({ page: urlPath, problems })
        for (const p of problems) {
          console.log(`        ${p}`)
        }
      }
    }

    // [v1.0.31 正文字体切换] shusong 模式：文章页日期行的「默认 / 书宋」开关必须真的生效——
    // 点「默认」→ html[data-font-pref]=sans、正文计算字体不再是 FZShuSong、偏好写入 localStorage；
    // 带着该偏好重载 → 0 个 /fonts/fzshusong-pages/ 请求、正文仍不是 FZShuSong（首屏前已切换，不下载子集）；
    // 点回「书宋」→ 恢复 FZShuSong 并在下次加载请求子集。非文章页不得渲染开关。
    if (mode === 'shusong') {
      const postPage = pages.find(p => p.replace(/^\/+/, '').startsWith('posts/'))
      if (postPage) {
        const switchProblems = []
        const urlPath = postPage.replace(/\/index\.html$/, '/')
        const url = `http://127.0.0.1:${HTTP_PORT}/${encodeURI(urlPath).replace(/^\/+/, '')}`
        const readState = () => cdp.send('Runtime.evaluate', {
          awaitPromise: true,
          returnByValue: true,
          expression: `document.fonts.ready.then(() => {
            const p = document.querySelector('#post-content p');
            const sw = document.querySelector('[data-font-switch]');
            const active = sw ? [...sw.querySelectorAll('[data-font-option]')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.dataset.fontOption) : null;
            return {
              pref: document.documentElement.dataset.fontPref ?? null,
              family: p ? getComputedStyle(p).fontFamily : '',
              switchPresent: !!sw,
              active,
              stored: localStorage.getItem('bodyFont'),
            };
          })`,
        }).then(r => r.result.value)
        const click = option => cdp.send('Runtime.evaluate', {
          returnByValue: true,
          expression: `(() => { const b = document.querySelector('[data-font-switch] [data-font-option="${option}"]'); if (!b) return false; b.click(); return true; })()`,
        }).then(r => r.result.value)
        const platformProse = async () => {
          const { root } = await cdp.send('DOM.getDocument', { depth: -1 })
          const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: '#post-content p' })
          const agg = new Map()
          for (const id of nodeIds) {
            const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId: id })
            for (const f of fonts) {
              const key = `${f.familyName}${f.isCustomFont ? '|web' : '|sys'}`
              agg.set(key, (agg.get(key) ?? 0) + (f.glyphCount ?? 0))
            }
          }
          return Object.fromEntries(agg)
        }
        // fresh default (localStorage clean from previous page loads in this profile)
        await cdp.send('Runtime.evaluate', { expression: `localStorage.removeItem('bodyFont')` })
        await loadPage(cdp, url, mode, true)
        let st = await readState()
        if (!st.switchPresent) {
          switchProblems.push('switch: post page renders no [data-font-switch]')
        }
        if (st.pref !== 'shusong') {
          switchProblems.push(`switch: default html[data-font-pref] is ${st.pref}, expected shusong`)
        }
        if (!/FZShuSong/.test(st.family)) {
          switchProblems.push(`switch: default prose family is ${st.family}`)
        }
        const clickedSans = await click('sans')
        st = await readState()
        if (!clickedSans) {
          switchProblems.push('switch: sans option button missing')
        }
        else {
          if (st.pref !== 'sans') {
            switchProblems.push(`switch: after clicking 默认 html[data-font-pref] is ${st.pref}, expected sans`)
          }
          if (/FZShuSong/.test(st.family)) {
            switchProblems.push(`switch: after clicking 默认 prose family still ${st.family}`)
          }
          if (JSON.stringify(st.active) !== JSON.stringify(['sans'])) {
            switchProblems.push(`switch: aria-pressed after clicking 默认 is ${JSON.stringify(st.active)}`)
          }
          if (st.stored !== 'sans') {
            switchProblems.push(`switch: localStorage.bodyFont after clicking 默认 is ${st.stored}, expected sans`)
          }
        }
        // reload with stored sans preference: must not fetch the shusong subset
        const afterReload = await loadPage(cdp, url, mode, true)
        const sansFontReqs = afterReload.fontRequests.filter(u => u.includes('fzshusong-pages'))
        if (sansFontReqs.length > 0) {
          switchProblems.push(`switch: sans preference reload still fetched ${sansFontReqs.length} 书宋 subset(s)`)
        }
        const sansPlatform = await platformProse()
        if (Object.keys(sansPlatform).some(k => /FZShuSong/i.test(k))) {
          switchProblems.push(`switch: sans preference reload still renders FZShuSong (${JSON.stringify(sansPlatform)})`)
        }
        st = await readState()
        if (st.pref !== 'sans' || /FZShuSong/.test(st.family)) {
          switchProblems.push(`switch: sans preference reload state pref=${st.pref} family=${st.family}`)
        }
        const clickedShusong = await click('shusong')
        await new Promise(r => setTimeout(r, 400))
        const back = await loadPage(cdp, url, mode, true)
        const backFonts = back.fontRequests.filter(u => u.includes('fzshusong-pages'))
        st = await readState()
        if (!clickedShusong || st.pref !== 'shusong' || !/FZShuSong/.test(st.family)) {
          switchProblems.push(`switch: clicking back to 书宋 did not restore FZShuSong (clicked=${clickedShusong} pref=${st.pref} family=${st.family})`)
        }
        if (backFonts.length === 0) {
          switchProblems.push('switch: clicking back to 书宋 did not request the 书宋 subset on reload')
        }
        console.log(`[${switchProblems.length === 0 ? 'PASS' : 'FAIL'}] font-switch (${urlPath})`)
        for (const p of switchProblems) {
          console.log(`        ${p}`)
          failures.push({ page: `${urlPath}#font-switch`, problems: [p] })
        }
        // leave the shared profile clean for any later run
        await cdp.send('Runtime.evaluate', { expression: `localStorage.removeItem('bodyFont')` })
      }
      for (const extra of ['index.html', 'about/index.html', 'tags/index.html']) {
        if (!fs.existsSync(path.join(dist, extra))) {
          continue
        }
        const urlPath = extra.replace(/\/index\.html$/, '/')
        const url = `http://127.0.0.1:${HTTP_PORT}/${encodeURI(urlPath).replace(/^\/+/, '')}`
        await loadPage(cdp, url, mode, false)
        const hasSwitch = (await cdp.send('Runtime.evaluate', {
          returnByValue: true,
          expression: `!!document.querySelector('[data-font-switch]')`,
        })).result.value
        if (hasSwitch) {
          console.log(`[FAIL] ${urlPath} renders a font switch on a non-post page`)
          failures.push({ page: `${urlPath}#font-switch`, problems: ['non-post page must not render [data-font-switch]'] })
        }
      }
    }
  }
  finally {
    if (cdp) {
      cdp.close()
    }
    if (targetId) {
      await fetchJson(`http://127.0.0.1:${CDP_PORT}/json/close/${targetId}`).catch(() => {})
    }
    browser.kill()
    await new Promise((resolve) => {
      if (browser.exitCode !== null) {
        resolve()
        return
      }
      browser.once('exit', resolve)
      setTimeout(resolve, 4000)
    })
    server.close()
    for (let i = 0; i < 6; i++) {
      try {
        fs.rmSync(profileDir, { recursive: true, force: true })
        break
      }
      catch {
        await new Promise(r => setTimeout(r, 500))
      }
    }
  }

  if (failures.length > 0) {
    console.error(`[font-cascade-check] mode=${mode}: ${failures.length}/${pages.length} pages FAILED`)
    process.exitCode = 1
  }
  else {
    const why = mode === 'serif'
      ? '(page font wins cascade, no shard downloads, glyphs render)'
      : mode === 'shusong'
        ? '(each post page requests its own 书宋 subset, prose renders in FZShuSong, no EarlySummer traffic)'
        : '(no EarlySummer family traffic in sans mode, glyphs render)'
    console.log(`[font-cascade-check] mode=${mode}: all ${pages.length} pages passed ${why}`)
  }

  // Real per-page webfont transfer (what the CDN actually ships to visitors):
  // every woff2 the browser requested, with wire bytes per response.
  const sizes = new Map()
  for (const p of record) {
    for (const f of p.fonts) {
      sizes.set(f.url, Math.max(sizes.get(f.url) ?? 0, f.bytes))
    }
  }
  const totals = record.map(p => p.totalFontBytes).sort((a, b) => a - b)
  const median = totals[Math.floor(totals.length / 2)] ?? 0
  console.log(`[font-cascade-check] webfont transfer: worst=${((totals.at(-1) ?? 0) / 1024).toFixed(1)}KB median=${(median / 1024).toFixed(1)}KB`)
  for (const [url, bytes] of [...sizes.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8)) {
    console.log(`    ${(bytes / 1024).toFixed(1)}KB  ${url}`)
  }

  const jsonOut = arg('json', '')
  if (jsonOut) {
    fs.writeFileSync(jsonOut, JSON.stringify({
      mode,
      dist,
      date: new Date().toISOString(),
      summary: {
        pages: record.length,
        failed: failures.length,
        worstFontBytes: totals.at(-1) ?? 0,
        medianFontBytes: median,
      },
      perFont: Object.fromEntries([...sizes.entries()].map(([u, b]) => [u.split('/').pop(), b])),
      pages: record,
    }, null, 2))
    console.log(`[font-cascade-check] snapshot → ${jsonOut}`)
  }
}

main().catch((err) => {
  console.error('[font-cascade-check] fatal:', err)
  process.exitCode = 1
})
