# 正文排版基线

本站文章正文（`#post-content`）的排版取值、依据与调整方法。基线自 v1.0.26 起生效，
改动集中在 `src/styles/markdown.css` 与 `src/layouts/Layout.astro` 两处。

## 为什么是这些值

| 项目 | 取值 | 依据 |
| --- | --- | --- |
| 字号 | 17px（原浏览器默认 16px） | 少数派正文 17px/1.8 实测（<https://sspai.com/post/120297>）；腾讯 TGideas 给出 14–16px 的通用区间（<https://www.h5anli.com/articles/201903/twzxydty.html>），本站取 17px 略高于该区间上沿，与少数派一致，且 1440 宽下每行约 35 字仍在可读区间内 |
| 行高 | 1.75（原 1.5） | W3C clreq 建议中文书籍行高 1.5–2.0（<https://www.w3.org/TR/clreq/>）；百度 MEUX 眼动实验显示行高 1.50–1.70 可接受（<https://www.uisdc.com/graphic-design-reading-experience>）；掘金正文 16px/1.75 实测（<https://juejin.cn/post/7718005494057648163>），本站取同一行高比例 |
| 列宽 | 39rem ≈ 624px ≈ 35 字/行（原 44rem ≈ 704px ≈ 43 字/行） | WCAG 2.2 1.4.8 要求 CJK 每行不超过 40 字（<https://www.w3.org/WAI/WCAG22/Understanding/visual-presentation.html>）；W3C clreq 给出中文书籍每行 17–40 字（<https://www.w3.org/TR/clreq/>）；腾讯 TGideas 建议每行 35–45 个中文字（<https://www.h5anli.com/articles/201903/twzxydty.html>），39rem 落在三者交集 |
| 段距 | 1.2em（17px 下为 20.4px，原 16px） | 腾讯 TGideas 建议段间距为行高的 66%–75%（<https://www.h5anli.com/articles/201903/twzxydty.html>）；1.2em ÷ 1.75 = 68.6%，落在该区间内 |
| 对齐 | 中文两端对齐（`text-align: justify`，仅顶层正文段落、排除含硬换行的诗行） | W3C clreq §6.2.2.1「与西文排版不同，中文排版特别是书籍正文排版极少使用左齐右不齐，原则上应该进行两端对齐」（<https://www.w3.org/TR/clreq/>）：方块字等宽、按字距均匀拉伸，不会出现西文的「白色河流」。只写 `text-align: justify`，不写 `text-justify`——`inter-word` 会关掉中文均排、`inter-ideograph` 是非标准值会被浏览器丢弃；末行由 `text-align-last: auto` 自动左对齐 |
| 首行缩进 | 2 字（`text-indent: 2em`，仅顶层正文段落，含硬换行的诗歌段落豁免） | W3C clreq 的传统中文段落方案（<https://www.w3.org/TR/clreq/>）；与段距并用是网页阅读的折中，见下文「已知差异」 |

## 改动位置

- `src/styles/markdown.css`
  - `.heti`：`leading-normal`（1.5）→ `leading-[1.75]`。
  - `#post-content`：新增 `font-size: 17px`（原为浏览器默认 16px）。
  - 段落规则：`mb-4`（16px）→ `mb-[1.2em]`（20.4px）；CJK 对齐显式恢复 `text-align: justify`（顶层段落规则内，含 `:not(:has(br))` 守卫）。
  - 首行缩进规则（`#post-content > p:not(:has(br))`，v1.0.12/v1.0.13 已有）保持不变。
- `src/layouts/Layout.astro`
  - `isPost` 分支列宽上限 `44rem`（704px）→ `39rem`（624px）。
  - 文章页不再渲染明暗切换按钮：原来无条件的 `<Button />` 改为 `{!isPost && <Button />}`
    （侧栏收起后按钮会压在正文上）。

## 实测数据

v1.0.26 用 Chrome/CDP 对 dist 构建产物实测，三个断点均无横向溢出、无 console 错误：

| 视口宽 | 字号 | 行高 | 段距 | 每行字数 | 备注 |
| --- | --- | --- | --- | --- | --- |
| 1440px | 17px | 29.75px（1.75） | 20.4px | 35 字 | 列宽 624px，两端对齐（每行右端误差 0px） |
| 1024px | 17px | 29.75px（1.75） | 20.4px | 29 字 | 列宽被 `max-w-[min(calc(75vw-16rem), 39rem)]` 压到约 512px，故字数少于满宽 |
| 390px | 17px | 29.75px（1.75） | 20.4px | 18 字 | 正文左右各 28.27px 内边距，两端对齐（右端误差 0px） |

## 调整方法

想改字号时按以下步骤：

1. 改 `src/styles/markdown.css` 中 `#post-content` 的 `font-size`。
2. 同步按比例调整 `src/layouts/Layout.astro` 中 `isPost` 分支的列宽 rem 数（字号 × 比例 ≈ 每行位数 × 单字宽），保持每行 33–38 字。参考：17px × 35 字 ≈ 39rem；若改为 18px，列宽约 41.2rem。
3. 跑 `pnpm build`。
4. 用 Chrome 实测各断点每行字数（DevTools 控制台取 `#post-content` 的 `font-size`、`line-height`、`getBoundingClientRect().width`，并用 `Range` 量取一行文本宽度），确认 1440/1024/390 三档每行字数仍落在 33–38 字、无横向溢出。

## 已知差异

多数中文文章站（少数派、掘金、阮一峰等）不使用首行缩进，只靠段距分段。本站保留
2 字首行缩进 + 1.2em 段距并用：缩进取自 W3C clreq 的传统中文段落方案
（<https://www.w3.org/TR/clreq/>），段距参照腾讯 TGideas 的网页阅读建议
（<https://www.h5anli.com/articles/201903/twzxydty.html>），属于传统书籍排版与
网页段距习惯之间的折中。
