# v1.0.29 纸质感背景性能实测（2026-12-15，终版）

> 口径先分清：**访客加载**（每页引用资产字节与浏览器真实计时）与**部署卫生**（dist 上传/存储体积，
> 不计访客成绩）分开记。本版本是「用毫秒换观感」的有意取舍：纹理与光层全部内联 CSS、零新增请求，
> 但每页传输、本地渲染时间和 GPU 进程内存都有可测的小幅上升，逐项如实记录如下。
>
> 数据源（终版代码树，git `e68ae4c`，2026-12-15）：
> - 字节：`benchmark/results/paper-before.json`（改前基线，标签 `paper-before`）与
>   `benchmark/results/v1029.json`（终版，标签 `v1029`），均为 45 页；
> - 计时：三组同工具同参数（page-timing，localhost 静态服务器 + 无头 Chrome，缓存禁用，44 共享页）——
>   **A** 无纸纹代码 `v1029-timing-paper-before.json`；**B** 纸纹代码在、`paper: false` 关闭
>   `v1029-timing-paper-off.json`；**C** 终版开启 `v1029-timing-after.json`（B、C 在终版代码树上同时段采样）；
> - 内存：第 5 节，主会话用独立脚本实测，脚本未入库。

## 一、CSS 体积（paper.css + paper-tiles.css 并入 Layout css）

| 文件 | 改前（基线） | 终版 | 变化 |
| --- | --- | --- | --- |
| Layout（全局） | `Layout.Srjb-e2n.css` 35,655 B / gzip 7,728 B | `Layout.4SgydG0v.css` 40,953 B / gzip 8,980 B | **+5,298 B / gzip +1,252 B**（paper.css 7,380 B + paper-tiles.css 3,466 B 压缩后） |
| extension | 12,411 B / gzip 3,014 B | 同 hash 不变 | 0 |
| markdown | 9,690 B / gzip 2,209 B | 9,690 B / gzip 2,210 B | raw 0（新增注释被压缩器剥除，.85→.86 等宽）；gzip +1 B |

- 全站 CSS 足迹（page-weight 口径，三个文件）：57,756 → 63,054 B raw（+5,298）、12,921 → 14,214 B gz（+1,293）。
- 增量随 `/_astro/*` immutable 缓存走：首访约 +1.3KB gzip，回访与跨页导航零重复下载。
- **开关与字节的关系**：`paper: false` 时 Layout CSS 与开启时逐字节相同——`global.paper` 只控制 `<html>`
  是否挂 `paper` 类，CSS 的 `@import` 是无条件的。关掉开关省的是渲染与内存，不省下载。
- 复现：`ls -la dist/_astro/*.css` + `gzip -9 -c <file> | wc -c`。

## 二、page-weight（每页引用资产）

| 指标 | paper-before | v1029（终版） | 变化 |
| --- | --- | --- | --- |
| 每页中位数（gzip） | 53,861 B | 55,166 B | **+1,305 B（+2.4%）** |
| 每页中位数（原始） | 114,235 B | 119,538 B | +5,303 B |
| 最大页（gzip） | 82,440 B（posts/红玫瑰与白玫瑰） | 83,740 B（同页） | +1,300 B |
| HTML 本身（gzip，抽 tags/朱自清） | 7,732 B | 7,746 B | +14 B（`class="paper"`） |
| 每页 CSS 引用（gzip，同页） | 7,742 B | 9,034 B | +1,292 B（其余增量即此项） |
| JS / 字体（gzip，同页） | 5,871 / 32,600 B | 同前 | 0 |
| 部署总量 / 文件数 | 3,473,195 B / 107 | 3,478,718 B / 107 | +5,523 B（+0.16%）/ 0（部署卫生观察项） |
| font-traffic 最小覆盖率 | 95.8% | 95.8% | 0（红线 ≥95%） |
| 死重探针 | none flagged | none flagged | 0 |

