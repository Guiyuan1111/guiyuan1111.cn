# 项目笔记索引

guiyuan1111.cn（基于 astro-theme-retypeset 的静态博客）的全部项目笔记入口。

> **当前版本：v1.0.31**（2026-12-16）。版本详情见 [release/](./release/)；
> **多语言与评论系统已永久停用且代码已删除**（恢复需从 git 历史取回，见
> [disabled-features.md](./disabled-features.md)），界面音效暂时禁用；
> `src/config.ts` 已是全站唯一配置源，站点化已收尾。

---

## 按场景速查

| 我想… | 看这里 |
| --- | --- |
| 写文章 / 发文章（命名、标签、诗歌、排版） | [writing-guide.md](./writing-guide.md) |
| 知道哪些功能被禁用了、怎么恢复 | [disabled-features.md](./disabled-features.md) |
| 改站点标题 / 作者 / 域名 / 统计等个人信息 | [site-identity.md](./site-identity.md) |
| 改了标题或 UI 文案，怕字体不对 | [font-subset.md](./font-subset.md) |
| 换文章正文字体 / 改正文模式（`fontStyle: 'shusong' \| 'sans' \| 'serif'`） / 读者切换开关 / 新文章缺字 | [body-font.md](./body-font.md) |
| 想知道正文为什么是 17px/1.75，怎么调 | [typography.md](./typography.md) |
| 想换源图 / 调纸纹强度 / 换纸色（纸纹瓦片的参数与对比度复算） | [paper-texture.md](./paper-texture.md) |
| 跑性能基准 / 字体门禁（优化只认访客加载成本，不认 dist 体积） | [../benchmark/README.md](../benchmark/README.md) |
| 按版本查改动 | [release/](./release/) |
| 做性能优化、看历史实测数据 | [report/perf/](./report/perf/) |
| 了解项目架构与运行原理 | [codebase-analysis/](./codebase-analysis/)（⚠️ 已标注过时，先读其总览横幅） |
| 找被归档的多语言文件 | [../备份/i18n-backup/README.md](../备份/i18n-backup/README.md) |
| 找被归档的评论系统 | [../备份/comment-backup/README.md](../备份/comment-backup/README.md) |

---

## 日常必读

| 文件 | 内容 |
| --- | --- |
| [writing-guide.md](./writing-guide.md) | **写作与发文规范**。文件命名与 URL 规则（含"为什么不用文件夹/abbrlink"）、frontmatter 字段约定、诗歌硬换行顶格写法、首行缩进归属 CSS、图片与发文流程 |
| [disabled-features.md](./disabled-features.md) | **功能停用总账**。多语言（5 阶段：性能裁剪 → 内容归档 → 文件备份 → 路由去 i18n → **v1.0.9 配置唯一化删除 i18n 层**）、评论系统、界面音效的改动位置与恢复方法 |
| [site-identity.md](./site-identity.md) | **个人信息位置清单**。站点化已收尾：标题/描述单源生效，作者遗留（统计/验证码/页脚/图床）已清空或替换 |
| [font-subset.md](./font-subset.md) | **EarlySummer 显示字体子集重建方法**。改标题/副标题必看：版本对齐、子集命令、unicode-range 同步与自检 |
| [body-font.md](./body-font.md) | **文章正文方正书宋**。三种 `fontStyle`（默认 `shusong`）、范围（只换 `#post-content` 正文）、按页子集生成（`pnpm gen:bodyfonts`）与一致性核对（`pnpm check:bodyfonts`）、读者「默认 / 书宋」切换（`localStorage['bodyFont']`、首屏前覆盖、0 子集请求）、缺字与出处授权 |

## 版本履历

> 性能类版本的「部署产物缩小」是部署卫生，不是访客性能成绩；优化目标与口径见 [../benchmark/README.md](../benchmark/README.md) 的「优化目标」一节。

[release/](./release/) 共 31 份（`ls note/release/*.md | wc -l`，截至 2026-12-16，1.0.1–1.0.31 无缺号），每版一份变更与实测记录：

