# JK 国家色文章排版

`jk-country-style` 是一个文章排版 Skill，为微信公众号、博客、专栏、通讯和其他图文稿提供 72 套主题。每套以国家关联色为起点，配有主色、浅底、点睛色、首屏与正文结构，以及同文 HTML 样张。

## 使用 Skill

项目根目录即 Skill 目录。将 [SKILL.md](SKILL.md)、`themes/` 和 `scripts/` 一起使用。在 Codex 中可用 `$jk-country-style` 调用已加载的 Skill。

- `用 $jk-country-style 的 DK 为这篇访谈排微信公众号正文，生成可粘贴的 HTML。`
- `用 $jk-country-style 为这篇博客比较 JP 和 FR，用同一份原稿做两版预览。`
- `用 $jk-country-style 为这篇展览通讯选一套适合大图和展签的风格，给出排版方案。`

## 浏览与取样

在浏览器中打开 [72 套正式主题库](themes/index.html)，可按主题名、国家代码和文章结构查找。每套含原版正文、48 个预览区块及 24 个可复制组件。

在主题页切到「设计与套用」，可查看设计变量、原版阅读顺序和 Markdown 映射，并下载 HTML 正文骨架及 Markdown 使用配方。主题库支持离线使用。命令行使用 Node.js 标准库。

```bash
node scripts/theme.mjs list
node scripts/theme.mjs list 访谈
node scripts/theme.mjs show DK
node scripts/theme.mjs show DK --html
```

`show … --html` 返回用于套排的演示片段，其中 `{{PHOTO_*}}` 为图片占位符。用于正式稿件时，按 [平台排版指南](SKILL.md#输出与检查) 填入原文和图片。

[MIT 许可证](LICENSE)
