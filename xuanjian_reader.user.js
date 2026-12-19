
// ==UserScript==
// @name         玄鉴仙族·纯净小说阅读器
// @namespace    local.kenshuzw.reader
// @version      3.2.0
// @description  正文提取、广告过滤、后台翻页、占位页识别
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

  const BG = '#f3ead7';
  const TEXT = '#332b22';
  const FONT_DEFAULT = 20;

  // 尽早隐藏原网页，减少原始排版闪现
  const earlyStyle = document.createElement('style');
  earlyStyle.textContent = `
    html.xj-loading body {
      visibility: hidden !important;
    }
    html.xj-loading {
      background: ${BG} !important;
    }
  `;
  (document.documentElement || document).appendChild(earlyStyle);
  document.documentElement.classList.add('xj-loading');

  const PLACEHOLDER_RE =
    /正在手打中|内容更新后|更新推迟|请稍等片刻|暂无章节内容|章节正在更新|尚未更新|稍后刷新/;

  const NAV_RE =
    /上一章|下一章|下一页|上一页|下一节|章节目录|加入书签|最新网址|本周热推|首页|排行|搜书|书架|下载APP|本站所有小说/;

  const REMOVE_SELECTOR = [
    'script', 'style', 'noscript', 'iframe',
    'header', 'footer', 'nav', 'form',
    '[class*="advert"]', '[id*="advert"]',
    '[class*="banner"]', '[id*="banner"]',
    '[class*="recommend"]', '[id*="recommend"]',
    '[class*="comment"]', '[id*="comment"]',
    '[class*="navbar"]', '[class*="footer"]',
    '[class*="header"]', '[class*="share"]'
  ].join(',');

  const clean = value =>
    (value || '')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .trim();

  function getText(el) {
    return clean(el?.innerText || el?.textContent || '');
  }

  function elementScore(el) {
    if (!el || !el.getBoundingClientRect) return -1;

    const text = getText(el);
    if (text.length < 80) return -1;

    const links = [...el.querySelectorAll('a')];
    const linkLength = links.reduce(
      (sum, a) => sum + getText(a).length, 0
    );

    const linkRatio = linkLength / Math.max(text.length, 1);
    if (linkRatio > 0.4) return -1;

    const identity =
      (String(el.id || '') + ' ' +
       String(el.className || '')).toLowerCase();

    let score = Math.min(text.length, 20000);

    score += el.querySelectorAll('p,br').length * 30;
    score += (el.innerText || '')
      .split(/\n+/)
      .filter(line => clean(line)).length * 10;

    score -= linkLength * 2;

    if (/content|chapter|read|text|book|novel|article/.test(identity)) {
      score += 3000;
    }

    if (/advert|banner|nav|footer|header|comment|recommend|menu/.test(identity)) {
      score -= 8000;
    }

    return score;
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

    const candidates = [];

    selectors.forEach(selector => {
      doc.querySelectorAll(selector).forEach(el => candidates.push(el));
    });

    doc.querySelectorAll('div,section').forEach(el => {
      if (el.querySelectorAll('div,section').length < 45) {
        candidates.push(el);
      }
    });

    const unique = [...new Set(candidates)];
    unique.sort((a, b) => elementScore(b) - elementScore(a));

    if (unique.length && elementScore(unique[0]) > 0) {
      return unique[0];
    }

    return doc.body;
  }

  function extractLines(doc) {
    const source = findContent(doc);
    if (!source) return [];

    const clone = source.cloneNode(true);

    clone.querySelectorAll(REMOVE_SELECTOR).forEach(el => el.remove());

    // 删除导航链接和按钮
    clone.querySelectorAll('a,button').forEach(el => {
      const text = getText(el);
      if (!text || NAV_RE.test(text)) el.remove();
    });

    // 删除短广告和推广文本
    clone.querySelectorAll('*').forEach(el => {
      const text = getText(el);
      if (text && text.length < 260 && NAV_RE.test(text)) {
        el.remove();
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
      .filter(line => line && line.length < 1500);
  }

  function isPlaceholder(lines) {
    const text = lines.join('\n');
    return PLACEHOLDER_RE.test(text);
  }

  // 优先识别下一页，其次下一节，最后下一章
  function findNext(doc) {
    const links = [...doc.querySelectorAll('a[href]')]
      .map(a => ({
        url: a.href,
        text: getText(a).replace(/\s/g, '')
      }))
      .filter(x => x.text && !x.url.startsWith('javascript:'));

    const tests = [
      x => x.text === '下一页' ||
           x.text.includes('下一页继续阅读'),
      x => x.text.includes('下一节'),
      x => x.text.includes('下一章')
    ];

    for (const test of tests) {
      const found = links.find(test);
      if (found) return found;
    }

    return null;
  }

  function makeParagraphs(lines) {
    const fragment = document.createDocumentFragment();

    lines.forEach(line => {
      const p = document.createElement('p');
      p.textContent = line;
      fragment.appendChild(p);
    });

    return fragment;
  }

  function init() {
    if (!document.body || document.getElementById(ROOT_ID)) {
      return false;
    }

    const initialLines = extractLines(document);

    if (!initialLines.length || isPlaceholder(initialLines)) {
      document.documentElement.classList.remove('xj-loading');
      return false;
    }

    const style = document.createElement('style');

    style.textContent = `
      html,body {
        margin:0 !important;
        padding:0 !important;
        background:${BG} !important;
      }

      body {
        color:${TEXT} !important;
      }

      #${ROOT_ID} {
        display:block !important;
        min-height:100vh !important;
        box-sizing:border-box !important;
        padding:24px 20px 115px !important;
        background:${BG} !important;
        color:${TEXT} !important;
        font-family:-apple-system,BlinkMacSystemFont,
          "PingFang SC",sans-serif !important;
      }

      #xj-reader-article {
        font-size:var(--xj-font-size,20px) !important;
        line-height:1.9 !important;
        color:${TEXT} !important;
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

      #xj-reader-notice {
        text-align:center;
        padding:55px 10px;
        line-height:1.9;
        font-size:18px;
        color:#66513a;
      }
    `;

    document.head.appendChild(style);

    const root = document.createElement('main');
    root.id = ROOT_ID;

    const article = document.createElement('article');
    article.id = 'xj-reader-article';
    article.appendChild(makeParagraphs(initialLines));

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

    let fontSize = FONT_DEFAULT;
    let nextInfo = findNext(document);
    let busy = false;
    let retryUrl = null;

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
      if (retryUrl) {
        next.textContent = '重新加载 →';
        next.disabled = busy;
        return;
      }

      next.textContent = nextInfo
        ? (
            nextInfo.text.includes('下一页')
              ? '下一页 →'
              : nextInfo.text.includes('下一节')
                ? '下一节 →'
                : '下一章 →'
          )
        : '没有下一页';

      next.disabled = !nextInfo || busy;
    }

    function showNotice(message, url) {
      retryUrl = url || null;
      article.replaceChildren();

      const box = document.createElement('div');
      box.id = 'xj-reader-notice';

      const p = document.createElement('p');
      p.textContent = message;
      p.style.textIndent = '0';
      box.appendChild(p);

      article.appendChild(box);
      updateNextButton();
    }

    async function loadPage(url) {
      const target = new URL(url, location.href);

      if (target.origin !== location.origin) {
        throw new Error('不是本站章节链接');
      }

      const controller = new AbortController();
      const timeout = setTimeout(
        () => controller.abort(),
        20000
      );

      let response;

      try {
        response = await fetch(target.href, {
          credentials: 'same-origin',
          cache: 'no-store',
          signal: controller.signal
        });
      } finally {
        clearTimeout(timeout);
      }

      if (!response.ok) {
        throw new Error('网页请求失败 HTTP ' + response.status);
      }

      const html = await response.text();

      const doc = new DOMParser().parseFromString(
        html,
        'text/html'
      );

      const lines = extractLines(doc);

      if (isPlaceholder(lines)) {
        return {
          placeholder: true,
          lines,
          doc,
          url: target.href
        };
      }

      if (lines.length < 3) {
        throw new Error('正文内容不足，可能尚未更新');
      }

      return {
        placeholder: false,
        lines,
        doc,
        url: target.href
      };
    }

    async function goNext() {
      if (busy) return;

      const url = retryUrl || nextInfo?.url;
      if (!url) return;

      busy = true;
      next.disabled = true;
      next.textContent = '加载中…';

      try {
        const result = await loadPage(url);

        if (result.placeholder) {
          // 占位页不当成正文，也不跳回原网页
          retryUrl = result.url;

          const chapterLink = findNext(result.doc);

          if (chapterLink) {
            nextInfo = chapterLink;
          }

          history.pushState(
            { xjReader: true },
            '',
            result.url
          );

          showNotice(
            '本页章节正在更新，暂时没有可阅读的正文。可以稍后点击重新加载。',
            result.url
          );

          return;
        }

        // 正常页面：原地替换正文
        article.replaceChildren(
          makeParagraphs(result.lines)
        );

        retryUrl = null;
        nextInfo = findNext(result.doc);

        document.title = result.doc.title || document.title;

        history.pushState(
          { xjReader: true },
          '',
          result.url
        );

        window.scrollTo({
          top: 0,
          behavior: 'instant'
        });

        updateFont();

      } catch (err) {
        // 请求失败时保留阅读器，不再跳回原网页
        showNotice(
          '暂时无法获取这一页。可能是网络异常、网站限制请求或章节尚未更新。请稍后重试。',
          url
        );

      } finally {
        busy = false;
        updateNextButton();
      }
    }

    next.addEventListener('click', goNext);

    toolbar.append(minus, plus, next);
    root.append(article, toolbar);

    // 让阅读器独占页面
    document.body.replaceChildren(root);

    document.documentElement.classList.remove('xj-loading');

    updateFont();
    updateNextButton();

    window.addEventListener('popstate', () => {
      location.reload();
    });

    return true;
  }

  let attempts = 0;

  const timer = setInterval(() => {
    attempts++;

    if (init()) {
      clearInterval(timer);
      return;
    }

    if (attempts >= 50) {
      clearInterval(timer);
      document.documentElement.classList.remove('xj-loading');
    }
  }, 100);

})();
