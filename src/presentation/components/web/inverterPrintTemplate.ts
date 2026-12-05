import {
  CHARGE_MODE_META,
  INVERTER_STATUS_META,
  getBatteryHealthTone,
} from '../../../constants/inverterBattery';
import {
  BatteryPercentageReport,
  InverterSystem,
} from '../../../domain/entities/InverterBattery';
import { escapeHtml } from '../../utils/webPrint';

export interface InverterPrintParams {
  inverters: InverterSystem[];
  reports: BatteryPercentageReport[];
  companyFilterLabel: string;
  logoSrc: string | null;
  reportCode: string;
  generatedBy: string;
}

export const generateInverterBatteryReportHTML = ({
  inverters,
  reports,
  companyFilterLabel,
  logoSrc,
  reportCode,
  generatedBy,
}: InverterPrintParams): string => {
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

  const avgSoc =
    inverters.length > 0
      ? inverters.reduce((acc, inv) => acc + (inv.currentSocPct || 0), 0) / inverters.length
      : 0;
  const totalKwh = inverters.reduce((acc, inv) => acc + (inv.totalCapacityKwh || 0), 0);
  const totalModules = inverters.reduce((acc, inv) => acc + (inv.batteryCount || 1), 0);

  const inverterRows = inverters
    .map((inv) => {
      const tone = getBatteryHealthTone(
        inv.currentSocPct,
        inv.lowBatteryThresholdPct,
        inv.criticalBatteryThresholdPct
      );
      const stMeta = INVERTER_STATUS_META[inv.status] || INVERTER_STATUS_META.online;
      return `
        <tr>
          <td><strong>${escapeHtml(inv.name)}</strong><br/><span class="muted">${escapeHtml(inv.brand)} ${escapeHtml(inv.inverterModel)} (${escapeHtml(inv.inverterCapacityKw)} kW)</span></td>
          <td>${escapeHtml(inv.companyName || 'Empresas del Valle')}<br/><span class="muted">${escapeHtml(inv.location || inv.departmentName || 'Sede Principal')}</span></td>
          <td>${escapeHtml(inv.batteryCount)}x LP1600 (${escapeHtml(inv.unitCapacityAh)}Ah · ${escapeHtml(inv.systemVoltage)}V)<br/><span class="muted">${escapeHtml(inv.totalCapacityKwh.toFixed(2))} kWh totales</span></td>
          <td><span class="pill" style="background:${tone.bgColor};color:${tone.color};">${escapeHtml(inv.currentSocPct.toFixed(0))}% · ${escapeHtml(tone.label)}</span><br/><span class="muted">Ciclos: ${inv.currentCycles !== undefined ? escapeHtml(inv.currentCycles) : '--'} / ${escapeHtml(inv.ratedCycleLife || 6000)}</span></td>
          <td>${inv.currentVoltageV !== undefined ? `${escapeHtml(inv.currentVoltageV.toFixed(1))} V` : '--'}</td>
          <td><span class="pill" style="background:${stMeta.bgColor};color:${stMeta.color};">${escapeHtml(stMeta.label)}</span></td>
        </tr>
      `;
    })
    .join('');

  const reportRows = reports
    .slice(0, 80)
    .map((rep) => {
      const inv = inverters.find((i) => i.id === rep.inverterId);
      const tone = getBatteryHealthTone(
        rep.socPct,
        inv?.lowBatteryThresholdPct ?? 25,
        inv?.criticalBatteryThresholdPct ?? 15
      );
      const modeMeta = CHARGE_MODE_META[rep.chargeMode] || CHARGE_MODE_META.float_standby;
      const dt = new Date(rep.reportedAt);
      const dateStr = isNaN(dt.getTime())
        ? rep.reportDate
        : dt.toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });
      const modulesStr =
        rep.moduleReadings && rep.moduleReadings.length > 0
          ? rep.moduleReadings.map((m) => `M${m.moduleIndex}: ${m.socPct}%`).join(' · ')
          : 'Lectura global';

      return `
        <tr>
          <td>${escapeHtml(dateStr)}</td>
          <td><strong>${escapeHtml(inv?.name || rep.inverterName || 'Inversor Must')}</strong><br/><span class="muted">${escapeHtml(rep.companyName || 'EDV')}</span></td>
          <td><strong style="color:${tone.color};">${escapeHtml(rep.socPct.toFixed(0))}%</strong><br/><span class="muted">${escapeHtml(modulesStr)}</span></td>
          <td>${rep.voltageV !== undefined ? `${escapeHtml(rep.voltageV.toFixed(1))} V` : '--'}${rep.cyclesCount !== undefined ? `<br/><span class="muted">${escapeHtml(rep.cyclesCount)} ciclos</span>` : ''}</td>
          <td><span class="pill" style="background:${modeMeta.bgColor};color:${modeMeta.color};">${escapeHtml(modeMeta.shortLabel)}</span></td>
          <td>${rep.evidenceImageUrl ? 'Adjunta' : 'Sin captura'}</td>
          <td>${escapeHtml(rep.reportedByName || rep.reportedByEmail || 'Operador')}<br/><span class="muted">${escapeHtml(rep.notes || '')}</span></td>
        </tr>
      `;
    })
    .join('');

  return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>Reporte Inversores Must LP1600 - ${escapeHtml(reportCode)}</title>
  <style>
    @page { size: A4; margin: 14mm; }
    * { box-sizing: border-box; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif; }
    body { margin: 0; color: #092332; background: #FFFFFF; font-size: 11px; line-height: 1.4; }
    .header { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #1F2E54; padding-bottom: 10px; margin-bottom: 14px; }
    .brand { display: flex; align-items: center; gap: 12px; }
    .brand img { height: 42px; width: auto; object-fit: contain; }
    h1 { font-size: 16px; margin: 0; color: #1F2E54; }
    .sub { font-size: 10px; color: #40606E; margin: 2px 0 0; }
    .meta { text-align: right; font-size: 10px; color: #40606E; }
    .kpis { display: grid; grid-template-columns: repeat(4, 1fr); gap: 8px; margin-bottom: 14px; }
    .kpi { border: 1px solid #CBD5E1; border-radius: 8px; padding: 8px 10px; background: #F8FAFC; }
    .kpi-label { font-size: 9px; font-weight: 700; color: #40606E; text-transform: uppercase; }
    .kpi-val { font-size: 15px; font-weight: 800; color: #092332; margin-top: 2px; font-variant-numeric: tabular-nums; }
    h2 { font-size: 12px; color: #1F2E54; margin: 14px 0 6px; text-transform: uppercase; letter-spacing: 0.4px; }
    table { width: 100%; border-collapse: collapse; margin-bottom: 12px; }
    th, td { border: 1px solid #E2E8F0; padding: 6px 7px; text-align: left; vertical-align: top; font-size: 10px; font-variant-numeric: tabular-nums; }
    th { background: #F1F5F9; color: #1F2E54; font-weight: 700; font-size: 9px; text-transform: uppercase; }
    .muted { color: #64748B; font-size: 9px; }
    .pill { display: inline-block; padding: 2px 6px; border-radius: 4px; font-weight: 700; font-size: 9px; }
    .footer { border-top: 1px solid #E2E8F0; padding-top: 8px; margin-top: 10px; font-size: 9px; color: #64748B; display: flex; justify-content: space-between; }
  </style>
</head>
<body>
  <div class="header">
    <div class="brand">
      ${logoSrc ? `<img src="${logoSrc}" alt="EDV" />` : ''}
      <div>
        <h1>Reporte de Baterías Must LP1600 LiFePO4</h1>
        <p class="sub">Empresas del Valle · Panel Administrativo de Respaldo Energético · Filtro: ${escapeHtml(companyFilterLabel)}</p>
      </div>
    </div>
    <div class="meta">
      <div><strong>Código:</strong> ${escapeHtml(reportCode)}</div>
      <div><strong>Fecha:</strong> ${escapeHtml(reportDate)} · ${escapeHtml(reportTime)}</div>
      <div><strong>Generado por:</strong> ${escapeHtml(generatedBy)}</div>
    </div>
  </div>

  <div class="kpis">
    <div class="kpi">
      <div class="kpi-label">Inversores Must</div>
      <div class="kpi-val">${inverters.length} equipos</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Módulos LP1600</div>
      <div class="kpi-val">${totalModules} · ${totalKwh.toFixed(1)} kWh</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Promedio Global SoC</div>
      <div class="kpi-val">${avgSoc.toFixed(1)}%</div>
    </div>
    <div class="kpi">
      <div class="kpi-label">Lecturas Auditadas</div>
      <div class="kpi-val">${reports.length} reportes</div>
    </div>
  </div>

  <h2>Estado Actual por Inversor & Banco LP1600</h2>
  <table>
    <thead>
      <tr>
        <th>Inversor Must</th>
        <th>Empresa / Ubicación</th>
        <th>Banco LP1600 LiFePO4</th>
        <th>SoC Actual</th>
        <th>Voltaje DC</th>
        <th>Estado</th>
      </tr>
    </thead>
    <tbody>
      ${inverterRows || '<tr><td colspan="6">Sin inversores registrados en este filtro.</td></tr>'}
    </tbody>
  </table>

  <h2>Bitácora de Reportes de Porcentaje (Últimos ${Math.min(reports.length, 80)})</h2>
  <table>
    <thead>
      <tr>
        <th>Fecha / Hora</th>
        <th>Equipo / Sede</th>
        <th>Porcentaje SoC</th>
        <th>Voltaje</th>
        <th>Modo</th>
        <th>Captura</th>
        <th>Responsable & Notas</th>
      </tr>
    </thead>
    <tbody>
      ${reportRows || '<tr><td colspan="7">Sin reportes de batería cargados en este filtro.</td></tr>'}
    </tbody>
  </table>

  <div class="footer">
    <span>EDV Monitor · Telemetría Inversores Must & Baterías LiFePO4 LP1600</span>
    <span>Documento generado desde Panel Administrativo</span>
  </div>
</body>
</html>`;
};
