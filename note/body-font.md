# 文章正文方正书宋（v1.0.30）

文章正文（`#post-content` 里的段落文字）自 v1.0.30 起默认使用**方正书宋简体**（FZShuSong-Z01S v5.30）。
每个文章页在构建末尾被注入一条只含该页正文用字的 `@font-face`（`<style data-body-font>`），
浏览器每篇文章只下载自己的子集（261216 实测：中位 100.4 KB、最长 324.8 KB）。
v1.0.31 起文章页日期行右侧有「默认 / 书宋」开关，读者可切回系统无衬线（见下文「读者切换」）。

正文模式由 `src/config.ts` 的 `themeConfig.global.fontStyle` 三选一：

| 值 | 正文 | 用途 |
| --- | --- | --- |
| `shusong`（**当前默认**，v1.0.30 起） | 文章正文方正书宋（按页子集）；文内小标题、代码、版权、标签仍是 sans | 阅读页书名号内那种宋体书页感 |
| `sans` | 系统无衬线（页面最轻，零正文字体请求） | v1.0.29 及之前的默认 |
| `serif` | EarlySummer 衬线（整站正文，47 分片 / 按页子集） | 旧实验模式，行为不变 |

## 范围：只换文章正文

- **换**：`#post-content` 里由书宋渲染的正文文字——`p`、`blockquote`、`li`、`table` 等。
  加粗（`strong`）仍是同一 FZShuSong（伪粗，方正书宋只有 400 单字重）。
- **不换**：文章大标题、署名行、日期、TOC、文内小标题（`h1–h6`，`markdown.css` 重置回 sans，中文书刊
  「黑体标题 + 宋体正文」惯例）、`pre`/`code`/`kbd`/`samp`（等宽字体）、`.no-heti` 子树（标签列表、
  TOC 链接）、文章末尾版权块、站点其余页面。`<html>` 的字体仍是 `font-sans`（`Layout.astro`），
  shusong 模式只在 `#post-content` 上挂 `font-shusong`。
- 缺字（方正书宋本身没有的码点）回退到字体栈下一项：`Songti SC → STSong → SimSun →
  Noto Serif CJK SC → Source Han Serif SC → serif`（`uno.config.ts` 的 `fontFamily.shusong`）。
  261216 全站 23 篇文章共缺 15 个字符（`•❤〇們別媜愛時査歡爾牗窣窸缊`），分布见 manifest 的 `missing` 字段。

## 怎么做的

```
pnpm build                → dist/**.html（未注入）
pnpm gen:bodyfonts        → 读 dist 各文章页 #post-content 正文用字 → 写子集 + manifest（入库）
pnpm build                → astro build → apply-lqip → apply-page-fonts → apply-body-font（注入）→ optimize-dist
```

1. **抽正文用字**（`scripts/apply-body-font.mjs` 的 `bodyText()`）：用 `node-html-parser` 解析
   `#post-content`，遇到 `#post-copyright` 停（其后是装饰线与标签列表，属站点界面）；跳过
   `h1–h6/pre/code/kbd/samp/script/style/svg/template/noscript` 与 `.no-heti`/`.katex` 子树。
   文本实体由解析器解码（`&amp;` → `&`）。每页文字末尾补一个 U+0020，保证西文词间空格不缺。
2. **生成子集**（`scripts/gen-body-fonts.py` + fontTools + brotli）：每页一次全新 `TTFont`，
   `flavor=woff2`、保留微调指令（hinting）、`name_IDs=['*']`、`notdef_glyph`、`recommended_glyphs`，
   丢掉 `vhea/vmtx/VDMX/DSIG`（浏览器用不到，省约 0.1%）。文件名 `sha256(woff2)[:16].woff2`，
   内容寻址；`recalcTimestamp=False` 保证两次生成字节完全一致（261216 实测两次生成整目录 sha256
   一致、第二次 `removed 0 stale files`）。子集 cmap 允许比请求多出少量 GSUB 布局闭包字形
   （源字体有 `vert` 竖排特性，如收了 `（` 会带入 `）`；仅「红玫瑰与白玫瑰」多 2 个），
   自检只要求请求码位一个不少。
3. **入库**：`public/fonts/fzshusong-pages/*.woff2` 与 `manifest.json` **提交进仓库**（与
   EarlySummer 页面子集不同——那份是 `.gitignore` 的本地产物）。这样 CI 与部署只跑 Node 注入器，
   不需要 Python / fontTools。源字体 `scripts/data/FZSSJW.ttf` 3,081,292 B **不入库**
   （`.gitignore` 第 41–43 行）；manifest 记录源字体名/版本/sha256，换源字体时据此追溯。
