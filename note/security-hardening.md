# 安全加固台账

本文件记录站点安全加固的已完成项与待办项。来源：2026-12-09 外部资产测绘报告——结论为静态站无传统 Web 漏洞，真实风险在发布链路与传输层。

## 仓库内已完成

### Astro 6.1.5 → 6.4.8（v1.0.24）

- OSV 实测（2026-12-09）：6.1.5 命中 13 条公告，6.4.8 收敛到 8 条，其中 5 条已由 6.x 线修复覆盖（补丁版本 6.1.6 / 6.1.10 / 6.3.3 / 6.4.6）。
- 剩余 8 条均需 7.x 线修复（7.0.4–7.4.7）。逐条核对，本站纯静态、无用户可控输入，全部不构成远程可利用：AVIF 图片优化 RCE 需 `/_image` 端点（本站无）；文件读取需 `@astrojs/node` 适配器（本站无 SSR）；base 路径剥离越权与各项 XSS 都发生在服务端渲染，或需攻击者控制内容输入（本站内容自写）。
- 待 7.x 迁移时一并清掉，不作为紧急项。复核命令：`curl -s -X POST https://api.osv.dev/v1/query -H 'content-type: application/json' -d '{"package":{"name":"astro","ecosystem":"npm"},"version":"6.4.8"}'`。

### CI 最小权限（v1.0.24）

- `.github/workflows/ci.yml` 顶层 `permissions: contents: read`。
- 两个 job 的 checkout 均关闭 `persist-credentials`（不在 runner 上留下仓库凭据）。

### edgeone.json 统一安全响应头（v1.0.24）

项目根目录新增 `edgeone.json`，对 `/*` 统一注入 6 个响应头。该配置优先于控制台项目设置，官方文档：<https://pages.edgeone.ai/document/edgeone-json>。

| 响应头 | 值 |
| --- | --- |
| Strict-Transport-Security | `max-age=31536000; includeSubDomains` |
| X-Content-Type-Options | `nosniff` |
| Referrer-Policy | `strict-origin-when-cross-origin` |
| X-Frame-Options | `DENY` |
| Content-Security-Policy | `default-src 'self'; script-src 'self' 'unsafe-inline' https://platform.twitter.com; style-src 'self' 'unsafe-inline'; img-src 'self' data: https://*.twimg.com https://i.ytimg.com; font-src 'self'; connect-src 'self'; frame-src https://www.youtube-nocookie.com https://platform.twitter.com; object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'none'; upgrade-insecure-requests` |
| Permissions-Policy | `camera=(), microphone=(), geolocation=(), interest-cohort=()` |

- CSP 保留 `'unsafe-inline'` 是因为标签页/文章页存在内联 script、另有页面存在内联 style（LQIP），禁掉内联会让页面直接不可用；即便如此，其作用仍是不允许加载任何非白名单外域脚本，并以 `frame-ancestors 'none'` + `X-Frame-Options: DENY` 禁止页面被嵌套。
- CSP 预留的 `platform.twitter.com`、`*.twimg.com`、`i.ytimg.com`、`youtube-nocookie.com` 供主题 `::media` 嵌入与 GitHub 卡片将来按需使用，当前站内无实际引用。

### 部署后线上实测（v1.0.28，2026-12-13）

v1.0.28 推送 `main` 后 EdgeOne 自动部署完成，线上面貌与构建产物一致。实测结果：

| 检查项 | 结果 |
| --- | --- |
| `https://guiyuan1111.cn/fonts/Snell-Bold-SF.subset.woff2` | 200；`Cache-Control: public, max-age=2592000`；6 个安全头全部保留 |
| `https://guiyuan1111.cn/_astro/Layout.k1irm35K.css` | 200；`Cache-Control: public, immutable, max-age=31536000`；6 个安全头全部保留 |
| 首页运行时网络 | 4 个字体请求（与 4 个 preload 完全一致）；0 个 feed 请求；0 个 mermaid chunk；0 console 错误 |
| 文章页运行时网络（`/posts/合欢树/`） | 2 个字体请求（EarlySummer-Subset + Snell-Bold）；0 个 feed 请求；0 个 mermaid chunk；0 console 错误 |
| `http://guiyuan1111.cn/` | 仍为 200，无跳转——**Force HTTPS 尚未开启** |
| `dns.resolveCaa('guiyuan1111.cn')` | `[]`——**CAA 尚未添加** |
| `Guiyuan1111/guiyuan1111.github.io` Pages | `status: built`、`cname: null`、`https_enforced: true`；`DELETE /repos/.../pages` 返回 403（当前细粒度 PAT 无 Pages 写权限） |

- 多规则 `headers` 实测为**合并**而非覆盖：`/fonts/*`、`/_astro/*` 的 Cache-Control 与 `/*` 的 6 个安全头同时存在，无需把安全头在每条规则里重复。
- 本地到 `guiyuan1111.github.io` 的 curl 在 300s 后超时（`http-code:000`），该影子站的可达性未从本机网络得到结果；其 Pages 构建状态由 GitHub API 确认为 built。

## 控制台/账号侧待办（外部无法由仓库完成）

1. **EdgeOne 控制台开启「Force HTTPS Access」**：HTTP→HTTPS 301/302 跳转。官方文档：<https://pages.edgeone.ai/document/https-configuration-overview>。截至 2026-12-13 实测 HTTP 仍直接 200，未跳转。操作路径：控制台 → 项目 → Domain Management → HTTPS Configuration → 打开 Force HTTPS Access。`edgeone.json` 的 `redirects` 只能按路径匹配，无法区分 HTTP/HTTPS，强行写 `/*` 会造成 HTTPS 重定向循环，因此不在仓库侧配置。
2. **DNSPod 增加 CAA 记录**：`0 issue "trustasia.com"`、`0 issue "letsencrypt.org"`、`0 iodef "mailto:guiyuan1111@qq.com"`。理由：EdgeOne 免费证书来源写的是 TrustAsia 与 Let's Encrypt，只放一家可能在自动续签换源时断签，两家都放行才稳。截至 2026-12-13 `resolveCaa` 仍为 `[]`。
3. **旧站 guiyuan1111.github.io 下线**：GitHub API 显示其 Pages 仍为 `built`；本机细粒度 PAT 无 Pages 写权限，`DELETE /repos/Guiyuan1111/guiyuan1111.github.io/pages` 返回 403。两条路径：仓库 Settings → Pages → 删除站点；或给该 PAT 增加 Pages 写权限后由脚本重跑删除。仅 Archive 仓库不会停止 Pages 服务，必须处理 Pages 本身。
4. **账号 2FA/passkey，邮箱使用独立强密码**。
5. **任何下线 EdgeOne 项目前先清 DNS CNAME**，防悬空 CNAME 被接管。

## 验证方法（部署后执行）

```bash
# HSTS 头应出现在 HTTPS 响应中
curl -sSI https://guiyuan1111.cn/ | grep -i strict-transport

# HTTP 应返回 301（开启 Force HTTPS 后）
curl -sS -o /dev/null -w '%{http_code}\n' http://guiyuan1111.cn/
```

- DNS 现状：`guiyuan1111.cn` CNAME `guiyuan1111.cn.pages.dnsoe6.com`。
- EdgeOne 项目名仓库内无记录，以控制台为准（待补）。
- 响应头线上生效状态：**2026-12-13 v1.0.28 部署后已实测通过**，见上文「部署后线上实测」；后续每次部署可重跑本节命令复核。