中位增量（+1,305 B）≈ CSS gzip 增量（+1,292 B）+ HTML 的 class 增量（+14 B），逐字节对得上。
原始字节与 gzip 中位数由两份快照的 `pages` 逐页求和后取中位数得出。

## 三、page-timing 三组归因（44 共享页，同一工具同一参数）

三组对比（`node benchmark/compare-timing.mjs --old=… --new=…`）。B、C 两组在终版代码树上同时段各采一次，
A 是几小时前在无纸纹代码的构建上采的：

| 指标 | A 无纸纹代码 | B 代码在、开关关 | C 终版开启 |
| --- | --- | --- | --- |
| FCP 中位数（本地） | 48 ms | 52 ms | **76 ms** |
| LCP 中位数（本地） | 48 ms | 52 ms | **76 ms** |
| 最差 LCP | 264 ms（optimism-and-pessimism 页） | 276 ms（posts/红玫瑰与白玫瑰） | 272 ms（optimism-and-pessimism 页） |
| wire@load 中位数 | 115.6 KB | 120.8 KB | 120.8 KB |
| 预估 FCP @400kbps | 2,415 ms | 2,526 ms | 2,550 ms |
| 预估 FCP @Slow 4G | 640 ms | 670 ms | 694 ms |
| 预估 FCP @4G | 166 ms | 176 ms | 200 ms |

归因：

- **B→C（纹理光栅化的影响）**：wire 完全相同，FCP / LCP 中位数 52 → 76 ms（**+24 ms**）。这是纹理层 + fixed
  光层的合成 / 光栅化成本，是全文最稳的一个数：时序工具的刻度是 4ms，这个差值在三个时段的三次对照里都是 6 个刻度
  （48 → 72、48 → 72、52 → 76）。快网预估 FCP 涨幅最大（@4G +13.6%），因为传输成本在快网几乎归零、渲染成本占比放大。
- **A→B（多出的 CSS 字节的影响）**：同批采样时 FCP 中位数 48 → 48 ms，字节增量不拖慢本地渲染；跨时段复采的 B 是
  52 ms，与 C 同时上移了一个刻度（load 事件中位数也从 44 ms 漂到 47~54 ms），属机器状态漂移，不是字节造成的。
  代价在传输侧：wire +5.2 KB（不压缩口径），慢网预估 FCP +3~6%。
- **A→C（总影响）**：FCP / LCP 中位数 48 → 76 ms（其中 24 ms 来自光栅化、4 ms 是跨时段漂移）、wire +5.2 KB、
  慢网预估 FCP +5.6%（400kbps）/ +8.4%（Slow 4G）/ +20.5%（4G）。
- 纹理从 `html` 挪到 `body`（第 5 节的内存优化）没有改变这个结论：挪动前后的 C 组 FCP 中位数都是同一刻度。
- 红线：`--assert=v1028` 基线漂移门禁通过——每页中位 ×1.024、最大页 ×1.016、部署总量 ×1.002，全部低于
  ×1.15 / ×1.25 / ×1.5 容差（`[assert] all red lines hold (vs baseline v1028)`）；绝对红线（覆盖率、
  LQIP、死重、清扫）全过。
- 终版截图会话（`home/post/about/404 × light/dark × desktop/mobile`）共 16 次页面加载，0 console / page 错误。

## 四、验收汇总（终版代码树，261215—261216）

- `pnpm build` 45 页，`[optimize-dist] sweep: removed 67 unreachable assets (20 _astro, 47 fonts) (-4.18MB)` 与改前逐字相同；
- `pnpm lint` exit 0；`pnpm check` 0 errors / 0 warnings / 2 hints；
- `node scripts/paper-contrast.mjs`：`[paper-contrast] all tokens pass`（浅色 7 + 暗色 7 令牌 × 纯纸/最坏两口径）；
- `node scripts/gen-paper-texture.mjs` 幂等：重写前后 md5 一致（`5bce61e8bb5236d317c8d81ee9f3f55b`，3,466 B）；
  提交后重跑生成器再 `git diff --exit-code --stat src/styles/paper-tiles.css` 为空（CI 同名步骤的本地验证）；
