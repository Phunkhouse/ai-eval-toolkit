// Report viewer and copy buttons. No dependencies.
// scripts/build-site.sh runs nothing itself: CI runs `npm run examples` first, and the build copies each
// report.md named below into reports/<dir>/ and examples/README.md into reports/examples.md,
// so the page always shows the toolkit's own output for the commit it was built from.
(() => {
  'use strict';

  const REPO = 'https://github.com/Phunkhouse/ai-eval-toolkit/blob/main/';
  // [report directory under examples/, tab title, tab subtitle, examples/README.md section, what the left panel shows]
  const EXAMPLES = [
    ['support-triage/results/prompt-v1', 'Support triage', 'prompt v1', 'Support triage', 'planted'],
    ['support-triage/results/prompt-v2', 'Support triage', 'prompt v2 against v1', 'Support triage', 'change'],
    ['invoice-extraction/results/latest', 'Invoice extraction', 'seven fields', 'Invoice extraction', 'planted'],
  ];
  // Report sections shown as tabs: [tab label, the report heading it starts with]. Missing headings are skipped.
  const SECTIONS = [
    ['Critical failures', 'Critical failures'],
    ['Comparison', 'Comparison with baseline'],
    ['Thresholds', 'Thresholds'],
    ['Failed cases', 'Failed cases'],
    ['Metrics', 'Metrics'],
    ['Limitations', 'Limitations'],
    ['Next actions', 'Recommended next actions'],
  ];

  /* ---------- a small Markdown renderer for the toolkit's own reports ---------- */

  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

  function resolve(href, base) {
    if (/^(https?:|mailto:|#)/.test(href)) return href;
    const parts = (base + href).split('/');
    const out = [];
    for (const p of parts) {
      if (p === '..') out.pop();
      else if (p !== '.') out.push(p);
    }
    return REPO + out.join('/');
  }

  function inline(text, base) {
    const codes = [];
    let s = esc(text).replace(/`([^`]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    s = s.replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, (_, t, h) => `<a href="${resolve(h.replace(/&amp;/g, '&'), base).replace(/&/g, '&amp;')}">${t}</a>`);
    s = s.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
    s = s.replace(/(^|[\s(])\*([^*\s][^*]*)\*/g, '$1<em>$2</em>');
    return s.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[Number(i)]}</code>`);
  }

  const cells = (row) => row.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((c) => c.trim());

  function pill(text) {
    const t = text.toLowerCase();
    let kind = 'neutral';
    if (/^(not-met|fail|critical)/.test(t)) kind = 'bad';
    else if (/^(met|pass)$/.test(t)) kind = 'ok';
    else if (/^(insufficient|incomplete|major)/.test(t)) kind = 'warn';
    return `<span class="pill ${kind}">${esc(text)}</span>`;
  }

  function table(rows, base) {
    const head = cells(rows[0]);
    const body = rows.slice(2).map(cells);
    const pillCol = head.findIndex((h) => /^status$/i.test(h));
    const caseCol = head.findIndex((h) => /^case$/i.test(h));
    const th = head.map((h) => `<th scope="col">${inline(h, base)}</th>`).join('');
    const tr = body.map((r) => '<tr>' + r.map((c, j) => {
      if (j === pillCol && c) return `<td>${pill(c)}</td>`;
      if (j === caseCol && c) return `<td><code class="id">${esc(c)}</code></td>`;
      return `<td>${inline(c, base)}</td>`;
    }).join('') + '</tr>').join('');
    return `<div class="table-wrap"><table><thead><tr>${th}</tr></thead><tbody>${tr}</tbody></table></div>`;
  }

  const LIST = /^\s*([-*]|\d+\.)\s+/;
  const BLOCK = /^(#{1,6}\s|\||>|```|<\/?details)/;

  function render(md, base) {
    const lines = md.replace(/\r/g, '').split('\n');
    const out = [];
    let i = 0;
    while (i < lines.length) {
      const line = lines[i];
      let m;
      if (!line.trim()) { i++; continue; }
      if ((m = line.match(/^(#{1,6})\s+(.*)/))) {
        const n = Math.min(m[1].length + 1, 6);
        out.push(`<h${n}>${inline(m[2], base)}</h${n}>`);
        i++;
      } else if ((m = line.match(/^<details><summary>(.*)<\/summary>$/))) {
        const buf = [];
        i++;
        while (i < lines.length && lines[i].trim() !== '</details>') buf.push(lines[i++]);
        i++;
        out.push(`<details><summary>${esc(m[1])}</summary>${render(buf.join('\n'), base)}</details>`);
      } else if (line.startsWith('```')) {
        const buf = [];
        i++;
        while (i < lines.length && !lines[i].startsWith('```')) buf.push(lines[i++]);
        i++;
        out.push(`<pre><code>${esc(buf.join('\n'))}</code></pre>`);
      } else if (line.startsWith('|')) {
        const rows = [];
        while (i < lines.length && lines[i].startsWith('|')) rows.push(lines[i++]);
        out.push(table(rows, base));
      } else if (line.startsWith('>')) {
        const buf = [];
        while (i < lines.length && lines[i].startsWith('>')) buf.push(lines[i++].replace(/^>\s?/, ''));
        const alert = buf[0].match(/^\[!(NOTE|TIP|IMPORTANT|WARNING|CAUTION)\]$/);
        if (alert) out.push(`<div class="alert ${alert[1] === 'NOTE' ? 'note' : ''}">${render(buf.slice(1).join('\n'), base)}</div>`);
        else out.push(`<blockquote>${render(buf.join('\n'), base)}</blockquote>`);
      } else if (LIST.test(line)) {
        const ordered = /^\s*\d+\./.test(line);
        const items = [];
        while (i < lines.length && LIST.test(lines[i])) {
          let item = lines[i++].replace(LIST, '');
          while (i < lines.length && /^\s{2,}\S/.test(lines[i]) && !LIST.test(lines[i])) item += ' ' + lines[i++].trim();
          items.push(`<li>${inline(item, base)}</li>`);
        }
        out.push(ordered ? `<ol>${items.join('')}</ol>` : `<ul>${items.join('')}</ul>`);
      } else {
        const buf = [lines[i++]];
        while (i < lines.length && lines[i].trim() && !BLOCK.test(lines[i]) && !LIST.test(lines[i])) buf.push(lines[i++]);
        out.push(`<p>${inline(buf.join(' '), base)}</p>`);
      }
    }
    return out.join('\n');
  }

  // Splits Markdown at headings of the given level: returns the text before the first one and a Map of heading → body.
  function sections(md, level) {
    const prefix = '#'.repeat(level) + ' ';
    const map = new Map();
    const lead = [];
    let current = null;
    for (const line of md.replace(/\r/g, '').split('\n')) {
      if (line.startsWith(prefix)) { current = line.slice(prefix.length).trim(); map.set(current, []); }
      else if (current) map.get(current).push(line);
      else lead.push(line);
    }
    return { lead: lead.join('\n'), map };
  }

  const startsWith = (map, heading) => [...map.keys()].find((k) => k === heading || k.startsWith(heading + ' '));

  /* ---------- the left panel: what was planted, from examples/README.md ---------- */

  function plantedPanel(readmeSection) {
    const lines = readmeSection.split('\n');
    const intro = lines.find((l) => l.trim() && !l.startsWith('|')) || '';
    const start = lines.findIndex((l) => l.startsWith('|'));
    const rows = [];
    for (let i = start; i >= 0 && i < lines.length && lines[i].startsWith('|'); i++) rows.push(lines[i]);
    return intro + '\n\n' + rows.join('\n');
  }

  function changePanel(readmeSection) {
    const from = readmeSection.indexOf('Prompt v2');
    const to = readmeSection.indexOf('**Live');
    return from < 0 ? '' : readmeSection.slice(from, to < 0 ? undefined : to);
  }

  /* ---------- loading and the UI ---------- */

  const $ = (id) => document.getElementById(id);
  const exTabs = $('ex-tabs');
  const secTabs = $('sec-tabs');
  const panel = $('v-panel');
  const input = $('v-input');
  const inputLabel = $('v-input-label');
  const verdictEl = $('v-verdict');
  const path = $('v-path');
  const meta = $('v-meta');
  if (!exTabs || !panel) return;

  async function fetchText(url) {
    const res = await fetch(url);
    if (!res.ok) throw new Error(`${url}: ${res.status}`);
    return res.text();
  }

  function parse([dir, title, subtitle, readmeHeading, left], reportMd, readme) {
    const { lead, map } = sections(reportMd, 2);
    const verdict = lead.match(/\*\*Verdict: (\w+)\*\*\s*[—-]\s*(.+)/) || [, '?', ''];
    const evidence = (reportMd.match(/evidence: (mock|recorded|live)\)/) || [, ''])[1];
    const tabs = [];
    for (const [label, heading] of SECTIONS) {
      const key = startsWith(map, heading);
      if (key) tabs.push({ label, md: map.get(key).join('\n') });
    }
    const readmeSection = readme.map.get(readmeHeading) || [];
    const text = readmeSection.join('\n');
    return {
      dir, title, subtitle, tabs, evidence,
      verdict: verdict[1], summary: verdict[2].trim(),
      alert: (lead.match(/^> \[![A-Z]+\]\n(?:>.*\n?)+/m) || [''])[0],
      leftLabel: left === 'change' ? 'What changed in prompt v2' : 'What was planted',
      left: left === 'change' ? changePanel(text) : plantedPanel(text),
    };
  }

  let examples = [];
  let current = 0;

  function selectTab(container, index) {
    [...container.children].forEach((b, j) => {
      b.setAttribute('aria-selected', String(j === index));
      b.tabIndex = j === index ? 0 : -1;
    });
  }

  function keyNav(container, onPick) {
    container.addEventListener('keydown', (e) => {
      const buttons = [...container.children];
      const at = buttons.indexOf(document.activeElement);
      if (at < 0) return;
      let next = null;
      if (e.key === 'ArrowRight') next = (at + 1) % buttons.length;
      else if (e.key === 'ArrowLeft') next = (at - 1 + buttons.length) % buttons.length;
      else if (e.key === 'Home') next = 0;
      else if (e.key === 'End') next = buttons.length - 1;
      if (next === null) return;
      e.preventDefault();
      buttons[next].focus();
      onPick(next);
    });
  }

  function showSection(index) {
    const ex = examples[current];
    const section = Math.min(index, ex.tabs.length - 1);
    selectTab(secTabs, section);
    const alert = section === 0 ? ex.alert : '';
    panel.innerHTML = render(alert + '\n' + ex.tabs[section].md, 'examples/' + ex.dir + '/');
    panel.setAttribute('aria-labelledby', `sec-tab-${section}`);
    panel.scrollTop = 0;
  }

  function showExample(index) {
    current = index;
    const ex = examples[index];
    selectTab(exTabs, index);
    inputLabel.textContent = ex.leftLabel;
    input.innerHTML = render(ex.left, 'examples/');
    const kind = ex.verdict === 'PASS' ? 'pass' : 'fail';
    verdictEl.innerHTML = `<strong class="${kind}">${esc(ex.verdict)}</strong><span>${esc(ex.summary)}</span>` +
      (ex.evidence ? `<span class="pill accent">evidence: ${esc(ex.evidence)}</span>` : '');
    secTabs.innerHTML = ex.tabs.map((t, j) =>
      `<button type="button" role="tab" id="sec-tab-${j}" aria-controls="v-panel">${esc(t.label)}</button>`).join('');
    const comparison = ex.tabs.findIndex((t) => t.label === 'Comparison');
    showSection(comparison >= 0 ? comparison : 0);
    path.textContent = `examples/${ex.dir}/report.md`;
    meta.textContent = 'Generated by npm run examples for this commit';
  }

  exTabs.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) showExample([...exTabs.children].indexOf(b));
  });
  secTabs.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (b) showSection([...secTabs.children].indexOf(b));
  });
  keyNav(exTabs, showExample);
  keyNav(secTabs, showSection);

  Promise.all([fetchText('reports/examples.md'), ...EXAMPLES.map(([dir]) => fetchText(`reports/${dir}/report.md`))])
    .then(([readmeMd, ...reports]) => {
      const readme = sections(readmeMd, 2);
      examples = EXAMPLES.map((ex, i) => parse(ex, reports[i], readme));
      exTabs.innerHTML = examples.map((ex) =>
        `<button type="button" role="tab" aria-controls="v-panel"><b>${esc(ex.title)}</b><span>${esc(ex.subtitle)} · ${esc(ex.verdict)}</span></button>`).join('');
      showExample(0);
    }).catch(() => {
      meta.textContent = 'The reports could not be loaded. Run npm run examples to produce them locally.';
    });

  /* ---------- copy buttons ---------- */

  document.querySelectorAll('[data-copy]').forEach((button) => {
    button.addEventListener('click', async () => {
      const text = button.parentElement.querySelector('code').textContent;
      try {
        await navigator.clipboard.writeText(text);
        button.textContent = 'Copied';
      } catch {
        const range = document.createRange();
        range.selectNodeContents(button.parentElement.querySelector('code'));
        const sel = window.getSelection();
        sel.removeAllRanges();
        sel.addRange(range);
        button.textContent = 'Selected';
      }
      setTimeout(() => { button.textContent = 'Copy'; }, 1600);
    });
  });
})();