4. **构建末尾注入**（`scripts/apply-body-font.mjs`，`pnpm build` 链里位于
   `apply-page-fonts.mjs` 之后、`optimize-dist.mjs` 之前）：给每个文章页在**最后一个** `</head>`
   前插入：

   ```html
   <style data-body-font>@font-face{font-family:"FZShuSong";src:url("/fonts/fzshusong-pages/<hash>.woff2")format("woff2");font-display:swap;}</style>
   ```

   其余文件（manifest.json、README.md）从 `dist/fonts/fzshusong-pages/` 删除，不随站部署。
   `fontStyle !== 'shusong'` 时不注入，并把 public 拷进 dist 的整个字体目录删掉
   （`fontStyle=sans — removed 24 unreferenced body fonts from dist (-2.94MB deploy weight)`）。
   注入幂等（页面已有 `data-body-font` 则跳过）；不回退 `sans`/`serif` 模式任何行为。
5. **一致性核对**（`pnpm check:bodyfonts` / `run-all --assert`）：逐页比对 4 件事——
   manifest 有条目、dist 里字体文件存在、当前页面正文 `textHash` 与 manifest 一致（没改过文章）、
   `<style data-body-font>` 指向的正是 manifest 里那个文件。状态枚举 `ok | stale | missing |
   unlisted | not-injected | no-content`；`run-all --assert` 在 shusong 模式下要求全部文章页 `ok`
   （任何 `stale/missing/unlisted/not-injected` 都判红线）。

## 读者切换（v1.0.31）

文章页日期行右侧的「默认 / 书宋」两态开关（`src/components/Widgets/FontSwitch.astro`）只在
`fontStyle === 'shusong'` 时渲染；`sans` / `serif` 模式没有两种正文形态可切，不渲染。

- **状态**：`localStorage['bodyFont']` 取 `sans` | `shusong`，缺省 `shusong`（站点默认书宋）；
  同时写到 `html[data-font-pref]`。`Head.astro` 的同步内联脚本在首屏渲染前写入该属性
  （`astro:before-swap` 也在新文档上执行），所以选了「默认」的访客**不会下载书宋子集**。
- **CSS**：`markdown.css` 的 `html[data-font-pref="sans"] #post-content.font-shusong { --at-apply: 'font-sans' }`
  覆盖默认的书宋栈——DOM 上的 `font-shusong` 类不删，切换即时生效、不重建页面；未选过的访客
  没有该属性，维持书宋默认。开关视觉激活态也由 `html[data-font-pref]` 的 CSS 决定，`aria-pressed`
  由组件脚本同步（点击写偏好 + 同步；`astro:page-load` 对齐新 DOM）。
- **无障碍 / 打印**：`role="group" aria-label="正文字体"`、两个 `<button type="button" aria-pressed>`，
  Tab 可达、Enter/Space 可切、复用全站 `:focus-visible` 2px 轮廓；`@media print` 下 `.font-switch { display: none }`。
  对比度（`scripts/paper-contrast.mjs` 两条令牌）：未选中 `c-secondary/85` on `bg-secondary/5`、
  选中 `c-primary` on `bg-secondary/15 × /5`，纯纸 / 纸纹最坏浅色 5.57/5.14 与 9.64/8.74、
  暗色 5.87/5.19 与 8.85/7.68，均过 4.5。
- **门禁**：`benchmark/font-cascade-check.mjs` 的 `font-switch` 断言：默认 = 书宋且 CDP 平台字体是
  FZShuSong；点「默认」后 `data-font-pref=sans`、正文不再是 FZShuSong、`aria-pressed`/`localStorage`
  同步；带 sans 偏好重载 **0 个 `/fonts/fzshusong-pages/` 请求**且 CDP 无 FZShuSong；点回「书宋」
  恢复并在重载时请求子集；非文章页（index / about / tags）不得渲染开关。
- **代价**（v1030 → v1031 快照）：文章页 HTML 原始 +1,680 B / gzip +640 B（开关脚本 701 B、
  `Head.astro` 内联脚本增量、markup 314 B）、首页 HTML gzip +254 B、全站 CSS gzip +180 B；
  page-weight 中位 66,612 → 67,302 B；部署 6,573,244 → 6,626,510 B（132 文件不变）；书宋子集流量不变。

## 改文章 / 换字体 / 调模式之后

| 做了什么 | 必跑 | 说明 |
| --- | --- | --- |
| 改任何一篇正文、增删文章 | `pnpm build && pnpm gen:bodyfonts && pnpm build` | `gen:bodyfonts` 读 dist，生成完要再 build 一次让注入用上新 manifest；漏了会看到 `stale=N` 或 `unlisted=N` 并注入不上，正文回退系统宋体 |
| 换源字体 | 放 `scripts/data/FZSSJW.ttf` 后同上 | manifest 的 `source.sha256` 记下源；同时更新本文档出处 |
| 切回 sans / serif | 改 `src/config.ts` `fontStyle` 后 `pnpm build` | 自动清理 dist 里的书宋子集；`font-cascade-check` 按模式断言 |
| 改字体栈回退顺序 | `uno.config.ts` 的 `fontFamily.shusong` | 只影响缺字时的回退，不影响子集大小 |
| 改正文范围规则 | `scripts/apply-body-font.mjs` 的 `DROP_TAGS` / 正文抽取 | 改完必须 `pnpm gen:bodyfonts && pnpm build`，否则 `textHash` 全部 stale 被门禁拦下 |

