// Christmas Dinner Planner — shared print builders (Phase 6).
// Builds the hidden #print-root markup that print.css reveals via @media print,
// then triggers the browser print dialog. What's on screen (grouping included)
// is what prints, per the spec.
window.XmasPrint = (function () {
  function escapeHtml(str) {
    const div = document.createElement('div');
    div.textContent = str == null ? '' : String(str);
    return div.innerHTML;
  }

  function formatTimeForPrint(hhmm) {
    const m = /^(\d{1,2}):(\d{2})$/.exec((hhmm || '').trim());
    if (!m) return hhmm || '';
    let h = parseInt(m[1], 10);
    const minute = m[2];
    const ampm = h >= 12 ? 'PM' : 'AM';
    h = h % 12;
    if (h === 0) h = 12;
    return `${h}:${minute} ${ampm}`;
  }

  function progressRing(done, total) {
    const pct = total ? done / total : 0;
    const r = 26, c = 2 * Math.PI * r;
    const offset = c * (1 - pct);
    return `
      <svg class="print-ring" viewBox="0 0 64 64">
        <circle cx="32" cy="32" r="${r}" fill="none" stroke="#E6D6BC" stroke-width="6"></circle>
        <circle cx="32" cy="32" r="${r}" fill="none" stroke="#C9A961" stroke-width="6"
          stroke-dasharray="${c}" stroke-dashoffset="${offset}" stroke-linecap="round"
          transform="rotate(-90 32 32)"></circle>
        <text x="32" y="37" text-anchor="middle" font-family="Jost, sans-serif" font-size="14" font-weight="700" fill="#1F3F36">${Math.round(pct * 100)}%</text>
      </svg>
    `;
  }

  // groups: [{ label, rows: [{ name, note }] }]
  function printChecklist({ typeLabel, title, groups }) {
    const allRows = groups.flatMap(g => g.rows);
    const done = allRows.filter(r => r.done).length;
    const html = `
      <div class="print-checklist">
        <div class="print-head">
          <div>
            <div class="print-eyebrow">${escapeHtml(typeLabel)} · CHRISTMAS DINNER</div>
            <h1 class="print-title">${escapeHtml(title)}</h1>
          </div>
          ${progressRing(done, allRows.length)}
        </div>
        ${groups.map(g => `
          <div class="print-section-title">${escapeHtml(g.label)}</div>
          ${g.rows.map(r => `
            <div class="print-row">
              <span class="print-checkbox"></span>
              <span class="print-row-name">${escapeHtml(r.name)}</span>
              ${r.note ? `<span class="print-row-note">${escapeHtml(r.note)}</span>` : ''}
            </div>
          `).join('')}
        `).join('')}
        <div class="print-notes">
          <div class="print-notes-label">Notes</div>
          <div class="print-notes-line"></div>
          <div class="print-notes-line"></div>
          <div class="print-notes-line"></div>
        </div>
      </div>
    `;
    render(html);
  }

  // rows: [{ time, emoji, step, duration, place, owner }]
  function printRunOfShow({ typeLabel, title, rows, endWithDinner, dinnerTime }) {
    const html = `
      <div class="print-runofshow">
        <div class="print-head">
          <div>
            <div class="print-eyebrow">${escapeHtml(typeLabel)} · CHRISTMAS DINNER</div>
            <h1 class="print-title">${escapeHtml(title)}</h1>
          </div>
        </div>
        ${rows.map(r => `
          <div class="print-ros-row">
            <span class="print-ros-time">${escapeHtml(formatTimeForPrint(r.time))}</span>
            <span class="print-ros-emoji">${r.emoji || '✨'}</span>
            <div>
              <div class="print-ros-step">${escapeHtml(r.step)}${r.owner ? ` <span class="print-ros-owner">${escapeHtml(r.owner)}</span>` : ''}</div>
              ${r.place || r.duration ? `<div class="print-ros-meta">${[r.place, r.duration].filter(Boolean).map(escapeHtml).join(' · ')}</div>` : ''}
            </div>
          </div>
        `).join('')}
        ${endWithDinner ? `
          <div class="print-ros-row">
            <span class="print-ros-time">${escapeHtml(formatTimeForPrint(dinnerTime))}</span>
            <span class="print-ros-emoji">🎄</span>
            <div class="print-ros-dinner">Dinner is served</div>
          </div>
        ` : ''}
      </div>
    `;
    render(html);
  }

  function render(html) {
    let root = document.getElementById('print-root');
    if (!root) {
      root = document.createElement('div');
      root.id = 'print-root';
      document.body.appendChild(root);
    }
    root.innerHTML = html;
    window.print();
  }

  return { printChecklist, printRunOfShow };
})();