| 版本 | 主题 |
| --- | --- |
| [1.0.1](./release/1.0.1.md) | 禁用多语言与界面音效 |
| [1.0.2](./release/1.0.2.md) | 字体移出 public、拆 astro check、删 astro-compress |
| [1.0.3](./release/1.0.3.md) | KaTeX 按需、OG 静态化、上线 CI |
| [1.0.4](./release/1.0.4.md) | 图片管线收敛、CSS 按页分割、CI 缓存、外语文章归档 |
| [1.0.5](./release/1.0.5.md) | 首页标题副标题站点化 + 字体子集重建 |
| [1.0.6](./release/1.0.6.md) | 多语言永久停用：文件备份 `i18n-backup/`、清理页面语言概念 |
| [1.0.7](./release/1.0.7.md) | 路由去 i18n：`[...lang]/` 改名为普通路径 |
| [1.0.8](./release/1.0.8.md) | 评论系统永久停用：归档 `comment-backup/`、移除依赖 |
| [1.0.9](./release/1.0.9.md) | **配置唯一化重构**：删 `src/i18n/` 与死字段、站点化收尾、清演示文章、wheel passive、移除 partytown |
| [1.0.10](./release/1.0.10.md) | 补上站长邮箱（页脚 + 关于页） |
| [1.0.11](./release/1.0.11.md) | 发布首批内容：「文哲」文集 21 篇（docx 转换 + 双标签归档） |
| [1.0.12](./release/1.0.12.md) | 文章正文段落首行缩进 2 字符 |
| [1.0.13](./release/1.0.13.md) | 诗歌顶格：含硬换行（`\`）的段落豁免缩进 |
| [1.0.14](./release/1.0.14.md) | 归档文件夹移入本地 `备份/`：排除项与文档链接同步 |
| [1.0.15](./release/1.0.15.md) | **字体性能专项 R1–R4**：分片重切分、页面级子集、UI 字体子集、分片 CSS 条件加载；每页引用资产 -52%，真实 webfont -59%；基准与真浏览器门禁套件入库 |
| [1.0.16](./release/1.0.16.md) | **字体预载收窄 R5**：UI 子集按渲染角色分策略、EarlySummer-Subset 剔除多语言遗留、修复 serif 页面字体再生回归；预载 59.2→27.2KB，每页引用资产中位数再 -37% |
| [1.0.17](./release/1.0.17.md) | **死重清理（部署卫生）R6**：sans 清理页面字体、og PNG 调色板重编码（爬虫侧传输）、katex 遗留裁剪、源字体移出 public；dist 20.31→10.64MB（-47.6%，不计访客成绩），访客侧零回归；新增 deploy-weight 基准 |
| [1.0.18](./release/1.0.18.md) | **剩余固定串字集收窄 R7**：Snell-Bold 12.6→2.2KB、STIX-Italic 18.8→5.0KB；webfont 46.1→21.8KB/页（三轮累计 -71.7%），每页引用资产中位数累计 -49.7% |
| [1.0.19](./release/1.0.19.md) | **基准回归门禁 R8 + 字集 used 采集修复**：`--assert` 绝对红线+基线漂移门禁入 CI；修复 class_chars str/int 类型错误（v1.0.16 起标题/页脚/"min" 字形静默回退）；端到端字集漂移演练验证 |
| [1.0.20](./release/1.0.20.md) | **不可达资产清扫 R9**：文本级引用闭包分析（reachability.mjs），构建尾自动删除无引用产物（KaTeX CSS+字体 276KB），自愈式保留未来特性路径；探针+CI 红线固化；部署 10.62→10.35MB，访客侧零变化 |
| [1.0.21](./release/1.0.21.md) | **加载时序基准 R10**：page-timing（CDP FCP/LCP/wire 双口径）+ compare-timing；worktree 重建 v1.0.14 完成全战役前后对比——本页 wire -61.5%，Slow 4G 预估 FCP 1.8s→0.7s；零站点代码改动 |
| [1.0.22](./release/1.0.22.md) | **LQIP 静默失效修复**：apply-lqip 映射查找对百分号编码 src 加解码回退（v1.0.16 起中文文件名图片从未命中），0 命中不再假报幂等成功；page-weight/run-all 新增 LQIP 注入绝对红线 |
| [1.0.23](./release/1.0.23.md) | **标签页分「主题 / 作者」两块**：`themeConfig.tags.authors` 白名单判定，非作者标签一律归「主题」；分组标题走 `font-navbar`，EarlySummer-Subset 补 4 字（+1 136B）；修正 font-subset.md 重建命令、writing-guide 登记作者标签规则 |
| [1.0.24](./release/1.0.24.md) | **安全加固**：Astro 6.1.5→6.4.8（覆盖 6.4.6 XSS 修复）、CI 最小权限（`contents: read`+checkout 不持久凭据）、`edgeone.json` 统一 6 个安全响应头（HSTS/nosniff/X-Frame-Options/CSP 等）；控制台强制 HTTPS 与 DNSPod CAA 属账号侧待办，见 [security-hardening.md](./security-hardening.md) |
| [1.0.25](./release/1.0.25.md) | **文章页纯阅读布局**：正文列水平居中（≥1024px `mx-auto`，移动端保留页边距）、隐藏右侧站点标题/导航/页脚、返回按钮全宽度可见；列表/标签/关于页不受影响 |
| [1.0.30](./release/1.0.30.md) | **文章正文换方正书宋**：新增 `fontStyle: 'shusong'` 并设为默认，`#post-content` 正文走方正书宋简体按页子集（23 篇 3.0 MB 入库，单页 24–325 KB），标题/代码/版权/标签/站点其余页面不换；`gen:bodyfonts` / `check:bodyfonts` / `run-all --assert` 逐页 `textHash` 门禁；文章页多一个请求、gzip 中位 +118 KB，本地 FCP/LCP 差中位 0 ms、CLS 0；sans/serif 行为不变 |
| [1.0.31](./release/1.0.31.md) | **文章正文「默认 / 书宋」切换**：文章页日期行右侧两态开关（`FontSwitch.astro`），偏好存 `localStorage['bodyFont']`、首屏前写 `html[data-font-pref]`，选「默认」时正文回无衬线且 0 个书宋子集请求；`Head.astro` 内联初始化、`markdown.css` 覆盖、打印隐藏、对比度门禁两条令牌、`font-cascade-check` 的 `font-switch` 断言 |
| [1.0.29](./release/1.0.29.md) | **仿纸质阅读背景 + 纸色配色**：实拍纸纹照片做成 384×384 无缝小瓦片（生成器高通/归一/镜像拼接，明暗各一张 9.1KB/5.6KB）平铺在 `body`（按 DPR 定尺寸，首访 +9.1KB）；配色换实拍纸纹均值纸色/暖墨（暗色暖炭纸），正文色 40%→36.5%、署名行 .86、返回按钮 /70、宽屏目录标题 /80（`paper-contrast.mjs` 按「最坏局部」口径逐令牌把关）；`global.paper` 总开关；高对比偏好撤纹理、打印白纸黑字；首版程序生成 SVG 纹理被否决后重做 |
| [1.0.28](./release/1.0.28.md) | **审计 10 项代码级缺陷修复**：署名行对比度 4.98:1、TOC 键盘可达（inert + Enter/Space）、全站/复制按钮焦点可见、部署死重 10.22→3.31MB、RSS 误预取、VT 内联样式 -44.6%、字体 preload 按页条件化、`/fonts/*` 缓存头、mermaid 闭包探针修正；123/123 真浏览器验收 |
| [1.0.27](./release/1.0.27.md) | **作者署名行**：标题下新增「文 / 作者」，作者按 `themeConfig.tags.authors` 白名单从标签挑出（不取 `tags[0]`）；「文」走 EarlySummer 子集、「/」走已 preload 的 Snell-Bold、名字走系统宋体，零新增字体请求；无作者的文章整行不渲染 |
| [1.0.26](./release/1.0.26.md) | **正文排版基线**：字号 16→17px、行高 1.5→1.75、列宽 704→624px（每行 43→35 字）、段距 16→20.4px、中文保留两端对齐（clreq 均排）；文章页隐藏明暗切换按钮（侧栏收起后会压正文）；取值依据见 [typography.md](./typography.md) |

