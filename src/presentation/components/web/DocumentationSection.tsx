import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  useWindowDimensions,
} from 'react-native';
import { MaterialCommunityIcons, MaterialIcons } from '@expo/vector-icons';
import {
  DOC_AUDIENCE_META,
  DOC_BOOK_META,
  DOC_CHANGELOG,
  DOC_CHAPTERS,
  DOC_DOWNLOAD_CATALOG,
  DOC_METADATA,
  DOC_SYNC_MATRIX,
  DocAudience,
  DocBlock,
  DocBookId,
  DocChapter,
  DocDownloadPackage,
  DocTargetTab,
} from '../../../data/documentationCatalog';
import {
  AppUser,
  Company,
  Department,
  Generator,
  GeneratorService,
  HorometerRecord,
  PowerOutage,
} from '../../../domain/entities/Generator';
import { BatteryPercentageReport, InverterSystem } from '../../../domain/entities/InverterBattery';
import {
  Vehicle,
  VehicleDocument,
  VehicleOdometerRecord,
  VehicleServiceRecord,
} from '../../../domain/entities/Vehicle';
import { resolveDownloadUrl, resolveMediaUri } from '../../../services/localMediaService';
import { printStandaloneHtml, resolveAssetAsDataUri } from '../../utils/webPrint';
import { getResponsiveColumns, getWebGridStyle } from '../../utils/webLayout';
import { generateDocumentationReportHTML } from './documentationPrintTemplate';

const EDV_LOGO_ASSET = require('../../../../assets/images/EMPRESASDELVALLE-AZUL.png');
const DOCS_PRINT_IFRAME_ID = 'edv-documentation-print-iframe';

interface DocumentationSectionProps {
  generators: Generator[];
  vehicles: Vehicle[];
  inverters: InverterSystem[];
  batteryReports: BatteryPercentageReport[];
  companies: Company[];
  departments: Department[];
  appUsers: AppUser[];
  horometerLogs: HorometerRecord[];
  outages: PowerOutage[];
  services: GeneratorService[];
  vehicleServices: VehicleServiceRecord[];
  vehicleOdometerLogs: VehicleOdometerRecord[];
  vehicleDocuments: VehicleDocument[];
  currentUser?: { fullName?: string; email?: string; role?: string } | null;
  isDark: boolean;
  colors: {
    primary: string;
    onSurface: string;
    onSurfaceVariant: string;
    surface: string;
  };
  onNavigateTab?: (tab: DocTargetTab) => void;
  onNotify?: (title: string, message: string) => void;
}

const F = {
  extrabold: 'Montserrat_800ExtraBold',
  bold: 'Montserrat_700Bold',
  semibold: 'Montserrat_600SemiBold',
  medium: 'Montserrat_500Medium',
  regular: 'Montserrat_400Regular',
};

const MONO_FONT =
  Platform.OS === 'web'
    ? 'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace'
    : 'monospace';

const chapterMatchesSearch = (chapter: DocChapter, query: string): boolean => {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  if (
    chapter.title.toLowerCase().includes(q) ||
    chapter.subtitle.toLowerCase().includes(q) ||
    chapter.code.toLowerCase().includes(q) ||
    chapter.sourceFiles.some((f) => f.toLowerCase().includes(q))
  ) {
    return true;
  }
  for (const block of chapter.blocks) {
    if (block.type === 'prose') {
      if (
        (block.title && block.title.toLowerCase().includes(q)) ||
        block.paragraphs.some((p) => p.toLowerCase().includes(q))
      ) {
        return true;
      }
    } else if (block.type === 'kvList') {
      if (
        (block.title && block.title.toLowerCase().includes(q)) ||
        block.items.some(
          (i) => i.key.toLowerCase().includes(q) || i.value.toLowerCase().includes(q)
        )
      ) {
        return true;
      }
    } else if (block.type === 'table') {
      if (
        (block.title && block.title.toLowerCase().includes(q)) ||
        block.headers.some((h) => h.toLowerCase().includes(q)) ||
        block.rows.some((r) => r.some((cell) => cell.toLowerCase().includes(q)))
      ) {
        return true;
      }
    } else if (block.type === 'code') {
      if (
        (block.title && block.title.toLowerCase().includes(q)) ||
        block.code.toLowerCase().includes(q)
      ) {
        return true;
      }
    } else if (block.type === 'diagram') {
      if (
        (block.title && block.title.toLowerCase().includes(q)) ||
        block.ascii.toLowerCase().includes(q)
      ) {
        return true;
      }
    } else if (block.type === 'callout') {
      if (block.title.toLowerCase().includes(q) || block.body.toLowerCase().includes(q)) {
        return true;
      }
    } else if (block.type === 'steps') {
      if (
        (block.title && block.title.toLowerCase().includes(q)) ||
        block.steps.some(
          (s) => s.title.toLowerCase().includes(q) || s.detail.toLowerCase().includes(q)
        )
      ) {
        return true;
      }
    } else if (block.type === 'checklist') {
      if (
        (block.title && block.title.toLowerCase().includes(q)) ||
        block.items.some((item) => item.toLowerCase().includes(q))
      ) {
        return true;
      }
    }
  }
  return false;
};

