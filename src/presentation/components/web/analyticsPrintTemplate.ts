import {
  CompanyOutageStats,
  FleetAnalyticsResult,
  PlantUsageStats,
  formatHoursMinutes,
  formatMinutesDuration,
  formatSignedPct,
} from '../../../domain/analytics/fleetAnalytics';
import { escapeHtml } from '../../utils/webPrint';

export interface AnalyticsPrintParams {
  analytics: FleetAnalyticsResult;
  sortedCompanies: CompanyOutageStats[];
  sortedPlants: PlantUsageStats[];
  periodLabel: string;
  companyFilterLabel: string;
  plantMetricLabel: string;
  plantMetricAvgFormatted: string;
  getPlantMetricFormatted: (plant: PlantUsageStats) => string;
  getPlantMetricPct: (plant: PlantUsageStats) => number;
  resolvedPlantA: PlantUsageStats | null;
  resolvedPlantB: PlantUsageStats | null;
  logoSrc: string | null;
  reportCode: string;
}

const getDeltaColor = (pct: number | null, inverseGood = false): { color: string; bg: string } => {
  if (pct === null || Math.abs(pct) < 1) {
    return { color: '#64748B', bg: '#F1F5F9' };
  }
  const positive = pct > 0;
  const good = inverseGood ? !positive : positive;
  return good
    ? { color: '#059669', bg: '#ECFDF5' }
    : { color: '#D97706', bg: '#FEF3C7' };
};

/**
 * Generates an executive A4-ready HTML report for Fleet Comparative & Average Analytics.
 */
