# benchmark — 站点访客性能基准套件

纯 Node（零依赖）测量脚本，对**已构建的 dist 目录**做只读分析，量化访客侧加载成本。
用于性能优化前后的对比，结果 JSON 存于 `benchmark/results/`，对比报告写入 `note/report/perf/`。

## 用法

```bash
pnpm build                                   # 先构建
pnpm bench                                   # 跑全部基准，结果打印 + 写入 benchmark/results/latest.json
node benchmark/run-all.mjs --label=after     # 自定义标签（同 dist 可多次测量）
node benchmark/run-all.mjs --assert          # 回归门禁：绝对红线断言（CI 在用）
node benchmark/run-all.mjs --assert=r8-final # 追加基线漂移对比（见下「断言门禁」）
node benchmark/font-cascade-check.mjs        # 真浏览器红线门禁（本地 Chrome/Edge，零依赖）
```

## 优化目标（判断成绩的唯一口径）

**性能优化只认访客侧加载成本的改善**：首屏更快、传输更少、渲染更稳。部署产物体积（dist）与
服务器存储占用不算优化成绩，只作附带观察；构建耗时是**项目侧成绩**（影响发布时的等待，与访客
无关），需与访客成本分开记录，不得混进访客性能数字。若某项改动降低了访客下载成本却使 dist
变大，应接受，反之应否决。唯一例外是**死重清理**——dist 里存在但任何页面都不会请求的资产
（sans 模式下的源字体、KaTeX 遗留、不可达 `_astro` 产物）：它不改变访客下载量，属于部署卫生，
不得记为访客性能成绩。

## 指标

| 脚本 | 指标 | 口径 |
|---|---|---|
| `page-weight.mjs` | 每页 HTML/CSS/JS/预加载资源的原始与 gzip 传输体积 | 从 HTML 里解析 `<link>`/`<script src>`/`<img>` 实际引用，以及内联 `<style data-page-font>` / `<style data-body-font>` 引用的每页字体，gzip(9) 近似线上 brotli |
| `font-traffic.mjs` | 每页按 `unicode-range` 会命中的字体分片数与字节数；另有书宋正文口径 | 解析 `src/styles/font.css` + `src/styles/earlysummer-shards.css` 的全部 `@font-face`，提取页面可见文本的字符集逐片匹配；同时解析 `<style data-body-font>` 注入的 `/fonts/fzshusong-pages/` 子集（v1.0.30），单独输出 `bodyFontPages / bodyFontDistinctCount / bodyFontDistinctBytes / worstBodyFontBytes / medianBodyFontBytes / bodyFontMissing`，**不与 EarlySummer 分片字节相加** |
| `deploy-weight.mjs` | dist 部署足迹：总量/分类型/最大文件 + 死重探针 | 只读遍历 dist；死重探针（earlysummerPages/fzshusongPages/originalUiFonts/katexLegacyFonts/orphanAstroAssets/mediaEmbedClosure/sounds）统计「存在于 dist 但任何页面都不会请求」的字节，模式感知（非 serif 下 EarlySummer 页面字体算死重，非 shusong 下书宋子集算死重）；orphanAstroAssets 由 `reachability.mjs` 引用闭包判定；mediaEmbedClosure 从 HTML 引用的 MediaEmbed 入口沿相对 import 求 mermaid 闭包（运行时已停用，必须为 0，`run-all --assert` 已设为红线）。构建清扫后 orphan/mediaEmbed 两项必须为 0。**该指标只看死重与部署卫生，不是访客性能成绩**（见上节） |
| `reachability.mjs` | dist/_astro 资产的文本级引用闭包 | 对每个候选 basename 做全产物文本包含检查（覆盖静态/动态导入、css url()、preload），从 HTML 等非候选引用根传播闭包；optimize-dist 清扫与 deploy-weight 探针共用 |
| `font-cascade-check.mjs` | 真实浏览器中的字体请求级联 | 无头 Chromium/Edge + CDP：逐页加载 dist，断言字体网络请求与渲染来源 |
| `page-timing.mjs` | 每页 FCP / LCP / DCL / load / wire 传输 | CDP 逐页计时（缓存禁用 + 焦点仿真）；wire 双口径区分本页成本与 `prefetchAll` 预取 |
| `compare-timing.mjs` | 两份时序快照的共享页中位数对比 | 含按参考带宽（400kbps / Slow 4G / 4G）估算的真实网络 FCP |

