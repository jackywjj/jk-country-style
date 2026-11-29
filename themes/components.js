const countryComponents = (() => {
  const { story, fonts, photos } = countryCatalog;
  const ink = '#20242B';
  const white = '#FFFFFF';
  const escape = (value) => String(value).replace(/[&<>"']/g, (character) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[character]
  ));
  const leaf = (value, style = '') => '<span leaf="" style="' + escape(style) + '">' + escape(value) + '</span>';
  const section = (html, style = '') => '<section style="' + escape(style) + '">' + html + '</section>';
  const line = (value, style = '') => '<p style="margin:0;' + escape(style) + '">' + leaf(value) + '</p>';
  const textOf = (node) => node.textContent.trim();
  const imageKeys = { STATION: 'station', CLOCK: 'clock', TABLE: 'table' };
  const figureNames = ['站房', '站钟', '长桌'];
  const toHex = (color) => '#' + color.match(/\d+/g).slice(0, 3)
    .map((channel) => Number(channel).toString(16).padStart(2, '0')).join('').toUpperCase();

  function withPhotos(html) {
    return html.replace(/\{\{PHOTO_(STATION|CLOCK|TABLE)\}\}/g, (_, key) => photos[imageKeys[key]]);
  }

  function readArticle(html) {
    const template = document.createElement('template');
    template.innerHTML = html;
    return template.content.firstElementChild;
  }

  function luminance(hex) {
    const channels = hex.match(/[0-9A-F]{2}/gi).map((value) => {
      const channel = Number.parseInt(value, 16) / 255;
      return channel <= .04045 ? channel / 12.92 : ((channel + .055) / 1.055) ** 2.4;
    });
    return .2126 * channels[0] + .7152 * channels[1] + .0722 * channels[2];
  }

  function contrast(first, second) {
    const levels = [luminance(first), luminance(second)].sort((a, b) => b - a);
    return (levels[0] + .05) / (levels[1] + .05);
  }

  function readable(background, ...choices) {
    return choices.find((candidate) => contrast(background, candidate) >= 4.5) ??
      (contrast(background, '#000000') >= 4.5 ? '#000000' : white);
  }

  function extract(theme) {
    const root = readArticle(theme.article);
    const elements = [...root.querySelectorAll('*')];
    const children = [...root.children];
    const find = (tag, value) => {
      const match = elements.find((element) => element.matches(tag) && textOf(element) === value);
      if (!match) throw new Error(theme.code + ' 的正文缺少 ' + value);
      return match;
    };
    const top = (node) => {
      while (node.parentElement !== root) node = node.parentElement;
      return node;
    };
    const position = (node) => elements.indexOf(node);
    const topPosition = (node) => children.indexOf(top(node));
    const ancestor = (nodes) => {
      let container = nodes[0];
      while (!nodes.every((node) => container.contains(node))) container = container.parentElement;
      return container;
    };
    const surround = (node, inner = node.outerHTML) => {
      for (let parent = node.parentElement; parent && parent !== root; parent = parent.parentElement) {
        const shell = parent.cloneNode(false);
        shell.innerHTML = inner;
        inner = shell.outerHTML;
      }
      return inner;
    };

    const title = find('h2', story.title);
    const intro = find('p', story.intro);
    const closing = find('p', story.closing);
    const quote = find('p', story.quote).closest('blockquote');
    const metricParts = [story.metric.number, story.metric.label, story.metric.note].map((text) => find('p', text));
    const metric = ancestor(metricParts);
    const chapters = story.chapters.map((chapter, index) => {
      const heading = find('h3', chapter.title);
      const body = find('p', chapter.text.join(''));
      const caption = find('p', chapter.caption);
      const image = elements.find((element) => element.matches('img') && element.alt === chapter.alt);
      if (!image) throw new Error(theme.code + ' 的正文缺少图版 ' + chapter.photo);
      const figure = ancestor([image, caption]);
      const localGroup = ancestor([heading, body]);
      const headingParent = heading.parentElement;
      const headingGroup = headingParent !== root && headingParent.children.length > 1 &&
        !headingParent.querySelector('img, blockquote, h2') && !headingParent.contains(body) &&
        headingParent.querySelectorAll('h3').length === 1 ? headingParent : heading;
      const groupIsSpecific = localGroup !== root && !localGroup.querySelector('h2') &&
        localGroup.querySelectorAll('h3').length === 1;
      const group = groupIsSpecific
        ? surround(localGroup)
        : [heading, body, figure].sort((a, b) => position(a) - position(b)).map((node) => surround(node)).join('');
      return { heading, headingGroup, body, caption, figure, image, group, name: figureNames[index] };
    });
    const openingEnd = Math.max(topPosition(title), topPosition(intro), topPosition(chapters[0].heading) - 1);
    const closingStart = topPosition(chapters[2].body) + 1;
    const opening = children.slice(0, openingEnd + 1).map((node) => node.outerHTML).join('');
    const ending = children.slice(closingStart).map((node) => node.outerHTML).join('') || surround(closing);
    const landmarks = [
      [title, '题名'], [intro, '导语'], [quote, '引语'], [metricParts[0], '数字组'], [closing, '结尾'],
      ...chapters.flatMap(({ heading, body, image, caption, name }) => [
        [heading, name + '章题'], [body, name + '正文'], [image, name + '图'], [caption, name + '图注']
      ])
    ].sort(([a], [b]) => position(a) - position(b)).map(([, label]) => label);

    return { root, title, intro, closing, quote, metric, metricParts, chapters, opening, ending, surround, landmarks };
  }

  function skeleton(root) {
    const clone = root.cloneNode(true);
    const fields = new Map([
      [story.title, '题名'], ...story.titleLines.map((text, index) => [text, '题名第' + (index + 1) + '行']),
      [story.category, '眉题'], [story.intro, '导语'], [story.quote, '引语'], [story.source, '引语出处'],
      [story.metric.number, '数字'], [story.metric.label, '单位或标签'], [story.metric.note, '数字说明'],
      [story.closing, '收尾正文']
    ]);
    story.chapters.forEach((chapter, index) => {
      const ordinal = '第' + (index + 1) + '章';
      fields.set(chapter.title, ordinal + '标题');
      fields.set(chapter.caption, ordinal + '图注');
      fields.set(chapter.index, ordinal + '索引词');
      fields.set(chapter.context, ordinal + '小标签');
      chapter.text.forEach((part, i) => fields.set(part, ordinal + ['正文前段', '关键词', '正文后段'][i]));
    });
    for (const element of clone.querySelectorAll('[leaf]')) {
      const text = textOf(element);
      if (!text) continue;
      element.textContent = '{{' + (fields.get(text) ?? ('栏目文案｜' + text)) + '}}';
    }
    for (const image of clone.querySelectorAll('img')) {
      const index = story.chapters.findIndex((chapter) => chapter.alt === image.alt) + 1;
      image.setAttribute('src', '{{第' + index + '章图片URL}}');
      image.alt = '{{第' + index + '章图片替代文字}}';
    }
    return clone.outerHTML;
  }

  function build(theme) {
    const sample = extract(theme);
    const { root, title, intro, closing, quote, metric, metricParts, chapters, surround } = sample;
    const base = root.getAttribute('style') + 'padding-bottom:12px;';
    const paper = toHex(root.style.backgroundColor);
    const foreground = readable(paper, ink, white);
    const accentInk = readable(paper, theme.main, theme.accent, foreground);
    const paleInk = readable(theme.pale, ink, theme.main);
    const blockInk = readable(theme.main, white, ink);
    const subtle = 'font-size:13px;line-height:1.55;font-family:' + fonts.sans + ';';
    const smallInk = readable(paper, theme.accent, '#4D535B', foreground);
    const bodyStyle = 'font-size:17px;line-height:1.85;';
    const headingStyle = 'font-size:20px;line-height:1.42;font-weight:750;color:' + accentInk + ';';
    const thin = '1px solid ' + theme.accent;
    const mainRule = 'border-left:3px solid ' + theme.main + ';';
    const paleCard = 'padding:12px 14px;background-color:' + theme.pale + ';color:' + paleInk + ';';
    const tintedCard = 'padding:12px 14px;background-color:' + theme.main + ';color:' + blockInk + ';';
    const titleLine = (text) => '<h4 style="margin:0;' + escape(headingStyle) + '">' + leaf(text) + '</h4>';
    const body = (text, style = '') => line(text, bodyStyle + style);
    const note = (text, style = '') => line(text, subtle + style);
    const label = (text, color = smallInk) => note(text, 'color:' + color + ';font-weight:750;');
    const stacks = (blocks) => blocks.map((html) => section(html, 'margin:0 0 11px;')).join('');
    const quoteCard = (text, byline, style = paleCard) => section(
      body(text) + (byline ? note(byline, 'margin-top:6px;') : ''), style
    );
    const listed = (items) => items.map((item, i) => line(
      (i + 1) + '　' + item, bodyStyle + 'padding:6px 0;border-bottom:' + thin + ';'
    )).join('');
    const copy = (id, labelText, html, use) => ({ id, label: labelText, html, use, core: true });
    const example = (id, labelText, html, use) => ({ id, label: labelText, html, use, core: false });

    const firstBody = chapters[0].body.cloneNode(true);
    const bold = firstBody.querySelectorAll('[leaf]')[1];
    bold.style.removeProperty('background-color');
    bold.style.padding = '0';
    bold.style.color = 'inherit';
    const shortEnding = closing.cloneNode(true);
    shortEnding.querySelector('[leaf]').textContent = '暮色进门时，窗边还留着一个座位。';
    const quoteText = '“门和钟都留在原处。”';
    const quoteNative = surround(quote);
    const figure = ({ figure: node }) => surround(node);
    const photoContext = (chapter, annotation) => figure(chapter) + note(annotation, 'margin-top:7px;color:' + smallInk + ';');
    const titleNative = surround(title);
    const introNative = surround(intro);
    const groups = [
      { id: 'opening', label: '开篇', blocks: [
        copy('native-opening', '原版开篇', sample.opening, theme.summary),
        copy('headline', '正文题名', titleNative, '沿用本主题的字号、分行与对齐。'),
        copy('lead', '导语', introNative, '交代文章的背景和阅读入口。'),
        copy('kicker', '眉题', label(story.category), '放在题名前标示栏目或题材。'),
        example('abstract', '题后摘要', titleNative + section(body('旧站保留了三件物件。它们分别改变了人怎样进门、看时间和停下来。'), paleCard), '用一句话归纳全文的对象和问题。'),
        example('question-opening', '问题开场', quoteCard('一座不再发车的车站，还能让人等什么？', '') + titleNative, '用待回答的具体问题进入正文。'),
        example('epigraph-opening', '题记领读', stacks([quoteNative, titleNative, introNative]), '当原话能概括主题时，将题记放在题名前。'),
        example('reading-guide', '阅读提示', section(label('这篇文章观察三个位置', paleInk) + listed(['广场入口', '站钟下方', '窗边长桌']), paleCard), '为按位置组织的长文提供导航。')
      ] },
      { id: 'chapters', label: '章节', blocks: [
        copy('native-chapter', '原版首章', chapters[0].group, '沿用主题的章题和段落组织。结合原版正文确定独立插图的位置。'),
        copy('chapter-title', '章题', surround(chapters[0].headingGroup), '给每个主要观察点一个短标题。'),
        copy('subheading', '章内分题', titleLine('从门外看到什么'), '用于同一章节下的小范围观察。'),
        copy('chapter-transition', '章节转场', section(body('走过门洞，再抬头看候车室里的那面钟。'), mainRule + 'padding-left:11px;'), '把这章的观察带到下一章。'),
        example('chapter-two', '原版次章', chapters[1].group, '检查第二章是否换用对齐、图幅或章节标记。'),
        example('chapter-three', '原版末章', chapters[2].group, '检查末章和结尾之间的衔接。'),
        example('brief-chapter', '短章', stacks([surround(chapters[2].heading), body('窗边没有新的隔断。长桌从光线里伸出来，两侧仍能坐人。')]), '仅有一个观察点时用章题配短段。'),
        example('section-index', '三章导读', section(listed(story.chapters.map(({ title: name }) => name)), 'border-top:' + thin + ';'), '在正文前给读者三个实际阅读节点。')
      ] },
      { id: 'body', label: '正文与信息', blocks: [
        copy('body-highlight', '正文与关键词', surround(chapters[0].body), '从段落里选一个短语作浅底加粗锚点。'),
        copy('body-bold', '正文与纯粗体', surround(chapters[0].body, firstBody.outerHTML), '对普通重点只加粗，保留正文所在容器的字色。'),
        copy('native-metric', '原版数字组', metric === root ? metricParts.map((node) => surround(node)).join('') : surround(metric), '将数字、单位或标签和说明作为一组。'),
        copy('checklist', '要点清单', listed(['门洞保持原宽', '站钟原位陈列', '旧桌继续使用']), '用于连续列出同一口径的核对项。'),
        example('comparison', '前后对照', section(stacks([label('过去', paleInk), body('人们穿过门洞去赶车。'), label('现在', paleInk), body('进门后可以看书、等人。')]), paleCard), '同一对象在两个时点使用一致的比较口径。'),
        example('definition', '术语解释', section(label('保留原位') + body('物件仍在原先的位置。使用方式可以随空间变化。'), mainRule + 'padding-left:11px;'), '给首次出现的概念附一句具体解释。'),
        example('time', '时间节点', section(note('周末 · 下午', 'font-weight:750;') + body('窗光经过高窗，落到站钟下方。'), tintedCard), '用于时间构成叙事线索的段落。'),
        example('short-note', '补充说明', stacks([body('本段观察限于开放时段。'), note('其他时段的使用情况暂未记录。', 'color:' + smallInk + ';')]), '标明说明或观察的适用范围。')
      ] },
      { id: 'images', label: '图文', blocks: [
        copy('station-figure', '站房图版', figure(chapters[0]), '沿用首图的边界及图注位置。'),
        copy('clock-figure', '站钟图版', figure(chapters[1]), '沿用中图的裁幅、留白和图注位置。'),
        copy('table-figure', '长桌图版', figure(chapters[2]), '沿用末图的图幅与收束方向。'),
        copy('caption', '独立图注', surround(chapters[0].caption), '用短句补充照片可观察到的事实。'),
        example('paired-images', '两图并读', stacks([figure(chapters[0]), figure(chapters[1])]), '对照入口与站内物件，逐图保留各自图注。'),
        example('detail-image', '从照片看细节', section(label('看表盘与窗的位置') + photoContext(chapters[1], '窗光与表盘之间隔着一段砖墙。'), 'padding-left:12px;' + mainRule), '先指出观察点，再由照片与文字验证。'),
        example('image-evidence', '图文证据', section(stacks([figure(chapters[2]), body('长桌两侧留出了让人走过的通道。')]), 'border-top:' + thin + ';padding-top:10px;'), '用于需要一句说明的证据图。'),
        example('image-credit', '图像出处', section(label('图像出处', paleInk) + note('项目虚构样稿配图 · 阅读长桌'), paleCard), '按实际来源填作者、授权或档案编号。')
      ] },
      { id: 'quotes', label: '引用', blocks: [
        copy('native-quote', '原版引语', quoteNative, '引用原话时保留引语和出处的层级。'),
        copy('short-quote', '短引语', quoteCard(quoteText, story.source), '节选应保留原意，注明出处。'),
        copy('quote-source', '引文出处', label(story.source), '在引语下交代归属，必要时加日期或页码。'),
        copy('quote-explanation', '引语与释义', stacks([quoteNative, body('这句话指出两件具体物件的位置延续至今。')]), '释义放在引文之后，以正文口吻写。'),
        example('quote-context', '先交代引语背景', stacks([body('回顾空间改造时，记录里有这样一句话。'), quoteNative]), '读者需要先知道说话的场合时使用。'),
        example('quote-on-line', '细线摘引', quoteCard(quoteText, story.source, 'border-top:' + thin + ';border-bottom:' + thin + ';padding:10px 0;'), '引语上下保留正文的阅读节奏。'),
        example('quote-margin', '页边摘引', quoteCard(quoteText, story.source, paleCard + 'margin:0 18px;'), '给短摘引留两侧缩进。'),
        example('quote-review', '摘引后回看', stacks([quoteCard(quoteText, story.source, tintedCard), note('对应第一章门洞与第二章站钟。', 'color:' + smallInk + ';')]), '让读者知道这句原话对应哪几处例证。')
      ] },
      { id: 'closing', label: '收尾', blocks: [
        copy('native-ending', '原版收尾组', sample.ending, '保留原版末章之后的顺序。末章所在区块另见原版正文。'),
        copy('ending-paragraph', '结尾段', surround(closing, shortEnding.outerHTML), '回到文章中已经出现的一个具体动作。'),
        copy('takeaway', '结论提要', section(label('结论提要', paleInk) + body('保留的位置相同，空间承担的新用途不同。'), paleCard), '报告或案例用一句可单独读懂的话收束。'),
        copy('source-note', '资料尾注', section(label('资料说明') + note('文章采用虚构样稿与同组示意图。'), 'border-top:' + thin + ';padding-top:9px;'), '放在正文之外交代样稿、材料或出处。'),
        example('ending-echo', '引语回环', stacks([quoteCard(quoteText, story.source), surround(closing)]), '让开头提过的物件在结尾再次出现。'),
        example('ending-action', '可执行结尾', section(note('到访时', 'font-weight:750;') + body('从广场走进门洞，再看站钟与窗边长桌。'), tintedCard), '适合有明确下一步的指南。'),
        example('ending-image', '尾图回看', stacks([surround(closing), figure(chapters[2])]), '选与最后一段直接相关的照片收束。'),
        example('ending-question', '延伸提问', section(body('如果留下的是站台，这段空间叙事会怎样改变？'), 'border-top:' + thin + ';padding-top:12px;'), '提问要延续文章的主题和细节。')
      ] }
    ];

    const wrap = (html) => section(html, base);
    const colors = [
      ['主色', theme.main], ['浅底', theme.pale], ['点睛色', theme.accent], ['正文背景', paper],
      ['正文字色', toHex(root.style.color)], ['主色底前景（扩展组件）', blockInk], ['浅底前景（扩展组件）', paleInk],
      ['扩展组件正文字色', foreground]
    ];
    const variables = [...colors, ['字体回退', root.style.fontFamily], ['标题字体回退', title.style.fontFamily || root.style.fontFamily],
      ['图注字体回退', fonts.sans], ['数字等宽字体回退', fonts.mono],
      ['正文', root.style.fontSize + ' / ' + root.style.lineHeight], ['图注', '13px / 1.55'],
      ['正文题名', title.style.fontSize + ' / ' + title.style.lineHeight],
      ['章节标题', chapters[0].heading.style.fontSize + ' / ' + chapters[0].heading.style.lineHeight],
      ['关键词背景', toHex(chapters[0].body.querySelectorAll('[leaf]')[1].style.backgroundColor)],
      ['版心上限', root.style.maxWidth], ['横向留白', root.style.paddingLeft]];
    const mapping = [
      ['# 题名', 'headline', '分行题名填入对应的上下两行。'],
      ['开头首段', 'lead', '按主题配方决定导语在题名前、题后或图后。'],
      ['## 章题', 'chapter-title', '有节目场次或路线编号时，优先沿用原版章组。'],
      ['### 小标题', 'subheading', '放在所属章节内。'],
      ['常规段落', 'body-highlight', '无强调时保留文字，去掉关键词样式。'],
      ['**重点**', 'body-bold', '普通重点只加粗。全篇最多五处浅底强锚点。'],
      ['> 引语', 'native-quote', '引语和出处分别填值。'],
      ['![替代文字](图片URL)', 'station-figure', '跟随原版图注位置，保留原文的图片对应关系。'],
      ['有序列表', 'checklist', '按原稿的连续顺序填入清单。'],
      ['数字、单位、说明', 'native-metric', '三项保留在同一个数字组内。'],
      ['末段', 'ending-paragraph', '有黄底、尾图或原话收束时用原版收尾组。'],
      ['来源或素材说明', 'source-note', '写在正文结尾之后。']
    ];
    return { groups, wrap, variables, mapping, landmarks: sample.landmarks, skeleton: () => skeleton(root) };
  }

  return { build, escape, withPhotos };
})();
