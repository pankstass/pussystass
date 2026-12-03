(function () {
  'use strict';

  // 1. Theme Toggle
  const root = document.documentElement;
  const themeBtn = document.getElementById('theme-toggle');
  const savedTheme = localStorage.getItem('brfw-theme');
  const prefersDark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches;
  const initialTheme = savedTheme || (prefersDark ? 'dark' : 'light');

  function applyTheme(theme) {
    root.setAttribute('data-theme', theme);
    localStorage.setItem('brfw-theme', theme);
    if (themeBtn) {
      themeBtn.innerHTML = theme === 'dark'
        ? '<span aria-hidden="true">☀️</span> Светлая тема'
        : '<span aria-hidden="true">🌙</span> Тёмная тема';
    }
  }

  applyTheme(initialTheme);

  if (themeBtn) {
    themeBtn.addEventListener('click', () => {
      const current = root.getAttribute('data-theme');
      applyTheme(current === 'dark' ? 'light' : 'dark');
    });
  }

  // 2. Mobile Sidebar Drawer
  const burgerBtn = document.getElementById('burger-btn');
  const sidebar = document.getElementById('sidebar');
  const backdrop = document.getElementById('sidebar-backdrop');

  function toggleSidebar(force) {
    const isOpen = typeof force === 'boolean' ? force : !sidebar.classList.contains('open');
    sidebar.classList.toggle('open', isOpen);
    backdrop.classList.toggle('open', isOpen);
    if (burgerBtn) {
      burgerBtn.setAttribute('aria-expanded', String(isOpen));
    }
  }

  if (burgerBtn) {
    burgerBtn.addEventListener('click', () => toggleSidebar());
  }
  if (backdrop) {
    backdrop.addEventListener('click', () => toggleSidebar(false));
  }

  document.querySelectorAll('.nav-link').forEach((link) => {
    link.addEventListener('click', () => {
      if (window.innerWidth <= 920) {
        toggleSidebar(false);
      }
    });
  });

  // 3. Single-Pass Syntax Highlighter (safe against HTML attribute corruption)
  function escapeHtml(str) {
    return str
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');
  }

  function highlightLine(line, lang) {
    const trimmed = line.trim();

    if (trimmed.startsWith('#') || trimmed.startsWith('!')) {
      return '<span class="tok-comment">' + escapeHtml(line) + '</span>';
    }

    if (lang === 'output') {
      const outRe = /(\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b)|\b(SUCCESS|succeeded!|Full\/DR|Full\/Backup|pong)\b|\b(failed|Connection refused|BR-FW-DROP)\b/g;
      let out = '';
      let lastIdx = 0;
      let m;
      while ((m = outRe.exec(line)) !== null) {
        out += escapeHtml(line.slice(lastIdx, m.index));
        const cls = (m[1] || m[2]) ? 'tok-ip' : 'tok-keyword';
        out += '<span class="' + cls + '">' + escapeHtml(m[0]) + '</span>';
        lastIdx = outRe.lastIndex;
      }
      out += escapeHtml(line.slice(lastIdx));
      return out;
    }

    const tokenRe = /('[^']*'|"[^"]*")|(\b(?:\d{1,3}\.){3}\d{1,3}(?:\/\d{1,2})?\b)|\b(nft|add|table|chain|rule|flush|ruleset|inet|filter|forward|input|output|type|hook|priority|policy|drop|accept|counter|log|prefix|ct|state|established|related|invalid|iifname|ip|saddr|daddr|tcp|udp|dport|icmp|protocol|ospf|hostnamectl|timedatectl|modprobe|sysctl|mkdir|cat|echo|printf|systemctl|useradd|passwd|chmod|sed|sshd|visudo|apt-get|vtysh|ping|curl|nc|ssh|journalctl|dmesg|wbinfo|id|su|ansible|configure|terminal|router|network|area|passive-interface|write|memory|exit|end)\b/g;

    let res = '';
    let lastIndex = 0;
    let match;
    while ((match = tokenRe.exec(line)) !== null) {
      res += escapeHtml(line.slice(lastIndex, match.index));
      let cls = 'tok-cmd';
      if (match[1]) {
        cls = 'tok-string';
      } else if (match[2]) {
        cls = 'tok-ip';
      }
      res += '<span class="' + cls + '">' + escapeHtml(match[0]) + '</span>';
      lastIndex = tokenRe.lastIndex;
    }
    res += escapeHtml(line.slice(lastIndex));
    return res;
  }

  document.querySelectorAll('pre.code-pre code').forEach((codeEl) => {
    const lang = codeEl.getAttribute('data-lang') || 'bash';
    const raw = codeEl.textContent;
    codeEl.setAttribute('data-raw', raw);
    const lines = raw.split('\n');
    codeEl.innerHTML = lines.map((l) => highlightLine(l, lang)).join('\n');
  });

  // 4. Copy to Clipboard
  document.querySelectorAll('.copy-btn').forEach((btn) => {
    btn.addEventListener('click', async () => {
      const block = btn.closest('.code-block');
      const codeEl = block ? block.querySelector('code') : null;
      if (!codeEl) return;
      const text = codeEl.getAttribute('data-raw') || codeEl.textContent;

      try {
        if (navigator.clipboard && window.isSecureContext) {
          await navigator.clipboard.writeText(text);
        } else {
          const ta = document.createElement('textarea');
          ta.value = text;
          ta.style.position = 'fixed';
          ta.style.opacity = '0';
          document.body.appendChild(ta);
          ta.select();
          document.execCommand('copy');
          document.body.removeChild(ta);
        }
        const original = btn.innerHTML;
        btn.classList.add('copied');
        btn.innerHTML = '✓ Скопировано!';
        setTimeout(() => {
          btn.classList.remove('copied');
          btn.innerHTML = original;
        }, 1800);
      } catch (err) {
        btn.textContent = 'Ошибка';
      }
    });
  });

  // 5. Live Search / Filter
  const searchInput = document.getElementById('doc-search');
  const searchClear = document.getElementById('search-clear');
  const searchStatus = document.getElementById('search-status');
  const searchStatusText = document.getElementById('search-status-text');
  const searchResetBtn = document.getElementById('search-reset-btn');
  const sections = Array.from(document.querySelectorAll('.doc-section'));
  const navLinks = Array.from(document.querySelectorAll('.nav-link'));

  function runSearch(query) {
    const q = query.trim().toLowerCase();
    if (searchClear) {
      searchClear.classList.toggle('visible', q.length > 0);
    }

    if (!q) {
      sections.forEach((s) => s.classList.remove('searchable-hidden'));
      navLinks.forEach((l) => l.parentElement.classList.remove('searchable-hidden'));
      if (searchStatus) searchStatus.classList.remove('visible');
      return;
    }

    let matched = 0;
    const matchedIds = new Set();

    sections.forEach((sec) => {
      const text = sec.textContent.toLowerCase();
      const hit = text.includes(q);
      sec.classList.toggle('searchable-hidden', !hit);
      if (hit) {
        matched++;
        matchedIds.add(sec.id);
      }
    });

    navLinks.forEach((link) => {
      const href = link.getAttribute('href') || '';
      const targetId = href.replace('#', '');
      const linkText = link.textContent.toLowerCase();
      const show = matchedIds.has(targetId) || linkText.includes(q);
      link.parentElement.classList.toggle('searchable-hidden', !show);
    });

    if (searchStatus && searchStatusText) {
      searchStatus.classList.add('visible');
      searchStatusText.textContent = matched > 0
        ? `Найдено разделов по запросу «${query}»: ${matched}`
        : `По запросу «${query}» ничего не найдено.`;
    }
  }

  if (searchInput) {
    searchInput.addEventListener('input', (e) => runSearch(e.target.value));
  }
  if (searchClear) {
    searchClear.addEventListener('click', () => {
      searchInput.value = '';
      runSearch('');
      searchInput.focus();
    });
  }
  if (searchResetBtn) {
    searchResetBtn.addEventListener('click', () => {
      searchInput.value = '';
      runSearch('');
    });
  }

  // 6. Addressing Table Device Filter
  const devicePills = document.querySelectorAll('#device-filter .filter-pill');
  const addrRows = document.querySelectorAll('#addressing-table tbody tr');

  devicePills.forEach((pill) => {
    pill.addEventListener('click', () => {
      devicePills.forEach((p) => p.classList.remove('active'));
      pill.classList.add('active');
      const device = pill.getAttribute('data-device');
      addrRows.forEach((row) => {
        const rowDev = row.getAttribute('data-device');
        row.style.display = (device === 'all' || rowDev === device) ? '' : 'none';
      });
    });
  });

  // 7. Report Tabs (PDF Embed vs HTML View) & Protected Blob Decoder
  const tabBtns = document.querySelectorAll('.tab-btn[data-report-tab]');
  const pdfWrap = document.getElementById('report-pdf-view');
  const htmlWrap = document.getElementById('report-html-view');

  tabBtns.forEach((btn) => {
    btn.addEventListener('click', () => {
      tabBtns.forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      const mode = btn.getAttribute('data-report-tab');
      if (mode === 'pdf') {
        pdfWrap.style.display = 'block';
        htmlWrap.classList.remove('active');
      } else {
        pdfWrap.style.display = 'none';
        htmlWrap.classList.add('active');
      }
    });
  });

  const pdfFrame = document.getElementById('report-pdf-frame');
  const downloadPdfBtn = document.getElementById('download-pdf-btn');

  if (window.__REPORT_PAYLOAD && (pdfFrame || downloadPdfBtn)) {
    try {
      const binStr = atob(window.__REPORT_PAYLOAD);
      const key = 'brfw2026pm04';
      const bytes = new Uint8Array(binStr.length);
      for (let i = 0; i < binStr.length; i++) {
        bytes[i] = binStr.charCodeAt(i) ^ key.charCodeAt(i % key.length);
      }
      const blob = new Blob([bytes], { type: 'application/pdf' });
      const blobUrl = URL.createObjectURL(blob);

      if (pdfFrame) {
        pdfFrame.src = blobUrl + '#toolbar=0';
      }
      if (downloadPdfBtn) {
        downloadPdfBtn.href = blobUrl;
        downloadPdfBtn.setAttribute('download', 'Pr1_A.pdf');
      }
      window.addEventListener('beforeunload', () => URL.revokeObjectURL(blobUrl));
    } catch (e) {
      // Fallback to HTML view if decoding fails
    }
  }

  // 8. Active Navigation Highlight on Scroll
  if ('IntersectionObserver' in window) {
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            const id = entry.target.id;
            navLinks.forEach((link) => {
              link.classList.toggle('active', link.getAttribute('href') === '#' + id);
            });
          }
        });
      },
      { rootMargin: '-20% 0px -70% 0px', threshold: 0 }
    );
    sections.forEach((sec) => observer.observe(sec));
  }
})();
