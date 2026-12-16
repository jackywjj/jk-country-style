(() => {
  const { themes } = countryCatalog;
  const { build, escape, withPhotos } = countryComponents;
  const main = document.querySelector('#library');
  const status = document.querySelector('#action-status');
  let messageTimer;

  const themeHref = (code, view) => '#theme/' + code + (view ? '/' + view : '');
  const palette = ({ main: primary, pale, accent }) =>
    '<div class="palette" aria-label="主色 ' + primary + '，浅底 ' + pale + '，点睛色 ' + accent + '">' +
    [primary, pale, accent].map((color) => '<span style="background-color:' + color + '"></span>').join('') + '</div>';
  const announce = (text) => {
    status.textContent = text;
    clearTimeout(messageTimer);
    messageTimer = setTimeout(() => { status.textContent = ''; }, 5500);
  };

  function showIndex() {
    main.innerHTML = `
      <header class="masthead">
        <h1>国家色主题库</h1>
        <p>72 套文章排版，适用于微信公众号、博客和专栏。</p>
      </header>
      <div class="index-controls">
        <label class="filter-input" for="theme-search">查找主题
          <input id="theme-search" type="search" placeholder="国家、主题、代码或文章结构">
        </label>
        <span id="result-count" class="results-count" role="status"></span>
      </div>
      <div id="theme-results"></div>`;
    const search = main.querySelector('#theme-search');
    const results = main.querySelector('#theme-results');
    const count = main.querySelector('#result-count');
    function renderResults() {
      const filter = search.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
      const matching = themes.filter((sample) => {
        const searchable = [sample.name, sample.country, sample.code, sample.note, sample.summary, sample.use].join(' ').toLowerCase();
        return filter.every((token) => searchable.includes(token));
      });
      count.textContent = '显示 ' + matching.length + ' 套';
      const cards = matching.map((sample) => (
        '<li><a class="theme-link" data-library-route data-theme="' + sample.code + '" href="' + themeHref(sample.code) + '">' + palette(sample) +
        '<span><span class="theme-name">' + escape(sample.name) + ' <small>' + sample.code + '</small></span><br>' +
        '<span class="theme-note">' + escape(sample.note) + '</span></span></a></li>'
      )).join('');
      results.innerHTML = cards ? '<ul class="theme-grid">' + cards + '</ul>' :
        '<p>未找到匹配的主题，试试国家名或两位国家代码。</p>';
    }
    search.addEventListener('input', renderResults);
    renderResults();
  }

  async function copyHtml(html, preview) {
    const copied = await copyArticleHtml(html, preview);
    announce(copied ? '已复制，可粘贴到公众号正文。' : '已选中区块，请按 ⌘C 或 Ctrl+C 复制。');
  }

  function download(name, content, type) {
    const link = document.createElement('a');
    const url = URL.createObjectURL(new Blob([content], { type }));
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function showTheme(theme) {
    const design = build(theme);
    const components = design.groups.flatMap(({ blocks }) => blocks);
    const core = components.filter(({ core: reusable }) => reusable);
    const blockById = new Map(components.map((block) => [block.id, block]));
    const order = design.landmarks.join(' → ');
    const usage = theme.use ? '适用题材包括' + theme.use + '。' : '';
    const { focus, grouping, accent } = countryRecipes[theme.code];
    const recipeHeadings = ['套用项', '做法'];
    const recipeRows = [['首屏焦点', focus], ['章节分组', grouping], ['点睛色用法', accent]];
    const getBlock = (id) => design.wrap(blockById.get(id).html);
    const markdownCell = (value) => String(value).replaceAll('|', '\\|');
    const markdownTable = (headings, rows) =>
      [headings, headings.map(() => '---'), ...rows].map((row) => '| ' + row.map(markdownCell).join(' | ') + ' |').join('\n');
    const makeTable = (headings, rows, formatCell = escape) =>
      '<table><thead><tr>' + headings.map((heading) => '<th scope="col">' + escape(heading) + '</th>').join('') +
      '</tr></thead><tbody>' + rows.map(([first, ...rest]) =>
        '<tr><th scope="row">' + escape(first) + '</th>' + rest.map((value) => '<td>' + formatCell(value) + '</td>').join('') + '</tr>'
      ).join('') + '</tbody></table>';

    document.title = theme.name + ' · 国家色主题库';
    main.innerHTML = `
      <header class="details-head">
        <a href="#themes" data-library-route>返回主题索引</a>
        <h1>${escape(theme.name)}</h1>
        <p>${escape(theme.country)} · ${theme.code} · ${escape(theme.note)}</p>
        ${palette(theme)}
      </header>
      <div class="theme-tools">
        <nav class="view-switch" aria-label="主题内容">
          <a data-library-route data-view="article" href="${themeHref(theme.code, 'article')}">原版正文</a>
          <a data-library-route data-view="blocks" href="${themeHref(theme.code, 'blocks')}">${components.length} 个区块</a>
          <a data-library-route data-view="recipe" href="${themeHref(theme.code, 'recipe')}">设计与套用</a>
        </nav>
        <span class="theme-note">${core.length} 个常用组件可复制</span>
      </div>
      <div id="theme-content"></div>`;
    const content = main.querySelector('#theme-content');

    function showArticle() {
      const html = withPhotos(theme.article);
      content.innerHTML = `
        <div class="sample-tools">
          <h2>旧车站的第二次开门</h2>
          <button type="button" class="action primary" id="copy-article">复制公众号正文</button>
        </div>
        <div class="sample-frame article-sample">${html}</div>`;
      content.querySelector('#copy-article').addEventListener('click', () => {
        copyHtml(html, content.querySelector('.article-sample'));
      });
    }

    function showBlocks() {
      const jumps = design.groups.map(({ id, label }) =>
        '<a data-library-route href="' + themeHref(theme.code, 'block-' + id) + '">' + label + '</a>').join('');
      content.innerHTML = `
        <nav aria-label="区块类别" class="group-jumps">${jumps}</nav>
        ${design.groups.map(({ id, label, blocks }) => `
          <section class="component-group" id="block-${id}" aria-labelledby="heading-${id}">
            <h2 id="heading-${id}">${label}</h2>
            <div class="component-grid">
              ${blocks.map((block) => `
                <article class="component-item" id="component-${block.id}">
                  <div class="component-head">
                    <h3>${block.label}</h3>
                    ${block.core ? '<button type="button" class="action" data-copy="' + block.id +
                      '" aria-label="复制' + block.label + '">复制</button>' : ''}
                  </div>
                  <p>${escape(block.use)}</p>
                  <div class="block-example">${withPhotos(getBlock(block.id))}</div>
                </article>`).join('')}
            </div>
          </section>`).join('')}`;
    }

    function showRecipe() {
      const variables = makeTable(['变量', '值'], design.variables);
      const mapping = makeTable(['Markdown 或稿件元素', '组件', '套用方式'],
        design.mapping.map(([name, id, tip]) => [name, blockById.get(id).label, tip]));
      content.innerHTML = `
        <div class="handbook">
          <section>
            <h2>使用配方</h2>
            <p>${escape(theme.summary)}${escape(usage)}</p>
            ${makeTable(recipeHeadings, recipeRows)}
            <p><strong>原版阅读顺序</strong><br>${escape(order)}</p>
            <ol>
              <li>先按原版顺序标记题名、章题、图注和结尾，再将实际稿件的文图填入骨架。</li>
              <li>保持图注与对应图片相邻。有三章以外的内容时，选择相同作用的章组继续编排。</li>
              <li>用原版数字组或短引语强调关键材料，核对 320px、390px 渲染后再到公众号编辑器实贴。</li>
            </ol>
          </section>
          <section>
            <h2>设计变量</h2>
            ${variables}
          </section>
          <section>
            <h2>Markdown 映射</h2>
            ${mapping}
          </section>
          <section>
            <h2>正文骨架</h2>
            <p>用实际内容替换双花括号中的字段。实际图片尺寸或比例变化时，更新图片宽高和替代文字。骨架保留原主题的结构与内联样式。</p>
            <div class="actions">
              <button type="button" class="action primary" id="download-skeleton">下载 HTML 骨架</button>
              <button type="button" class="action" id="download-recipe">下载使用配方</button>
            </div>
            <details>
              <summary>查看骨架源码</summary>
              <pre><code>${escape(design.skeleton())}</code></pre>
            </details>
          </section>
        </div>`;
      content.querySelector('#download-skeleton').addEventListener('click', () => {
        download(theme.code + '-' + theme.name + '-正文骨架.html', design.skeleton(), 'text/html;charset=utf-8');
      });
      content.querySelector('#download-recipe').addEventListener('click', () => {
        const entries = design.mapping.map(([name, id, tip]) => [name, blockById.get(id).label, tip]);
        const library = design.groups.flatMap(({ label, blocks }) => blocks
          .filter((block) => block.core).map((block) => [label, block.label, block.use]));
        const markdown = [
          '# ' + theme.name + ' · ' + theme.code,
          '## 使用配方', theme.summary + usage, markdownTable(recipeHeadings, recipeRows), '原版阅读顺序', order,
          '保持文图归属与原稿语义，使用对应章组扩充正文。先检查 320px、390px 的字号和换行，再确认公众号编辑器回显。',
          '## 设计变量', markdownTable(['变量', '值'], design.variables),
          '## 常用组件', markdownTable(['类别', '组件', '用法'], library),
          '## Markdown 映射', markdownTable(['稿件元素', '组件', '套用方式'], entries),
          '## 正文骨架', '替换双花括号字段，并将图片宽高、地址和替代文字换成实际数据。',
          '```html\n' + design.skeleton() + '\n```'
        ].join('\n\n');
        download(theme.code + '-' + theme.name + '-使用配方.md', markdown, 'text/markdown;charset=utf-8');
      });
    }

    let activeView;
    function changeView(section) {
      const blockLink = section.startsWith('block-') || section.startsWith('component-');
      const view = blockLink ? 'blocks' : ['blocks', 'recipe'].includes(section) ? section : 'article';
      if (view !== activeView) {
        activeView = view;
        status.textContent = '';
        for (const tab of main.querySelectorAll('[data-view]')) {
          if (tab.dataset.view === view) tab.setAttribute('aria-current', 'page');
          else tab.removeAttribute('aria-current');
        }
        ({ article: showArticle, blocks: showBlocks, recipe: showRecipe })[view]();
      }
      if (blockLink) document.getElementById(section)?.scrollIntoView();
    }

    content.addEventListener('click', (event) => {
      const button = event.target.closest('[data-copy]');
      if (!button) return;
      const html = withPhotos(getBlock(button.dataset.copy));
      const preview = button.closest('.component-item').querySelector('.block-example');
      copyHtml(html, preview);
    });
    return changeView;
  }

  const indexTitle = document.title;
  let activeTheme;
  let changeView;

  function renderRoute(fragment = location.hash) {
    const hash = fragment.slice(1);
    const [prefix, code, section = ''] = hash.split('/');
    const legacyCode = new URLSearchParams(location.search).get('theme');
    const selected = prefix === 'theme' ? code : hash === 'themes' ? null : legacyCode;
    const theme = themes.find(({ code: key }) => key === selected?.toUpperCase()) ?? null;
    if (theme !== activeTheme) {
      activeTheme = theme;
      status.textContent = '';
      window.scrollTo(0, 0);
      if (theme) {
        changeView = showTheme(theme);
      } else {
        changeView = undefined;
        document.title = indexTitle;
        showIndex();
      }
    }
    changeView?.(prefix === 'theme' ? section : hash);
  }

  document.addEventListener('click', (event) => {
    const link = event.target.closest('a[data-library-route]');
    if (!link || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    const fragment = link.getAttribute('href');
    if (location.hash !== fragment) {
      try {
        history.pushState(null, '', fragment);
      } catch (error) {
        // Some local previews restrict history updates. Rendering still works in place.
        if (error.name !== 'SecurityError') throw error;
      }
    }
    renderRoute(fragment);
  });
  window.addEventListener('hashchange', () => renderRoute());
  renderRoute();
})();
