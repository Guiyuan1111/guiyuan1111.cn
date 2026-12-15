# v1.0.29 纸质感背景性能实测（2026-12-15 — 2026-12-16，实拍瓦片终版）

> 口径先分清：**访客加载**（每页引用资产字节与浏览器真实计时）与**部署卫生**（dist 上传/存储体积，
> 不计访客成绩）分开记。本版本与旧 SVG 版的取舍方向相反：旧版（261215，已否决）零新增请求，但本地
> FCP 中位数 +24 ms、GPU 进程内存 +16 MB；终版（261216）首访多一个请求、多 9.1 KB，换来本地 FCP
> 中位数开关持平（同为一个 4 ms 刻度内的 32 ms）、GPU 进程内存在噪声内、慢网下首屏不等瓦片。
>
> 数据源（终版代码树，git `898ecb8`；瓦片生成与快照重采在 `d60b075`…`4d0fa07`）：
> - 字节：`benchmark/results/paper-before.json`（改前基线，git `460a7a9`）与
>   `benchmark/results/v1029.json`（终版，标签 `v1029`，261216 重采），均为 45 页；
> - 计时：三组同工具同参数（page-timing，localhost 静态服务器 + 无头 Chrome，缓存禁用，44 共享页，
>   工具刻度 4 ms）——**A** 无纸纹代码 `v1029-timing-paper-before.json`（12-15 19:29 采，跨时段仅供参考）；
>   **B** 同一代码树、`paper: false` 关闭 `v1029-timing-paper-off.json`（12-16 01:57）；
>   **C** 终版开启 `v1029-timing-after.json`（12-16 01:51）；
> - 限速与内存：第四节、第五节，261216 主会话临时脚本实测，脚本未入库。

## 一、CSS 体积（旧 SVG 纹理删除，瓦片引用并入 Layout css）

| 文件 | 改前（基线） | 终版 | 变化 |
| --- | --- | --- | --- |
| Layout（全局，`dist/_astro/Layout.CTu96znw.css`） | 35,655 B / `gzip -9` 7,728 B | 36,451 B / 7,960 B | **gzip +232 B** |
| extension / markdown | — | 与改前相同 | 0（两个 CSS 未变） |

- 中间态参照：旧 SVG 版 Layout CSS 是 40,953 B / 8,980 B——终版删掉内联 SVG 纹理与光层后，净增量比旧版小得多。
- 全站 CSS 足迹（page-weight 口径，三个文件）：57,756 → 58,552 B raw、gzip 12,921 → 13,151 B。
- **开关与字节的关系**：`paper: false` 时 `<html>` 不挂 `paper` 类、瓦片不会被请求，但 CSS 仍引用瓦片——关掉开关不省 CSS 字节，省的是请求、渲染与内存。
- 复现：`ls -la dist/_astro/*.css` + `gzip -9 -c <file> | wc -c`。

## 二、page-weight（每页引用资产；不计 CSS `url()` 引用的瓦片）

| 指标 | paper-before（`460a7a9`） | v1029（`898ecb8`） | 变化 |
| --- | --- | --- | --- |
| 每页中位数（gzip） | 53,861 B | 54,105 B | **+244 B（+0.45%）** |
| 每页中位数（原始） | 114,235 B | 115,039 B | +804 B |
| 最大页（gzip） | 82,440 B（posts/红玫瑰与白玫瑰） | 82,678 B（同页） | +238 B |
| HTML 本身（gzip，抽 tags/朱自清） | 7,732 B | 7,747 B | +15 B（`class="paper"`） |
| 每页 CSS 引用（gzip，同页） | 7,742 B | 7,971 B | +229 B |
| 字体 / JS（gzip，同页） | 32,600 / 5,871 B | 同前 | 0 |
| 全站 CSS（三文件合计） | 57,756 B raw / 12,921 B gz | 58,552 B raw / 13,151 B gz | +796 B / +230 B |
| 部署总量 / 文件数 | 3,473,195 B / 107 | 3,489,032 B / 109 | +15,837 B / +2 个文件（部署卫生观察项） |
| font-traffic 最小覆盖率 | 95.8% | 95.8% | 0（红线 ≥95%） |
| 死重探针 | none flagged | none flagged | 0 |