自检命令（不依赖浏览器）：

```bash
pnpm build && pnpm gen:bodyfonts && pnpm build
pnpm check:bodyfonts                        # 23/23 post pages ok, min=24.3KB median=100.4KB max=324.8KB
node benchmark/run-all.mjs --label=v1030 --assert
node benchmark/font-cascade-check.mjs       # 真浏览器：26 页全过（23 文章页各 1 个书宋子集 + 3 个非文章页 0 个）
```

## 出处与授权

- 字体：方正书宋简体 `FZShuSong-Z01S` v5.30，`scripts/data/FZSSJW.ttf` 3,081,292 B，sha256
  `b5e4a745d7132abc8bbc482c3c096d30ef4c36fe3260a630fc12cfb1639e675`，name 表 nameID 0
  `Copyright(c) Beijing Founder Electronics Co.,Ltd.2015`，8,112 字形 / 8,104 码位。
- 来源：本机已安装的必剪（Bilibili）自带字体文件 `C:\Users\gy\AppData\Local\BcutBilibili\Font\FZSSJW.ttf`
  的副本，**不入库**。
- 授权：用户 261216 明确「不需要授权」（并附「方正书宋是方正 5 大免费可商用字体之一」截图）。
  方正字库官网字体页 <https://www.foundertype.com/index.php/FontInfo/index/id/151> 写明
  「仅商业发布范围使用，可下载直接使用无需获得书面授权」。官网 CDN 直链因登录/会员限制只拿到
  151 字形预览片（32,164 B）；字体天下搜索页（id 31537398849，方正书宋简体）下载接口返回
  `FontDownloadDisabled`。若将来换源字体，按上面校验步骤更新 manifest 的 `source`。

## 代价与验收（261216，v1.0.30 代码树）

- **访客侧**：文章页每页一个额外请求，gzip 中位 **+117,955 B**（min 39,962 / max 347,733），
  逐页 wire 差中位 **+100.8 KB**；仅文章页，非文章页零变化（wire 差中位 0，中位 125.5 KB）。
  子集走 `/fonts/*` 30 天缓存（`edgeone.json`），回访不重下。`page-weight` 已把 `data-body-font`
  计入每页权重：文章页 gzip 中位 151,274 B（改前 46,518），全站中位 66,612 B（改前 54,105）；
  最大页 415,613 B（红玫瑰与白玫瑰）。
- **时序**：同构建配对开关（拦截书宋子集）23 篇文章页，FCP / LCP 差中位 **0 ms**、CLS 全 0
  （`font-display: swap` + 中西文宽度 1em，不跳版）；page-timing 开关两组（44 共享页）本地
  FCP 中位同为 48 ms，wire 125.6 → 168.7 KB。真实网络 Slow 4G 预估 FCP +221 ms（中位页）。
- **部署**：dist 3,489,032 B / 109 文件（v1029）→ **6,573,244 B / 132 文件**（+23 个子集；
  部署卫生观察项，不计访客成绩）；sans 反向构建 3,489,385 B / 109 文件（书宋子集与 EarlySummer
  页面字体都被清掉），shusong 相对 sans 多出来的只有 4,715 B HTML（23 条 `<style data-body-font>`）
  + 3,079,144 B 字体、+23 个文件。
- **CSS**：相对 v1.0.29 的 CSS 足迹 58,552 → 58,905 B（gzip 13,151 → 13,329 B，+178 B）：
  Layout 36,451 → 36,555 B（`.font-shusong` 规则 104 B）、markdown 9,690 → 9,939 B
  （`#post-content.font-shusong` 标题重置规则 249 B）、extension 不变 12,411 B。
- **渲染**：Chrome 156 CDP `CSS.getPlatformFontsForNode` 实测——`#post-content p` 正文
  `FZShuSong-Z01S(网页字体)`；文内 `h2` 为 `Microsoft YaHei UI(系统)`；`strong` 46 字形仍是
  FZShuSong；文末标签 Microsoft YaHei UI；署名行 SimSun + EarlySummer + Snell；代码块无。SPA
  首页 → 文章仍生效；拦截字体请求时回退 SimSun、无横向溢出、无真错误。
- **诚实边界**：只在 Windows + Chrome 156 实测；其他平台回退栈未逐一验证（macOS 落到 Songti SC，
  Linux 落到 Noto Serif CJK / Source Han Serif 或系统 serif）。缺字 15 个只在 7 篇文章出现，
  回退到系统宋体（同一字宽，不跳版）。加粗是伪粗，不是真粗体字重。
