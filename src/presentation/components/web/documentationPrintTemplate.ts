import {
  DOC_AUDIENCE_META,
  DOC_BOOK_META,
  DOC_CHANGELOG,
  DOC_METADATA,
  DOC_SYNC_MATRIX,
  DocBlock,
  DocChapter,
} from '../../../data/documentationCatalog';
import { escapeHtml } from '../../utils/webPrint';

export interface DocumentationPrintParams {
  title: string;
  subtitle: string;
  chapters: DocChapter[];
  logoSrc: string | null;
  generatedBy: string;
  includeChangelog?: boolean;
  liveCounts?: {
    generators: number;
    vehicles: number;
    inverters: number;
    companies: number;
    users: number;
  };
}

const renderBlockHtml = (block: DocBlock): string => {
  switch (block.type) {
    case 'prose':
      return `
        ${block.title ? `<h3>${escapeHtml(block.title)}</h3>` : ''}
        ${block.paragraphs.map((p) => `<p>${escapeHtml(p)}</p>`).join('')}
      `;

    case 'kvList':
      return `
        ${block.title ? `<h3>${escapeHtml(block.title)}</h3>` : ''}
        <table class="kv-table">
          <tbody>
            ${block.items
              .map(
                (item) => `
                <tr>
                  <th>${escapeHtml(item.key)}</th>
                  <td class="${item.mono ? 'mono' : ''}">${escapeHtml(item.value)}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      `;

    case 'table': {
      const monoSet = new Set(block.monoCols || []);
      return `
        ${block.title ? `<h3>${escapeHtml(block.title)}</h3>` : ''}
        <table class="data-table">
          <thead>
            <tr>
              ${block.headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${block.rows
              .map(
                (row) => `
                <tr>
                  ${row
                    .map(
                      (cell, colIdx) =>
                        `<td class="${monoSet.has(colIdx) ? 'mono' : ''}">${escapeHtml(cell)}</td>`
                    )
                    .join('')}
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
        ${block.caption ? `<p class="caption">${escapeHtml(block.caption)}</p>` : ''}
      `;
    }

    case 'code':
      return `
        ${block.title ? `<h3>${escapeHtml(block.title)}</h3>` : ''}
        <pre class="code-box"><code>${escapeHtml(block.code)}</code></pre>
        ${block.caption ? `<p class="caption">${escapeHtml(block.caption)}</p>` : ''}
      `;

    case 'diagram':
      return `
        ${block.title ? `<h3>${escapeHtml(block.title)}</h3>` : ''}
        <pre class="diagram-box">${escapeHtml(block.ascii)}</pre>
        ${block.caption ? `<p class="caption">${escapeHtml(block.caption)}</p>` : ''}
      `;

    case 'callout': {
      const toneClass =
        block.tone === 'warning'
          ? 'callout-warn'
          : block.tone === 'invariant'
          ? 'callout-inv'
          : block.tone === 'success'
          ? 'callout-ok'
          : 'callout-info';
      return `
        <div class="callout ${toneClass}">
          <div class="callout-title">${escapeHtml(block.title)}</div>
          <div class="callout-body">${escapeHtml(block.body)}</div>
        </div>
      `;
    }

    case 'steps':
      return `
        ${block.title ? `<h3>${escapeHtml(block.title)}</h3>` : ''}
        <ol class="step-list">
          ${block.steps
            .map(
              (st) => `
              <li>
                <strong>${escapeHtml(st.title)}</strong>
                <div class="step-detail">${escapeHtml(st.detail)}</div>
              </li>`
            )
            .join('')}
        </ol>
      `;

    case 'checklist':
      return `
        ${block.title ? `<h3>${escapeHtml(block.title)}</h3>` : ''}
        <ul class="check-list">
          ${block.items.map((it) => `<li>[ ] ${escapeHtml(it)}</li>`).join('')}
        </ul>
      `;
  }
};

export const generateDocumentationReportHTML = ({
  title,
  subtitle,
  chapters,
  logoSrc,
  generatedBy,
  includeChangelog = false,
  liveCounts,
}: DocumentationPrintParams): string => {
  const now = new Date();
  const dateStr = now.toLocaleDateString('es-VE', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const timeStr = now.toLocaleTimeString('es-VE', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const tocHtml = chapters
    .map(
      (ch) => `
      <tr>
        <td class="mono" style="width:64px;font-weight:700;color:#1F2E54;">${escapeHtml(ch.code)}</td>
        <td><strong>${escapeHtml(ch.title)}</strong><br/><span class="muted">${escapeHtml(ch.subtitle)}</span></td>
        <td style="width:140px;">${escapeHtml(DOC_BOOK_META[ch.book].shortLabel)}</td>
        <td style="width:140px;">${escapeHtml(
          ch.audiences.map((a) => DOC_AUDIENCE_META[a].label).join(', ')
        )}</td>
      </tr>`
    )
    .join('');

  const chaptersHtml = chapters
    .map(
      (ch) => `
      <section class="chapter">
        <div class="chapter-header">
          <div class="chapter-meta">
            <span class="badge">${escapeHtml(ch.code)} · ${escapeHtml(DOC_BOOK_META[ch.book].label)}</span>
            <span class="muted">Actualizado: ${escapeHtml(ch.lastUpdated)}</span>
          </div>
          <h2>${escapeHtml(ch.title)}</h2>
          <p class="chapter-sub">${escapeHtml(ch.subtitle)}</p>
          ${
            ch.sourceFiles.length > 0
              ? `<div class="files-line">Fuentes: ${ch.sourceFiles
                  .map((f) => `<code>${escapeHtml(f)}</code>`)
                  .join(' · ')}</div>`
              : ''
          }
        </div>
        ${ch.blocks.map(renderBlockHtml).join('')}
      </section>`
    )
    .join('');

  const changelogHtml = includeChangelog
    ? `
      <section class="chapter">
        <div class="chapter-header">
          <div class="chapter-meta">
            <span class="badge">CONTROL DE CAMBIOS</span>
            <span class="muted">Registro vivo del sistema</span>
          </div>
          <h2>Matriz de Actualización y Bitácora de Versiones</h2>
          <p class="chapter-sub">Referencia obligatoria para mantener la documentación alineada con el código en cada cambio.</p>
        </div>
        <h3>Matriz Código &lt;-&gt; Documentación</h3>
        <table class="data-table">
          <thead>
            <tr>
              <th>Área / Componente</th>
              <th>Rutas de Código</th>
              <th>Capítulos Impactados</th>
              <th>Cuándo actualizar</th>
            </tr>
          </thead>
          <tbody>
            ${DOC_SYNC_MATRIX.map(
              (m) => `
              <tr>
                <td><strong>${escapeHtml(m.componentOrArea)}</strong></td>
                <td class="mono">${escapeHtml(m.codePaths.join('\n'))}</td>
                <td class="mono">${escapeHtml(m.docChapterIds.join(', '))}</td>
                <td>${escapeHtml(m.triggerRule)}</td>
              </tr>`
            ).join('')}
          </tbody>
        </table>
        <h3>Historial de Versiones</h3>
        ${DOC_CHANGELOG.map(
          (entry) => `
          <div class="callout callout-info">
            <div class="callout-title">${escapeHtml(entry.version)} · ${escapeHtml(entry.date)} — ${escapeHtml(entry.scope)}</div>
            <div class="callout-body">
              <p style="margin:4px 0;">${escapeHtml(entry.summary)}</p>
              <ul class="check-list">
                ${entry.changes.map((c) => `<li>• ${escapeHtml(c)}</li>`).join('')}
              </ul>
            </div>
          </div>`
        ).join('')}
      </section>`
    : '';

  const liveSummaryHtml = liveCounts
    ? `
      <div class="live-strip">
        <div><strong>Plantas:</strong> ${liveCounts.generators}</div>
        <div><strong>Vehículos:</strong> ${liveCounts.vehicles}</div>
        <div><strong>Inversores Must:</strong> ${liveCounts.inverters}</div>
        <div><strong>Empresas:</strong> ${liveCounts.companies}</div>
        <div><strong>Usuarios:</strong> ${liveCounts.users}</div>
      </div>`
    : '';

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>${escapeHtml(title)} — ${escapeHtml(DOC_METADATA.productName)}</title>
  <style>
    @page { size: A4; margin: 15mm 14mm 16mm 14mm; }
    * { box-sizing: border-box; font-family: 'Montserrat', system-ui, sans-serif; }
    body { margin: 0; color: #092332; background: #FFFFFF; font-size: 10.5px; line-height: 1.5; }
    .cover-bar { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1F2E54; padding-bottom: 12px; margin-bottom: 14px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { width: 44px; height: 44px; object-fit: contain; }
    .eyebrow { font-size: 9px; font-weight: 700; letter-spacing: 0.8px; text-transform: uppercase; color: #40606E; }
    h1 { font-size: 18px; margin: 2px 0; color: #1F2E54; }
    .subtitle { font-size: 11px; color: #40606E; margin: 0; max-width: 520px; }
    .meta-right { text-align: right; font-size: 9.5px; color: #40606E; font-variant-numeric: tabular-nums; }
    .live-strip { display: flex; gap: 16px; flex-wrap: wrap; background: #F4F6FA; border: 1px solid #CBD5E1; border-radius: 6px; padding: 7px 12px; margin-bottom: 14px; font-size: 10px; font-variant-numeric: tabular-nums; }
    h2 { font-size: 14px; color: #1F2E54; margin: 4px 0; }
    h3 { font-size: 11px; color: #1F2E54; margin: 12px 0 6px; text-transform: uppercase; letter-spacing: 0.4px; }
    p { margin: 0 0 8px; }
    .muted { color: #52687A; font-size: 9.5px; }
    .caption { color: #52687A; font-size: 9px; margin-top: 4px; }
    .chapter { margin-top: 18px; padding-top: 12px; border-top: 1px solid #CBD5E1; page-break-inside: avoid; }
    .chapter-header { margin-bottom: 10px; }
    .chapter-meta { display: flex; justify-content: space-between; align-items: center; margin-bottom: 4px; }
    .chapter-sub { color: #40606E; font-size: 10.5px; margin: 2px 0 6px; }
    .files-line { font-size: 9px; color: #40606E; }
    .badge { display: inline-block; padding: 2px 7px; border-radius: 4px; background: #E2E8F0; color: #1F2E54; font-weight: 700; font-size: 9px; text-transform: uppercase; }
    code, .mono { font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace; font-size: 9.2px; }
    .data-table, .kv-table { width: 100%; border-collapse: collapse; margin: 6px 0 10px; }
    .data-table th, .data-table td, .kv-table th, .kv-table td { border: 1px solid #CBD5E1; padding: 5px 7px; text-align: left; vertical-align: top; font-size: 9.5px; }
    .data-table th, .kv-table th { background: #F1F5F9; color: #1F2E54; font-weight: 700; }
    .kv-table th { width: 210px; }
    .code-box, .diagram-box { background: #091428; color: #E2E8F0; border-radius: 6px; padding: 9px 11px; font-family: ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size: 8.8px; line-height: 1.45; white-space: pre-wrap; word-break: break-word; margin: 6px 0 10px; }
    .diagram-box { background: #F8FAFC; color: #092332; border: 1px solid #CBD5E1; white-space: pre; overflow-x: hidden; font-size: 8.3px; }
    .callout { border: 1px solid #CBD5E1; border-radius: 6px; padding: 8px 10px; margin: 8px 0; background: #F8FAFC; }
    .callout-warn { border-color: #F59E0B; background: #FFFBEB; }
    .callout-inv { border-color: #1F2E54; background: #EEF2FF; }
    .callout-ok { border-color: #10B981; background: #ECFDF5; }
    .callout-title { font-weight: 700; font-size: 10px; color: #092332; margin-bottom: 3px; }
    .callout-body { font-size: 9.5px; color: #1E293B; }
    .step-list { margin: 6px 0 10px; padding-left: 18px; }
    .step-list li { margin-bottom: 6px; }
    .step-detail { color: #334155; margin-top: 2px; }
    .check-list { list-style: none; padding-left: 0; margin: 4px 0 8px; }
    .check-list li { margin-bottom: 3px; font-size: 9.5px; }
    .footer { margin-top: 20px; padding-top: 8px; border-top: 1px solid #CBD5E1; display: flex; justify-content: space-between; font-size: 8.5px; color: #64748B; }
  </style>
</head>
<body>
  <div class="cover-bar">
    <div class="brand">
      ${logoSrc ? `<img src="${escapeHtml(logoSrc)}" alt="Empresas del Valle" />` : ''}
      <div>
        <div class="eyebrow">${escapeHtml(DOC_METADATA.productName)} · ${escapeHtml(DOC_METADATA.docVersion)}</div>
        <h1>${escapeHtml(title)}</h1>
        <p class="subtitle">${escapeHtml(subtitle)}</p>
      </div>
    </div>
    <div class="meta-right">
      <div><strong>Versión App:</strong> ${escapeHtml(DOC_METADATA.appVersion)}</div>
      <div><strong>Generado:</strong> ${escapeHtml(dateStr)} · ${escapeHtml(timeStr)}</div>
      <div><strong>Usuario:</strong> ${escapeHtml(generatedBy)}</div>
    </div>
  </div>

  ${liveSummaryHtml}

  <h3>Índice de Contenidos (${chapters.length} secciones)</h3>
  <table class="data-table">
    <thead>
      <tr>
        <th>Cód.</th>
        <th>Capítulo / Sección</th>
        <th>Bloque</th>
        <th>Audiencia</th>
      </tr>
    </thead>
    <tbody>
      ${tocHtml}
    </tbody>
  </table>

  ${chaptersHtml}
  ${changelogHtml}

  <div class="footer">
    <span>Empresas del Valle S.A. · EDV Monitor · ${escapeHtml(DOC_METADATA.registryFile)}</span>
    <span>Documento técnico y operativo adaptado al código vigente (${escapeHtml(DOC_METADATA.lastUpdated)})</span>
  </div>
</body>
</html>`;
};