- **page-weight 只统计 HTML 里引用的资产**：两张瓦片是 CSS `url()` 引的，不计入本表——它们的真实传输
  代价见第三节的 wire 字节（首访 +9.1 KB）与第四节的限速实测。
- 增量随 `/_astro/*` immutable 缓存走：回访与跨页导航零重复下载。

## 三、page-timing 三组归因（44 共享页，同一工具同一参数）

三组对比（`node benchmark/compare-timing.mjs --old=… --new=…`）。B、C 在同一代码树上相邻时段采样；
A 是前一天在无纸纹代码的构建上采的，跨时段仅供参考：

| 指标 | A 无纸纹代码 | B 开关关 | C 终版开启 |
| --- | --- | --- | --- |
| FCP 中位数（本地） | 48 ms | 32 ms | 32 ms |
| LCP 中位数（本地） | 48 ms | 32 ms | 32 ms |
| load 中位数 | 43.5 ms | 28 ms | 28 ms |
| 最差 LCP | 264 ms（optimism-and-pessimism 页） | 468 ms（tags/鲁迅） | 336 ms（posts/背影） |
| wire@load 中位数 | 115.6 KB | 116.4 KB | 125.5 KB |
| 预估 FCP @400kbps | 2,415 ms | 2,416 ms | 2,602 ms |
| 预估 FCP @Slow 4G | 640 ms | 628 ms | 675 ms |
| 预估 FCP @4G | 166 ms | 151 ms | 161 ms |

归因：

- **B→C（瓦片的影响）**：wire 每页都多 9.1 KB（逐页差中位 9.10 KB、最小 9.00 KB），正是浅色瓦片；
  FCP / LCP 中位数持平（32 ms → 32 ms）。这是终版最核心的一条：多一个请求没有拖慢本地渲染。
- **本地渲染代价的复测**（同一会话内 C 又复测 5 次）：单独复测两次 FCP 中位数 36、40 ms；交错采样
  （两份构建开 / 关交替各 3 次、中间不重建）开为 34 / 32 / 32 ms、关为 32 / 28 / 32 ms；逐页取三次中位
  后相减，44 页的差中位 0 ms，其中 20 页慢 1~8 个刻度、13 页持平、11 页快。结论：本地渲染代价如果有，
  也在一个 4 ms 刻度上下（旧 SVG 版是 +24 ms）。交错采样的原始快照未入库；复现方法：把开关关闭的构建
  拷到一个目录，`node benchmark/page-timing.mjs --dist=<该目录> --json=<快照>` 与默认 `dist` 交替各跑
  三次，再用 `node benchmark/compare-timing.mjs --old=<关> --new=<开>` 对比。
- **最差 LCP 的页每次都不一样**（264 / 468 / 336 ms 落在不同页），是单次采样抖动，不是纸纹造成的。
- **慢网预估 FCP（B→C @400kbps +186 ms）是按字节比例的模型**：默认所有字节都卡首屏，偏高；瓦片的
  真实时序见第四节限速实测。
- 红线：`node benchmark/run-all.mjs --label=v1029 --assert=v1028` → `[v1029] git=898ecb8 pages=45`、
  `[assert] all red lines hold (vs baseline v1028)`；快照 [benchmark/results/v1029.json](../../../benchmark/results/v1029.json)。

## 四、限速实测：慢网下首屏是否被瓦片推迟（261216 主会话临时脚本实测，脚本未入库）

CDP 限速 + 缓存禁用，每臂 8 个样本、开 / 关交错。静态服务器不压缩 HTML，绝对值偏慢，只看开 / 关之差。
**结论先行：首屏不等瓦片——32 个开启样本里，瓦片全部在 FCP 之后才到。**

| 档位 | 页面 | 开 FCP 中位 | 关 FCP 中位 | 开 − 关 | 瓦片到达中位（开） |
| --- | --- | --- | --- | --- | --- |
| 400kbps / RTT 80ms | 首页 | 3,430 ms | 3,444 ms | −14 ms | 3,897 ms |
| 400kbps / RTT 80ms | 文章页 | 2,594 ms | 2,590 ms | +4 ms | 2,820 ms |
| 1.6Mbps / RTT 40ms | 首页 | 932 ms | 932 ms | 0 ms | 1,070 ms |
| 1.6Mbps / RTT 40ms | 文章页 | 752 ms | 746 ms | +6 ms | 785 ms |

