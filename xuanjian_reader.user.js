
// ==UserScript==
// @name         玄鉴仙族·纸质书阅读模式
// @namespace    local.kenshuzw.reader
// @version      1.0.0
// @description  米黄色阅读排版、字体调整、悬浮翻页
// @match        https://m.kenshuzw.la/xiaoshuo/259054/*
// @match        http://m.kenshuzw.la/xiaoshuo/259054/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(() => {
  'use strict';

  if (window.top !== window || document.getElementById('xj-reader-toolbar')) return;

  const style = document.createElement('style');
  style.textContent = `
    html, body {
      background: #f3ead7 !important;
      color: #332b22 !important;
    }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "PingFang SC", sans-serif !important;
      font-size: 20px !important;
      line-height: 1.95 !important;
      padding-bottom: 90px !important;
    }
    p, .content, #content, .read-content, .txt, .chapter-content {
      font-size: 20px !important;
      line-height: 1.95 !important;
    }
    img { max-width: 100% !important; }
    #xj-reader-toolbar {
      position: fixed !important;
      right: 14px !important;
      bottom: calc(18px + env(safe-area-inset-bottom)) !important;
      z-index: 2147483647 !important;
      display: flex !important;
      gap: 8px !important;
      padding: 7px !important;
      border: 1px solid rgba(95,72,43,.22) !important;
      border-radius: 999px !important;
      background: rgba(255,250,239,.96) !important;
      box-shadow: 0 3px 14px rgba(48,35,20,.22) !important;
    }
    #xj-reader-toolbar button {
      appearance: none !important;
      border: 0 !important;
      border-radius: 999px !important;
      background: #8b6338 !important;
      color: #fffaf0 !important;
      min-height: 42px !important;
      padding: 0 16px !important;
      font-size: 16px !important;
      font-weight: 600 !important;
      white-space: nowrap !important;
    }
    #xj-reader-toolbar .small {
      background: #d9c7a8 !important;
      color: #493824 !important;
      min-width: 42px !important;
    }
  `;
  document.head.appendChild(style);

  function findNextLink() {
    const links = [...document.querySelectorAll('a[href]')];
    return links.find(a => {
      const t = (a.innerText || a.textContent || '').replace(/\s+/g, '');
      return t.includes('下一章') || t === '下一页' || t === '下一页继续阅读';
    });
  }

  const bar = document.createElement('div');
  bar.id = 'xj-reader-toolbar';

  const minus = document.createElement('button');
  minus.className = 'small';
  minus.textContent = 'A−';

  const plus = document.createElement('button');
  plus.className = 'small';
  plus.textContent = 'A+';

  const next = document.createElement('button');

  let fontSize = 20;

  function updateFont() {
    document.body.style.setProperty('font-size', fontSize + 'px', 'important');
    document.querySelectorAll('p, .content, #content, .read-content, .txt, .chapter-content')
      .forEach(el => el.style.setProperty('font-size', fontSize + 'px', 'important'));
  }

  minus.onclick = () => {
    fontSize = Math.max(16, fontSize - 1);
    updateFont();
  };

  plus.onclick = () => {
    fontSize = Math.min(30, fontSize + 1);
    updateFont();
  };

  function updateNext() {
    const link = findNextLink();
    next.textContent = link && (link.innerText || link.textContent).includes('下一章')
      ? '下一章 →' : '下一页 →';
    next.disabled = !link;
    next.style.opacity = link ? '1' : '.55';
  }

  next.onclick = () => {
    const link = findNextLink();
    if (link) location.href = link.href;
    else alert('没有识别到下一页链接，请检查当前页面。');
  };

  bar.append(minus, plus, next);
  document.body.appendChild(bar);
  updateNext();

  const observer = new MutationObserver(updateNext);
  observer.observe(document.body, { childList: true, subtree: true });
  setTimeout(() => observer.disconnect(), 12000);
})();