## 分析报告

### 性能（[report/perf/](./report/perf/)）

| 文件 | 状态 |
| --- | --- |
| [2026-12-16-body-font.md](./report/perf/2026-12-16-body-font.md) | **v1.0.30 方正书宋正文实测**：23 篇按页子集共 3,079,144 B（中位 100.4 KB / 最大 324.8 KB），缺字 15 个；page-weight 文章页中位 46,518→151,274 B（口径计入 `data-body-font`）；page-timing 开关两组 FCP/LCP 中位同为 48 ms、文章页 wire 差中位 +100.8 KB、非文章页 0；同构建配对 23 篇 FCP/LCP 差中位 0 ms、CLS 0；sans 反向构建 3,489,385 B/109 文件 |
| [2026-12-15-paper-texture.md](./report/perf/2026-12-15-paper-texture.md) | **v1.0.29 纸质感背景实测（261215—261216，实拍瓦片终版）**：首访多一个请求、+9.1KB（immutable 缓存；page-weight 不计 CSS 引用的瓦片）；page-timing 三组——FCP 中位数开关同为 32ms（交错采样 44 页差中位 0ms）；限速实测慢网首屏不等瓦片（瓦片全部在 FCP 后到）；GPU 进程内存噪声内（对照旧 SVG 版挂 `body` +16MB）；对比度与断言门禁全过 |
| [2026-12-13-v1028-audit-fixes.md](./report/perf/2026-12-13-v1028-audit-fixes.md) | **v1.0.28 审计修复实测**：部署 10.22→3.31MB（-67.6%，47 分片 + mermaid 闭包）；VT 内联样式 206→114 块（-44.6%）；preload 按页条件化与 page-weight 口径变化说明；123/123 真浏览器验收 |
| [2026-09-30-page-timing-r10.md](./report/perf/2026-09-30-page-timing-r10.md) | **加载时序 R10 实测（v1.0.21 收录，对比端点 v1.0.20）**：page-timing/compare-timing 新基准；worktree 重建 v1.0.14 全战役前后对比——本页 wire -61.5%、Slow 4G 预估 FCP -60.5%（1.8s→0.7s） |
| [2026-09-30-unreachable-sweep-r9.md](./report/perf/2026-09-30-unreachable-sweep-r9.md) | **v1.0.20 不可达清扫 R9 实测**：引用闭包清扫 KaTeX 死重 -0.27MB（自愈式），部署累计 -49.0%；含 HTML 压缩无潜力与 mermaid 图谱可达两项排查否决记录 |
| [2026-09-30-benchmark-assert-r8.md](./report/perf/2026-09-30-benchmark-assert-r8.md) | **v1.0.19 断言门禁 R8 实测**：`--assert` 绝对红线+基线漂移设计与三类缺陷负向演练；揪出并修复 class_chars 字集静默丢弃（三处文本回退三个版本）；端到端字集漂移演练 |
| [2026-09-30-webfont-charset-r7.md](./report/perf/2026-09-30-webfont-charset-r7.md) | **v1.0.18 字集收窄 R7 实测**：Snell-Bold/STIX-Italic 收窄，webfont -52.7%；含 R5–R7 三轮累计（每页资产 -49.7%、webfont -71.7%、部署 -47.6%） |
| [2026-09-30-deploy-weight-r6.md](./report/perf/2026-09-30-deploy-weight-r6.md) | **v1.0.17 部署体积 R6 实测**：dist 20.31→10.64MB（-47.6%），死重探针逐项归零（mermaid/sounds 有意保留），访客侧零回归；含放弃项记录 |
| [2026-09-30-font-preload-slimming-r5.md](./report/perf/2026-09-30-font-preload-slimming-r5.md) | **v1.0.16 预载收窄 R5 实测**：Snell-Black 17.9→3.1KB、EarlySummer-Subset 24.8→11.2KB，预载 -54%、每页资产中位数 -37.3%、webfont -40.4%；含 gen-page-fonts R4 回归修复记录 |
| [2026-09-29-font-performance-r1-r4.md](./report/perf/2026-09-29-font-performance-r1-r4.md) | **v1.0.15 字体专项四轮实测对比**（R1 分片重切 → R2 页面级子集 → R3 UI 子集 → R4 条件加载）：每页引用资产 -52.2%、真实 webfont -58.6%，双模式口径与门禁判据，快照 JSON 见 `benchmark/results/` |
| [2026-09-27-performance-analysis.md](./report/perf/2026-09-27-performance-analysis.md) | 静态分析 + 业界方案对比。P0/P1 全部已落地；**P2 已随 v1.0.9 清尾**（评论类作废、wheel passive 与 partytown 已做、字体预载核实无剩余项） |
| [2026-09-27-i18n-sound-disable-verification.md](./report/perf/2026-09-27-i18n-sound-disable-verification.md) | v1.0.1 实测基线：页面 103 → 18（-83%）、构建约 -50%。数据仍被后续版本引用 |