## 字体口径与 fontStyle 模式（重要）

站点 `src/config.ts` 的 `themeConfig.global.fontStyle` 决定正文字体栈，三选一：

- **`shusong`（v1.0.30 起的站点默认）**：文章正文（`#post-content` 段落文字）走方正书宋
  `FZShuSong-Z01S`（`fontFamily.shusong` 栈），文内小标题重置回 sans、代码/版权/标签与站点其余页面不换。
  每篇文章按正文用字生成精确子集（`scripts/gen-body-fonts.py`，`pnpm gen:bodyfonts`），
  `public/fonts/fzshusong-pages/<sha256[:16]>.woff2` + `manifest.json` **入库**；
  `scripts/apply-body-font.mjs` 在构建末尾给每个文章页注入 `<style data-body-font>`（`font-display:swap`）。
  `font-traffic` 的 `bodyFont*` 字段与 `page-weight` 的字体列反映这种真实流量；
  261216 实测 23 篇文章子集中位 100.4KB / 最坏 324.8KB，非文章页零变化。
  新增/改文章后必须 `pnpm build && pnpm gen:bodyfonts && pnpm build`（`check:bodyfonts` 与
  `run-all --assert` 会拦 stale/unlisted）。设计说明见 [note/body-font.md](../note/body-font.md)。
  v1.0.31 起文章页有「默认 / 书宋」运行期切换（`localStorage['bodyFont']` → `html[data-font-pref]`）：
  选「默认」的访客在首屏前就被 CSS 覆盖回 sans，`font-cascade-check` 的 `font-switch` 断言验证其
  重载后 0 个 `/fonts/fzshusong-pages/` 请求、CDP 平台字体无 FZShuSong。
- **`sans`（v1.0.29 及之前的站点默认）**：正文走系统无衬线栈，任何页面都不会请求
  EarlySummer 分片或页面字体；261203 实测每页字体流量 = 2 个预载（Snell-Black 4.4KB +
  Snell-Bold 2.7KB）+ EarlySummer-Subset 12.3KB（导航/副标题/标签分组标题 CJK）+ STIX-Italic
  13.1KB（页脚拉丁文触发），合计 ≈32.5KB/页（v1.0.23 体积；旧记 11.2KB/31.3KB 为 v1.0.16 值）。
  `page-weight.mjs` 只计预载部分。
- **`serif`（`font-serif` = `STIX, EarlySummer, …`）**：正文进入 EarlySummer
  家族——`font-traffic.mjs` 度量的是**这种模式下的分片流量**（若站点切到
  serif 即成为真实流量），`baseline → r1 → r2` 的字体对比数据均属此口径。
  `scripts/apply-page-fonts.mjs` 只在 serif 模式注入页面级子集（`<style
  data-page-font>`，声明在 font.css 之后赢得层叠，浏览器只下载该页精确子集，
  缺字符自动回落分片自愈）。页面字体由 `python scripts/gen-page-fonts.py`
  本地生成，产物不入库（见 `.gitignore`），CI 无 Python 时注入器自动跳过。

## 判定规则（兼容性红线）

