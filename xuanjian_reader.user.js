
// ==UserScript==
// @name         玄鉴仙族·纯正文阅读器
// @namespace    local.kenshuzw.reader
// @version      2.0.0
// @description  自动提取小说正文，纯净阅读和悬浮翻页
// @match        https://m.kenshuzw.la/xiaoshuo/259054/*
// @match        http://m.kenshuzw.la/xiaoshuo/259054/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  if (window.top !== window || document.getElementById('xj-reader-root')) return;

  const EXCLUDE = /上一章|下一章|下一页|上一页|章节目录|加入书签|最新网址|本周热推|正在手打|请稍等|刷新页面|本站所有小说|首页|排行|搜书|书架|广告|下载APP/;

  const BAD_SELECTOR = [
    'script', 'style', 'noscript', 'iframe',
    'header', 'footer', 'nav', 'form',
    '[class*="ad"]', '[id*="ad"]',
    '[class*="nav"]', '[class*="footer"]',
    '[class*="header"]', '[class*="comment"]'
  ].join(',');

  function cleanText(s) {
    return (s || '').replace(/\u00a0/g, ' ')
      .replace(/[ \t]+/g, ' ')
      .trim();
  }

  function visible(el) {
    if (!el || !el.getBoundingClientRect) return false;
    const r = el.getBoundingClientRect();
    const cs = getComputedStyle(el);
    return r.width > 0 && r.height > 0 &&
      cs.display !== 'none' && cs.visibility !== 'hidden';
  }

  function scoreElement(el) {
    if (!visible(el)) return -1;
    const text = cleanText(el.innerText || el.textContent);
    if (text.length < 100) return -1;

    const links = [...el.querySelectorAll('a')];
    const linkText = links.reduce((n, a) => n + cleanText(a.innerText).length, 0);
    const linkRatio = linkText / Math.max(text.length, 1);

    const paragraphs = el.querySelectorAll('p, br').length;
    const lines = (el.innerText || '').split(/\n+/).filter(x => cleanText(x)).length;

    if (linkRatio > 0.45) return -1;
    if (EXCLUDE.test(text.slice(0, 100))) return -1;

    let score = Math.min(text.length, 15000);
    score += paragraphs * 35;
    score += lines * 12;
    score -= linkText * 2;

    const idClass = (el.id + ' ' + el.className).toString().toLowerCase();
    if (/content|chapter|read|text|book|novel/.test(idClass)) score += 2500;
    if (/ad|nav|footer|header|comment|recommend/.test(idClass)) score -= 5000;

    return score;
  }

  function findContent() {
    const selectors = [
      '#content', '#chaptercontent', '#chapter-content',
      '.content', '.read-content', '.chapter-content',
      '.book-content', '.txt', '.readTxt', 'article',
      'main', '.novel-content'
    ];

    let candidates = [];
    selectors.forEach(sel => {
      document.querySelectorAll(sel).forEach(el => candidates.push(el));
    });

    document.querySelectorAll('div, section').forEach(el => {
      if (el.querySelectorAll('div, section').length < 35) {
        candidates.push(el);
      }
    });

    candidates = [...new Set(candidates)];
    candidates.sort((a, b) => scoreElement(b) - scoreElement(a));

    return candidates[0] && scoreElement(candidates[0]) > 0
      ? candidates[0] : document.body;
  }

  function extractText(el) {
    const clone = el.cloneNode(true);

    clone.querySelectorAll(BAD_SELECTOR).forEach(n => n.remove());

    clone.querySelectorAll('a, button').forEach(n => {
      const t = cleanText(n.innerText || n.textContent);
      if (!t || EXCLUDE.test(t)) n.remove();
    });

    clone.querySelectorAll('*').forEach(n => {
      const t = cleanText(n.innerText || n.textContent);
      if (EXCLUDE.test(t) && t.length < 300) n.remove();
    });

    let raw = clone.innerText || clone.textContent || '';
    raw = raw.replace(/\r/g, '\n')
      .replace(/\u00a0/g, ' ')
      .replace(/[ \t]+\n/g, '\n')
      .replace(/\n[ \t]+/g, '\n')
      .replace(/\n{3,}/g, '\n\n');

    return raw.split(/\n+/)
      .map(cleanText)
      .filter(line => line.length > 0 && !EXCLUDE.test(line));
  }

  function findNextLink() {
    const links = [...document.querySelectorAll('a[href]')];
    const usable = links.map(a => ({
      a,
      t: cleanText(a.innerText || a.textContent).replace(/\s/g, '')
    })).filter(x => x.t && !x.a.closest('#xj-reader-root'));

    // 优先下一页，当前章节没有下一页时再找下一章
    return usable.find(x => x.t === '下一页' ||
      x.t.includes('下一页继续阅读'))?.a ||
      usable.find(x => x.t === '下一节' ||
      x.t.includes('下一节'))?.a ||
      usable.find(x => x.t.includes('下一章'))?.a ||
      null;
  }

  const root = document.createElement('main');
  root.id = 'xj-reader-root';

  const article = document.createElement('article');
  article.id = 'xj-reader-article';

  const toolbar = document.createElement('div');
  toolbar.id = 'xj-reader-toolbar';

  const css = document.createElement('style');
  css.textContent = `
    html, body {
      background: #f3ead7 !important;
      margin: 0 !important;
      padding: 0 !important;
    }

    body {
      color: #332b22 !important;
    }

    #xj-reader-root {
      display: block !important;
      background: #f3ead7 !important;
      color: #332b22 !important;
      min-height: 100vh !important;
      padding: 24px 20px 110px !important;
      box-sizing: border-box !important;
      font-family: -apple-system, BlinkMacSystemFont,
        "PingFang SC", sans-serif !important;
    }

    #xj-reader-article {
      font-size: var(--xj-font-size, 20px) !important;
      line-height: 1.9 !important;
      color: #332b22 !important;
      overflow-wrap: anywhere !important;
      word-break: break-word !important;
    }

    #xj-reader-article p {
      margin: 0 0 1em !important;
      padding: 0 !important;
      font: inherit !important;
      line-height: inherit !important;
      color: inherit !important;
      text-indent: 2em !important;
    }

    #xj-reader-article .xj-line {
      margin: 0 0 1em !important;
      text-indent: 2em !important;
    }

    #xj-reader-toolbar {
      position: fixed !important;
      right: 12px !important;
      bottom: calc(18px + env(safe-area-inset-bottom)) !important;
      z-index: 2147483647 !important;
      display: flex !important;
      align-items: center !important;
      gap: 8px !important;
      padding: 7px !important;
      border: 1px solid rgba(95,72,43,.22) !important;
      border-radius: 999px !important;
      background: rgba(255,250,239,.97) !important;
      box-shadow: 0 3px 16px rgba(48,35,20,.2) !important;
      box-sizing: border-box !important;
    }

    #xj-reader-toolbar button {
      appearance: none !important;
      -webkit-appearance: none !important;
      display: inline-flex !important;
      justify-content: center !important;
      align-items: center !important;
      box-sizing: border-box !important;
      height: 44px !important;
      min-width: 48px !important;
      padding: 0 14px !important;
      margin: 0 !important;
      border: 0 !important;
      border-radius: 999px !important;
      background: #d9c7a8 !important;
      color: #493824 !important;
      font-family: -apple-system, sans-serif !important;
      font-size: 16px !important;
      font-weight: 600 !important;
      line-height: 1 !important;
      white-space: nowrap !important;
    }

    #xj-reader-toolbar #xj-next {
      min-width: 120px !important;
      background: #8b6338 !important;
      color: #fffaf0 !important;
    }

    #xj-reader-toolbar button:disabled {
      opacity: .5 !important;
    }
  `;

  document.head.appendChild(css);

  const source = findContent();
  const lines = extractText(source);

  if (!lines.length) {
    alert('暂时没有识别到正文，请刷新页面后重试。');
    return;
  }

  lines.forEach(line => {
    const p = document.createElement('p');
    p.className = 'xj-line';
    p.textContent = line;
    article.appendChild(p);
  });

  const minus = document.createElement('button');
  minus.textContent = 'A−';

  const plus = document.createElement('button');
  plus.textContent = 'A+';

  const next = document.createElement('button');
  next.id = 'xj-next';

  let fontSize = 20;

  function updateFont() {
    article.style.setProperty('--xj-font-size', fontSize + 'px');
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

  function updateNext() {
    const link = findNextLink();
    const label = link
      ? cleanText(link.innerText || link.textContent).replace(/\s/g, '')
      : '';

    next.textContent = label.includes('下一页')
      ? '下一页 →'
      : label.includes('下一节')
        ? '下一节 →'
        : '下一章 →';

    next.disabled = !link;
  }

  next.addEventListener('click', () => {
    const link = findNextLink();
    if (link) location.href = link.href;
    else alert('没有找到下一页或下一章链接。');
  });

  toolbar.append(minus, plus, next);
  root.append(article, toolbar);

  // 隐藏原网页，只显示提取后的纯正文
  document.body.appendChild(root);
  [...document.body.children].forEach(el => {
    if (el !== root && el !== css) {
      el.style.setProperty('display', 'none', 'important');
    }
  });

  updateFont();
  updateNext();
})();