> **字节口径注**：各快照的「KB」标签沿用其原始口径——R1–R4 为十进制 kB，R5 起的每页资产为
> KiB（1024B），预载行标签恒为十进制 kB。同一 v1.0.15 末态在 R1–R4 报告记 85.7 kB、在 R5 起
> 记 83.7 KB（KiB），是相隔 4 小时、相差 4B 的两次快照（85 719 / 85 715 B）。跨口径接缝的
> webfont 累计百分比（-40.4% / -71.7% / -59.5%）按 JSON 字节实算，按标签直算会得
> -41.7% / -72.4% / -60.4%（高估 0.7–1.4 个百分点）；部署无口径接缝，字节实算即 -49.0%，
> 旧值 -49.1% 系误算。

### 代码库分析（[codebase-analysis/](./codebase-analysis/)）

> ⚠️ **这是 2026-09-27 00:13 的分析快照（v1.0.0），已部分过时**。
> 每份报告顶部都加了过时横幅与变更对照表；**架构分层、remark/rehype 管道、LQIP 协议、
> memoize 缓存等与版本无关的设计分析仍然准确**，路由/构建链/评论/i18n 相关内容需以本索引、
> [disabled-features.md](./disabled-features.md) 与 [release/1.0.9.md](./release/1.0.9.md) 为准
> （v1.0.9 起 `src/i18n/` 已删除、i18n 块已移除）。

