import {
  ATTENDANCE_STATUS_MAP,
  formatReceptionDateLabel,
  formatTimeHHMM,
  getEntryHeadcount,
  VISIT_CATEGORY_MAP,
} from '../../../constants/reception';
import { ReceptionAnalyticsSummary } from '../../../domain/analytics/receptionAnalytics';
import { ReceptionEntry } from '../../../domain/entities/Reception';
import { escapeHtml } from '../../utils/webPrint';

export interface ReceptionPrintParams {
  entries: ReceptionEntry[];
  analytics: ReceptionAnalyticsSummary;
  periodLabel: string;
  categoryLabel: string;
  logoSrc: string | null;
  reportCode: string;
  generatedBy: string;
}

export const generateReceptionReportHTML = ({
  entries,
  analytics,
  periodLabel,
  categoryLabel,
  logoSrc,
  reportCode,
  generatedBy,
}: ReceptionPrintParams): string => {
  const now = new Date();
  const reportDate = now.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const reportTime = now.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const programRows = analytics.programRanking
    .map(
      (prog) => `
      <tr>
        <td><strong>${escapeHtml(prog.programName)}</strong></td>
        <td>${escapeHtml(prog.appearancesCount)} visitas</td>
        <td><strong>${escapeHtml(prog.totalGuestsCount)}</strong> personas</td>
        <td>${escapeHtml(prog.multiGuestAppearancesCount)} grupales</td>
        <td>${escapeHtml(prog.attendedAppearancesCount)} atendidas</td>
      </tr>`
    )
    .join('');

  const entryRows = entries
    .slice(0, 120)
    .map((entry) => {
      const catMeta = VISIT_CATEGORY_MAP[entry.visitCategory] || VISIT_CATEGORY_MAP.otro;
      const stMeta =
        ATTENDANCE_STATUS_MAP[entry.attendanceStatus] || ATTENDANCE_STATUS_MAP.en_espera;
      const headcount = getEntryHeadcount(entry);

      const extraDetailParts: string[] = [];
      if (entry.programName) {
        extraDetailParts.push(`Programa: ${entry.programName}`);
      }
      if (Array.isArray(entry.programGuests) && entry.programGuests.length > 0) {
        const guestNames = entry.programGuests
          .map((g) => (g.dni ? `${g.fullName} (C.I. ${g.dni})` : g.fullName))
          .join(', ');
        extraDetailParts.push(`Invitados (${headcount}): ${guestNames}`);
      }
      if (entry.visitReasonDetail) {
        extraDetailParts.push(entry.visitReasonDetail);
      }
      if (entry.notes) {
        extraDetailParts.push(entry.notes);
      }

      return `
      <tr>
        <td>
          <strong>${escapeHtml(formatReceptionDateLabel(entry.entryDate))}</strong><br/>
          <span class="muted">In: ${escapeHtml(formatTimeHHMM(entry.entryAt))}${entry.exitAt ? ` · Out: ${escapeHtml(formatTimeHHMM(entry.exitAt))}` : ''}</span>
        </td>
        <td>
          <strong>${escapeHtml(entry.visitorFullName)}</strong>
          ${entry.visitorDni ? `<br/><span class="muted">C.I.: ${escapeHtml(entry.visitorDni)}</span>` : ''}
          ${entry.visitorPhone ? `<br/><span class="muted">Tel: ${escapeHtml(entry.visitorPhone)}</span>` : ''}
        </td>
        <td>
          <span class="pill" style="background:${catMeta.bgTint};color:${catMeta.accentHex};">${escapeHtml(catMeta.shortLabel)}</span>
          ${headcount > 1 ? `<br/><span class="muted">${escapeHtml(headcount)} personas</span>` : ''}
        </td>
        <td>${escapeHtml(extraDetailParts.join(' · ') || '—')}</td>
        <td>${escapeHtml([entry.targetDepartmentName, entry.hostPerson].filter(Boolean).join(' · ') || 'Recepción')}</td>
        <td>
          <span class="pill" style="background:${stMeta.bgTint};color:${stMeta.accentHex};">${escapeHtml(stMeta.label)}</span>
          ${entry.attendedBy ? `<br/><span class="muted">${escapeHtml(entry.attendedBy)}</span>` : ''}
        </td>
      </tr>`;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Reporte Asistencia y Recepción - ${escapeHtml(reportCode)}</title>
  <style>
    @page { size: A4; margin: 13mm; }
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; }
    body { margin: 0; color: #092332; background: #FFFFFF; font-size: 10.5px; line-height: 1.4; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1F2E54; padding-bottom: 10px; margin-bottom: 14px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { height: 42px; width: auto; object-fit: contain; }
    h1 { font-size: 15.5px; margin: 0; color: #1F2E54; }
    .sub { font-size: 10px; color: #40606E; margin: 2px 0 0; }
    .meta { text-align: right; font-size: 9.5px; color: #40606E; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .kpi { border: 1px solid #CBD5E1; border-radius: 8px; padding: 8px 10px; background: #F8FAFC; }
    .kpi-label { font-size: 8.5px; font-weight: 700; color: #40606E; text-transform: uppercase; }
    .kpi-val { font-size: 14.5px; font-weight: 800; color: #092332; margin-top: 2px; font-variant-numeric: tabular-nums; }
    h2 { font-size: 11.5px; color: #1F2E54; margin: 14px 0 6px; text-transform: uppercase; letter-spacing: 0.4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1px solid #E2E8F0; padding: 5.5px 6.5px; text-align: left; vertical-align: top; font-size: 9.5px; font-variant-numeric: tabular-nums; }
    th { background: #F1F5F9; color: #1F2E54; font-weight: 700; font-size: 8.5px; text-transform: uppercase; }
    .muted { color: #64748B; font-size: 8.5px; }
    .pill { display: inline-block; padding: 2px 6px; border-radius: 4px; font-weight: 700; font-size: 8.5px; }
    .footer { border-top: 1px solid #E2E8F0; padding-top: 8px; margin-top: 10px; font-size: 9px; color: #64748B; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      ${logoSrc ? `<img src="${logoSrc}" alt="EDV" />` : ''}
      <div>
        <h1>Control de Asistencia, Invitados y Recepción</h1>
        <p class="sub">Empresas del Valle · Radio América 90.9 FM · Período: ${escapeHtml(periodLabel)} · Motivo: ${escapeHtml(categoryLabel)}</p>
      </div>
    </div>
    <div class="meta">
      <div><strong>Código:</strong> ${escapeHtml(reportCode)}</div>
      <div><strong>Fecha:</strong> ${escapeHtml(reportDate)} · ${escapeHtml(reportTime)}</div>
      <div><strong>Emisor:</strong> ${escapeHtml(generatedBy)}</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi">
      <div class="kpi-label">Registros / Visitantes</div>
      <div class="kpi-val">${analytics.totalEntries} · ${analytics.totalVisitorsHeadcount} pers.</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Tasa de Atención</div>
      <div class="kpi-val">${analytics.attendanceRatePct}% (${analytics.attendedCount} at.)</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Invitados de Radio</div>
      <div class="kpi-val">${analytics.programGuestEntriesCount} prog. (${analytics.programGuestsTotalPeople} inv.)</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Prensa (Col. / Docs)</div>
      <div class="kpi-val">${analytics.collectiveServicesCount} col. / ${analytics.lostDocumentsCount} doc.</div>
    </div>
  </div>

  ${
    analytics.programRanking.length > 0
      ? `<h2>Resumen por Programa de Radio (Invitados Acumulados)</h2>
  <table>
    <thead>
      <tr>
        <th>Programa de Radio</th>
        <th>Ingresos</th>
        <th>Total Invitados</th>
        <th>Grupos (&gt;1)</th>
        <th>Atendidos</th>
      </tr>
    </thead>
    <tbody>
      ${programRows}
    </tbody>
  </table>`
      : ''
  }

  <h2>Bitácora de Recepción y Visitantes Externos (Últimos ${Math.min(entries.length, 120)})</h2>
  <table>
    <thead>
      <tr>
        <th>Fecha / Hora</th>
        <th>Visitante / Cédula</th>
        <th>Motivo</th>
        <th>Programa / Invitados / Detalle</th>
        <th>Destino / Anfitrión</th>
        <th>Estado</th>
      </tr>
    </thead>
    <tbody>
      ${entryRows || '<tr><td colspan="6">Sin registros en el período seleccionado.</td></tr>'}
    </tbody>
  </table>

  <div class="footer">
    <span>EDV Monitor · Módulo de Asistencia, Prensa y Recepción Corporativa</span>
    <span>Generado desde Panel Web Administrativo</span>
  </div>
</body>
</html>`;
};
