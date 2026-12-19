
// ==UserScript==
// @name         玄鉴仙族·纯正文阅读器
// @namespace    local.kenshuzw.reader
// @version      3.3.0
// @description  纯正文阅读、双导航、失败自动回退
// @match        https://m.kenshuzw.la/xiaoshuo/259054/*
// @match        http://m.kenshuzw.la/xiaoshuo/259054/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  if (window.top !== window || document.getElementById('xj-reader-root')) return;

  const BG = '#f3ead7';
  const COLOR = '#332b22';
  const EXCLUDE = /上一章|下一章|下一页|上一页|章节目录|加入书签|最新网址|本周热推|正在手打|请稍等|刷新页面|本站所有小说|首页|排行|搜书|书架|广告|下载APP/;
  const PLACEHOLDER = /正在手打中|内容更新后|更新推迟|请稍等片刻|暂无章节内容|章节正在更新|尚未更新/;

  const BAD = [
    'script','style','noscript','iframe',
    'header','footer','nav','form',
    '[class*="advert"]','[id*="advert"]',
    '[class*="banner"]','[id*="banner"]',
    '[class*="recommend"]','[id*="recommend"]',
    '[class*="comment"]','[id*="comment"]',
    '[class*="navbar"]','[class*="share"]'
  ].join(',');

  const clean = s => (s || '')
    .replace(/\u00a0/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();

  const textOf = el => clean(el?.innerText || el?.textContent || '');

  // 找到最可能的正文容器
  function findContent(doc) {
    const selectors = [
      '#content','#chaptercontent','#chapter-content',
      '#booktext','.content','.read-content',
      '.chapter-content','.book-content',
      '.txt','.readTxt','.read-content-wrap',
      'article','main'
    ];

    const candidates = [];

    selectors.forEach(s => {
      doc.querySelectorAll(s).forEach(el => candidates.push(el));
    });

    doc.querySelectorAll('div,section').forEach(el => {
      if (el.querySelectorAll('div,section').length < 40) {
        candidates.push(el);
      }
    });

    function score(el) {
      const text = textOf(el);
      if (text.length < 100) return -1;

      const linkText = [...el.querySelectorAll('a')]
        .reduce((n, a) => n + textOf(a).length, 0);

      if (linkText / Math.max(text.length, 1) > 0.35) return -1;

      const name = (
        String(el.id || '') + ' ' +
        String(el.className || '')
      ).toLowerCase();

      let n = Math.min(text.length, 20000);
      n += el.querySelectorAll('p,br').length * 30;
      n -= linkText * 2;

      if (/content|chapter|read|text|book|novel/.test(name)) n += 3000;
      if (/advert|banner|nav|footer|header|comment|recommend/.test(name)) n -= 8000;

      return n;
    }

    const unique = [...new Set(candidates)].sort(
      (a, b) => score(b) - score(a)
    );

    return unique.length && score(unique[0]) > 0
      ? unique[0]
      : null;
  }

  // 提取正文
  function extractLines(doc) {
    const source = findContent(doc);
    if (!source) return [];

    const clone = source.cloneNode(true);

    clone.querySelectorAll(BAD).forEach(el => el.remove());

    clone.querySelectorAll('a,button').forEach(el => {
      const t = textOf(el);
      if (!t || EXCLUDE.test(t)) el.remove();
    });

    clone.querySelectorAll('*').forEach(el => {
      const t = textOf(el);
      if (t && t.length < 250 && EXCLUDE.test(t)) {
        el.remove();
      }
    });

    const raw = (clone.innerText || clone.textContent || '')
      .replace(/\r/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+\n/g, '\n');

    return raw.split(/\n+/)
      .map(clean)
      .filter(x => x && x.length < 1500);
  }

  function isPlaceholder(lines) {
    return PLACEHOLDER.test(lines.join('\n'));
  }

  // 分别寻找下一页和下一章，不互相覆盖
  function findNavigation(doc) {
    const links = [...doc.querySelectorAll('a[href]')].map(a => ({
      url: a.href,
      text: textOf(a).replace(/\s/g, '')
    }));

    const find = patterns => {
      for (const pattern of patterns) {
        const item = links.find(x => pattern.test(x.text));
        if (item) return item;
      }
      return null;
    };

    return {
      prev: find([/^上一页$/, /上一页/, /上一章/]),
      page: find([/^下一页$/, /下一页继续阅读/, /^下一节$/]),
      chapter: find([/^下一章$/, /下一章/])
    };
  }

  function paragraphs(lines) {
    const frag = document.createDocumentFragment();

    lines.forEach(line => {
      const p = document.createElement('p');
      p.textContent = line;
      frag.appendChild(p);
    });

    return frag;
  }

  // 先提取，失败则完全不改变原网页
  const initialLines = extractLines(document);
  const initialNav = findNavigation(document);

  if (
    !initialLines.length ||
    initialLines.length < 3 ||
    isPlaceholder(initialLines)
  ) {
    return;
  }

  const root = document.createElement('main');
  root.id = 'xj-reader-root';

  const article = document.createElement('article');
  article.id = 'xj-reader-article';
  article.appendChild(paragraphs(initialLines));

  const toolbar = document.createElement('div');
  toolbar.id = 'xj-reader-toolbar';

  const css = document.createElement('style');
  css.textContent = `
    html,body {
      background:${BG} !important;
    }

    body.xj-reader-active > *:not(#xj-reader-root) {
      display:none !important;
    }

    #xj-reader-root {
      display:block !important;
      min-height:100vh !important;
      box-sizing:border-box !important;
      padding:24px 18px 110px !important;
      background:${BG} !important;
      color:${COLOR} !important;
      font-family:-apple-system,BlinkMacSystemFont,
        "PingFang SC",sans-serif !important;
    }

    #xj-reader-article {
      font-size:var(--xj-size,20px) !important;
      line-height:1.9 !important;
      color:${COLOR} !important;
      overflow-wrap:anywhere !important;
      word-break:break-word !important;
    }

    #xj-reader-article p {
      margin:0 0 1em !important;
      padding:0 !important;
      text-indent:2em !important;
      font:inherit !important;
      line-height:inherit !important;
    }

    #xj-reader-toolbar {
      position:fixed !important;
      right:8px !important;
      bottom:calc(16px + env(safe-area-inset-bottom)) !important;
      z-index:2147483647 !important;
      display:flex !important;
      align-items:center !important;
      gap:5px !important;
      padding:6px !important;
      border:1px solid rgba(95,72,43,.2) !important;
      border-radius:999px !important;
      background:rgba(255,250,239,.97) !important;
      box-shadow:0 3px 16px rgba(48,35,20,.2) !important;
    }

    #xj-reader-toolbar button {
      appearance:none !important;
      -webkit-appearance:none !important;
      display:inline-flex !important;
      align-items:center !important;
      justify-content:center !important;
      box-sizing:border-box !important;
      height:42px !important;
      min-width:43px !important;
      padding:0 9px !important;
      margin:0 !important;
      border:0 !important;
      border-radius:999px !important;
      background:#d9c7a8 !important;
      color:#493824 !important;
      font-family:-apple-system,sans-serif !important;
      font-size:14px !important;
      font-weight:600 !important;
      line-height:1 !important;
      white-space:nowrap !important;
    }

    #xj-reader-toolbar .xj-nav {
      width:83px !important;
      min-width:83px !important;
      background:#8b6338 !important;
      color:white !important;
    }

    #xj-reader-toolbar button:disabled {
      opacity:.35 !important;
    }
  `;

  document.head.appendChild(css);

  function makeButton(id, label, cls) {
    const b = document.createElement('button');
    b.type = 'button';
    b.id = id;
    b.textContent = label;
    if (cls) b.className = cls;
    return b;
  }

  const minus = makeButton('xj-minus', 'A−');
  const plus = makeButton('xj-plus', 'A+');
  const nextPage = makeButton('xj-page', '下一页', 'xj-nav');
  const nextChapter = makeButton('xj-chapter', '下一章', 'xj-nav');

  toolbar.append(minus, plus, nextPage, nextChapter);
  root.append(article, toolbar);

  let fontSize = 20;
  let nav = initialNav;
  let busy = false;

  function updateFont() {
    article.style.setProperty('--xj-size', fontSize + 'px');
    article.style.fontSize = fontSize + 'px';
  }

  minus.onclick = () => {
    fontSize = Math.max(16, fontSize - 1);
    updateFont();
  };

  plus.onclick = () => {
    fontSize = Math.min(30, fontSize + 1);
    updateFont();
  };

  function updateButtons() {
    nextPage.disabled = !nav.page || busy;
    nextChapter.disabled = !nav.chapter || busy;

    nextPage.style.display = nav.page ? 'inline-flex' : 'none';
    nextChapter.style.display = nav.chapter ? 'inline-flex' : 'none';
  }

  // 后台读取下一页；失败时回退到网站原生页面
  async function load(url) {
    if (!url || busy) return;

    busy = true;
    updateButtons();

    const button = url === nav.page?.url ? nextPage : nextChapter;
    const oldLabel = button.textContent;
    button.textContent = '加载中';

    try {
      const target = new URL(url, location.href);

      if (target.origin !== location.origin) {
        throw new Error('跨域地址');
      }

      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 15000);

      let response;
      try {
        response = await fetch(target.href, {
          credentials:'same-origin',
          cache:'no-store',
          signal:controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }

      if (!response.ok) throw new Error('HTTP ' + response.status);

      const html = await response.text();
      const doc = new DOMParser().parseFromString(html, 'text/html');
      const lines = extractLines(doc);

      // 占位页不替换正文，交给网站原生页面处理
      if (!lines.length || isPlaceholder(lines)) {
        throw new Error('目标页面没有可阅读正文');
      }

      article.replaceChildren(paragraphs(lines));
      nav = findNavigation(doc);

      document.title = doc.title || document.title;
      history.pushState({xjReader:true}, '', target.href);

      window.scrollTo({top:0, behavior:'instant'});
      updateFont();

    } catch (err) {
      // 保留网站原始导航和章节功能
      location.href = url;
      return;

    } finally {
      busy = false;
      button.textContent = oldLabel;
      updateButtons();
    }
  }

  nextPage.onclick = () => {
    if (nav.page) load(nav.page.url);
  };

  nextChapter.onclick = () => {
    if (nav.chapter) load(nav.chapter.url);
  };

  // 保留原始网页 DOM，只隐藏，不删除
  document.body.appendChild(root);
  document.body.classList.add('xj-reader-active');

  updateFont();
  updateButtons();

  // 后退恢复原始网页，避免地址和正文不一致
  window.addEventListener('popstate', () => {
    location.reload();
  });

})();
