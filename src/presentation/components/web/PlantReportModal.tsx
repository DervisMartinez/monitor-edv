import React, { useEffect, useCallback, useRef } from 'react';
import { 
  View, 
  Text, 
  StyleSheet, 
  ScrollView, 
  TouchableOpacity, 
  Image, 
  Modal, 
  Platform 
} from 'react-native';
import { MaterialIcons, MaterialCommunityIcons } from '@expo/vector-icons';
import { Generator, HorometerRecord, PowerOutage, GeneratorService, AppUser } from '../../../domain/entities/Generator';
import { COMPONENT_NAMES, COMPONENT_ICONS, getServiceStatus } from '../../../constants/telemetry';
import { getOutageEndedBy, getOutageStartedBy } from '../../utils/outageActor';

const PRINT_STYLE_ID = 'edv-plant-report-print-style';
const PRINT_IFRAME_ID = 'edv-plant-report-iframe';
const REPORT_SHEET_ID = 'edv-printable-report';
const EDV_LOGO_ASSET = require('../../../../assets/images/EMPRESASDELVALLE-AZUL.png');

const escapeHtml = (value: unknown): string =>
  String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

const extractCssUrl = (bgValue?: string | null): string | null => {
  if (!bgValue || bgValue === 'none') return null;
  const match = bgValue.match(/url\(["']?([^"')]+)["']?\)/i);
  return match?.[1] || null;
};

const getDirectAssetUri = (asset: any): string | null => {
  if (!asset) return null;
  if (typeof asset === 'string') return asset;
  if (typeof asset === 'object' && typeof asset.uri === 'string') return asset.uri;
  return null;
};

const toAbsoluteUrl = (rawUrl?: string | null): string | null => {
  if (!rawUrl) return null;
  if (rawUrl.startsWith('data:') || rawUrl.startsWith('http://') || rawUrl.startsWith('https://')) {
    return rawUrl;
  }
  if (typeof window !== 'undefined' && window.location) {
    try {
      return new URL(rawUrl, window.location.href).href;
    } catch {
      return rawUrl;
    }
  }
  return rawUrl;
};

interface Props {
  visible: boolean;
  generator: Generator | null;
  horometerLogs: HorometerRecord[];
  outages: PowerOutage[];
  services: GeneratorService[];
  appUsers: AppUser[];
  currentUser: any;
  onClose: () => void;
}