export const DocumentationSection: React.FC<DocumentationSectionProps> = ({
  generators,
  vehicles,
  inverters,
  batteryReports,
  companies,
  departments,
  appUsers,
  horometerLogs,
  outages,
  services,
  vehicleServices,
  vehicleOdometerLogs,
  vehicleDocuments,
  currentUser,
  isDark,
  colors,
  onNavigateTab,
  onNotify,
}) => {
  const { width } = useWindowDimensions();
  const isMobile = width < 768;
  const isWideReader = width >= 1120;

  const logoDataUriRef = useRef<string | null>(null);

  useEffect(() => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') return;
    let cancelled = false;
    const timer = setTimeout(() => {
      resolveAssetAsDataUri(EDV_LOGO_ASSET, ['edv-docs-logo-prefetch']).then((uri) => {
        if (!cancelled && uri) {
          logoDataUriRef.current = uri;
        }
      });
    }, 50);
    return () => {
      cancelled = true;
      clearTimeout(timer);
      if (typeof document !== 'undefined') {
        const old = document.getElementById(DOCS_PRINT_IFRAME_ID);
        if (old) old.remove();
      }
    };
  }, []);

  const [activeBook, setActiveBook] = useState<DocBookId>('overview');
  const [selectedAudience, setSelectedAudience] = useState<DocAudience>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedChapterId, setSelectedChapterId] = useState<string>(DOC_CHAPTERS[0].id);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [checkedItems, setCheckedItems] = useState<Record<string, boolean>>({});

  // Theme tokens faithful to EDV Monitor (AdminDashboard)
  const cardBg = isDark ? '#111114' : '#FFFFFF';
  const subSurfaceBg = isDark ? '#18181D' : '#F4F6FA';
  const codeBg = isDark ? '#0A0A0D' : '#091428';
  const borderCol = isDark ? 'rgba(255,255,255,0.10)' : 'rgba(15,23,42,0.10)';
  const textPrimary = colors.onSurface;
  const textSecondary = colors.onSurfaceVariant;
  const accentPrimary = colors.primary;
  const onAccent = isDark ? '#09090B' : '#FFFFFF';

  const hasSearch = searchQuery.trim().length > 0;

  // Filter chapters by search, audience, and active book (search spans across all books)
  const visibleChapters = useMemo(() => {
    return DOC_CHAPTERS.filter((ch) => {
      if (!hasSearch && ch.book !== activeBook) return false;
      if (
        selectedAudience !== 'all' &&
        !ch.audiences.includes('all') &&
        !ch.audiences.includes(selectedAudience)
      ) {
        return false;
      }
      return chapterMatchesSearch(ch, searchQuery);
    });
  }, [activeBook, selectedAudience, searchQuery, hasSearch]);

  // Keep selected chapter valid when changing tabs/filters
  const activeChapter = useMemo(() => {
    const found = visibleChapters.find((c) => c.id === selectedChapterId);
    return found || visibleChapters[0] || null;
  }, [visibleChapters, selectedChapterId]);

  const activeChapterIndex = activeChapter
    ? visibleChapters.findIndex((c) => c.id === activeChapter.id)
    : -1;

  const handleSelectBook = (book: DocBookId) => {
    setActiveBook(book);
    const firstInBook = DOC_CHAPTERS.find((c) => c.book === book);
    if (firstInBook) {
      setSelectedChapterId(firstInBook.id);
    }
  };

  const handleCopyText = async (key: string, value: string) => {
    if (Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.clipboard) {
      try {
        await navigator.clipboard.writeText(value);
        setCopiedKey(key);
        setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, 1800);
        return;
      } catch {}
    }
    onNotify?.('Copiar comando', 'Copia el fragmento directamente desde el bloque de código.');
  };

  const handleToggleChecklistItem = (checklistId: string, idx: number) => {
    const k = `${checklistId}:${idx}`;
    setCheckedItems((prev) => ({ ...prev, [k]: !prev[k] }));
  };

  const handlePrintChapters = async (
    title: string,
    subtitle: string,
    chaptersToPrint: DocChapter[],
    includeChangelog = false
  ) => {
    if (Platform.OS !== 'web' || typeof window === 'undefined') {
      onNotify?.('Exportar PDF', 'La exportación e impresión A4 está disponible en el Panel Web.');
      return;
    }

    const logoSrc =
      logoDataUriRef.current ||
      (await resolveAssetAsDataUri(EDV_LOGO_ASSET, ['edv-docs-logo-prefetch']));
    if (logoSrc) logoDataUriRef.current = logoSrc;

    const html = generateDocumentationReportHTML({
      title,
      subtitle,
      chapters: chaptersToPrint,
      logoSrc,
      generatedBy: currentUser?.fullName || currentUser?.email || 'Super Administrador EDV',
      includeChangelog,
      liveCounts: {
        generators: generators.length,
        vehicles: vehicles.length,
        inverters: inverters.length,
        companies: companies.length,
        users: appUsers.length,
      },
    });

    printStandaloneHtml({
      iframeId: DOCS_PRINT_IFRAME_ID,
      html,
      documentTitle: `${title} - EDV Monitor`,
    });
  };

  const handleDownloadPackage = (pkg: DocDownloadPackage, mode: 'open' | 'download' | 'print') => {
    if (mode === 'print' && pkg.printableBook) {
      const targetChapters =
        pkg.printableBook === 'all'
          ? DOC_CHAPTERS
          : DOC_CHAPTERS.filter((c) => c.book === pkg.printableBook || c.id === '00-introduccion');
      handlePrintChapters(
        pkg.title,
        pkg.subtitle,
        targetChapters,
        pkg.printableBook === 'all' || pkg.printableBook === 'code'
      );
      return;
    }

    if (pkg.pdfReady && pkg.staticPdfPath) {
      const targetUrl =
        mode === 'download'
          ? resolveDownloadUrl(pkg.staticPdfPath)
          : resolveMediaUri(pkg.staticPdfPath);
      if (Platform.OS === 'web' && typeof window !== 'undefined' && targetUrl) {
        if (mode === 'download') {
          const link = document.createElement('a');
          link.href = targetUrl;
          link.download = pkg.staticPdfPath.split('/').pop() || 'manual-edv.pdf';
          link.target = '_blank';
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
        } else {
          window.open(targetUrl, '_blank', 'noopener,noreferrer');
        }
        return;
      }
    }

    if (pkg.printableBook) {
      onNotify?.(
        'PDF compilado pendiente de guía',
        `El archivo estático (${pkg.staticPdfPath || pkg.title}) se conectará con la guía de generación PDF. Mientras tanto puedes usar "Imprimir / Guardar PDF" para obtener el documento A4 al instante.`
      );
    } else if (pkg.repoSourcePath) {
      onNotify?.(
        'Documento en repositorio',
        `Este archivo OEM se encuentra en el repositorio bajo "${pkg.repoSourcePath}".`
      );
    }
  };

  const renderCalloutStyle = (tone: 'info' | 'warning' | 'invariant' | 'success') => {
    switch (tone) {
      case 'warning':
        return {
          icon: 'warning-amber',
          color: '#F59E0B',
          bg: isDark ? 'rgba(245, 158, 11, 0.10)' : '#FFFBEB',
          border: isDark ? 'rgba(245, 158, 11, 0.35)' : 'rgba(217, 119, 6, 0.35)',
        };
      case 'invariant':
        return {
          icon: 'verified-user',
          color: accentPrimary,
          bg: isDark ? 'rgba(56, 189, 248, 0.10)' : '#EFF6FF',
          border: isDark ? 'rgba(56, 189, 248, 0.35)' : 'rgba(31, 46, 84, 0.25)',
        };
      case 'success':
        return {
          icon: 'check-circle-outline',
          color: '#10B981',
          bg: isDark ? 'rgba(16, 185, 129, 0.10)' : '#ECFDF5',
          border: isDark ? 'rgba(16, 185, 129, 0.35)' : 'rgba(5, 150, 105, 0.30)',
        };
      default:
        return {
          icon: 'info-outline',
          color: '#3B82F6',
          bg: isDark ? 'rgba(59, 130, 246, 0.10)' : '#F0F9FF',
          border: isDark ? 'rgba(59, 130, 246, 0.30)' : 'rgba(37, 99, 235, 0.25)',
        };
    }
  };

  const renderBlock = (block: DocBlock, blockIndex: number, chapterId: string) => {
    switch (block.type) {
      case 'prose':
        return (
          <View key={`${chapterId}-b-${blockIndex}`} style={styles.blockWrap}>
            {block.title && (
              <Text style={[styles.blockTitle, { color: textPrimary, fontFamily: F.bold }]}>
                {block.title}
              </Text>
            )}
            <View style={{ gap: 10 }}>
              {block.paragraphs.map((p, idx) => (
                <Text
                  key={idx}
                  style={[styles.proseText, { color: textPrimary, fontFamily: F.regular }]}
                >
                  {p}
                </Text>
              ))}
            </View>
          </View>
        );

      case 'kvList':
        return (
          <View key={`${chapterId}-b-${blockIndex}`} style={styles.blockWrap}>
            {block.title && (
              <Text style={[styles.blockTitle, { color: textPrimary, fontFamily: F.bold }]}>
                {block.title}
              </Text>
            )}
            <View style={[styles.kvCard, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
              {block.items.map((item, idx) => (
                <View
                  key={idx}
                  style={[
                    styles.kvRow,
                    {
                      flexDirection: isMobile ? 'column' : 'row',
                      borderBottomColor: borderCol,
                      borderBottomWidth: idx === block.items.length - 1 ? 0 : 1,
                    },
                  ]}
                >
                  <Text
                    style={{
                      width: isMobile ? '100%' : 220,
                      fontFamily: F.bold,
                      fontSize: 12,
                      color: textSecondary,
                    }}
                  >
                    {item.key}
                  </Text>
                  <Text
                    style={{
                      flex: 1,
                      fontFamily: item.mono ? MONO_FONT : F.medium,
                      fontSize: item.mono ? 12 : 12.5,
                      color: textPrimary,
                      lineHeight: 19,
                    }}
                  >
                    {item.value}
                  </Text>
                </View>
              ))}
            </View>
          </View>
        );

      case 'table': {
        const monoSet = new Set(block.monoCols || []);
        return (
          <View key={`${chapterId}-b-${blockIndex}`} style={styles.blockWrap}>
            {block.title && (
              <Text style={[styles.blockTitle, { color: textPrimary, fontFamily: F.bold }]}>
                {block.title}
              </Text>
            )}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={true}
              style={[styles.tableOuter, { backgroundColor: cardBg, borderColor: borderCol }]}
            >
              <View style={{ minWidth: Math.max(660, block.headers.length * 165) }}>
                <View
                  style={[
                    styles.docTableHeader,
                    { backgroundColor: subSurfaceBg, borderBottomColor: borderCol },
                  ]}
                >
                  {block.headers.map((h, i) => (
                    <Text
                      key={i}
                      style={{
                        flex: i === 0 ? 1.2 : 1.5,
                        fontFamily: F.bold,
                        fontSize: 11,
                        color: textSecondary,
                        letterSpacing: 0.4,
                        textTransform: 'uppercase',
                      }}
                    >
                      {h}
                    </Text>
                  ))}
                </View>
                {block.rows.map((row, rIdx) => (
                  <View
                    key={rIdx}
                    style={[
                      styles.docTableRow,
                      {
                        borderBottomColor: borderCol,
                        borderBottomWidth: rIdx === block.rows.length - 1 ? 0 : 1,
                      },
                    ]}
                  >
                    {row.map((cell, cIdx) => {
                      const isMono = monoSet.has(cIdx);
                      return (
                        <Text
                          key={cIdx}
                          style={{
                            flex: cIdx === 0 ? 1.2 : 1.5,
                            fontFamily: isMono ? MONO_FONT : cIdx === 0 ? F.semibold : F.regular,
                            fontSize: isMono ? 11.5 : 12.2,
                            color: cIdx === 0 ? textPrimary : isMono ? accentPrimary : textSecondary,
                            lineHeight: 18,
                          }}
                        >
                          {cell}
                        </Text>
                      );
                    })}
                  </View>
                ))}
              </View>
            </ScrollView>
            {block.caption && (
              <Text style={{ fontFamily: F.regular, fontSize: 11.5, color: textSecondary, marginTop: 6 }}>
                {block.caption}
              </Text>
            )}
          </View>
        );
      }

      case 'code': {
        const copyId = `${chapterId}-code-${blockIndex}`;
        const isCopied = copiedKey === copyId;
        return (
          <View key={copyId} style={styles.blockWrap}>
            {block.title && (
              <Text style={[styles.blockTitle, { color: textPrimary, fontFamily: F.bold }]}>
                {block.title}
              </Text>
            )}
            <View style={[styles.codeCard, { backgroundColor: codeBg, borderColor: borderCol }]}>
              <View style={styles.codeHeader}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                  <MaterialIcons name="terminal" size={14} color="#38BDF8" />
                  <Text
                    style={{
                      fontFamily: MONO_FONT,
                      fontSize: 11,
                      color: '#94A3B8',
                      textTransform: 'uppercase',
                    }}
                  >
                    {block.language}
                  </Text>
                </View>
                <TouchableOpacity
                  onPress={() => handleCopyText(copyId, block.code)}
                  style={styles.copyBtn}
                  activeOpacity={0.8}
                >
                  <MaterialIcons
                    name={isCopied ? 'check' : 'content-copy'}
                    size={13}
                    color={isCopied ? '#10B981' : '#E2E8F0'}
                  />
                  <Text
                    style={{
                      fontFamily: F.bold,
                      fontSize: 11,
                      color: isCopied ? '#10B981' : '#E2E8F0',
                    }}
                  >
                    {isCopied ? 'Copiado' : 'Copiar'}
                  </Text>
                </TouchableOpacity>
              </View>
              <ScrollView horizontal showsHorizontalScrollIndicator={true}>
                <Text style={[styles.codeText, { fontFamily: MONO_FONT }]}>{block.code}</Text>
              </ScrollView>
            </View>
            {block.caption && (
              <Text style={{ fontFamily: F.regular, fontSize: 11.5, color: textSecondary, marginTop: 6 }}>
                {block.caption}
              </Text>
            )}
          </View>
        );
      }

      case 'diagram':
        return (
          <View key={`${chapterId}-b-${blockIndex}`} style={styles.blockWrap}>
            {block.title && (
              <Text style={[styles.blockTitle, { color: textPrimary, fontFamily: F.bold }]}>
                {block.title}
              </Text>
            )}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={true}
              style={[styles.diagramCard, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
            >
              <Text
                style={{
                  fontFamily: MONO_FONT,
                  fontSize: 11.8,
                  lineHeight: 18,
                  color: textPrimary,
                  ...(Platform.OS === 'web' ? ({ whiteSpace: 'pre' } as any) : {}),
                }}
              >
                {block.ascii}
              </Text>
            </ScrollView>
            {block.caption && (
              <Text style={{ fontFamily: F.regular, fontSize: 11.5, color: textSecondary, marginTop: 6 }}>
                {block.caption}
              </Text>
            )}
          </View>
        );

      case 'callout': {
        const tone = renderCalloutStyle(block.tone);
        return (
          <View
            key={`${chapterId}-b-${blockIndex}`}
            style={[
              styles.calloutCard,
              {
                backgroundColor: tone.bg,
                borderColor: tone.border,
              },
            ]}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 4 }}>
              <MaterialIcons name={tone.icon as any} size={18} color={tone.color} />
              <Text style={{ fontFamily: F.bold, fontSize: 13, color: textPrimary, flex: 1 }}>
                {block.title}
              </Text>
            </View>
            <Text style={{ fontFamily: F.regular, fontSize: 12.8, lineHeight: 20, color: textPrimary }}>
              {block.body}
            </Text>
          </View>
        );
      }

      case 'steps':
        return (
          <View key={`${chapterId}-b-${blockIndex}`} style={styles.blockWrap}>
            {block.title && (
              <Text style={[styles.blockTitle, { color: textPrimary, fontFamily: F.bold }]}>
                {block.title}
              </Text>
            )}
            <View style={{ gap: 10 }}>
              {block.steps.map((st, idx) => (
                <View
                  key={idx}
                  style={[styles.stepRow, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
                >
                  <View style={[styles.stepBadge, { backgroundColor: accentPrimary }]}>
                    <Text style={{ fontFamily: F.extrabold, fontSize: 12, color: onAccent }}>
                      {idx + 1}
                    </Text>
                  </View>
                  <View style={{ flex: 1, gap: 4 }}>
                    <Text style={{ fontFamily: F.bold, fontSize: 13.5, color: textPrimary }}>
                      {st.title}
                    </Text>
                    <Text
                      style={{
                        fontFamily: F.regular,
                        fontSize: 12.6,
                        lineHeight: 19,
                        color: textSecondary,
                      }}
                    >
                      {st.detail}
                    </Text>
                    {st.targetTab && onNavigateTab && (
                      <TouchableOpacity
                        onPress={() => onNavigateTab(st.targetTab!)}
                        style={[
                          styles.inlineJumpBtn,
                          {
                            borderColor: borderCol,
                            backgroundColor: cardBg,
                          },
                        ]}
                        activeOpacity={0.8}
                      >
                        <MaterialIcons name="open-in-new" size={14} color={accentPrimary} />
                        <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: accentPrimary }}>
                          {st.targetTabLabel || 'Abrir módulo'}
                        </Text>
                      </TouchableOpacity>
                    )}
                  </View>
                </View>
              ))}
            </View>
          </View>
        );

      case 'checklist':
        return (
          <View key={`${chapterId}-b-${blockIndex}`} style={styles.blockWrap}>
            {block.title && (
              <Text style={[styles.blockTitle, { color: textPrimary, fontFamily: F.bold }]}>
                {block.title}
              </Text>
            )}
            <View style={[styles.kvCard, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}>
              {block.items.map((item, idx) => {
                const isChecked = Boolean(checkedItems[`${block.checklistId}:${idx}`]);
                return (
                  <TouchableOpacity
                    key={idx}
                    onPress={() => handleToggleChecklistItem(block.checklistId, idx)}
                    style={[
                      styles.checklistRow,
                      {
                        borderBottomColor: borderCol,
                        borderBottomWidth: idx === block.items.length - 1 ? 0 : 1,
                      },
                    ]}
                    activeOpacity={0.75}
                  >
                    <MaterialIcons
                      name={isChecked ? 'check-box' : 'check-box-outline-blank'}
                      size={20}
                      color={isChecked ? '#10B981' : textSecondary}
                    />
                    <Text
                      style={{
                        flex: 1,
                        fontFamily: F.medium,
                        fontSize: 12.6,
                        lineHeight: 19,
                        color: isChecked ? textSecondary : textPrimary,
                        textDecorationLine: isChecked ? 'line-through' : 'none',
                      }}
                    >
                      {item}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </View>
        );
    }
  };

  return (
    <View style={{ gap: 18 }}>
      {/* ============================================================ */}
      {/* HEADER + GLOBAL EXPORT ACTIONS */}
      {/* ============================================================ */}
      <View
        style={[
          styles.heroCard,
          { backgroundColor: cardBg, borderColor: borderCol },
        ]}
      >
        <View
          style={{
            flexDirection: isMobile ? 'column' : 'row',
            justifyContent: 'space-between',
            alignItems: isMobile ? 'flex-start' : 'center',
            gap: 14,
          }}
        >
          <View style={{ flex: 1 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 6 }}>
              <View
                style={[
                  styles.metaPill,
                  { backgroundColor: isDark ? 'rgba(56, 189, 248, 0.14)' : 'rgba(31, 46, 84, 0.08)' },
                ]}
              >
                <MaterialIcons name="menu-book" size={14} color={accentPrimary} />
                <Text style={{ fontFamily: F.bold, fontSize: 11, color: accentPrimary }}>
                  DOCS {DOC_METADATA.docVersion} · APP v{DOC_METADATA.appVersion}
                </Text>
              </View>
              <View
                style={[
                  styles.metaPill,
                  { backgroundColor: isDark ? 'rgba(16, 185, 129, 0.14)' : '#ECFDF5' },
                ]}
              >
                <MaterialIcons name="sync" size={14} color="#10B981" />
                <Text style={{ fontFamily: F.bold, fontSize: 11, color: '#10B981' }}>
                  Actualizado: {DOC_METADATA.lastUpdated}
                </Text>
              </View>
            </View>

            <Text
              style={{
                fontFamily: F.extrabold,
                color: textPrimary,
                fontSize: isMobile ? 20 : 24,
                letterSpacing: -0.2,
              }}
            >
              Documentación Técnica y Manuales del Sistema
            </Text>
            <Text
              style={{
                fontFamily: F.regular,
                color: textSecondary,
                fontSize: 13,
                lineHeight: 20,
                marginTop: 4,
                maxWidth: 740,
              }}
            >
              Referencia unificada por capas de EDV Monitor: manuales operativos para Web y App Móvil,
              arquitectura de código, esquema Supabase y centro de descargas PDF sincronizado con cada cambio.
            </Text>
          </View>

          <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
            {activeChapter && (
              <TouchableOpacity
                onPress={() =>
                  handlePrintChapters(
                    `${activeChapter.code} · ${activeChapter.title}`,
                    activeChapter.subtitle,
                    [activeChapter],
                    activeBook === 'changelog'
                  )
                }
                style={[
                  styles.actionBtn,
                  { backgroundColor: subSurfaceBg, borderColor: borderCol, borderWidth: 1 },
                ]}
                activeOpacity={0.85}
              >
                <MaterialIcons name="print" size={16} color={textPrimary} />
                <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary }}>
                  Imprimir Capítulo
                </Text>
              </TouchableOpacity>
            )}

            <TouchableOpacity
              onPress={() =>
                handlePrintChapters(
                  'Documentación Integral y Manuales — EDV Monitor',
                  'Compendio completo: Ficha, Manuales de Usuario/Operación, Documentación Técnica del Código y Control de Cambios.',
                  DOC_CHAPTERS,
                  true
                )
              }
              style={[styles.actionBtn, { backgroundColor: accentPrimary }]}
              activeOpacity={0.85}
            >
              <MaterialIcons name="picture-as-pdf" size={16} color={onAccent} />
              <Text style={{ fontFamily: F.bold, fontSize: 12, color: onAccent }}>
                Exportar Todo (PDF)
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Live Telemetry Snapshot Strip (Real system counts) */}
        <View
          style={[
            styles.liveStrip,
            { backgroundColor: subSurfaceBg, borderColor: borderCol },
          ]}
        >
          <View style={styles.liveItem}>
            <MaterialCommunityIcons name="engine" size={15} color={accentPrimary} />
            <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: textSecondary }}>
              Plantas:{' '}
              <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontVariant: ['tabular-nums'] }}>
                {generators.length}
              </Text>
            </Text>
          </View>
          <View style={styles.liveItem}>
            <MaterialIcons name="directions-car" size={15} color="#8B5CF6" />
            <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: textSecondary }}>
              Vehículos:{' '}
              <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontVariant: ['tabular-nums'] }}>
                {vehicles.length}
              </Text>
            </Text>
          </View>
          <View style={styles.liveItem}>
            <MaterialIcons name="battery-charging-full" size={15} color="#0EA5E9" />
            <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: textSecondary }}>
              Inversores Must:{' '}
              <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontVariant: ['tabular-nums'] }}>
                {inverters.length}
              </Text>
            </Text>
          </View>
          <View style={styles.liveItem}>
            <MaterialIcons name="domain" size={15} color="#10B981" />
            <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: textSecondary }}>
              Empresas/Dptos:{' '}
              <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontVariant: ['tabular-nums'] }}>
                {companies.length}/{departments.length}
              </Text>
            </Text>
          </View>
          <View style={styles.liveItem}>
            <MaterialIcons name="people" size={15} color="#F59E0B" />
            <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: textSecondary }}>
              Usuarios:{' '}
              <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontVariant: ['tabular-nums'] }}>
                {appUsers.length}
              </Text>
            </Text>
          </View>
          <View style={styles.liveItem}>
            <MaterialIcons name="library-books" size={15} color={accentPrimary} />
            <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: textSecondary }}>
              Capítulos Docs:{' '}
              <Text style={{ fontFamily: F.extrabold, color: textPrimary, fontVariant: ['tabular-nums'] }}>
                {DOC_CHAPTERS.length}
              </Text>
            </Text>
          </View>
        </View>
      </View>

      {/* ============================================================ */}
      {/* 4-BOOK SELECTOR + SEARCH + AUDIENCE FILTER */}
      {/* ============================================================ */}
      <View
        style={[
          styles.controlsCard,
          { backgroundColor: cardBg, borderColor: borderCol },
        ]}
      >
        {/* Book tabs */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', gap: 8 }}>
            {(Object.keys(DOC_BOOK_META) as DocBookId[]).map((bookId) => {
              const meta = DOC_BOOK_META[bookId];
              const isSelected = !hasSearch && activeBook === bookId;
              const count = DOC_CHAPTERS.filter((c) => c.book === bookId).length;
              return (
                <TouchableOpacity
                  key={bookId}
                  onPress={() => {
                    if (hasSearch) setSearchQuery('');
                    handleSelectBook(bookId);
                  }}
                  style={[
                    styles.bookTab,
                    {
                      backgroundColor: isSelected ? accentPrimary : subSurfaceBg,
                      borderColor: isSelected ? accentPrimary : borderCol,
                    },
                  ]}
                  activeOpacity={0.85}
                >
                  <MaterialIcons
                    name={meta.icon as any}
                    size={16}
                    color={isSelected ? onAccent : textSecondary}
                  />
                  <Text
                    style={{
                      fontFamily: isSelected ? F.bold : F.semibold,
                      fontSize: 12.5,
                      color: isSelected ? onAccent : textPrimary,
                    }}
                  >
                    {meta.label}
                  </Text>
                  <View
                    style={[
                      styles.countBadge,
                      {
                        backgroundColor: isSelected
                          ? isDark
                            ? 'rgba(0,17,54,0.18)'
                            : 'rgba(255,255,255,0.22)'
                          : isDark
                          ? 'rgba(255,255,255,0.08)'
                          : 'rgba(15,23,42,0.07)',
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: F.bold,
                        fontSize: 10.5,
                        color: isSelected ? onAccent : textSecondary,
                        fontVariant: ['tabular-nums'],
                      }}
                    >
                      {count}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </View>
        </ScrollView>

        {/* Search + Audience Filter Row */}
        <View
          style={{
            flexDirection: isMobile ? 'column' : 'row',
            gap: 10,
            alignItems: isMobile ? 'stretch' : 'center',
            justifyContent: 'space-between',
          }}
        >
          <View
            style={[
              styles.searchWrap,
              { backgroundColor: subSurfaceBg, borderColor: borderCol, flex: 1 },
            ]}
          >
            <MaterialIcons name="search" size={18} color={textSecondary} />
            <TextInput
              value={searchQuery}
              onChangeText={setSearchQuery}
              placeholder="Buscar manual, guía, tabla o archivo..."
              placeholderTextColor={textSecondary}
              style={[
                styles.searchInput,
                { color: textPrimary, fontFamily: F.medium },
              ]}
            />
            {hasSearch && (
              <TouchableOpacity
                onPress={() => setSearchQuery('')}
                style={{ padding: 4 }}
                activeOpacity={0.7}
              >
                <MaterialIcons name="close" size={16} color={textSecondary} />
              </TouchableOpacity>
            )}
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}>
              {(Object.keys(DOC_AUDIENCE_META) as DocAudience[]).map((aud) => {
                const meta = DOC_AUDIENCE_META[aud];
                const isSel = selectedAudience === aud;
                return (
                  <TouchableOpacity
                    key={aud}
                    onPress={() => setSelectedAudience(aud)}
                    style={[
                      styles.audienceChip,
                      {
                        backgroundColor: isSel ? accentPrimary : subSurfaceBg,
                        borderColor: isSel ? accentPrimary : borderCol,
                      },
                    ]}
                    activeOpacity={0.8}
                  >
                    <MaterialIcons
                      name={meta.icon as any}
                      size={14}
                      color={isSel ? onAccent : textSecondary}
                    />
                    <Text
                      style={{
                        fontFamily: isSel ? F.bold : F.semibold,
                        fontSize: 11.5,
                        color: isSel ? onAccent : textPrimary,
                      }}
                    >
                      {meta.label}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>
          </ScrollView>
        </View>
      </View>

      {/* ============================================================ */}
      {/* DOWNLOADABLE PDF PACKAGES & HARDWARE MANUALS (OVERVIEW) */}
      {/* ============================================================ */}
      {!hasSearch && activeBook === 'overview' && (
        <View style={{ gap: 12 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
            <View>
              <Text style={{ fontFamily: F.extrabold, fontSize: 17, color: textPrimary }}>
                Centro de Descargas PDF y Manuales del Sistema
              </Text>
              <Text style={{ fontFamily: F.regular, fontSize: 12.5, color: textSecondary }}>
                Exporta cualquier libro en A4 inmediatamente o descarga los manuales OEM y PDFs compilados del proyecto.
              </Text>
            </View>
          </View>

          <View
            style={getWebGridStyle(
              getResponsiveColumns(width, {
                mobile: 1,
                tablet: 2,
                desktop: 3,
                desktopBreakpoint: 1260,
              }),
              14
            )}
          >
            {DOC_DOWNLOAD_CATALOG.map((pkg) => (
              <View
                key={pkg.id}
                style={[
                  styles.downloadCard,
                  {
                    backgroundColor: cardBg,
                    borderColor: borderCol,
                    width: '100%',
                  },
                ]}
              >
                <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 10 }}>
                  <View
                    style={[
                      styles.pkgIconBox,
                      { backgroundColor: `${pkg.accentColor}18` },
                    ]}
                  >
                    <MaterialIcons name={pkg.icon as any} size={22} color={pkg.accentColor} />
                  </View>
                  <View
                    style={[
                      styles.statusBadge,
                      {
                        backgroundColor: pkg.pdfReady
                          ? isDark
                            ? 'rgba(16, 185, 129, 0.16)'
                            : '#ECFDF5'
                          : isDark
                          ? 'rgba(56, 189, 248, 0.14)'
                          : '#F0F9FF',
                      },
                    ]}
                  >
                    <Text
                      style={{
                        fontFamily: F.bold,
                        fontSize: 10,
                        color: pkg.pdfReady ? '#10B981' : accentPrimary,
                      }}
                    >
                      {pkg.version}
                    </Text>
                  </View>
                </View>

                <View style={{ gap: 4, marginTop: 10 }}>
                  <Text style={{ fontFamily: F.bold, fontSize: 14.5, color: textPrimary }}>
                    {pkg.title}
                  </Text>
                  <Text style={{ fontFamily: F.regular, fontSize: 12, lineHeight: 18, color: textSecondary }}>
                    {pkg.subtitle}
                  </Text>
                </View>

                <View style={{ gap: 4, marginTop: 10 }}>
                  {pkg.highlights.map((h, i) => (
                    <View key={i} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                      <MaterialIcons
                        name="check"
                        size={14}
                        color={pkg.accentColor}
                        style={{ marginTop: 2 }}
                      />
                      <Text style={{ fontFamily: F.medium, fontSize: 11.5, color: textPrimary, flex: 1 }}>
                        {h}
                      </Text>
                    </View>
                  ))}
                </View>

                <View
                  style={[
                    styles.pkgFooter,
                    { borderTopColor: borderCol },
                  ]}
                >
                  <Text style={{ fontFamily: F.semibold, fontSize: 10.5, color: textSecondary }}>
                    {pkg.pdfStatusLabel}
                  </Text>

                  <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap', marginTop: 8 }}>
                    {pkg.printableBook && (
                      <TouchableOpacity
                        onPress={() => handleDownloadPackage(pkg, 'print')}
                        style={[styles.pkgBtn, { backgroundColor: accentPrimary }]}
                        activeOpacity={0.85}
                      >
                        <MaterialIcons name="picture-as-pdf" size={15} color={onAccent} />
                        <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: onAccent }}>
                          Guardar PDF (A4)
                        </Text>
                      </TouchableOpacity>
                    )}

                    {pkg.printableBook && (
                      <TouchableOpacity
                        onPress={() => {
                          if (pkg.printableBook === 'all') {
                            handleSelectBook('manuals');
                          } else {
                            handleSelectBook(pkg.printableBook!);
                          }
                        }}
                        style={[
                          styles.pkgBtn,
                          { backgroundColor: subSurfaceBg, borderColor: borderCol, borderWidth: 1 },
                        ]}
                        activeOpacity={0.8}
                      >
                        <MaterialIcons name="chrome-reader-mode" size={15} color={textPrimary} />
                        <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: textPrimary }}>
                          Leer aquí
                        </Text>
                      </TouchableOpacity>
                    )}

                    {pkg.pdfReady && pkg.staticPdfPath && (
                      <>
                        <TouchableOpacity
                          onPress={() => handleDownloadPackage(pkg, 'open')}
                          style={[styles.pkgBtn, { backgroundColor: pkg.accentColor }]}
                          activeOpacity={0.85}
                        >
                          <MaterialIcons name="open-in-new" size={15} color="#FFFFFF" />
                          <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: '#FFFFFF' }}>
                            Abrir PDF
                          </Text>
                        </TouchableOpacity>
                        <TouchableOpacity
                          onPress={() => handleDownloadPackage(pkg, 'download')}
                          style={[
                            styles.pkgBtn,
                            { backgroundColor: subSurfaceBg, borderColor: borderCol, borderWidth: 1 },
                          ]}
                          activeOpacity={0.8}
                        >
                          <MaterialIcons name="download" size={15} color={textPrimary} />
                          <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: textPrimary }}>
                            Descargar
                          </Text>
                        </TouchableOpacity>
                      </>
                    )}
                  </View>
                </View>
              </View>
            ))}
          </View>
        </View>
      )}

      {/* ============================================================ */}
      {/* CHANGELOG & SYNC MATRIX (WHEN IN CHANGELOG BOOK) */}
      {/* ============================================================ */}
      {!hasSearch && activeBook === 'changelog' && (
        <View style={{ gap: 14 }}>
          {/* Live State Inspection Card */}
          <View style={[styles.cardPanel, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <MaterialIcons name="analytics" size={19} color={accentPrimary} />
              <Text style={{ fontFamily: F.bold, fontSize: 15, color: textPrimary }}>
                Estado Actual Sincronizado en Vivo (Runtime)
              </Text>
            </View>
            <View
              style={getWebGridStyle(
                getResponsiveColumns(width, {
                  mobile: 1,
                  tablet: 2,
                  desktop: 4,
                  desktopBreakpoint: 1180,
                }),
                10
              )}
            >
              {[
                { label: 'Plantas Eléctricas', val: generators.length, detail: `${horometerLogs.length} horómetros · ${outages.length} cortes · ${services.length} servicios` },
                { label: 'Flota Vehicular', val: vehicles.length, detail: `${vehicleServices.length} servicios/cargas · ${vehicleOdometerLogs.length} odómetros · ${vehicleDocuments.length} papeles` },
                { label: 'Inversores Must LP1600', val: inverters.length, detail: `${batteryReports.length} reportes diarios de % SoC` },
                { label: 'Organización y Usuarios', val: appUsers.length, detail: `${companies.length} empresas · ${departments.length} departamentos` },
              ].map((stat, i) => (
                <View
                  key={i}
                  style={[
                    styles.runtimeStatBox,
                    {
                      backgroundColor: subSurfaceBg,
                      borderColor: borderCol,
                      width: '100%',
                    },
                  ]}
                >
                  <Text style={{ fontFamily: F.bold, fontSize: 11, color: textSecondary, textTransform: 'uppercase' }}>
                    {stat.label}
                  </Text>
                  <Text
                    style={{
                      fontFamily: F.extrabold,
                      fontSize: 22,
                      color: textPrimary,
                      fontVariant: ['tabular-nums'],
                      marginVertical: 2,
                    }}
                  >
                    {stat.val}
                  </Text>
                  <Text style={{ fontFamily: F.regular, fontSize: 11.5, color: textSecondary }}>
                    {stat.detail}
                  </Text>
                </View>
              ))}
            </View>
          </View>

          {/* Code <-> Docs Sync Matrix */}
          <View style={[styles.cardPanel, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 10 }}>
              <MaterialIcons name="sync-alt" size={19} color="#10B981" />
              <Text style={{ fontFamily: F.bold, fontSize: 15, color: textPrimary }}>
                Matriz de Sincronización Código y Documentación
              </Text>
            </View>
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={true}
              style={[styles.tableOuter, { borderColor: borderCol }]}
            >
              <View style={{ minWidth: 740 }}>
                <View style={[styles.docTableHeader, { backgroundColor: subSurfaceBg, borderBottomColor: borderCol }]}>
                  <Text style={{ flex: 1.3, fontFamily: F.bold, fontSize: 11, color: textSecondary }}>ÁREA DEL PROGRAMA</Text>
                  <Text style={{ flex: 2, fontFamily: F.bold, fontSize: 11, color: textSecondary }}>ARCHIVOS FUENTE</Text>
                  <Text style={{ flex: 1.2, fontFamily: F.bold, fontSize: 11, color: textSecondary }}>CAPÍTULOS</Text>
                  <Text style={{ flex: 1.7, fontFamily: F.bold, fontSize: 11, color: textSecondary }}>CUÁNDO ACTUALIZAR</Text>
                </View>
                {DOC_SYNC_MATRIX.map((row, idx) => (
                  <View
                    key={idx}
                    style={[
                      styles.docTableRow,
                      {
                        borderBottomColor: borderCol,
                        borderBottomWidth: idx === DOC_SYNC_MATRIX.length - 1 ? 0 : 1,
                      },
                    ]}
                  >
                    <Text style={{ flex: 1.3, fontFamily: F.bold, fontSize: 12, color: textPrimary }}>
                      {row.componentOrArea}
                    </Text>
                    <Text style={{ flex: 2, fontFamily: MONO_FONT, fontSize: 11, color: accentPrimary, lineHeight: 17 }}>
                      {row.codePaths.join('\n')}
                    </Text>
                    <Text style={{ flex: 1.2, fontFamily: MONO_FONT, fontSize: 11.5, color: textSecondary }}>
                      {row.docChapterIds.join(', ')}
                    </Text>
                    <Text style={{ flex: 1.7, fontFamily: F.regular, fontSize: 12, color: textSecondary, lineHeight: 18 }}>
                      {row.triggerRule}
                    </Text>
                  </View>
                ))}
              </View>
            </ScrollView>
          </View>

          {/* Version History */}
          <View style={[styles.cardPanel, { backgroundColor: cardBg, borderColor: borderCol }]}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 12 }}>
              <MaterialIcons name="history" size={19} color="#F59E0B" />
              <Text style={{ fontFamily: F.bold, fontSize: 15, color: textPrimary }}>
                Bitácora de Cambios del Sistema (Changelog)
              </Text>
            </View>
            <View style={{ gap: 12 }}>
              {DOC_CHANGELOG.map((entry, idx) => (
                <View
                  key={idx}
                  style={[styles.changelogItem, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
                >
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                      <View style={[styles.metaPill, { backgroundColor: accentPrimary }]}>
                        <Text style={{ fontFamily: F.extrabold, fontSize: 11, color: onAccent }}>
                          {entry.version}
                        </Text>
                      </View>
                      <Text style={{ fontFamily: F.bold, fontSize: 13.5, color: textPrimary }}>
                        {entry.scope}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: F.semibold, fontSize: 11.5, color: textSecondary, fontVariant: ['tabular-nums'] }}>
                      {entry.date}
                    </Text>
                  </View>
                  <Text style={{ fontFamily: F.regular, fontSize: 12.5, color: textPrimary, marginTop: 6, lineHeight: 19 }}>
                    {entry.summary}
                  </Text>
                  <View style={{ gap: 4, marginTop: 8 }}>
                    {entry.changes.map((c, cIdx) => (
                      <View key={cIdx} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 6 }}>
                        <MaterialIcons name="arrow-right" size={16} color={accentPrimary} style={{ marginTop: 1 }} />
                        <Text style={{ fontFamily: F.regular, fontSize: 12, color: textSecondary, flex: 1 }}>
                          {c}
                        </Text>
                      </View>
                    ))}
                  </View>
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 10 }}>
                    {entry.affectedFiles.map((file, fIdx) => (
                      <View key={fIdx} style={[styles.fileChip, { backgroundColor: cardBg, borderColor: borderCol }]}>
                        <Text style={{ fontFamily: MONO_FONT, fontSize: 10.5, color: accentPrimary }}>
                          {file}
                        </Text>
                      </View>
                    ))}
                  </View>
                </View>
              ))}
            </View>
          </View>
        </View>
      )}

      {/* ============================================================ */}
      {/* READER WORKSPACE: CHAPTER INDEX + CALM READING COLUMN */}
      {/* ============================================================ */}
      {visibleChapters.length === 0 ? (
        <View style={[styles.emptyCard, { backgroundColor: cardBg, borderColor: borderCol }]}>
          <MaterialIcons name="search-off" size={38} color={textSecondary} style={{ opacity: 0.6 }} />
          <Text style={{ fontFamily: F.bold, fontSize: 15, color: textPrimary, marginTop: 10 }}>
            Sin resultados para &ldquo;{searchQuery}&rdquo;
          </Text>
          <Text style={{ fontFamily: F.regular, fontSize: 12.5, color: textSecondary, textAlign: 'center', maxWidth: 420, marginTop: 4 }}>
            Prueba con otro término (por ejemplo: Supabase, horómetro, Must LP1600, aaPanel, vehicles, Billetera) o limpia los filtros de audiencia.
          </Text>
          <TouchableOpacity
            onPress={() => {
              setSearchQuery('');
              setSelectedAudience('all');
            }}
            style={[styles.actionBtn, { backgroundColor: accentPrimary, marginTop: 14 }]}
            activeOpacity={0.85}
          >
            <MaterialIcons name="refresh" size={16} color={onAccent} />
            <Text style={{ fontFamily: F.bold, fontSize: 12, color: onAccent }}>
              Restablecer búsqueda
            </Text>
          </TouchableOpacity>
        </View>
      ) : (
        <View
          style={{
            flexDirection: isWideReader ? 'row' : 'column',
            gap: 16,
            alignItems: 'flex-start',
          }}
        >
          {/* CHAPTER INDEX RAIL */}
          {isWideReader ? (
            <View
              style={[
                styles.indexRail,
                { backgroundColor: cardBg, borderColor: borderCol },
              ]}
            >
              <Text
                style={{
                  fontFamily: F.bold,
                  fontSize: 11,
                  color: textSecondary,
                  letterSpacing: 0.8,
                  textTransform: 'uppercase',
                  marginBottom: 10,
                }}
              >
                {hasSearch
                  ? `Resultados (${visibleChapters.length})`
                  : `${DOC_BOOK_META[activeBook].shortLabel} (${visibleChapters.length})`}
              </Text>
              <View style={{ gap: 6 }}>
                {visibleChapters.map((ch) => {
                  const isSel = activeChapter?.id === ch.id;
                  return (
                    <TouchableOpacity
                      key={ch.id}
                      onPress={() => setSelectedChapterId(ch.id)}
                      style={[
                        styles.railItem,
                        {
                          backgroundColor: isSel ? subSurfaceBg : 'transparent',
                          borderColor: isSel ? accentPrimary : 'transparent',
                        },
                      ]}
                      activeOpacity={0.8}
                    >
                      <View
                        style={[
                          styles.codeTag,
                          {
                            backgroundColor: isSel
                              ? accentPrimary
                              : isDark
                              ? 'rgba(255,255,255,0.08)'
                              : 'rgba(15,23,42,0.07)',
                          },
                        ]}
                      >
                        <Text
                          style={{
                            fontFamily: MONO_FONT,
                            fontSize: 10.5,
                            fontWeight: '700',
                            color: isSel ? onAccent : textSecondary,
                          }}
                        >
                          {ch.code}
                        </Text>
                      </View>
                      <View style={{ flex: 1 }}>
                        <Text
                          style={{
                            fontFamily: isSel ? F.bold : F.semibold,
                            fontSize: 12.5,
                            color: isSel ? textPrimary : textSecondary,
                            lineHeight: 17,
                          }}
                          numberOfLines={2}
                        >
                          {ch.title}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ width: '100%' }}>
              <View style={{ flexDirection: 'row', gap: 8 }}>
                {visibleChapters.map((ch) => {
                  const isSel = activeChapter?.id === ch.id;
                  return (
                    <TouchableOpacity
                      key={ch.id}
                      onPress={() => setSelectedChapterId(ch.id)}
                      style={[
                        styles.mobileChapterChip,
                        {
                          backgroundColor: isSel ? accentPrimary : cardBg,
                          borderColor: isSel ? accentPrimary : borderCol,
                        },
                      ]}
                      activeOpacity={0.85}
                    >
                      <Text
                        style={{
                          fontFamily: MONO_FONT,
                          fontSize: 11,
                          color: isSel ? onAccent : accentPrimary,
                        }}
                      >
                        {ch.code}
                      </Text>
                      <Text
                        style={{
                          fontFamily: isSel ? F.bold : F.semibold,
                          fontSize: 12,
                          color: isSel ? onAccent : textPrimary,
                        }}
                      >
                        {ch.title}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </ScrollView>
          )}

          {/* CALM READING COLUMN */}
          {activeChapter && (
            <View
              style={[
                styles.readingPane,
                { backgroundColor: cardBg, borderColor: borderCol },
              ]}
            >
              <View style={styles.readingColumnInner}>
                {/* Chapter Header */}
                <View style={[styles.chapterHead, { borderBottomColor: borderCol }]}>
                  <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <View style={[styles.metaPill, { backgroundColor: accentPrimary }]}>
                        <Text style={{ fontFamily: MONO_FONT, fontSize: 11, fontWeight: '700', color: onAccent }}>
                          {activeChapter.code}
                        </Text>
                      </View>
                      <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: textSecondary, textTransform: 'uppercase' }}>
                        {DOC_BOOK_META[activeChapter.book].label}
                      </Text>
                    </View>
                    <Text style={{ fontFamily: F.medium, fontSize: 11.5, color: textSecondary, fontVariant: ['tabular-nums'] }}>
                      Revisión {activeChapter.lastUpdated}
                    </Text>
                  </View>

                  <Text
                    style={{
                      fontFamily: F.extrabold,
                      fontSize: isMobile ? 20 : 24,
                      color: textPrimary,
                      marginTop: 10,
                      lineHeight: isMobile ? 26 : 31,
                    }}
                  >
                    {activeChapter.title}
                  </Text>
                  <Text
                    style={{
                      fontFamily: F.regular,
                      fontSize: 13.5,
                      color: textSecondary,
                      marginTop: 6,
                      lineHeight: 20,
                    }}
                  >
                    {activeChapter.subtitle}
                  </Text>

                  {/* Source Files & Quick Module Jumps */}
                  <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 12 }}>
                    {activeChapter.sourceFiles.map((file, idx) => (
                      <View
                        key={idx}
                        style={[styles.fileChip, { backgroundColor: subSurfaceBg, borderColor: borderCol }]}
                      >
                        <MaterialIcons name="description" size={12} color={accentPrimary} />
                        <Text style={{ fontFamily: MONO_FONT, fontSize: 10.8, color: textPrimary }}>
                          {file}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {activeChapter.relatedTabs && activeChapter.relatedTabs.length > 0 && onNavigateTab && (
                    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
                      {activeChapter.relatedTabs.map((rt) => (
                        <TouchableOpacity
                          key={rt.id}
                          onPress={() => onNavigateTab(rt.id)}
                          style={[
                            styles.inlineJumpBtn,
                            { backgroundColor: subSurfaceBg, borderColor: borderCol },
                          ]}
                          activeOpacity={0.8}
                        >
                          <MaterialIcons name="launch" size={14} color={accentPrimary} />
                          <Text style={{ fontFamily: F.bold, fontSize: 11.5, color: accentPrimary }}>
                            Abrir {rt.label}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  )}
                </View>

                {/* Chapter Content Blocks */}
                <View style={{ gap: 20, marginTop: 18 }}>
                  {activeChapter.blocks.map((block, bIdx) =>
                    renderBlock(block, bIdx, activeChapter.id)
                  )}
                </View>

                {/* Prev / Next Chapter Footer */}
                <View
                  style={[
                    styles.chapterFooterNav,
                    { borderTopColor: borderCol },
                  ]}
                >
                  {activeChapterIndex > 0 ? (
                    <TouchableOpacity
                      onPress={() => setSelectedChapterId(visibleChapters[activeChapterIndex - 1].id)}
                      style={[
                        styles.footerNavBtn,
                        { backgroundColor: subSurfaceBg, borderColor: borderCol },
                      ]}
                      activeOpacity={0.8}
                    >
                      <MaterialIcons name="arrow-back" size={16} color={textPrimary} />
                      <View>
                        <Text style={{ fontFamily: F.semibold, fontSize: 10.5, color: textSecondary }}>
                          Anterior
                        </Text>
                        <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary }}>
                          {visibleChapters[activeChapterIndex - 1].code} ·{' '}
                          {visibleChapters[activeChapterIndex - 1].title}
                        </Text>
                      </View>
                    </TouchableOpacity>
                  ) : (
                    <View />
                  )}

                  {activeChapterIndex >= 0 && activeChapterIndex < visibleChapters.length - 1 ? (
                    <TouchableOpacity
                      onPress={() => setSelectedChapterId(visibleChapters[activeChapterIndex + 1].id)}
                      style={[
                        styles.footerNavBtn,
                        { backgroundColor: subSurfaceBg, borderColor: borderCol },
                      ]}
                      activeOpacity={0.8}
                    >
                      <View style={{ alignItems: 'flex-end' }}>
                        <Text style={{ fontFamily: F.semibold, fontSize: 10.5, color: textSecondary }}>
                          Siguiente
                        </Text>
                        <Text style={{ fontFamily: F.bold, fontSize: 12, color: textPrimary }}>
                          {visibleChapters[activeChapterIndex + 1].code} ·{' '}
                          {visibleChapters[activeChapterIndex + 1].title}
                        </Text>
                      </View>
                      <MaterialIcons name="arrow-forward" size={16} color={textPrimary} />
                    </TouchableOpacity>
                  ) : (
                    <View />
                  )}
                </View>
              </View>
            </View>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  heroCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
    gap: 14,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
  },
  actionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 7,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: 10,
  },
  liveStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 16,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  liveItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  controlsCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
    gap: 12,
  },
  bookTab: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  countBadge: {
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 10,
  },
  searchWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 42,
    paddingHorizontal: 12,
    borderRadius: 10,
    borderWidth: 1,
  },
  searchInput: {
    flex: 1,
    fontSize: 13,
    paddingVertical: 8,
  },
  audienceChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1,
  },
  downloadsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 14,
  },
  downloadCard: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 16,
    justifyContent: 'space-between',
  },
  pkgIconBox: {
    width: 42,
    height: 42,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusBadge: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
  },
  pkgFooter: {
    marginTop: 14,
    paddingTop: 12,
    borderTopWidth: 1,
  },
  pkgBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 38,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 8,
  },
  cardPanel: {
    borderRadius: 14,
    borderWidth: 1,
    padding: 18,
  },
  runtimeStatBox: {
    flex: 1,
    borderRadius: 10,
    borderWidth: 1,
    padding: 12,
  },
  changelogItem: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  indexRail: {
    width: 280,
    borderRadius: 14,
    borderWidth: 1,
    padding: 14,
  },
  railItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 10,
    paddingVertical: 9,
    borderRadius: 10,
    borderWidth: 1,
  },
  codeTag: {
    minWidth: 34,
    paddingHorizontal: 6,
    paddingVertical: 3,
    borderRadius: 6,
    alignItems: 'center',
  },
  mobileChapterChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    minHeight: 40,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    borderWidth: 1,
  },
  readingPane: {
    flex: 1,
    width: '100%',
    borderRadius: 16,
    borderWidth: 1,
    padding: 20,
  },
  readingColumnInner: {
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
  },
  chapterHead: {
    paddingBottom: 16,
    borderBottomWidth: 1,
  },
  fileChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    borderWidth: 1,
  },
  inlineJumpBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    minHeight: 34,
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 8,
    borderWidth: 1,
    alignSelf: 'flex-start',
  },
  blockWrap: {
    gap: 8,
  },
  blockTitle: {
    fontSize: 15,
    marginTop: 4,
  },
  proseText: {
    fontSize: 13.5,
    lineHeight: 22,
  },
  kvCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  kvRow: {
    gap: 8,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  tableOuter: {
    borderRadius: 12,
    borderWidth: 1,
  },
  docTableHeader: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderBottomWidth: 1,
  },
  docTableRow: {
    flexDirection: 'row',
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 11,
    alignItems: 'flex-start',
  },
  codeCard: {
    borderRadius: 12,
    borderWidth: 1,
    overflow: 'hidden',
  },
  codeHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: 'rgba(255,255,255,0.08)',
  },
  copyBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: 9,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: 'rgba(255,255,255,0.08)',
  },
  codeText: {
    color: '#E2E8F0',
    fontSize: 12,
    lineHeight: 19,
    padding: 14,
  },
  diagramCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  calloutCard: {
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  stepRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 12,
    borderRadius: 12,
    borderWidth: 1,
    padding: 14,
  },
  stepBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 1,
  },
  checklistRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    paddingHorizontal: 14,
    paddingVertical: 11,
  },
  chapterFooterNav: {
    marginTop: 28,
    paddingTop: 16,
    borderTopWidth: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    flexWrap: 'wrap',
    gap: 10,
  },
  footerNavBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 46,
    paddingHorizontal: 14,
    paddingVertical: 10,
    borderRadius: 10,
    borderWidth: 1,
  },
  emptyCard: {
    borderRadius: 16,
    borderWidth: 1,
    padding: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
