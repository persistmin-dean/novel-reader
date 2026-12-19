
// ==UserScript==
// @name         玄鉴仙族·纯正文阅读器
// @namespace    local.kenshuzw.reader
// @version      3.0.0
// @description  纯正文阅读、广告区域过滤、无整页闪屏翻页
// @match        https://m.kenshuzw.la/xiaoshuo/259054/*
// @match        http://m.kenshuzw.la/xiaoshuo/259054/*
// @run-at       document-start
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  if (window.top !== window) return;

  const ROOT_ID = 'xj-reader-root';
  if (document.getElementById(ROOT_ID)) return;

  // 尽早隐藏原网页，减少原始页面闪现
  const earlyStyle = document.createElement('style');
  earlyStyle.textContent = `
    html.xj-reader-loading body {
      visibility: hidden !important;
    }
    html.xj-reader-loading {
      background: #f3ead7 !important;
    }
  `;

  (document.documentElement || document).appendChild(earlyStyle);
  document.documentElement.classList.add('xj-reader-loading');

  const EXCLUDE =
    /上一章|下一章|下一页|上一页|章节目录|加入书签|最新网址|本周热推|正在手打|请稍等|刷新页面|本站所有小说|首页|排行|搜书|书架|广告|下载APP/;

  const BAD_SELECTOR = [
    'script', 'style', 'noscript', 'iframe',
    'header', 'footer', 'nav', 'form',
    '[class*="advert"]', '[id*="advert"]',
    '[class*="banner"]', '[id*="banner"]',
    '[class*="recommend"]', '[id*="recommend"]',
    '[class*="comment"]',
    '[class*="header"]', '[class*="footer"]',
    '[class*="navbar"]'
  ].join(',');

  const clean = s =>
    (s || '')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .trim();

  function score(el) {
    if (!el || !el.getBoundingClientRect) return -1;

    const text = clean(el.innerText || el.textContent);

    if (text.length < 80) return -1;

    const links = [...el.querySelectorAll('a')];

    const linkChars = links.reduce(
      (n, a) => n + clean(a.innerText || a.textContent).length,
      0
    );

    if (linkChars / Math.max(text.length, 1) > 0.4) {
      return -1;
    }

    const idClass =
      (String(el.id || '') + ' ' +
       String(el.className || '')).toLowerCase();

    let value = Math.min(text.length, 20000);

    value += el.querySelectorAll('p,br').length * 30;

    value +=
      (el.innerText || '')
        .split(/\n+/)
        .filter(x => clean(x)).length * 10;

    value -= linkChars * 2;

    if (/content|chapter|read|text|book|novel|article/.test(idClass)) {
      value += 3000;
    }

    if (/advert|banner|nav|footer|header|comment|recommend|menu/.test(idClass)) {
      value -= 8000;
    }

    if (EXCLUDE.test(text.slice(0, 120))) {
      value -= 3000;
    }

    return value;
  }

  function findContent(doc) {
    const selectors = [
      '#content',
      '#chaptercontent',
      '#chapter-content',
      '#booktext',
      '.content',
      '.read-content',
      '.chapter-content',
      '.book-content',
      '.txt',
      '.readTxt',
      '.read-content-wrap',
      'article',
      'main'
    ];

    const all = [];

    selectors.forEach(sel => {
      doc.querySelectorAll(sel).forEach(el => all.push(el));
    });

    doc.querySelectorAll('div,section').forEach(el => {
      if (el.querySelectorAll('div,section').length < 45) {
        all.push(el);
      }
    });

    const candidates = [...new Set(all)]
      .sort((a, b) => score(b) - score(a));

    return candidates.length && score(candidates[0]) > 0
      ? candidates[0]
      : doc.body;
  }

  function extractLines(doc) {
    const source = findContent(doc);
    const clone = source.cloneNode(true);

    clone.querySelectorAll(BAD_SELECTOR).forEach(n => n.remove());

    clone.querySelectorAll('a,button').forEach(n => {
      const t = clean(n.innerText || n.textContent);

      if (!t || EXCLUDE.test(t)) {
        n.remove();
      }
    });

    clone.querySelectorAll('*').forEach(n => {
      const t = clean(n.innerText || n.textContent);

      if (t && t.length < 260 && EXCLUDE.test(t)) {
        n.remove();
      }
    });

    const raw = (clone.innerText || clone.textContent || '')
      .replace(/\r/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n');

    return raw
      .split(/\n+/)
      .map(clean)
      .filter(line =>
        line &&
        !EXCLUDE.test(line) &&
        line.length < 1200
      );
  }

  function findNext(doc) {
    const links = [...doc.querySelectorAll('a[href]')]
      .map(a => ({
        a,
        t: clean(a.innerText || a.textContent)
          .replace(/\s/g, '')
      }))
      .filter(x => x.t);

    const priorities = [
      x => x.t === '下一页' ||
           x.t.includes('下一页继续阅读'),

      x => x.t.includes('下一节'),

      x => x.t.includes('下一章')
    ];

    for (const test of priorities) {
      const hit = links.find(test);

      if (hit) {
        return {
          url: hit.a.href,
          label: hit.t
        };
      }
    }

    return null;
  }

  function makeParagraphs(lines) {
    const frag = document.createDocumentFragment();

    lines.forEach(line => {
      const p = document.createElement('p');
      p.textContent = line;
      frag.appendChild(p);
    });

    return frag;
  }

  function init() {
    if (!document.body || document.getElementById(ROOT_ID)) {
      return false;
    }

    const lines = extractLines(document);

    if (!lines.length) {
      document.documentElement.classList.remove(
        'xj-reader-loading'
      );
      return false;
    }

    const css = document.createElement('style');

    css.textContent = `
      html,body {
        margin:0 !important;
        padding:0 !important;
        background:#f3ead7 !important;
      }

      body {
        color:#332b22 !important;
      }

      #${ROOT_ID} {
        display:block !important;
        min-height:100vh !important;
        box-sizing:border-box !important;
        padding:24px 20px 110px !important;
        background:#f3ead7 !important;
        color:#332b22 !important;
        font-family:-apple-system,BlinkMacSystemFont,
          "PingFang SC",sans-serif !important;
      }

      #xj-reader-article {
        font-size:var(--xj-font-size,20px) !important;
        line-height:1.9 !important;
        color:#332b22 !important;
        overflow-wrap:anywhere !important;
        word-break:break-word !important;
      }

      #xj-reader-article p {
        margin:0 0 1em !important;
        padding:0 !important;
        text-indent:2em !important;
        font:inherit !important;
        line-height:inherit !important;
        color:inherit !important;
      }

      #xj-reader-toolbar {
        position:fixed !important;
        right:12px !important;
        bottom:calc(18px + env(safe-area-inset-bottom)) !important;
        z-index:2147483647 !important;
        display:flex !important;
        align-items:center !important;
        gap:8px !important;
        padding:7px !important;
        box-sizing:border-box !important;
        border:1px solid rgba(95,72,43,.22) !important;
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
        height:44px !important;
        min-width:48px !important;
        padding:0 14px !important;
        margin:0 !important;
        border:0 !important;
        border-radius:999px !important;
        background:#d9c7a8 !important;
        color:#493824 !important;
        font-family:-apple-system,sans-serif !important;
        font-size:16px !important;
        font-weight:600 !important;
        line-height:1 !important;
        white-space:nowrap !important;
      }

      #xj-reader-toolbar #xj-next {
        width:124px !important;
        min-width:124px !important;
        background:#8b6338 !important;
        color:#fffaf0 !important;
      }

      #xj-reader-toolbar button:disabled {
        opacity:.5 !important;
      }
    `;

    document.head.appendChild(css);

    const root = document.createElement('main');
    root.id = ROOT_ID;

    const article = document.createElement('article');
    article.id = 'xj-reader-article';
    article.appendChild(makeParagraphs(lines));

    const toolbar = document.createElement('div');
    toolbar.id = 'xj-reader-toolbar';

    const minus = document.createElement('button');
    minus.type = 'button';
    minus.textContent = 'A−';

    const plus = document.createElement('button');
    plus.type = 'button';
    plus.textContent = 'A+';

    const next = document.createElement('button');
    next.type = 'button';
    next.id = 'xj-next';

    let fontSize = 20;
    let nextInfo = findNext(document);
    let busy = false;

    function updateFont() {
      article.style.setProperty(
        '--xj-font-size',
        fontSize + 'px'
      );

      article.style.fontSize = fontSize + 'px';
    }

    minus.addEventListener('click', () => {
      fontSize = Math.max(16, fontSize - 1);
      updateFont();
    });

    plus.addEventListener('click', () => {
      fontSize = Math.min(30, fontSize + 1);
      updateFont();
    });

    function updateNextButton() {
      next.textContent = nextInfo
        ? (
            nextInfo.label.includes('下一页')
              ? '下一页 →'
              : nextInfo.label.includes('下一节')
                ? '下一节 →'
                : '下一章 →'
          )
        : '没有下一页';

      next.disabled = !nextInfo || busy;
    }

    async function goNext() {
      if (!nextInfo || busy) return;

      busy = true;
      updateNextButton();
      next.textContent = '加载中…';

      try {
        const target = new URL(
          nextInfo.url,
          location.href
        );

        if (target.origin !== location.origin) {
          throw new Error('跨域链接');
        }

        const response = await fetch(target.href, {
          credentials: 'same-origin',
          headers: {
            'X-Requested-With': 'XMLHttpRequest'
          }
        });

        if (!response.ok) {
          throw new Error('HTTP ' + response.status);
        }

        const html = await response.text();

        const doc = new DOMParser().parseFromString(
          html,
          'text/html'
        );

        const newLines = extractLines(doc);

        if (!newLines.length) {
          throw new Error('未识别到下一页正文');
        }

        // 保持当前阅读界面，只替换正文
        article.replaceChildren(
          makeParagraphs(newLines)
        );

        nextInfo = findNext(doc);

        document.title = doc.title || document.title;

        history.pushState(
          { xjReader: true },
          '',
          target.href
        );

        window.scrollTo({
          top: 0,
          behavior: 'instant'
        });

        updateFont();

      } catch (err) {
        alert(
          '下一页加载失败：' +
          err.message +
          '。将改用网站原始链接打开。'
        );

        location.href = nextInfo.url;

      } finally {
        busy = false;
        updateNextButton();
      }
    }

    next.addEventListener('click', goNext);

    toolbar.append(minus, plus, next);
    root.append(article, toolbar);

    // 阅读器独占页面
    document.body.replaceChildren(root);

    document.documentElement.classList.remove(
      'xj-reader-loading'
    );

    updateFont();
    updateNextButton();

    // 浏览器后退时重新载入对应章节
    window.addEventListener('popstate', () => {
      location.reload();
    });

    return true;
  }

  let attempts = 0;

  const timer = setInterval(() => {
    attempts++;

    if (init() || attempts >= 40) {
      clearInterval(timer);

      if (attempts >= 40) {
        document.documentElement.classList.remove(
          'xj-reader-loading'
        );
      }
    }
  }, 100);

})();