| 文件 | 现状 |
| --- | --- |
| [index.md](./codebase-analysis/astro-theme-retypeset-2026-09-27_001301/index.md) | 总览 + 变更对照表；核心发现与关键建议已按现状标注 |
| [01-architecture.md](./codebase-analysis/astro-theme-retypeset-2026-09-27_001301/01-architecture.md) | 分层架构准确；第 5 节路由表、第 6 节依赖图已过时 |
| [02-operation-principles.md](./codebase-analysis/astro-theme-retypeset-2026-09-27_001301/02-operation-principles.md) | LQIP / 管道 / 错误处理准确；构建链与 i18n 机制已就地更正，Partytown 已标注失效 |
| [03-workflow.md](./codebase-analysis/astro-theme-retypeset-2026-09-27_001301/03-workflow.md) | 过时最严重的一份，命令表、构建失败语义、版本控制与 CI 结论均已更正 |
| [04-ai-substitution.md](./codebase-analysis/astro-theme-retypeset-2026-09-27_001301/04-ai-substitution.md) | M4（i18n 翻译）与 M8 评论部分已作废；M1/M2/M3/M5 仍可参考 |
| [blueprints/](./codebase-analysis/astro-theme-retypeset-2026-09-27_001301/blueprints/index.md) | 01/02/03/05 仍可参考；**04 i18n 翻译蓝图已作废** |

---

## 归档目录（本地 `备份/` 文件夹，v1.0.14 起移入；已 gitignore 不入库，git 历史仍可取回）

| 目录 | 内容 | 归档文件数 |
| --- | --- | --- |
| [../备份/i18n-backup/](../备份/i18n-backup/) | 外语文章与关于页、主题 README 翻译、语言切换图标 | 52（目录共 53，含其 README） |
| [../备份/comment-backup/](../备份/comment-backup/) | 评论组件 4 个、`comment.css`、giscus 主题资源 | 7（目录共 8，含其 README） |

两处均含 README：清单、原位置、恢复步骤。
注意：v1.0.9 起恢复它们还需先从 git 历史（tag `v1.0.8`）取回 `src/i18n/`，见 [disabled-features.md](./disabled-features.md)。