- FCP 跟着 CSS 完成时刻走——本机 Chrome 156 里 `body` 的背景瓦片不阻塞首次绘制（其它内核未测）。
  真实代价是首访总传输多 9.1 KB、颗粒晚 0.03~0.47 秒出现；瓦片到达前页面是纯纸色（瓦片均值 = 纸色），不会闪色。
- LCP 中位数开 / 关相差不超过 6 ms（3560 / 3562、2594 / 2590、962 / 958、752 / 746 ms）。

## 五、GPU 进程内存（261216 主会话临时脚本实测，脚本未入库）

- 协议：每臂 8 个样本、臂顺序随机、256MB 标记认本页渲染进程、取中位数之差。
- 结果（瓦片挂 `body`）：GPU 进程 1440×900@1 差 −2.3 MB、390×844@3 差 +3.4 MB，两臂逐样本区间互相
  重叠（off 168~195 MB、on 185~198 MB），即噪声内；渲染进程差 −1.4 / −0.9 MB。
- 对照（261215，旧 SVG 版）：挂 `body` +16.1 MB（1440×900@1）/ +16.8（@2）/ +6.0（390×844@3），
  挂 `html` +51.4 / +55.9 / +11.4 MB——「根元素背景带图」的一次性台阶，平铺瓦片挂 `body` 没有复现。
- 未测：真机移动端、Safari / Firefox。

## 六、验收汇总（终版代码树 `898ecb8`，261216）

- `pnpm build` 45 页，`[optimize-dist] sweep: removed 67 unreachable assets (20 _astro, 47 fonts) (-4.18MB)` 与改前逐字相同；
- `pnpm lint` exit 0；`pnpm check` 0 errors / 0 warnings；
- `node scripts/gen-paper-tile.mjs --check` → 两张瓦片 PASS、`[gen-paper-tile] tiles in sync`；重跑生成器后 md5 不变
  （浅 `ff00c667c4b74584d7df180475bfacea`、暗 `116ea51ffca667d449b5a722bb3daeb9`，261216 实测）；
- `node scripts/paper-contrast.mjs` → `[paper-contrast] all tokens pass`（浅色 7 令牌 + 暗色 7 令牌 × 纯纸 / 最坏两口径）；
- `node benchmark/font-cascade-check.mjs --sample=8` → 8 页全 PASS，webfont worst 32.4 KB / 中位 15.0 KB，与改前一致；
- design audit（`audit.mjs <url> --project`，1440 与 390 两档）：首页、关于页 0 项必改；文章页 1 项 `cjkBreak`
  （正文链接的 `cjk:break-all`，`main` 分支就有，本分支未动，属既有项）。背景带图后该工具算不了文字对比度
  （提示 check on the screenshot），对比度改由 `paper-contrast.mjs` 的「最坏局部」口径把关；
- 渲染与功能验收（36 组截图、接缝测量、布局高度、SPA / 明暗 / 打印）见 [paper-texture.md](../../paper-texture.md) 第 6 节。

## 七、边界与已知风险

- 时序数字为单机 localhost 实测（工具刻度 4 ms）：A 组跨时段仅供参考；最差 LCP 的页每次采样都不同，
  是抖动不是回归；结论以「开关差分 + 交错采样」为准，两份 page-weight 快照为字节级精确证据。
- `compare-timing` 的慢网预估 FCP 按字节比例建模、默认所有字节卡首屏，对不阻塞首屏的背景图偏高；
  慢网结论以第四节限速实测为准。
- 瓦片传输只在首访发生（`/_astro/*` immutable 缓存，回访与跨页零重复下载）；暗色瓦片 5.6 KB 只在暗色
  模式才请求。`page-weight` 口径不计 CSS 引用的图片，看瓦片传输量要用 `page-timing` 的 wire 字节。
- 只在 Chromium 内核实测（本机 Chrome 156）；Firefox、Safari、真机移动端未测。
- 基线断言 `--assert=v1028` 通过；后续写作内容增长照常消耗基线漂移余量，无结构性影响。
- 源图授权未确认（见 [paper-texture.md](../../paper-texture.md) 第 1 节），推送 / 部署前须先解决。
