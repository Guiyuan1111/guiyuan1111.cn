import type { ThemeConfig } from '@/types'

// 站点全局配置 —— 全项目唯一事实源。
// astro.config.ts、uno.config.ts、content.config.ts、Head.astro、src/utils、new-post 脚本都引用本文件。
// 字段类型定义见 src/types/index.d.ts；改完执行 `pnpm build` 生效。
export const themeConfig: ThemeConfig = {
  // 站点信息 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> START
  site: {
    // 站点标题（首页大标题、<title>、og:title 的来源之一，消费点：Header.astro、Head.astro、og/[...image].ts）
    title: 'Guiyuan1111的博客',
    // 站点副标题
    subtitle: '百无一用是深情，不屑一顾最相思',
    // 站点描述，输出到 <meta name="description">、og:description 与 RSS 描述
    description: '更新Guiyuan1111的技术博客和哲学日常',
    // 作者名，输出到 <meta name="author"> 与 RSS/Atom 的 author
    author: 'Guiyuan1111',
    // 站点 URL：协议 + 域名，末尾不带斜杠
    // 决定 astro.config.ts 的 site，进而决定 canonical、RSS/Atom 的 link 与 guid、sitemap、og:url、hreflang
    url: 'https://guiyuan1111.cn',
    // 部署子路径，站点在域名根目录时保持 '/'
    // 若部署到子路径（如 https://example.com/blog/）改成 '/blog'，所有页面与静态资源都会带上该前缀
    base: '/', // 例：'/blog'、'/docs'
    // 网站图标地址，可填站内路径（如 /icons/favicon.svg）或完整 https URL
    // 按后缀输出对应 <link rel="icon">：仅识别 svg / png / ico 三种（Head.astro:45-47）
    favicon: '/icons/favicon.svg', // 或 https://example.com/favicon.svg
  },
  // 站点信息 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> END

  // 配色设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> START
  color: {
    // 默认明暗模式
    mode: 'light', // light | dark | auto
    light: {
      // 主色：标题、链接悬停、强调元素
      // [v1.0.29 纸质感] 墨色：由中性冷灰（hue 298）改为暖墨（hue 62），与米白纸色同源
      primary: 'oklch(25% 0.014 62)',
      // 次要色：正文文字颜色
      // [v1.0.29 纸质感] 40% → 36.5%：换纸色后按「纸纹最坏局部」复算（scripts/paper-contrast.mjs，浅色变暗 5% 黑），
      // c-secondary/80（TOC 链接/图注/引用）在 40% 时最坏局部只有 4.30:1，不达 4.5；36.5% 时 4.81:1
      secondary: 'oklch(36.5% 0.014 62)',
      // 背景色
      // [v1.0.29 纸质感] 纸色：取实拍纸纹源图的均值色（#f0e9db），瓦片由 scripts/gen-paper-tile.mjs 按这里归一，
      // 改这个值后必须重跑生成器与 scripts/paper-contrast.mjs
      background: 'oklch(93.6% 0.02 85)',
      // 高亮色：导航栏背景、文字选中效果等
      highlight: 'oklch(0.93 0.195089 103.2532 / 0.5)', // rgba(255,235,0,0.5)
    },
    dark: {
      // 主色（暗色模式）
      // [v1.0.29 纸质感] 暖白墨色，配深色纸
      primary: 'oklch(91% 0.012 80)',
      // 次要色（暗色模式）
      secondary: 'oklch(77% 0.012 80)',
      // 背景色（暗色模式）
      // [v1.0.29 纸质感] 深色纸（暖炭色）；暗色瓦片是同一段纸纹的亮度起伏叠在这个色上
      background: 'oklch(22.5% 0.012 75)',
      // 高亮色（暗色模式）
      highlight: 'oklch(0.93 0.195089 103.2532 / 0.2)', // rgba(255,235,0,0.2)
    },
  },
  // 配色设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> END

  // 全局设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> START
  global: {
    // 正文字体风格：sans 系统无衬线（页面最轻）｜ serif EarlySummer 衬线、整站正文 ｜ shusong 方正书宋、仅文章正文、每篇文章按页子集（约 100 KB/篇，见 note/body-font.md）
    // [v1.0.30 书宋正文] 新增 shusong 并设为默认；sans / serif 两种模式的行为不变
    fontStyle: 'shusong', // sans | serif | shusong
    // [v1.0.29 纸质感] 仿纸质背景：一张实拍纸纹做成的无缝小瓦片（明暗各一张，约 9KB / 6KB）平铺在 body 上。
    // 样式在 src/styles/paper.css，做法与调法见 note/paper-texture.md；false 时只剩上面的纸色，无纹理
    paper: true, // true | false
    // 文章发布日期显示格式，作用于文章列表与文章页日期组件（PostDate.astro）
    dateFormat: 'YYYY-MM-DD', // YYYY-MM-DD | MM-DD-YYYY | DD-MM-YYYY | MMM D YYYY | D MMM YYYY
    // 全局是否显示文章目录（TOC），单篇文章可在 frontmatter 用 toc 字段覆盖
    toc: true, // true | false
    // 是否允许渲染 KaTeX 数学公式
    // 注意：样式按需注入，只有 frontmatter 写了 `math: true` 的文章页才会加载 KaTeX 样式表
    katex: true, // true | false
    // 减少动效：开启后页面切换、主题切换等动画直接到位，不做过渡
    reduceMotion: false, // true | false
  },
  // 全局设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> END

  // 标签设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> START
  tags: {
    // 标签页（/tags/ 与 /tags/<标签>/）分两块渲染：先「主题」，后「作者」
    // 判定规则：列在 authors 里的标签归入「作者」，其余标签一律归入「主题」——
    // 新增分类标签零维护；新引用一位作者时把名字补进 authors（须与 frontmatter 逐字一致），
    // 否则它会落在「主题」块。本数组的顺序不影响展示，展示仍按文章数降序
    authors: [
      '史铁生',
      '钱理群',
      '周国平',
      '朱自清',
      '查尔斯·狄更斯',
      '孔庆东',
      '鲁迅',
      '普希金',
      '瞿秋白',
      '史蒂芬·茨威格',
      '宋濂',
      '苏珊·桑塔格',
      '徐可加',
      '尤里·纳吉宾',
      '郁达夫',
      '张爱玲',
      '海明威',
      '弗罗斯特',
      '刘成章',
      '舒婷',
      '艾青',
    ],
    // 两块的标题文案：走导航同款显示字体，改字后必须重建 EarlySummer-Subset（note/font-subset.md）
    themeLabel: '主题',
    authorLabel: '作者',
  },
  // 标签设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> END

  // [评论系统永久停用] 本站确定不会使用评论功能（2026-09-27 决定），整块已注释。
  // 组件：src/components/Comment/（4 个文件、412 行）→ 备份/comment-backup/components/
  // 样式：src/styles/comment.css（208 行）→ 备份/comment-backup/
  // 资源：public/giscus/（2 个主题 css）→ 备份/comment-backup/giscus/
  // 依赖：package.json 的 @waline/client 与 twikoo 已移除
  // 恢复方法（5 处）：本块注释、types/index.d.ts 的 comment 字段、Layout.astro 的 MarginBottom、
  // posts/[slug].astro 的 <Comment /> 与 comment.css、以及 git mv 回组件/样式/资源并重装依赖
  // 详见 note/disabled-features.md 第 3 节
  // 评论设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> START
  // comment: {
  //   // 评论总开关（false 时下面三家都不渲染）
  //   // 还要对应平台的凭据非空才会启用，见 Comment/Index.astro 的判定
  //   enabled: true, // true | false
  //   // Giscus —— 基于 GitHub Discussions，数据存在你自己的仓库（https://giscus.app/）
  //   giscus: {
  //     repo: '', // 例：'Guiyuan1111/guiyuan1111.cn'，非空即启用
  //     repoId: '',
  //     category: '',
  //     categoryId: '',
  //     mapping: 'pathname', // 评论与页面的对应方式，一般保持 pathname
  //     strict: '0',
  //     reactionsEnabled: '1',
  //     emitMetadata: '0',
  //     inputPosition: 'bottom', // 评论框位置：bottom | top
  //   },
  //   // Twikoo —— 自建/托管后端，需要腾讯云等环境的 envId（https://twikoo.js.org/）
  //   twikoo: {
  //     envId: '', // 非空即启用
  //   },
  //   // Waline —— 原本实际在用的一家，serverURL 非空即启用（https://waline.js.org/en/）
  //   waline: {
  //     // ⚠️ 停用前仍指向主题作者的评论服务器
  //     serverURL: 'https://retypeset-comment.radishzz.cc',
  //     // 表情包来源，可加多行
  //     emoji: [
  //       'https://unpkg.com/@waline/emojis@1.2.0/tw-emoji',
  //       // 'https://unpkg.com/@waline/emojis@1.2.0/bmoji',
  //       // 更多表情：https://waline.js.org/en/guide/features/emoji.html
  //     ],
  //     search: false, // 评论区 GIF 搜索
  //     imageUploader: false, // 评论区图片上传
  //   },
  // },
  // 评论设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> END

  // SEO 设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> START
  seo: {
    // Twitter/X 账号，输出 <meta name="twitter:site">；留空则不输出
    // [v1.0.9 站点化] 已清空主题作者的账号，需要时填自己的（如 '@yourname'）
    twitterID: '',
    // 搜索引擎站长验证：把后台给的验证码填进来，构建时输出对应 <meta> 标签
    // [v1.0.9 站点化] 已清空主题作者的验证码（原作者的码验证不了本站），按需填入自己的
    verification: {
      // Google Search Console → <meta name="google-site-verification">
      // https://search.google.com/search-console
      google: '',
      // Bing 网站管理员工具 → <meta name="msvalidate.01">
      // https://www.bing.com/webmasters
      bing: '',
      // Yandex 网站管理员 → <meta name="yandex-verification">，留空则不输出
      // https://webmaster.yandex.com
      yandex: '',
      // 百度搜索资源平台 → <meta name="baidu-site-verification">，留空则不输出
      // https://ziyuan.baidu.com
      baidu: '',
    },
    // Google Analytics 统计 ID（形如 G-XXXXXXX），留空则不加载
    // 以 type="text/partytown" 在 Web Worker 中执行，不占主线程（Head.astro）
    // https://analytics.google.com
    googleAnalyticsID: '',
    // Umami 统计网站 ID（UUID），留空则不加载，同样走 Partytown（Head.astro）
    // [v1.0.9 站点化] 已清空主题作者的 ID（此前访问数据会计入作者账号）；自建 Umami 后填入
    // https://cloud.umami.is
    umamiAnalyticsID: '',
    // Folo 订阅验证：两项都填了才会给 RSS/Atom 输出 folo_challenge meta（feed.ts）
    // https://folo.is/
    folo: {
      feedID: '',
      userID: '',
    },
  },
  // SEO 设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> END

  // 页脚设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> START
  footer: {
    // 页脚社交链接，按数组顺序渲染；取消对应块的注释即可增加一项
    links: [
      {
        name: 'RSS',
        url: '/atom.xml', // 或 /rss.xml
      },
      {
        name: 'GitHub',
        url: 'https://github.com/Guiyuan1111/guiyuan1111.cn',
      },
      {
        name: 'Email',
        url: 'guiyuan1111@qq.com',
      },
    ],
    // 网站起始年份，与当前年份相同时页脚只显示一个年份，不同则显示 "起始年 - 当前年"
    startYear: 2025,
  },
  // 页脚设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> END

  // 预加载与资源设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> START
  preload: {
    // 远程图床域名
    // 非空时会被写入 astro.config.ts 的图片 remotePatterns 白名单：只有该域名（https）的远程图片
    // 才会进入构建期优化与 LQIP 占位生成，其余外链图会被拒绝
    // [v1.0.9 站点化] 已清空主题作者的图床域名（内容图片已全部本地化，无需远程白名单）；
    // 使用远程图床时再填入自己的域名
    imageHostURL: '',
    // 自定义 Google Analytics 脚本地址
    // 用于把统计脚本代理到自己的域名以规避广告拦截；留空则用官方 googletagmanager.com 地址（Head.astro）
    // https://gist.github.com/xiaopc/0602f06ca465d76bd9efd3dda9393738
    customGoogleAnalyticsJS: '',
    // 自定义 Umami 脚本地址
    // 自建 Umami 或代理脚本到自有域名时填写，需配合上方 umamiAnalyticsID 使用；留空则用官方 cloud.umami.is 地址
    // [v1.0.9 站点化] 已清空主题作者的自建统计实例地址
    // https://umami.is/docs/bypass-ad-blockers
    customUmamiAnalyticsJS: '',
  },
  // 预加载与资源设置 >>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>>> END
}

// 以下导出供 astro.config 等模块直接使用，通常无需改动
// base：把 '/' 归一化成空字符串，其余去掉末尾斜杠，方便拼 URL
export const base = themeConfig.site.base === '/' ? '' : themeConfig.site.base.replace(/\/$/, '')