export const PlantReportModal: React.FC<Props> = ({
  visible,
  generator,
  horometerLogs,
  outages,
  services,
  appUsers,
  currentUser,
  onClose,
}) => {
  const F = {
    extrabold: 'Montserrat_800ExtraBold',
    bold: 'Montserrat_700Bold',
    semibold: 'Montserrat_600SemiBold',
    medium: 'Montserrat_500Medium',
    regular: 'Montserrat_400Regular',
  };

  // Filter logs, outages and services specific to this generator
  const genId = generator?.id || '';
  const plantLogs = horometerLogs.filter(l => l.generatorId === genId);
  const plantOutages = outages.filter(o => o.generatorId === genId);
  const plantServices = services.filter(s => s.generatorId === genId);
  const assignedUsers = appUsers.filter(u => u.assignedGeneratorId === genId);

  // Statistics
  const totalOutagesCount = plantOutages.length;
  const totalBlackoutMinutes = plantOutages.reduce((acc, o) => acc + (o.durationMinutes || 0), 0);
  const totalBlackoutHours = (totalBlackoutMinutes / 60).toFixed(1);

  const curHours = generator?.currentHours ?? 0;
  const rawInterval = generator?.serviceIntervalHours ?? 200;
  const interval = rawInterval > 0 ? rawInterval : 200;
  const rawLastService = generator?.lastServiceHours ?? 0;
  const validLastService = (rawLastService >= 0 && rawLastService <= curHours)
    ? rawLastService
    : curHours;
  const nextTargetHours = validLastService > 0 ? validLastService + interval : (curHours > 0 ? curHours + interval : interval);
  const remainingHours = Math.max(0, Number((nextTargetHours - curHours).toFixed(1)));
  const statusInfo = getServiceStatus(remainingHours);

  const reportDate = new Date().toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const reportTime = new Date().toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
  });

  const reportCode = `EDV-INF-${(generator?.model || 'GEN').toUpperCase()}-${Date.now().toString().slice(-4)}`;
  const prevTitleRef = useRef<string | null>(null);
  const logoDataUriRef = useRef<string | null>(null);
  const logoUrlRef = useRef<string | null>(toAbsoluteUrl(getDirectAssetUri(EDV_LOGO_ASSET)));

  const findLiveLogoUrl = useCallback((): string | null => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return null;
    const direct = toAbsoluteUrl(getDirectAssetUri(EDV_LOGO_ASSET));
    if (direct) return direct;

    const liveBox = document.getElementById('edv-report-logo-box');
    if (!liveBox) return null;

    const nodes = [liveBox, ...Array.from(liveBox.querySelectorAll('*'))] as HTMLElement[];
    for (const node of nodes) {
      const tagImg = node as HTMLImageElement;
      if (node.tagName === 'IMG' && (tagImg.currentSrc || tagImg.getAttribute('src'))) {
        return toAbsoluteUrl(tagImg.currentSrc || tagImg.getAttribute('src'));
      }
      const inlineUrl = extractCssUrl(node.style?.backgroundImage);
      if (inlineUrl) return toAbsoluteUrl(inlineUrl);
      const computedUrl = typeof window !== 'undefined' ? extractCssUrl(window.getComputedStyle(node).backgroundImage) : null;
      if (computedUrl) return toAbsoluteUrl(computedUrl);
    }
    return null;
  }, []);

  const ensureFallbackPrintStyles = useCallback(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    if (document.getElementById(PRINT_STYLE_ID)) return;

    const style = document.createElement('style');
    style.id = PRINT_STYLE_ID;
    style.textContent = `
      @media print {
        #edv-report-controls {
          display: none !important;
        }
      }
    `;
    document.head.appendChild(style);
  }, []);

  const cleanupPrintArtifacts = useCallback(() => {
    if (Platform.OS !== 'web' || typeof document === 'undefined') return;
    const existingIframe = document.getElementById(PRINT_IFRAME_ID);
    if (existingIframe) {
      existingIframe.remove();
    }
    if (prevTitleRef.current !== null) {
      document.title = prevTitleRef.current;
      prevTitleRef.current = null;
    }
  }, []);

  const generatePrintHTML = useCallback((logoSrc: string | null): string => {
    const safeGenName = escapeHtml(generator?.name || 'Planta Eléctrica');
    const safeCompany = escapeHtml(generator?.companyName || 'Empresas Del Valle (Sede Central)');
    const safeDept = escapeHtml(generator?.departmentName || 'Operaciones & Mantenimiento');
    const safeLocation = escapeHtml(generator?.location || 'Sala de Máquinas - Edificio Central');
    const safeBrandModel = escapeHtml(`${generator?.brand || ''} ${generator?.model || ''}`.trim() || 'N/D');
    const capKva = generator?.capacityKva ?? 0;
    const safeFuel = escapeHtml((generator?.fuelType || 'diesel').toUpperCase());
    const safeSerial = escapeHtml(generator?.serialNumber || 'N/D');
    const safeAuthor = escapeHtml(currentUser?.fullName || 'Superadministrador');
    const safeCode = escapeHtml(reportCode);
    const safeDate = escapeHtml(`${reportDate} • ${reportTime}`);

    const outagesHtml =
      plantOutages.length === 0
        ? `<div class="empty-text">Sin cortes eléctricos registrados para esta unidad de generación.</div>`
        : `<table class="mini-table">
            <thead>
              <tr>
                <th style="width:24%">INICIO DEL CORTE</th>
                <th style="width:24%">RESTABLECIMIENTO</th>
                <th style="width:14%">DURACIÓN</th>
                <th style="width:38%">OBSERVACIONES</th>
              </tr>
            </thead>
            <tbody>
              ${plantOutages
                .slice(0, 5)
                .map((o) => {
                  const startStr = new Date(o.startTime).toLocaleString([], {
                    dateStyle: 'short',
                    timeStyle: 'short',
                  });
                  const startedBy = escapeHtml(getOutageStartedBy(o, appUsers));
                  const endStr = o.endTime
                    ? new Date(o.endTime).toLocaleString([], {
                        dateStyle: 'short',
                        timeStyle: 'short',
                      })
                    : null;
                  const endedBy = o.endTime ? escapeHtml(getOutageEndedBy(o, appUsers) || 'Registrado') : null;
                  const durStr = o.durationMinutes ? `${o.durationMinutes} min` : '-';
                  const notesStr = escapeHtml(o.notes || 'Operación de respaldo');
                  return `<tr>
                    <td>
                      <div>${escapeHtml(startStr)}</div>
                      <div class="actor-line">Por: ${startedBy}</div>
                    </td>
                    <td>
                      ${
                        endStr
                          ? `<div>${escapeHtml(endStr)}</div><div class="actor-line">Por: ${endedBy}</div>`
                          : `<span style="color:#BA1A1A;font-weight:700;">En curso</span>`
                      }
                    </td>
                    <td class="td-bold">${escapeHtml(durStr)}</td>
                    <td>${notesStr}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>`;

    const servicesHtml =
      plantServices.length === 0
        ? `<div class="empty-text">No se han registrado mantenimientos correctivos ni preventivos para esta unidad.</div>`
        : `<table class="mini-table">
            <thead>
              <tr>
                <th style="width:22%">TIPO DE SERVICIO</th>
                <th style="width:13%">HORÓMETRO</th>
                <th style="width:14%">FECHA</th>
                <th style="width:22%">TÉCNICO / OPERADOR</th>
                <th style="width:29%">DETALLE</th>
              </tr>
            </thead>
            <tbody>
              ${plantServices
                .map((s) => {
                  const typeLabel = escapeHtml(COMPONENT_NAMES[s.serviceType] || 'Servicio Técnico');
                  const perf = escapeHtml(s.performedBy || 'Personal Autorizado');
                  const detail = escapeHtml(s.notes || 'Reemplazo regular');
                  return `<tr>
                    <td class="td-bold">${typeLabel}</td>
                    <td class="td-bold">${escapeHtml(s.horometer)} h</td>
                    <td>${escapeHtml(s.date)}</td>
                    <td>${perf}</td>
                    <td>${detail}</td>
                  </tr>`;
                })
                .join('')}
            </tbody>
          </table>`;

    const operatorsHtml =
      assignedUsers.length === 0
        ? `<div class="empty-text">No hay operadores asignados exclusivamente a esta planta. Administrada por la cuadrilla general.</div>`
        : `<div class="operators-wrap">
            ${assignedUsers
              .map(
                (u) =>
                  `<div class="operator-pill">
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="#001136" style="flex-shrink:0"><path d="M12 12c2.21 0 4-1.79 4-4s-1.79-4-4-4-4 1.79-4 4 1.79 4 4 4zm0 2c-2.67 0-8 1.34-8 4v2h16v-2c0-2.66-5.33-4-8-4z"/></svg>
                    <span class="op-name">${escapeHtml(u.fullName)}</span>
                    <span class="op-meta">(${escapeHtml(u.role.toUpperCase())} • ${escapeHtml(u.email)})</span>
                  </div>`
              )
              .join('')}
          </div>`;

    const nextSubText =
      remainingHours > 0
        ? `Restan ${remainingHours.toFixed(1)} h • ${statusInfo.label}`
        : `¡VENCIDO! • ${statusInfo.label}`;

    const logoTag = logoSrc
      ? `<img src="${escapeHtml(logoSrc)}" alt="Empresas del Valle" style="width:46px;height:46px;object-fit:contain;display:block;" />`
      : `<span style="font-weight:800;font-size:13px;color:#001136;">EDV</span>`;

    return `<!DOCTYPE html>
<html lang="es">
<head>
  <meta charset="utf-8" />
  <title>EDV_Informe_${safeCode}</title>
  <style>
    @page {
      size: A4 portrait;
      margin: 7mm 9mm;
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
    .sheet {
      width: 100%;
      background: #FFFFFF;
      padding: 2px 0;
    }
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
      width: 54px;
      height: 54px;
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
    .corp-title {
      font-size: 16px;
      font-weight: 800;
      color: #001136;
      letter-spacing: 0.8px;
      line-height: 1.15;
    }
    .corp-sub {
      font-size: 9.5px;
      font-weight: 700;
      color: #4B5F84;
      letter-spacing: 0.4px;
      margin-top: 2px;
      line-height: 1.25;
    }
    .corp-rif {
      font-size: 9px;
      font-weight: 500;
      color: #757780;
      margin-top: 2px;
    }
    .header-meta {
      text-align: right;
      flex-shrink: 0;
    }
    .code-pill {
      display: inline-block;
      background: #001136;
      color: #FFFFFF;
      padding: 3px 9px;
      border-radius: 5px;
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 0.6px;
    }
    .date-text {
      font-size: 10px;
      font-weight: 600;
      color: #1A1C1C;
      margin-top: 4px;
    }
    .author-text {
      font-size: 9px;
      color: #757780;
      margin-top: 1px;
    }
    .divider-thick {
      height: 2px;
      background: #001136;
      margin: 9px 0 8px 0;
    }
    .main-title-wrap {
      text-align: center;
      margin-bottom: 10px;
    }
    .main-title {
      font-size: 15.5px;
      font-weight: 800;
      color: #001136;
      letter-spacing: 0.7px;
    }
    .main-subtitle {
      font-size: 10.5px;
      font-weight: 500;
      color: #4B5F84;
      margin-top: 2px;
    }
    .section-card {
      background: #F9F9F9;
      border: 1px solid #E8E8E8;
      border-radius: 8px;
      padding: 9px 11px;
      margin-bottom: 8px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .section-card.flow {
      break-inside: auto;
      page-break-inside: auto;
    }
    .section-header {
      display: flex;
      align-items: center;
      gap: 6px;
      border-bottom: 1px solid #E2E2E2;
      padding-bottom: 4px;
      margin-bottom: 7px;
      break-after: avoid;
      page-break-after: avoid;
    }
    .section-title {
      font-size: 10.5px;
      font-weight: 700;
      color: #001136;
      letter-spacing: 0.4px;
    }
    .data-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 7px 10px;
    }
    .data-label {
      font-size: 8.5px;
      font-weight: 600;
      color: #757780;
      letter-spacing: 0.3px;
    }
    .data-val {
      font-size: 11px;
      font-weight: 500;
      color: #1A1C1C;
      margin-top: 1px;
      word-break: break-word;
    }
    .data-val-bold {
      font-size: 11.5px;
      font-weight: 700;
      color: #001136;
      margin-top: 1px;
    }
    .kpi-grid {
      display: grid;
      grid-template-columns: repeat(4, minmax(0, 1fr));
      gap: 8px;
    }
    .kpi-box {
      background: #FFFFFF;
      border: 1px solid #E2E2E2;
      border-radius: 7px;
      padding: 7px 6px;
      text-align: center;
    }
    .kpi-label {
      font-size: 8.5px;
      font-weight: 600;
      color: #757780;
      letter-spacing: 0.3px;
    }
    .kpi-val {
      font-size: 16.5px;
      font-weight: 800;
      margin: 2px 0;
    }
    .kpi-sub {
      font-size: 8.5px;
      color: #757780;
    }
    .summary-row {
      display: flex;
      justify-content: space-between;
      flex-wrap: wrap;
      gap: 6px;
      margin-bottom: 6px;
      font-size: 10px;
      font-weight: 600;
      color: #4B5F84;
    }
    .mini-table {
      width: 100%;
      border-collapse: collapse;
      background: #FFFFFF;
      border: 1px solid #E2E2E2;
      border-radius: 6px;
      overflow: hidden;
    }
    .mini-table th {
      background: #EEEEEE;
      color: #4B5F84;
      font-size: 8.5px;
      font-weight: 700;
      text-align: left;
      padding: 5px 7px;
      letter-spacing: 0.3px;
    }
    .mini-table td {
      font-size: 9.5px;
      color: #1A1C1C;
      padding: 4px 7px;
      border-top: 1px solid #F3F3F4;
      vertical-align: top;
    }
    .mini-table tr {
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .td-bold {
      font-weight: 700;
      color: #001136 !important;
    }
    .actor-line {
      font-size: 8.5px;
      color: #4B5F84;
      margin-top: 1px;
    }
    .empty-text {
      font-size: 10px;
      color: #757780;
      font-style: italic;
      padding: 2px 0;
    }
    .operators-wrap {
      display: flex;
      flex-wrap: wrap;
      gap: 5px;
    }
    .operator-pill {
      display: inline-flex;
      align-items: center;
      gap: 4px;
      background: #FFFFFF;
      border: 1px solid #E2E2E2;
      border-radius: 5px;
      padding: 3px 7px;
    }
    .op-name {
      font-size: 9.5px;
      font-weight: 700;
      color: #001136;
    }
    .op-meta {
      font-size: 8.5px;
      font-weight: 500;
      color: #4B5F84;
    }
    .signatures-row {
      display: flex;
      justify-content: space-around;
      gap: 24px;
      margin-top: 16px;
      margin-bottom: 10px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .sig-box {
      flex: 1;
      text-align: center;
    }
    .sig-line {
      width: 78%;
      height: 1px;
      background: #1A1C1C;
      margin: 0 auto 5px auto;
    }
    .sig-name {
      font-size: 10px;
      font-weight: 700;
      color: #001136;
    }
    .sig-role {
      font-size: 9px;
      font-weight: 500;
      color: #4B5F84;
      margin-top: 1px;
    }
    .sig-company {
      font-size: 8.5px;
      color: #757780;
    }
    .report-footer {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #E2E2E2;
      padding-top: 6px;
      margin-top: 4px;
      break-inside: avoid;
      page-break-inside: avoid;
    }
    .footer-seal {
      display: flex;
      align-items: center;
      gap: 5px;
      font-size: 8.5px;
      font-weight: 600;
      color: #001136;
    }
    .footer-right {
      font-size: 8.5px;
      color: #757780;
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
          <div class="corp-sub">DIVISIÓN DE TELEMETRÍA Y MANTENIMIENTO ENERGÉTICO</div>
          <div class="corp-rif">Construyendo el futuro hoy • RIF: J-30984920-1</div>
        </div>
      </div>
      <div class="header-meta">
        <div class="code-pill">${safeCode}</div>
        <div class="date-text">${safeDate}</div>
        <div class="author-text">Emisor: ${safeAuthor}</div>
      </div>
    </div>

    <div class="divider-thick"></div>

    <div class="main-title-wrap">
      <div class="main-title">INFORME TÉCNICO Y AUDITORÍA DE GENERADOR</div>
      <div class="main-subtitle">Evaluación Operacional de Horómetro, Cortes de Red y Servicios Preventivos</div>
    </div>

    <div class="section-card">
      <div class="section-header">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="#001136"><path d="M7 4v2h3v2H7l-2 2v3H3v-3H1v8h2v-3h2v3h3l2 2h8v-4h2v3h3V9h-3v3h-2V8h-6V6h3V4H7z"/></svg>
        <div class="section-title">1. DATOS DE IDENTIFICACIÓN Y ASIGNACIÓN CORPORATIVA</div>
      </div>
      <div class="data-grid">
        <div>
          <div class="data-label">NOMBRE DEL EQUIPO:</div>
          <div class="data-val-bold">${safeGenName}</div>
        </div>
        <div>
          <div class="data-label">EMPRESA / FILIAL:</div>
          <div class="data-val">${safeCompany}</div>
        </div>
        <div>
          <div class="data-label">DEPARTAMENTO / ÁREA:</div>
          <div class="data-val">${safeDept}</div>
        </div>
        <div>
          <div class="data-label">UBICACIÓN FÍSICA:</div>
          <div class="data-val">📍 ${safeLocation}</div>
        </div>
        <div>
          <div class="data-label">MARCA &amp; MODELO:</div>
          <div class="data-val">${safeBrandModel}</div>
        </div>
        <div>
          <div class="data-label">POTENCIA NOMINAL:</div>
          <div class="data-val">${escapeHtml(capKva)} kVA (${Math.round(capKva * 0.8)} kW)</div>
        </div>
        <div>
          <div class="data-label">TIPO DE COMBUSTIBLE:</div>
          <div class="data-val">${safeFuel}</div>
        </div>
        <div>
          <div class="data-label">NÚMERO DE SERIE:</div>
          <div class="data-val">${safeSerial}</div>
        </div>
      </div>
    </div>

    <div class="section-card">
      <div class="section-header">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="#001136"><path d="M20.38 8.57l-1.23 1.85a8 8 0 0 1-.22 7.58H5.07A8 8 0 0 1 15.58 6.85l1.85-1.23A10 10 0 0 0 3.35 19a2 2 0 0 0 1.72 1h13.85a2 2 0 0 0 1.74-1 10 10 0 0 0-.27-10.44zM10.59 15.41a2 2 0 0 0 2.83 0l5.66-8.49-8.49 5.66a2 2 0 0 0 0 2.83z"/></svg>
        <div class="section-title">2. ESTADO DEL HORÓMETRO Y PRÓXIMO SERVICIO</div>
      </div>
      <div class="kpi-grid">
        <div class="kpi-box">
          <div class="kpi-label">HORÓMETRO ACTUAL</div>
          <div class="kpi-val" style="color:#001136;">${curHours.toFixed(1)} h</div>
          <div class="kpi-sub">Horas acumuladas</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">INTERVALO DE SERVICIO</div>
          <div class="kpi-val" style="color:#4B5F84;">${escapeHtml(generator?.serviceIntervalHours ?? 200)} h</div>
          <div class="kpi-sub">Frecuencia programada</div>
        </div>
        <div class="kpi-box">
          <div class="kpi-label">ÚLTIMO MANTENIMIENTO</div>
          <div class="kpi-val" style="color:#4B5F84;">${validLastService.toFixed(1)} h</div>
          <div class="kpi-sub">Horómetro en el cambio</div>
        </div>
        <div class="kpi-box" style="border:1.5px solid ${escapeHtml(statusInfo.color)};">
          <div class="kpi-label" style="color:${escapeHtml(statusInfo.color)};">PRÓXIMO SERVICIO</div>
          <div class="kpi-val" style="color:${escapeHtml(statusInfo.color)};">${nextTargetHours.toFixed(1)} h</div>
          <div class="kpi-sub" style="font-weight:700;color:${escapeHtml(statusInfo.color)};">${escapeHtml(nextSubText)}</div>
        </div>
      </div>
    </div>

    <div class="section-card flow">
      <div class="section-header">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="#001136"><path d="M7 2v11h3v9l7-12h-4l4-8z"/></svg>
        <div class="section-title">3. HISTORIAL DE CORTES DE RED Y GENERACIÓN DE RESPALDO</div>
      </div>
      <div class="summary-row">
        <span>Total de Cortes Registrados: <strong style="color:#001136;">${totalOutagesCount}</strong></span>
        <span>Tiempo Total Sin Red Comercial: <strong style="color:#BA1A1A;">${escapeHtml(totalBlackoutHours)} Horas</strong></span>
        <span>Estado Actual de Red: <strong style="color:#00AE78;">Estable (Standby)</strong></span>
      </div>
      ${outagesHtml}
    </div>

    <div class="section-card flow">
      <div class="section-header">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="#001136"><path d="M22.7 19l-9.1-9.1c.9-2.3.4-5-1.5-6.9-2-2-5-2.4-7.4-1.3L9 6 6 9 1.6 4.7C.4 7.1.9 10.1 2.9 12.1c1.9 1.9 4.6 2.4 6.9 1.5l9.1 9.1c.4.4 1 .4 1.4 0l2.3-2.3c.5-.4.5-1.1.1-1.4z"/></svg>
        <div class="section-title">4. BITÁCORA DE MANTENIMIENTOS Y CAMBIOS DE CONSUMIBLES</div>
      </div>
      ${servicesHtml}
    </div>

    <div class="section-card">
      <div class="section-header">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="#001136"><path d="M16 11c1.66 0 2.99-1.34 2.99-3S17.66 5 16 5c-1.66 0-3 1.34-3 3s1.34 3 3 3zm-8 0c1.66 0 2.99-1.34 2.99-3S9.66 5 8 5C6.34 5 5 6.34 5 8s1.34 3 3 3zm0 2c-2.33 0-7 1.17-7 3.5V19h14v-2.5c0-2.33-4.67-3.5-7-3.5zm8 0c-.29 0-.62.02-.97.05 1.16.84 1.97 1.97 1.97 3.45V19h6v-2.5c0-2.33-4.67-3.5-7-3.5z"/></svg>
        <div class="section-title">5. PERSONAL TÉCNICO Y OPERADORES A CARGO</div>
      </div>
      ${operatorsHtml}
    </div>

    <div class="signatures-row">
      <div class="sig-box">
        <div class="sig-line"></div>
        <div class="sig-name">${safeAuthor}</div>
        <div class="sig-role">Jefe de Operaciones &amp; Mantenimiento</div>
        <div class="sig-company">Empresas Del Valle C.A.</div>
      </div>
      <div class="sig-box">
        <div class="sig-line"></div>
        <div class="sig-name">Ingeniería de Planta &amp; Control de Calidad</div>
        <div class="sig-role">Conformidad Técnica y Auditoría de Red</div>
        <div class="sig-company">Plataforma Digital EDV Monitor v2.4</div>
      </div>
    </div>

    <div class="report-footer">
      <div class="footer-seal">
        <svg width="12" height="12" viewBox="0 0 24 24" fill="#001136"><path d="M12 1L3 5v6c0 5.55 3.84 10.74 9 12 5.16-1.26 9-6.45 9-12V5l-9-4zm-2 16l-4-4 1.41-1.41L10 14.17l6.59-6.59L18 9l-8 8z"/></svg>
        <span>Documento Técnico Cifrado • Autenticación Digital TLS 1.3 • Empresas Del Valle</span>
      </div>
      <div class="footer-right">Informe Oficial • EDV Monitor</div>
    </div>
  </div>
</body>
</html>`;
  }, [appUsers, assignedUsers, curHours, currentUser?.fullName, generator, nextTargetHours, plantOutages, plantServices, remainingHours, reportCode, reportDate, reportTime, statusInfo.color, statusInfo.label, totalBlackoutHours, totalOutagesCount, validLastService]);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    if (!visible || !generator) {
      cleanupPrintArtifacts();
      return;
    }

    ensureFallbackPrintStyles();

    // Precargar logo en base64 DataURL para que aparezca siempre en PDF sin depender de Background Graphics
    let cancelled = false;
    const preloadLogo = () => {
      const srcUrl = logoUrlRef.current || findLiveLogoUrl();
      if (!srcUrl) return;
      logoUrlRef.current = srcUrl;
      if (logoDataUriRef.current || srcUrl.startsWith('data:')) {
        if (srcUrl.startsWith('data:')) logoDataUriRef.current = srcUrl;
        return;
      }
      fetch(srcUrl)
        .then((res) => res.blob())
        .then((blob) => {
          if (cancelled) return;
          const reader = new FileReader();
          reader.onloadend = () => {
            if (!cancelled && typeof reader.result === 'string') {
              logoDataUriRef.current = reader.result;
            }
          };
          reader.readAsDataURL(blob);
        })
        .catch(() => {});
    };
    const rafId = window.requestAnimationFrame(preloadLogo);

    return () => {
      cancelled = true;
      window.cancelAnimationFrame(rafId);
      cleanupPrintArtifacts();
    };
  }, [visible, generator, ensureFallbackPrintStyles, findLiveLogoUrl, cleanupPrintArtifacts]);

  const handlePrint = async () => {
    if (Platform.OS !== 'web' || typeof window === 'undefined' || typeof document === 'undefined') return;

    // Resolver logo en base64 antes de construir el documento de impresión
    let resolvedLogo = logoDataUriRef.current;
    if (!resolvedLogo) {
      const rawUrl = logoUrlRef.current || findLiveLogoUrl();
      if (rawUrl) {
        if (rawUrl.startsWith('data:')) {
          resolvedLogo = rawUrl;
          logoDataUriRef.current = rawUrl;
        } else {
          try {
            const resp = await fetch(rawUrl);
            const blob = await resp.blob();
            resolvedLogo = await new Promise<string | null>((resolve) => {
              const reader = new FileReader();
              reader.onloadend = () => resolve(typeof reader.result === 'string' ? reader.result : null);
              reader.onerror = () => resolve(null);
              reader.readAsDataURL(blob);
            });
            if (resolvedLogo) logoDataUriRef.current = resolvedLogo;
          } catch {
            resolvedLogo = rawUrl;
          }
        }
      }
    }

    const htmlContent = generatePrintHTML(resolvedLogo || logoUrlRef.current);
    cleanupPrintArtifacts();

    const iframe = document.createElement('iframe');
    iframe.id = PRINT_IFRAME_ID;
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.style.opacity = '0';
    iframe.style.pointerEvents = 'none';
    document.body.appendChild(iframe);

    const frameDoc = iframe.contentDocument || iframe.contentWindow?.document;
    const frameWin = iframe.contentWindow;
    if (!frameDoc || !frameWin) {
      window.print();
      return;
    }

    prevTitleRef.current = document.title;
    const safeGenName = (generator?.name || 'Planta').replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '_');
    document.title = `EDV_Informe_${safeGenName}_${reportCode}`;

    frameDoc.open();
    frameDoc.write(htmlContent);
    frameDoc.close();

    const triggerPrint = () => {
      const onAfter = () => {
        frameWin.removeEventListener('afterprint', onAfter);
        cleanupPrintArtifacts();
      };
      frameWin.addEventListener('afterprint', onAfter);
      frameWin.focus();
      frameWin.print();
    };

    const imgEl = frameDoc.querySelector('img');
    if (imgEl && !imgEl.complete) {
      let printed = false;
      const done = () => {
        if (printed) return;
        printed = true;
        setTimeout(triggerPrint, 60);
      };
      imgEl.onload = done;
      imgEl.onerror = done;
      setTimeout(done, 800);
    } else {
      setTimeout(triggerPrint, 60);
    }
  };

  if (!generator) return null;

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.backdrop}>
        
        {/* Floating Top Controls (Hidden on print) */}
        <View style={styles.topControls} id="edv-report-controls">
          <TouchableOpacity 
            style={styles.printActionBtn} 
            onPress={handlePrint}
            activeOpacity={0.85}
          >
            <MaterialIcons name="print" size={18} color="#FFFFFF" />
            <Text style={{ fontFamily: F.bold, color: '#FFFFFF', fontSize: 13 }}>
              Imprimir / Guardar como PDF
            </Text>
          </TouchableOpacity>

          <TouchableOpacity 
            style={styles.closeActionBtn} 
            onPress={onClose}
            activeOpacity={0.8}
          >
            <MaterialIcons name="close" size={20} color="#1A1C1C" />
            <Text style={{ fontFamily: F.semibold, color: '#1A1C1C', fontSize: 13 }}>
              Cerrar
            </Text>
          </TouchableOpacity>
        </View>

        {/* Printable Report Sheet */}
        <ScrollView 
          style={styles.sheetScroll}
          contentContainerStyle={styles.sheetContentContainer}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.printableSheet} id="edv-printable-report">
            
            {/* 1. INSTITUTIONAL HEADER */}
            <View style={styles.reportHeader}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, flex: 1, minWidth: 0 }}>
                <View style={styles.headerLogoBox} id="edv-report-logo-box">
                  <Image 
                    source={EDV_LOGO_ASSET} 
                    style={{ width: '90%', height: '90%' }}
                    resizeMode="contain"
                  />
                </View>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={[styles.corpTitle, { fontFamily: F.extrabold }]}>
                    EMPRESAS DEL VALLE
                  </Text>
                  <Text style={[styles.corpSub, { fontFamily: F.bold }]}>
                    DIVISIÓN DE TELEMETRÍA Y MANTENIMIENTO ENERGÉTICO
                  </Text>
                  <Text style={[styles.corpRif, { fontFamily: F.medium }]}>
                    Construyendo el futuro hoy • RIF: J-30984920-1
                  </Text>
                </View>
              </View>

              <View style={styles.headerMetaBox}>
                <View style={styles.codePill}>
                  <Text style={[styles.codeText, { fontFamily: F.bold }]}>{reportCode}</Text>
                </View>
                <Text style={[styles.dateText, { fontFamily: F.semibold }]}>
                  {reportDate} • {reportTime}
                </Text>
                <Text style={[styles.authorText, { fontFamily: F.regular }]}>
                  Emisor: {currentUser?.fullName || 'Superadministrador'}
                </Text>
              </View>
            </View>

            <View style={styles.dividerThick} />

            {/* Title */}
            <View style={{ marginVertical: 14, alignItems: 'center' }}>
              <Text style={[styles.reportMainTitle, { fontFamily: F.extrabold }]}>
                INFORME TÉCNICO Y AUDITORÍA DE GENERADOR
              </Text>
              <Text style={[styles.reportMainSubtitle, { fontFamily: F.medium }]}>
                Evaluación Operacional de Horómetro, Cortes de Red y Servicios Preventivos
              </Text>
            </View>

            {/* 2. GENERAL PLANT INFORMATION CARD */}
            <View style={styles.sectionCard} id="edv-print-sec-1">
              <View style={styles.sectionHeaderRow}>
                <MaterialCommunityIcons name="engine" size={20} color="#001136" />
                <Text style={[styles.sectionTitle, { fontFamily: F.bold }]}>
                  1. DATOS DE IDENTIFICACIÓN Y ASIGNACIÓN CORPORATIVA
                </Text>
              </View>

              <View style={styles.dataGrid}>
                <View style={styles.dataCol}>
                  <Text style={[styles.dataLabel, { fontFamily: F.semibold }]}>NOMBRE DEL EQUIPO:</Text>
                  <Text style={[styles.dataValueBold, { fontFamily: F.bold }]}>{generator.name}</Text>
                </View>

                <View style={styles.dataCol}>
                  <Text style={[styles.dataLabel, { fontFamily: F.semibold }]}>EMPRESA / FILIAL:</Text>
                  <Text style={[styles.dataValue, { fontFamily: F.medium }]}>
                    {generator.companyName || 'Empresas Del Valle (Sede Central)'}
                  </Text>
                </View>

                <View style={styles.dataCol}>
                  <Text style={[styles.dataLabel, { fontFamily: F.semibold }]}>DEPARTAMENTO / ÁREA:</Text>
                  <Text style={[styles.dataValue, { fontFamily: F.medium }]}>
                    {generator.departmentName || 'Operaciones & Mantenimiento'}
                  </Text>
                </View>

                <View style={styles.dataCol}>
                  <Text style={[styles.dataLabel, { fontFamily: F.semibold }]}>UBICACIÓN FÍSICA:</Text>
                  <Text style={[styles.dataValue, { fontFamily: F.medium }]}>
                    📍 {generator.location || 'Sala de Máquinas - Edificio Central'}
                  </Text>
                </View>

                <View style={styles.dataCol}>
                  <Text style={[styles.dataLabel, { fontFamily: F.semibold }]}>MARCA & MODELO:</Text>
                  <Text style={[styles.dataValue, { fontFamily: F.medium }]}>
                    {generator.brand} {generator.model}
                  </Text>
                </View>

                <View style={styles.dataCol}>
                  <Text style={[styles.dataLabel, { fontFamily: F.semibold }]}>POTENCIA NOMINAL:</Text>
                  <Text style={[styles.dataValue, { fontFamily: F.medium }]}>
                    {generator.capacityKva} kVA ({Math.round(generator.capacityKva * 0.8)} kW)
                  </Text>
                </View>

                <View style={styles.dataCol}>
                  <Text style={[styles.dataLabel, { fontFamily: F.semibold }]}>TIPO DE COMBUSTIBLE:</Text>
                  <Text style={[styles.dataValue, { fontFamily: F.medium }]}>
                    {generator.fuelType.toUpperCase()}
                  </Text>
                </View>

                <View style={styles.dataCol}>
                  <Text style={[styles.dataLabel, { fontFamily: F.semibold }]}>NÚMERO DE SERIE:</Text>
                  <Text style={[styles.dataValue, { fontFamily: F.medium }]}>
                    {generator.serialNumber || 'N/D'}
                  </Text>
                </View>
              </View>
            </View>

            {/* 3. HOROMETER AND PREVENTIVE MAINTENANCE AUDIT */}
            <View style={styles.sectionCard} id="edv-print-sec-2">
              <View style={styles.sectionHeaderRow}>
                <MaterialIcons name="speed" size={20} color="#001136" />
                <Text style={[styles.sectionTitle, { fontFamily: F.bold }]}>
                  2. ESTADO DEL HORÓMETRO Y PRÓXIMO SERVICIO
                </Text>
              </View>

              <View style={styles.kpiRow}>
                <View style={styles.kpiBox}>
                  <Text style={[styles.kpiBoxLabel, { fontFamily: F.semibold }]}>HORÓMETRO ACTUAL</Text>
                  <Text style={[styles.kpiBoxValue, { fontFamily: F.extrabold, color: '#001136' }]}>
                    {generator.currentHours.toFixed(1)} h
                  </Text>
                  <Text style={[styles.kpiBoxSub, { fontFamily: F.regular }]}>Horas acumuladas</Text>
                </View>

                <View style={styles.kpiBox}>
                  <Text style={[styles.kpiBoxLabel, { fontFamily: F.semibold }]}>INTERVALO DE SERVICIO</Text>
                  <Text style={[styles.kpiBoxValue, { fontFamily: F.extrabold, color: '#4B5F84' }]}>
                    {generator.serviceIntervalHours} h
                  </Text>
                  <Text style={[styles.kpiBoxSub, { fontFamily: F.regular }]}>Frecuencia programada</Text>
                </View>

                <View style={styles.kpiBox}>
                  <Text style={[styles.kpiBoxLabel, { fontFamily: F.semibold }]}>ÚLTIMO MANTENIMIENTO</Text>
                  <Text style={[styles.kpiBoxValue, { fontFamily: F.extrabold, color: '#4B5F84' }]}>
                    {validLastService.toFixed(1)} h
                  </Text>
                  <Text style={[styles.kpiBoxSub, { fontFamily: F.regular }]}>Horómetro en el cambio</Text>
                </View>

                <View style={[styles.kpiBox, { borderColor: statusInfo.color, borderWidth: 1.5 }]}>
                  <Text style={[styles.kpiBoxLabel, { fontFamily: F.semibold, color: statusInfo.color }]}>
                    PRÓXIMO SERVICIO
                  </Text>
                  <Text style={[styles.kpiBoxValue, { fontFamily: F.extrabold, color: statusInfo.color }]}>
                    {nextTargetHours.toFixed(1)} h
                  </Text>
                  <Text style={[styles.kpiBoxSub, { fontFamily: F.bold, color: statusInfo.color }]}>
                    {remainingHours > 0 ? `Restan ${remainingHours.toFixed(1)} h • ${statusInfo.label}` : `¡VENCIDO! • ${statusInfo.label}`}
                  </Text>
                </View>
              </View>
            </View>

            {/* 4. BLACKOUT & GRID FAILURE LOG */}
            <View style={styles.sectionCard} id="edv-print-sec-3">
              <View style={styles.sectionHeaderRow}>
                <MaterialCommunityIcons name="flash-alert" size={20} color="#001136" />
                <Text style={[styles.sectionTitle, { fontFamily: F.bold }]}>
                  3. HISTORIAL DE CORTES DE RED Y GENERACIÓN DE RESPALDO
                </Text>
              </View>

              <View style={styles.summaryStatsRow}>
                <Text style={[styles.summaryStatItem, { fontFamily: F.semibold }]}>
                  Total de Cortes Registrados: <Text style={{ fontFamily: F.bold, color: '#001136' }}>{totalOutagesCount}</Text>
                </Text>
                <Text style={[styles.summaryStatItem, { fontFamily: F.semibold }]}>
                  Tiempo Total Sin Red Comercial: <Text style={{ fontFamily: F.bold, color: '#BA1A1A' }}>{totalBlackoutHours} Horas</Text>
                </Text>
                <Text style={[styles.summaryStatItem, { fontFamily: F.semibold }]}>
                  Estado Actual de Red: <Text style={{ fontFamily: F.bold, color: '#00AE78' }}>Estable (Standby)</Text>
                </Text>
              </View>

              {plantOutages.length === 0 ? (
                <Text style={[styles.emptyText, { fontFamily: F.regular }]}>
                  Sin cortes eléctricos registrados para esta unidad de generación.
                </Text>
              ) : (
                <View style={styles.miniTable}>
                  <View style={styles.miniTableHeader}>
                    <Text style={[styles.miniTh, { flex: 2, fontFamily: F.bold }]}>INICIO DEL CORTE</Text>
                    <Text style={[styles.miniTh, { flex: 2, fontFamily: F.bold }]}>RESTABLECIMIENTO</Text>
                    <Text style={[styles.miniTh, { flex: 1.5, fontFamily: F.bold }]}>DURACIÓN</Text>
                    <Text style={[styles.miniTh, { flex: 2.5, fontFamily: F.bold }]}>OBSERVACIONES</Text>
                  </View>

                  {plantOutages.slice(0, 5).map(o => (
                    <View key={o.id} style={styles.miniTableRow}>
                      <Text style={[styles.miniTd, { flex: 2, fontFamily: F.medium }]}>
                        {new Date(o.startTime).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}
                        {`\nPor: ${getOutageStartedBy(o, appUsers)}`}
                      </Text>
                      <Text style={[styles.miniTd, { flex: 2, fontFamily: F.medium }]}>
                        {o.endTime
                          ? `${new Date(o.endTime).toLocaleString([], { dateStyle: 'short', timeStyle: 'short' })}\nPor: ${getOutageEndedBy(o, appUsers) || 'Registrado'}`
                          : 'En curso'}
                      </Text>
                      <Text style={[styles.miniTdBold, { flex: 1.5, fontFamily: F.bold }]}>
                        {o.durationMinutes ? `${o.durationMinutes} min` : '-'}
                      </Text>
                      <Text style={[styles.miniTd, { flex: 2.5, fontFamily: F.regular }]}>
                        {o.notes || 'Operación de respaldo'}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* 5. PREVENTIVE SERVICES EXECUTED */}
            <View style={styles.sectionCard} id="edv-print-sec-4">
              <View style={styles.sectionHeaderRow}>
                <MaterialIcons name="build" size={20} color="#001136" />
                <Text style={[styles.sectionTitle, { fontFamily: F.bold }]}>
                  4. BITÁCORA DE MANTENIMIENTOS Y CAMBIOS DE CONSUMIBLES
                </Text>
              </View>

              {plantServices.length === 0 ? (
                <Text style={[styles.emptyText, { fontFamily: F.regular }]}>
                  No se han registrado mantenimientos correctivos ni preventivos para esta unidad.
                </Text>
              ) : (
                <View style={styles.miniTable}>
                  <View style={styles.miniTableHeader}>
                    <Text style={[styles.miniTh, { flex: 2, fontFamily: F.bold }]}>TIPO DE SERVICIO</Text>
                    <Text style={[styles.miniTh, { flex: 1.5, fontFamily: F.bold }]}>HORÓMETRO</Text>
                    <Text style={[styles.miniTh, { flex: 1.5, fontFamily: F.bold }]}>FECHA</Text>
                    <Text style={[styles.miniTh, { flex: 2, fontFamily: F.bold }]}>TÉCNICO / OPERADOR</Text>
                    <Text style={[styles.miniTh, { flex: 2.5, fontFamily: F.bold }]}>DETALLE</Text>
                  </View>

                  {plantServices.map(s => (
                    <View key={s.id} style={styles.miniTableRow}>
                      <Text style={[styles.miniTdBold, { flex: 2, fontFamily: F.bold, color: '#001136' }]}>
                        {COMPONENT_NAMES[s.serviceType] || 'Servicio Técnico'}
                      </Text>
                      <Text style={[styles.miniTdBold, { flex: 1.5, fontFamily: F.extrabold }]}>
                        {s.horometer} h
                      </Text>
                      <Text style={[styles.miniTd, { flex: 1.5, fontFamily: F.medium }]}>
                        {s.date}
                      </Text>
                      <Text style={[styles.miniTd, { flex: 2, fontFamily: F.medium }]}>
                        {s.performedBy || 'Personal Autorizado'}
                      </Text>
                      <Text style={[styles.miniTd, { flex: 2.5, fontFamily: F.regular }]}>
                        {s.notes || 'Reemplazo regular'}
                      </Text>
                    </View>
                  ))}
                </View>
              )}
            </View>

            {/* 6. OPERATORS IN CHARGE */}
            <View style={styles.sectionCard} id="edv-print-sec-5">
              <View style={styles.sectionHeaderRow}>
                <MaterialIcons name="people" size={20} color="#001136" />
                <Text style={[styles.sectionTitle, { fontFamily: F.bold }]}>
                  5. PERSONAL TÉCNICO Y OPERADORES A CARGO
                </Text>
              </View>

              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
                {assignedUsers.length === 0 ? (
                  <Text style={[styles.emptyText, { fontFamily: F.regular }]}>
                    No hay operadores asignados exclusivamente a esta planta. Administrada por la cuadrilla general.
                  </Text>
                ) : (
                  assignedUsers.map(u => (
                    <View key={u.id} style={styles.operatorPill}>
                      <MaterialIcons name="person" size={16} color="#001136" />
                      <Text style={{ fontFamily: F.bold, color: '#001136', fontSize: 12 }}>
                        {u.fullName}
                      </Text>
                      <Text style={{ fontFamily: F.medium, color: '#4B5F84', fontSize: 11 }}>
                        ({u.role.toUpperCase()} • {u.email})
                      </Text>
                    </View>
                  ))
                )}
              </View>
            </View>

            {/* 7. DIGITAL SIGNATURE & OFFICIAL SEAL */}
            <View style={styles.signaturesRow} id="edv-print-signatures">
              <View style={styles.sigBox}>
                <View style={styles.sigLine} />
                <Text style={[styles.sigName, { fontFamily: F.bold }]}>
                  {currentUser?.fullName || 'Superadministrador'}
                </Text>
                <Text style={[styles.sigRole, { fontFamily: F.medium }]}>
                  Jefe de Operaciones & Mantenimiento
                </Text>
                <Text style={[styles.sigCompany, { fontFamily: F.regular }]}>
                  Empresas Del Valle C.A.
                </Text>
              </View>

              <View style={styles.sigBox}>
                <View style={styles.sigLine} />
                <Text style={[styles.sigName, { fontFamily: F.bold }]}>
                  Ingeniería de Planta & Control de Calidad
                </Text>
                <Text style={[styles.sigRole, { fontFamily: F.medium }]}>
                  Conformidad Técnica y Auditoría de Red
                </Text>
                <Text style={[styles.sigCompany, { fontFamily: F.regular }]}>
                  Plataforma Digital EDV Monitor v2.4
                </Text>
              </View>
            </View>

            {/* Security Footer Line */}
            <View style={styles.reportFooter} id="edv-print-footer">
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <MaterialIcons name="verified-user" size={14} color="#001136" />
                <Text style={[styles.footerSealText, { fontFamily: F.semibold }]}>
                  Documento Técnico Cifrado • Autenticación Digital TLS 1.3 • Empresas Del Valle
                </Text>
              </View>
              <Text style={[styles.footerPageText, { fontFamily: F.regular }]}>
                Informe Oficial • EDV Monitor
              </Text>
            </View>

          </View>
        </ScrollView>

      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0, 11, 33, 0.85)',
    justifyContent: 'center',
    alignItems: 'center',
    paddingVertical: 20,
    paddingHorizontal: 12,
  },
  topControls: {
    width: '100%',
    maxWidth: 850,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 12,
    zIndex: 10,
  },
  printActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#001136',
    paddingVertical: 10,
    paddingHorizontal: 18,
    borderRadius: 10,
    shadowColor: '#000',
    shadowOpacity: 0.2,
    shadowRadius: 6,
    elevation: 4,
  },
  closeActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingVertical: 9,
    paddingHorizontal: 16,
    borderRadius: 10,
  },
  sheetScroll: {
    width: '100%',
    maxWidth: 850,
  },
  sheetContentContainer: {
    paddingBottom: 40,
  },
  printableSheet: {
    backgroundColor: '#FFFFFF',
    borderRadius: 12,
    padding: 32,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.3,
    shadowRadius: 16,
    elevation: 10,
  },
  reportHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: 16,
  },
  headerLogoBox: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: '#FFFFFF',
    borderWidth: 1.5,
    borderColor: '#001136',
    alignItems: 'center',
    justifyContent: 'center',
    padding: 4,
    flexShrink: 0,
  },
  corpTitle: {
    fontSize: 18,
    color: '#001136',
    letterSpacing: 1,
  },
  corpSub: {
    fontSize: 10.5,
    color: '#4B5F84',
    letterSpacing: 0.5,
    marginTop: 2,
  },
  corpRif: {
    fontSize: 10,
    color: '#757780',
    marginTop: 2,
  },
  headerMetaBox: {
    alignItems: 'flex-end',
    gap: 3,
    flexShrink: 0,
  },
  codePill: {
    backgroundColor: '#001136',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: 6,
  },
  codeText: {
    color: '#FFFFFF',
    fontSize: 11,
    letterSpacing: 0.8,
  },
  dateText: {
    fontSize: 11,
    color: '#1A1C1C',
    marginTop: 3,
  },
  authorText: {
    fontSize: 10,
    color: '#757780',
  },
  dividerThick: {
    height: 2.5,
    backgroundColor: '#001136',
    marginVertical: 14,
  },
  reportMainTitle: {
    fontSize: 18,
    color: '#001136',
    letterSpacing: 1,
    textAlign: 'center',
  },
  reportMainSubtitle: {
    fontSize: 12,
    color: '#4B5F84',
    marginTop: 3,
    textAlign: 'center',
  },
  sectionCard: {
    backgroundColor: '#F9F9F9',
    borderRadius: 10,
    borderWidth: 1,
    borderColor: '#E8E8E8',
    padding: 14,
    marginBottom: 14,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E2E2',
    paddingBottom: 6,
  },
  sectionTitle: {
    fontSize: 12,
    color: '#001136',
    letterSpacing: 0.5,
  },
  dataGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 12,
  },
  dataCol: {
    flex: 1,
    minWidth: 125,
  },
  dataLabel: {
    fontSize: 9.5,
    color: '#757780',
    letterSpacing: 0.4,
  },
  dataValue: {
    fontSize: 12.5,
    color: '#1A1C1C',
    marginTop: 2,
  },
  dataValueBold: {
    fontSize: 13,
    color: '#001136',
    marginTop: 2,
  },
  kpiRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  kpiBox: {
    flex: 1,
    minWidth: 118,
    backgroundColor: '#FFFFFF',
    borderRadius: 8,
    padding: 10,
    borderWidth: 1,
    borderColor: '#E2E2E2',
    alignItems: 'center',
  },
  kpiBoxLabel: {
    fontSize: 9.5,
    color: '#757780',
    letterSpacing: 0.5,
  },
  kpiBoxValue: {
    fontSize: 20,
    marginVertical: 3,
  },
  kpiBoxSub: {
    fontSize: 9.5,
    color: '#757780',
  },
  summaryStatsRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
    marginBottom: 10,
    paddingHorizontal: 4,
  },
  summaryStatItem: {
    fontSize: 11.5,
    color: '#4B5F84',
  },
  emptyText: {
    fontSize: 11.5,
    color: '#757780',
    fontStyle: 'italic',
    paddingVertical: 6,
  },
  miniTable: {
    borderRadius: 6,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#E2E2E2',
    backgroundColor: '#FFFFFF',
  },
  miniTableHeader: {
    flexDirection: 'row',
    backgroundColor: '#EEEEEE',
    paddingVertical: 6,
    paddingHorizontal: 10,
  },
  miniTh: {
    fontSize: 9.5,
    color: '#4B5F84',
    letterSpacing: 0.4,
  },
  miniTableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 7,
    paddingHorizontal: 10,
    borderBottomWidth: 1,
    borderBottomColor: '#F3F3F4',
  },
  miniTd: {
    fontSize: 11,
    color: '#1A1C1C',
  },
  miniTdBold: {
    fontSize: 11,
    color: '#001136',
  },
  operatorPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: '#E2E2E2',
  },
  signaturesRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    marginTop: 28,
    marginBottom: 18,
    gap: 24,
  },
  sigBox: {
    flex: 1,
    alignItems: 'center',
  },
  sigLine: {
    width: '80%',
    height: 1,
    backgroundColor: '#1A1C1C',
    marginBottom: 8,
  },
  sigName: {
    fontSize: 11.5,
    color: '#001136',
    textAlign: 'center',
  },
  sigRole: {
    fontSize: 10,
    color: '#4B5F84',
    textAlign: 'center',
    marginTop: 2,
  },
  sigCompany: {
    fontSize: 9.5,
    color: '#757780',
    textAlign: 'center',
  },
  reportFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: '#E2E2E2',
    paddingTop: 10,
    marginTop: 10,
  },
  footerSealText: {
    fontSize: 9.5,
    color: '#001136',
  },
  footerPageText: {
    fontSize: 9.5,
    color: '#757780',
  },
});