- `node benchmark/run-all.mjs --label=v1029 --assert=v1028`：`[v1029] git=e68ae4c pages=45`，
  `[assert] all red lines hold (vs baseline v1028)`；快照 [benchmark/results/v1029.json](../../benchmark/results/v1029.json)，
  基线 [benchmark/results/paper-before.json](../../benchmark/results/paper-before.json)；
- `node benchmark/font-cascade-check.mjs --sample=8`：全部 PASS，webfont worst 32.4KB / 文章页 15.0KB，与改前一致；
- 产物：feTurbulence 2 处、feGaussianBlur 2 处（均在 Layout css）；带 `class="paper` 的 HTML 45/45；
- design audit（`audit.mjs <url> --project`，1440 与 390 两档）：首页、关于页 0 项必改；文章页 1 项 `cjkBreak`
  （正文链接的 `cjk:break-all`）是主题初始提交就有的规则，本分支未动，属既有项。背景带纹理后该工具算不了文字
  对比度（提示 check on the screenshot），对比度改由 `paper-contrast.mjs` 的「最坏局部」口径把关。

## 五、GPU 进程内存（新增，261215 实测）

纹理让 Chrome 的 GPU 进程多占一块内存，渲染进程不变。这是把纹理从 `html` 挪到 `body` 的原因。

- 环境：本机 Chrome 156.0.8078.80 无头，硬件 GPU（ANGLE D3D11，Intel Arc），同一篇长文（一个陌生女人的来信），
  滚动到底再回顶后读进程树。
- 协议：有 / 无纹理两组交替，每组 6–8 个样本取中位数；每组样本是新上下文，等上一个渲染进程确实退出后再测；
  页面里放一块 256MB 标记内存用来认出本页的渲染进程（无头 Chrome 另有 `--top-chrome-webui` 界面进程和备用
  渲染进程）；比较不同挂法的实验把臂顺序随机化。
- 结果（GPU 进程工作集中位数之差）：

  | 视口 | 纹理挂 `html`（首版） | 纹理挂 `body`（终版） |
  | --- | --- | --- |
  | 1440×900@1 | +51.4 MB | +16.1 MB |
  | 1440×900@2 | +55.9 MB | +16.8 MB |
  | 390×844@3 | +11.4 MB | +6.0 MB |

  终版构建（真实 CSS、不注入样式）复测：1440×900@1 为 +16.5 MB，390×844@3 为 +7.5 MB。

- 只放一层颗粒与放四层一样贵（1440×900@1：+57.5 对 +54.9 MB），根元素上的 CSS 渐变同样触发（+50 MB），
  `background-attachment` 各取值也不省——是「根元素背景带图」的一次性台阶，不是瓦片本身的占用。
  逐层分解：1440×900@1 下瓦片 +53.7 MB、光层 +12.0 MB。
- 未测：真机移动端、Safari / Firefox。

## 六、边界与已知风险

- 本版本访客侧指标小幅变差（字节 +2.4%、本地 FCP +24 ms、GPU 进程内存桌面 +16 MB / 手机尺寸视口 +6~8 MB）
  是换观感的主动选择，不是回归事故；三组归因已把代价拆开——关掉 `themeConfig.global.paper` 可即时回收渲染与
  内存成本（字节不回收，见第一节），彻底回收需移除 Layout 的 paper.css import。
- `prefers-contrast: more` 用户自动无纹理（只留纸色），该群体无渲染与内存增量。
- 基线漂移余量：`--assert=<label>` 对每页中位的容差是 ×1.15，本次用掉 0.024；后续写作内容增长照常消耗余量，无结构性影响。
- 时序数字为单机单轮 localhost 实测，绝对值受机器与抖动影响（三组各一次独立采样，最大值的页间波动
  明显大于中位数）；结论以「方向 + 量级 + 三组差分」为准，两份 page-weight 快照为字节级精确证据。