export const generateAnalyticsReportHTML = ({
  analytics,
  sortedCompanies,
  sortedPlants,
  periodLabel,
  companyFilterLabel,
  plantMetricLabel,
  plantMetricAvgFormatted,
  getPlantMetricFormatted,
  getPlantMetricPct,
  resolvedPlantA,
  resolvedPlantB,
  logoSrc,
  reportCode,
}: AnalyticsPrintParams): string => {
  const { overview } = analytics;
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

  const maxCompanyAvg = Math.max(
    1,
    overview.networkAvgOutageMinutes,
    ...sortedCompanies.map((c) => c.avgOutageMinutes)
  );
  const netMarkerPct =
    overview.networkAvgOutageMinutes > 0
      ? Math.min(100, (overview.networkAvgOutageMinutes / maxCompanyAvg) * 100)
      : 0;

  const peakSlot = analytics.timeSlots.reduce(
    (best, cur) => (cur.count > best.count ? cur : best),
    analytics.timeSlots[0]
  );

  const logoTag = logoSrc
    ? `<img src="${escapeHtml(logoSrc)}" alt="Empresas del Valle" style="width:46px;height:46px;object-fit:contain;display:block;" />`
    : `<span style="font-weight:800;font-size:13px;color:#001136;">EDV</span>`;

  const companiesRowsHtml =
    sortedCompanies.length === 0
      ? `<div class="empty-note">Sin empresas registradas en el filtro seleccionado.</div>`
      : `<table class="data-table">
          <thead>
            <tr>
              <th style="width:21%">EMPRESA</th>
              <th class="num" style="width:7%">PLANT.</th>
              <th class="num" style="width:8%">CORTES</th>
              <th class="num" style="width:9%">C/PLANTA</th>
              <th class="num" style="width:12%">TIEMPO TOTAL</th>
              <th class="num" style="width:14%">DUR. PROM. / BARRA</th>
              <th class="num" style="width:10%">VS RED</th>
              <th class="num" style="width:7%">ATS</th>
              <th style="width:12%">FRANJA PICO</th>
            </tr>
          </thead>
          <tbody>
            ${sortedCompanies
              .map((c) => {
                const delta = getDeltaColor(c.vsNetworkAvgDurationPct, true);
                const widthPct =
                  c.outageCount > 0 ? Math.max(4, Math.min(100, (c.avgOutageMinutes / maxCompanyAvg) * 100)) : 0;
                const barColor =
                  c.vsNetworkAvgDurationPct !== null && c.vsNetworkAvgDurationPct > 15
                    ? '#EF4444'
                    : c.vsNetworkAvgDurationPct !== null && c.vsNetworkAvgDurationPct > 0
                    ? '#F59E0B'
                    : '#10B981';

                return `<tr>
                  <td>
                    <div class="td-strong">${escapeHtml(c.companyName)}</div>
                    <div class="td-sub">${c.totalCapacityKva} kVA</div>
                  </td>
                  <td class="num">${c.plantCount}</td>
                  <td class="num td-strong">${c.outageCount}</td>
                  <td class="num">${c.avgOutagesPerPlant.toFixed(2)}</td>
                  <td class="num">${escapeHtml(formatHoursMinutes(c.totalOutageMinutes))}</td>
                  <td class="num">
                    <div class="td-strong">${escapeHtml(formatMinutesDuration(c.avgOutageMinutes))}</div>
                    <div class="mini-track">
                      <div class="mini-fill" style="width:${widthPct.toFixed(0)}%;background:${barColor};"></div>
                      ${netMarkerPct > 0 ? `<div class="mini-marker" style="left:${netMarkerPct.toFixed(0)}%;"></div>` : ''}
                    </div>
                  </td>
                  <td class="num">
                    <span class="badge" style="color:${delta.color};background:${delta.bg};">${escapeHtml(formatSignedPct(c.vsNetworkAvgDurationPct))}</span>
                  </td>
                  <td class="num" style="color:#059669;font-weight:700;">${c.outageCount > 0 ? `${c.atsRatePct.toFixed(0)}%` : '—'}</td>
                  <td style="font-size:8.5px;color:#4B5F84;">${escapeHtml(c.peakTimeSlot)}</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>`;

  const plantsRowsHtml =
    sortedPlants.length === 0
      ? `<div class="empty-note">Sin plantas registradas en el filtro seleccionado.</div>`
      : `<table class="data-table">
          <thead>
            <tr>
              <th style="width:4%">#</th>
              <th style="width:24%">PLANTA / EMPRESA</th>
              <th class="num" style="width:11%">HORÓMETRO</th>
              <th class="num" style="width:13%">${escapeHtml(plantMetricLabel.toUpperCase())}</th>
              <th class="num" style="width:8%">% FLOTA</th>
              <th class="num" style="width:10%">VS PROM.</th>
              <th class="num" style="width:10%">PROM / DÍA</th>
              <th class="num" style="width:12%">CORTES (PROM.)</th>
              <th class="num" style="width:8%">VIDA</th>
            </tr>
          </thead>
          <tbody>
            ${sortedPlants
              .map((p, idx) => {
                const barPct = getPlantMetricPct(p);
                const vsAvgPct = p.vsFleetAvgHorometerPct;
                const vsColor = vsAvgPct === null ? '#64748B' : vsAvgPct >= 0 ? '#2563EB' : '#059669';
                const healthColor =
                  p.serviceStatus === 'critical' ? '#EF4444' : p.serviceStatus === 'warning' ? '#D97706' : '#059669';

                return `<tr>
                  <td class="td-strong" style="color:#4B5F84;">#${idx + 1}</td>
                  <td>
                    <div class="td-strong">${escapeHtml(p.name)}</div>
                    <div class="td-sub">${escapeHtml(p.companyName)} · ${escapeHtml(p.brand)} ${escapeHtml(p.model)} (${p.capacityKva} kVA)</div>
                  </td>
                  <td class="num td-strong">${p.currentHours.toFixed(1)} h</td>
                  <td class="num">
                    <div class="td-strong">${escapeHtml(getPlantMetricFormatted(p))}</div>
                    <div class="mini-track">
                      <div class="mini-fill" style="width:${barPct.toFixed(0)}%;background:#3B82F6;"></div>
                    </div>
                  </td>
                  <td class="num">${p.shareOfFleetHoursPct.toFixed(1)}%</td>
                  <td class="num" style="font-weight:700;color:${vsColor};">${escapeHtml(formatSignedPct(vsAvgPct))}</td>
                  <td class="num">${p.avgHoursPerDay.toFixed(2)} h/d</td>
                  <td class="num">${p.outagesCount} (${escapeHtml(formatMinutesDuration(p.avgOutageMinutes))})</td>
                  <td class="num" style="font-weight:800;color:${healthColor};">${p.healthRemainingPct}%</td>
                </tr>`;
              })
              .join('')}
          </tbody>
        </table>`;

  let comparatorHtml = '';
  if (sortedPlants.length >= 2 && resolvedPlantA && resolvedPlantB) {
    const compareRows = [
      { label: 'Horómetro Acumulado', a: `${resolvedPlantA.currentHours.toFixed(1)} h`, b: `${resolvedPlantB.currentHours.toFixed(1)} h`, diff: resolvedPlantA.currentHours - resolvedPlantB.currentHours, unit: 'h' },
      { label: 'Uso Promedio Diario', a: `${resolvedPlantA.avgHoursPerDay.toFixed(2)} h/d`, b: `${resolvedPlantB.avgHoursPerDay.toFixed(2)} h/d`, diff: resolvedPlantA.avgHoursPerDay - resolvedPlantB.avgHoursPerDay, unit: 'h/d' },
      { label: 'Cantidad de Cortes', a: `${resolvedPlantA.outagesCount}`, b: `${resolvedPlantB.outagesCount}`, diff: resolvedPlantA.outagesCount - resolvedPlantB.outagesCount, unit: 'cortes' },
      { label: 'Duración Prom. / Corte', a: formatMinutesDuration(resolvedPlantA.avgOutageMinutes), b: formatMinutesDuration(resolvedPlantB.avgOutageMinutes), diff: resolvedPlantA.avgOutageMinutes - resolvedPlantB.avgOutageMinutes, unit: 'min' },
      { label: 'Salud de Servicio Restante', a: `${resolvedPlantA.healthRemainingPct}%`, b: `${resolvedPlantB.healthRemainingPct}%`, diff: resolvedPlantA.healthRemainingPct - resolvedPlantB.healthRemainingPct, unit: 'pts' },
    ];
    comparatorHtml = `
      <div class="section-card">
        <div class="section-head">
          <div class="section-title">COMPARATIVA DIRECTA 1 A 1: ${escapeHtml(resolvedPlantA.name)} VS ${escapeHtml(resolvedPlantB.name)}</div>
        </div>
        <table class="data-table">
          <thead>
            <tr>
              <th style="width:36%">MÉTRICA</th>
              <th class="num" style="width:22%;color:#2563EB;">${escapeHtml(resolvedPlantA.name)}</th>
              <th class="num" style="width:22%;color:#059669;">${escapeHtml(resolvedPlantB.name)}</th>
              <th class="num" style="width:20%">DIFERENCIA (A - B)</th>
            </tr>
          </thead>
          <tbody>
            ${compareRows
              .map(
                (r) => `<tr>
                  <td class="td-strong">${escapeHtml(r.label)}</td>
                  <td class="num" style="font-weight:700;color:#2563EB;">${escapeHtml(r.a)}</td>
                  <td class="num" style="font-weight:700;color:#059669;">${escapeHtml(r.b)}</td>
                  <td class="num" style="color:#4B5F84;font-weight:600;">${r.diff === 0 ? 'Igual (0)' : `${r.diff > 0 ? '+' : ''}${Number.isInteger(r.diff) ? r.diff : r.diff.toFixed(1)} ${escapeHtml(r.unit)}`}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>
      </div>`;
  }

  const timeSlotsHtml = analytics.timeSlots
    .map((slot) => {
      const isPeak = slot.count > 0 && peakSlot && slot.id === peakSlot.id;
      return `<div class="slot-item" style="${isPeak ? 'border-color:#F59E0B;background:#FFFBEB;' : ''}">
        <div class="slot-top">
          <span><strong>${escapeHtml(slot.label)}</strong> <span class="td-sub">${escapeHtml(slot.rangeLabel)}</span>${isPeak ? ' <span class="badge" style="color:#B45309;background:#FEF3C7;">PICO</span>' : ''}</span>
          <strong>${slot.count} (${slot.sharePct.toFixed(0)}%)</strong>
        </div>
        <div class="mini-track" style="height:5px;margin:4px 0;">
          <div class="mini-fill" style="width:${slot.sharePct > 0 ? Math.max(4, slot.sharePct).toFixed(0) : 0}%;background:${isPeak ? '#F59E0B' : '#3B82F6'};"></div>
        </div>
        <div class="td-sub">Prom: ${escapeHtml(formatMinutesDuration(slot.avgMinutes))} · Total: ${escapeHtml(formatHoursMinutes(slot.totalMinutes))}</div>
      </div>`;
    })
    .join('');

  const timelineRowsHtml =
    analytics.timeline.length === 0
      ? `<div class="empty-note">Sin eventos cronológicos en el período.</div>`
      : `<table class="data-table">
          <thead>
            <tr>
              <th>PERÍODO (${analytics.timelineGranularity === 'day' ? 'DÍA' : analytics.timelineGranularity === 'week' ? 'SEMANA' : 'MES'})</th>
              <th class="num">HORAS HORÓM.</th>
              <th class="num">CORTES</th>
            </tr>
          </thead>
          <tbody>
            ${analytics.timeline
              .slice(-8)
              .map(
                (b) => `<tr>
                  <td class="td-strong">${escapeHtml(b.label)}</td>
                  <td class="num" style="color:#2563EB;font-weight:700;">${b.horometerLoggedHours.toFixed(1)} h</td>
                  <td class="num" style="color:#D97706;font-weight:700;">${b.outagesCount}</td>
                </tr>`
              )
              .join('')}
          </tbody>
        </table>`;

  const deptsHtml =
    analytics.departments.length === 0
      ? `<div class="empty-note">Sin departamentos asignados.</div>`
      : analytics.departments
          .slice(0, 5)
          .map(
            (d) => `<div class="list-row">
              <div><strong>${escapeHtml(d.departmentName)}</strong><div class="td-sub">${escapeHtml(d.companyName)} · ${d.plantCount} plant.</div></div>
              <div class="num"><strong>${d.totalHorometerHours.toFixed(1)} h</strong><div class="td-sub">${d.outageCount} cortes</div></div>
            </div>`
          )
          .join('');

  const fuelServicesHtml = `
    <div style="display:flex;flex-wrap:wrap;gap:5px;margin-bottom:6px;">
      ${analytics.fuelBreakdown
        .map(
          (f) => `<div class="pill-stat"><strong>${escapeHtml(f.label)} (${f.plantCount})</strong> · Prom ${f.avgHorometerHours.toFixed(1)} h · ${f.totalCapacityKva} kVA</div>`
        )
        .join('')}
    </div>
    ${
      analytics.serviceTypes.length === 0
        ? `<div class="empty-note">Sin mantenimientos en el período.</div>`
        : analytics.serviceTypes
            .slice(0, 5)
            .map(
              (s) => `<div class="list-row"><span>${escapeHtml(s.label)}</span><strong>${s.count} (${s.sharePct.toFixed(0)}%)</strong></div>`
            )
            .join('')
    }`;

  const operatorsHtml =
    analytics.operators.length === 0
      ? `<div class="empty-note">Sin reportes de operadores en el período.</div>`
      : analytics.operators
          .slice(0, 6)
          .map(
            (op) => `<div class="list-row">
              <div><strong>${escapeHtml(op.name)}</strong><div class="td-sub">${escapeHtml(op.role.toUpperCase())}</div></div>
              <div class="num"><strong>${op.totalActions} acc.</strong><div class="td-sub">${op.horometerLogsCount}H · ${op.outagesReportedCount}C · ${op.servicesRecordedCount}S</div></div>
            </div>`
          )
          .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>EDV_Estadisticas_${escapeHtml(reportCode)}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 8mm 10mm;
    }
    * {
      box-sizing: border-box;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }
    html, body {
      margin: 0;
      padding: 0;
      background: #FFFFFF;
      color: #1A1C1C;
      font-family: 'Montserrat', 'Segoe UI', system-ui, -apple-system, Arial, sans-serif;
    }
    .sheet { width: 100%; background: #FFFFFF; }
    .header-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
    }
    .header-left {
      display: flex;
      align-items: center;
      gap: 11px;
      flex: 1;
      min-width: 0;
    }
    .logo-circle {
      width: 52px;
      height: 52px;
      border-radius: 50%;
      background: #FFFFFF;
      border: 1.5px solid #001136;
      display: flex;
      align-items: center;
      justify-content: center;
      padding: 3px;
      flex-shrink: 0;
      overflow: hidden;
    }
    .corp-title { font-size: 16px; font-weight: 800; color: #001136; letter-spacing: 0.7px; }
    .corp-sub { font-size: 9px; font-weight: 700; color: #4B5F84; letter-spacing: 0.3px; margin-top: 2px; }
    .corp-rif { font-size: 8.5px; color: #757780; margin-top: 2px; }
    .header-meta { text-align: right; flex-shrink: 0; }
    .code-pill {
      display: inline-block;
      background: #001136;
      color: #FFFFFF;
      padding: 3px 9px;
      border-radius: 5px;
      font-size: 9.5px;
      font-weight: 700;
      letter-spacing: 0.5px;
    }
    .date-text { font-size: 9.5px; font-weight: 600; color: #1A1C1C; margin-top: 3px; }
    .filter-summary {
      font-size: 8.5px;
      color: #4B5F84;
      margin-top: 2px;
      font-weight: 600;
    }
    .divider { height: 2px; background: #001136; margin: 8px 0; }
    .title-banner {
      text-align: center;
      margin-bottom: 9px;
    }
    .title-banner h1 {
      margin: 0;
      font-size: 14.5px;
      font-weight: 800;
      color: #001136;
      letter-spacing: 0.5px;
    }
    .title-banner p {
      margin: 2px 0 0 0;
      font-size: 9.5px;
      color: #4B5F84;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 7px;
      margin-bottom: 9px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .kpi-card {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-left-width: 3.5px;
      border-radius: 7px;
      padding: 7px 9px;
    }
    .kpi-title { font-size: 8px; font-weight: 700; color: #64748B; letter-spacing: 0.3px; }
    .kpi-value { font-size: 15px; font-weight: 800; color: #0F172A; margin: 2px 0; }
    .kpi-sub { font-size: 8px; color: #64748B; }
    .section-card {
      background: #F9FAFB;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 8px 10px;
      margin-bottom: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .section-card.flow {
      break-inside: auto;
      page-break-inside: auto;
    }
    .section-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 1px solid #E2E8F0;
      padding-bottom: 4px;
      margin-bottom: 6px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .section-title { font-size: 10px; font-weight: 800; color: #001136; letter-spacing: 0.35px; }
    .section-note { font-size: 8.5px; color: #4B5F84; font-weight: 600; }
    .data-table {
      width: 100%;
      border-collapse: collapse;
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 6px;
      overflow: hidden;
    }
    .data-table th {
      background: #EEF2F6;
      color: #475569;
      font-size: 8px;
      font-weight: 700;
      padding: 5px 6px;
      text-align: left;
    }
    .data-table th.num, .data-table td.num, .num { text-align: right; }
    .data-table td {
      padding: 4px 6px;
      font-size: 9px;
      color: #0F172A;
      border-top: 1px solid #F1F5F9;
      vertical-align: middle;
    }
    .data-table tr { break-inside: avoid; page-break-inside: avoid; }
    .td-strong { font-weight: 700; color: #001136; }
    .td-sub { font-size: 8px; color: #64748B; }
    .badge {
      display: inline-block;
      padding: 1.5px 5px;
      border-radius: 4px;
      font-size: 8px;
      font-weight: 700;
    }
    .mini-track {
      position: relative;
      height: 4px;
      border-radius: 3px;
      background: #E2E8F0;
      margin-top: 3px;
      overflow: hidden;
    }
    .mini-fill { height: 100%; border-radius: 3px; }
    .mini-marker { position: absolute; top: 0; bottom: 0; width: 1.5px; background: #0F172A; }
    .two-col {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 8px;
      margin-bottom: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .three-col {
      display: grid;
      grid-template-columns: repeat(3, minmax(0, 1fr));
      gap: 8px;
      margin-bottom: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .slot-item {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 6px;
      padding: 5px 7px;
      margin-bottom: 4px;
      font-size: 9px;
    }
    .slot-top { display: flex; justify-content: space-between; align-items: center; }
    .list-row {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 4px 6px;
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 5px;
      margin-bottom: 4px;
      font-size: 8.8px;
    }
    .pill-stat {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 5px;
      padding: 3px 6px;
      font-size: 8px;
      color: #1E293B;
    }
    .empty-note { font-size: 9px; color: #64748B; font-style: italic; padding: 4px 0; }
    .report-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #E2E8F0;
      padding-top: 6px;
      margin-top: 6px;
      font-size: 8px;
      color: #4B5F84;
    }
  </style>
</head>
<body>
  <div class="sheet">
    <div class="header-row">
      <div class="header-left">
        <div class="logo-circle">${logoTag}</div>
        <div style="min-width:0;">
          <div class="corp-title">EMPRESAS DEL VALLE</div>
          <div class="corp-sub">ESTADÍSTICAS PROMEDIALES Y COMPARATIVAS DE FLOTA</div>
          <div class="corp-rif">División de Telemetría y Mantenimiento Energético • RIF: J-30984920-1</div>
        </div>
      </div>
      <div class="header-meta">
        <div class="code-pill">${escapeHtml(reportCode)}</div>
        <div class="date-text">${escapeHtml(reportDate)} • ${escapeHtml(reportTime)}</div>
        <div class="filter-summary">${escapeHtml(periodLabel)} · ${escapeHtml(companyFilterLabel)}</div>
      </div>
    </div>

    <div class="divider"></div>

    <div class="title-banner">
      <h1>REPORTE EJECUTIVO DE RENDIMIENTO, CORTES Y COMPARATIVA DE PLANTAS</h1>
      <p>${overview.effectiveDaysSpan} días evaluados · ${overview.totalPlants} plantas · ${overview.outagesCount} cortes · ${overview.horometerLogsCount} registros de horómetro</p>
    </div>

    <div class="kpi-grid">
      <div class="kpi-card" style="border-left-color:#F59E0B;">
        <div class="kpi-title">DURACIÓN PROMEDIO / CORTE</div>
        <div class="kpi-value">${escapeHtml(formatMinutesDuration(overview.avgOutageMinutes))}</div>
        <div class="kpi-sub">Mín ${escapeHtml(formatMinutesDuration(overview.minOutageMinutes))} · Máx ${escapeHtml(formatMinutesDuration(overview.maxOutageMinutes))} · Total ${escapeHtml(formatHoursMinutes(overview.totalOutageMinutes))}</div>
      </div>
      <div class="kpi-card" style="border-left-color:#EF4444;">
        <div class="kpi-title">CORTES Y FRECUENCIA SEMANAL</div>
        <div class="kpi-value">${overview.outagesCount} cortes (${overview.outagesPerWeek.toFixed(1)}/sem)</div>
        <div class="kpi-sub">${overview.activeOutagesCount} activos · Arranque ATS: ${overview.atsSuccessRatePct.toFixed(0)}%</div>
      </div>
      <div class="kpi-card" style="border-left-color:#3B82F6;">
        <div class="kpi-title">PROMEDIO HORÓMETRO / PLANTA</div>
        <div class="kpi-value">${overview.avgHorometerHours.toFixed(1)} h</div>
        <div class="kpi-sub">Flota: ${overview.totalHorometerHours.toFixed(1)} h · Rango ${overview.minHorometerHours.toFixed(0)}–${overview.maxHorometerHours.toFixed(0)} h</div>
      </div>
      <div class="kpi-card" style="border-left-color:#10B981;">
        <div class="kpi-title">USO PROMEDIO DIARIO DE FLOTA</div>
        <div class="kpi-value">${overview.avgHoursPerDayFleet.toFixed(2)} h/día</div>
        <div class="kpi-sub">${overview.avgHoursPerPlantPerDay.toFixed(2)} h/planta · ${overview.periodLoggedHours.toFixed(1)} h en período</div>
      </div>
      <div class="kpi-card" style="border-left-color:#001136;">
        <div class="kpi-title">PROMEDIO HORAS / REGISTRO</div>
        <div class="kpi-value">${overview.avgHoursPerLog.toFixed(2)} h</div>
        <div class="kpi-sub">${overview.horometerLogsCount} reportes · ${overview.totalCapacityKva.toLocaleString()} kVA totales</div>
      </div>
      <div class="kpi-card" style="border-left-color:#8B5CF6;">
        <div class="kpi-title">SALUD DE MANTENIMIENTO PROM.</div>
        <div class="kpi-value">${overview.avgFleetHealthPct.toFixed(0)}%</div>
        <div class="kpi-sub">${overview.servicesCount} servicios · ${overview.plantsDueSoonOrOverdue} en alerta</div>
      </div>
    </div>

    <div class="section-card flow">
      <div class="section-head">
        <div class="section-title">1. ESTADÍSTICAS PROMEDIALES DE CORTES DE LUZ POR EMPRESA</div>
        <div class="section-note">Prom. Red: ${escapeHtml(formatMinutesDuration(overview.networkAvgOutageMinutes))}/corte · ${overview.networkAvgOutagesPerPlant.toFixed(2)} cortes/planta</div>
      </div>
      ${companiesRowsHtml}
    </div>

    <div class="section-card flow">
      <div class="section-head">
        <div class="section-title">2. USO PROMEDIO POR PLANTA Y RANKING DE FLOTA (${escapeHtml(plantMetricLabel.toUpperCase())})</div>
        <div class="section-note">Prom. flota: ${escapeHtml(plantMetricAvgFormatted)} · ${sortedPlants.length} plantas</div>
      </div>
      ${plantsRowsHtml}
    </div>

    ${comparatorHtml}

    <div class="two-col">
      <div class="section-card" style="margin-bottom:0;">
        <div class="section-head">
          <div class="section-title">3. FRANJA HORARIA DE CORTES ELÉCTRICOS</div>
        </div>
        ${timeSlotsHtml}
      </div>
      <div class="section-card" style="margin-bottom:0;">
        <div class="section-head">
          <div class="section-title">4. EVOLUCIÓN CRONOLÓGICA RECIENTE</div>
        </div>
        ${timelineRowsHtml}
      </div>
    </div>

    <div class="three-col">
      <div class="section-card" style="margin-bottom:0;">
        <div class="section-head"><div class="section-title">DEPARTAMENTOS</div></div>
        ${deptsHtml}
      </div>
      <div class="section-card" style="margin-bottom:0;">
        <div class="section-head"><div class="section-title">COMBUSTIBLE Y SERVICIOS</div></div>
        ${fuelServicesHtml}
      </div>
      <div class="section-card" style="margin-bottom:0;">
        <div class="section-head"><div class="section-title">ACTIVIDAD POR OPERADOR</div></div>
        ${operatorsHtml}
      </div>
    </div>

    <div class="report-footer">
      <div><strong>Empresas Del Valle</strong> • Documento Estadístico Oficial • EDV Monitor</div>
      <div>${escapeHtml(reportCode)}</div>
    </div>
  </div>
</body>
</html>`;
};
