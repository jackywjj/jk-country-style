# JK 国家色文章排版

`jk-country-style` 是一个文章排版 Skill，为微信公众号、博客、专栏、通讯和其他图文稿提供 72 套主题。每套以国家关联色为起点，配有主色、浅底、点睛色、首屏与正文结构，以及同文 HTML 样张。

## 使用 Skill

项目根目录即 Skill 目录。将 [SKILL.md](SKILL.md)、`themes/` 和 `scripts/` 一起使用。在 Codex 中可用 `$jk-country-style` 调用已加载的 Skill。

- `用 $jk-country-style 的 DK 为这篇访谈排微信公众号正文，生成可粘贴的 HTML。`
- `用 $jk-country-style 为这篇博客比较 JP 和 FR，用同一份原稿做两版预览。`
- `用 $jk-country-style 为这篇展览通讯选一套适合大图和展签的风格，给出排版方案。`

## 将 Markdown 排成成稿

使用 Node.js 20.19 或更新版本。在项目根目录安装一次锁定的运行依赖，然后指定原稿、主题和平台。

```bash
npm ci --ignore-scripts
node scripts/format.mjs render article.md --theme DK --platform wechat --out out
node scripts/format.mjs render article.md --theme DK --platform blog --out out
```

校验通过后会保存正文 `.html` 和 `-preview.html`。在浏览器打开预览，用按钮复制富文本。博客正文是可嵌入站点的 `<article>`，公众号正文是带内联样式的 `<section>`。可对编辑过的正文再次运行平台校验。

```bash
node scripts/format.mjs check out/article-DK-wechat.html --platform wechat
```

用 Markdown 一级标题作题名，二级标题分章。没有一级标题时采用文件名。原稿里的章节、正文、图片和引语按原顺序输出。需要图版或引语开篇时，把独立图片或引语写在一级标题之前。独立成段的图片以 Markdown `title` 作为图注，替代文字保持原样。原稿目录内以相对路径引用的 PNG、JPEG、GIF 和 WebP 会内嵌，网页图片保留地址。博客也可保留 `/images/` 一类的站点路径，浏览器预览中需要从对应站点查看这些图。

要使用主题原有的数字组，在一个 Markdown 引用中分三段写加粗数字、单位和说明，例如 `> **42**`、`> 条记录`、`> 截至周五`，用只含 `>` 的空行分段。

四列及以上的表格在公众号正文中按原表逐行展示，每个字段带列名。博客保留表格结构，可以在表格区域内横向滚动。成稿校验覆盖结构、样式、图片和链接地址、样张占位符、可计算的文字对比度、字号和固定宽度，并核对原稿块顺序及内容。交付前用浏览器检查 320px 和 390px 下的换行与溢出。公众号编辑器的最终回显以实贴为准。

## 浏览与取样

在浏览器中打开 [72 套正式主题库](themes/index.html)，可按主题名、国家代码和文章结构查找。每套含原版正文、48 个预览区块及 24 个可复制组件。

在主题页切到「设计与套用」，可查看设计变量、原版阅读顺序和 Markdown 映射，并下载 HTML 正文骨架及 Markdown 使用配方。主题库支持离线使用。

```bash
node scripts/theme.mjs list
node scripts/theme.mjs list 访谈
node scripts/theme.mjs show DK
node scripts/theme.mjs show DK --html
```

`show … --html` 返回用于套排的演示片段，其中 `{{PHOTO_*}}` 为图片占位符。用于正式稿件时，按 [平台排版指南](SKILL.md#输出与检查) 填入原文和图片。

## 关于作者

**Jacky Wu** · [GitHub @jackywjj](https://github.com/jackywjj)

- 联系邮箱 · [ecstorm@gmail.com](mailto:ecstorm@gmail.com)
- 微信公众号 · **玩AI的杰克**
- 微信视频号 · **玩AI的杰克**

在微信中搜索「玩AI的杰克」即可找到同名公众号和视频号。

[MIT 许可证](LICENSE)