- `font-traffic.mjs` 同时输出每页字符覆盖率：优化后任何页面覆盖率**不得低于**优化前；
- woff2 分片与页面子集必须保留变量字体轴（`fvar` 表，生成脚本内建断言），否则粗细渲染回退，视为不兼容；
- `font-cascade-check.mjs` 必须全绿才可发布：
  - serif 模式：每页恰好 1 个 `/fonts/earlysummer-pages/` 请求、0 个
    `EarlySummer-VF-Split/` 分片请求（预载的 11.2KB Subset 除外）、宽度探针证明
    文本由 webfont 渲染而非系统回退；
  - shusong 模式：文章页恰好 1 个 `/fonts/fzshusong-pages/` 请求（且必须是 manifest 里本页那个）、0 个 EarlySummer 页面字体、0 个分片，CDP `CSS.getPlatformFontsForNode` 证明 `#post-content p` 由 FZShuSong 渲染且文内 `h1–h6` 不是，非文章页 0 个书宋请求；文章页必须渲染 `[data-font-switch]` 且 `font-switch` 断言通过（默认书宋 → 点「默认」正文变 sans 且写 `localStorage` → 重载 0 个书宋请求、CDP 无 FZShuSong → 点回「书宋」恢复；非文章页不得有开关）；
  - sans 模式：0 个 EarlySummer 家族请求（页面字体与分片都不该被触碰）；
  - 三种模式：无 console 错误、无 JS 异常。
  探针说明：`document.fonts.check()` 在多 unicode-range 分片的家族上恒为
  false（有未加载分片宣称覆盖即失败），汉字字宽在所有 CJK 字体里都是整 1em
  也无法区分来源，故用页头拉丁字符串 "Guiyuan1111"（每页子集必含）对比
  webfont 与系统 serif 的字宽差异。
- 每次优化轮次：改动前基线 JSON + 改动后 JSON 成对留存，报告必须给出两份数据的逐项对比。

## 断言门禁（--assert）

`run-all.mjs --assert` 在测量后执行回归断言，违规即非零退出（CI 阻断合并）：

- **绝对红线（零容忍，与内容增长无关，CI 长期可用）**：无页面产出；非 serif 构建
  出现 `fonts/earlysummer-pages/`（apply-page-fonts 清理被跳过）；非 shusong 构建出现
  `fonts/fzshusong-pages/`（apply-body-font 清理被跳过）；shusong 构建任一文章页状态不是 `ok`
  （manifest 未列 / 字体缺失 / 文章改后未重跑 `gen:bodyfonts` 致 textHash 不符 / 未注入）；dist 出现
  Snell/STIX 源字体（回流 public）；dist 出现 KaTeX woff/ttf（遗留裁剪被跳过）；
  dist 出现引用闭包外不可达的 `_astro` 资产（optimize-dist 清扫被跳过/失败）；
  font-traffic 最小页覆盖率 < 95%（可见字符无 face 覆盖；shusong 模式下该条不适用，改由逐页 `ok` 把关）；
  本地 `_astro` webp `<img>` 缺内联 `--lqip` 占位样式（apply-lqip 映射查找失败，v1.0.22 起）。
- **基线漂移（`--assert=<label>`，可选）**：对比 `results/<label>.json`——每页
  中位数 > ×1.15、最大值 > ×1.25、部署总量（扣除书宋每页子集字节）> ×1.5 即失败。
  容差刻意宽松，只拦结构性膨胀，不拦正常写作；书宋子集随文章语料增长，不计入漂移分母。

红线设计依据与负向演练记录见
[R8 报告](../note/report/perf/2026-09-30-benchmark-assert-r8.md)。

## 文件

- `run-all.mjs` — 编排器，汇总写入 `results/<label>.json`
- `page-weight.mjs` / `font-traffic.mjs` / `deploy-weight.mjs` — 三个独立可跑的基准（支持 `--json=path` 单独导出）
- `reachability.mjs` — dist/_astro 引用闭包分析（optimize-dist 清扫与 deploy-weight 探针共用）
- `page-timing.mjs` / `compare-timing.mjs` — 真浏览器加载时序基准与快照对比（用法与 v1.0.14
  前后对比实例见 [R10 报告](../note/report/perf/2026-09-30-page-timing-r10.md)）
- `font-cascade-check.mjs` — 真浏览器级联门禁（CDP 驱动本地无头 Chrome/Edge，
  内置一次性静态服务器与桌面视口；serif 模式的字体级联目前只在 desktop 视口下断言，
  261205 实测 sans 模式正文在 1440/1024/390 三档均由系统无衬线（Windows 实测
  Microsoft YaHei UI）渲染，不存在按视口宽度切换正文字体的规则）
- `results/*.json` — 历次测量留档（入库作为证据）
