import { useEffect, useMemo, useState } from 'react';
import { Check, Pencil, Plus, RotateCcw, Trash2 } from 'lucide-react';
import type {
  DateFormatOption,
  EmptySectionBehavior,
  FlightCleaningEntry,
  ReportTemplate,
  StartFinishMeta,
  UnifiedBotTemplates,
} from '../types/report';
import {
  DEFAULT_UNIFIED_BOT_TEMPLATES,
  extractTemplateVariables,
  formatReportDate,
  formatReportTime,
  getUnifiedBotTemplates,
  humanizeVariableKey,
  isUnifiedFlightsMode,
  renderCleaningFlightsReport,
  renderStartFinishReports,
} from '../lib/templateEngine';

export type EditableBotTab = 'bot1' | 'bot2' | 'bot3';

interface TemplateManagerViewProps {
  templates: ReportTemplate[];
  activeTemplateId: string;
  initialBotTab?: EditableBotTab;
  flightEntries: FlightCleaningEntry[];
  emptySectionBehavior: EmptySectionBehavior;
  startFinishMeta: StartFinishMeta;
  onSelectTemplate: (id: string) => void;
  onUpdateTemplate: (updated: ReportTemplate) => void;
  onCreateTemplate: (template: ReportTemplate) => void;
  onDeleteTemplate: (id: string) => void;
}

const DATE_FORMAT_OPTIONS: Array<{ value: DateFormatOption; label: string }> = [
  { value: 'id_long', label: 'Lengkap (Senin, 1 Desember 2026)' },
  { value: 'id_short', label: 'Ringkas (1 Des 2026)' },
  { value: 'ddmmyyyy', label: 'Numerik (01/12/2026)' },
  { value: 'iso', label: 'ISO (2026-12-01)' },
];

const BOT1_MAIN_VARS = ['date', 'sections'] as const;
const BOT1_ITEM_VARS = ['no', 'registrasi', 'flight', 'time_start', 'time_finish'] as const;
const BOT2_START_VARS = [
  'date',
  'sapaan',
  'tim_tujuan',
  'registrasi',
  'flight',
  'parking_stand',
  'job',
  'vacuum',
  'time_start',
  'status',
] as const;
const BOT3_FINISH_VARS = [
  'date',
  'sapaan',
  'tim_tujuan',
  'registrasi',
  'flight',
  'parking_stand',
  'job',
  'vacuum',
  'time_start',
  'time_finish',
  'status',
] as const;

const SAMPLE_PREVIEW_FLIGHTS: FlightCleaningEntry[] = [
  {
    id: 'sample-qg-1',
    airlineGroup: 'QG',
    registrasi: 'PK-GQM',
    flightNumber: 'QG986',
    parkingStand: '4',
    jobType: 'Daily Interior Cleaning',
    vacuumType: 'Dry Vacuuming',
    timeStart: '20:20',
    timeFinish: '21:05',
    status: 'Closed',
  },
  {
    id: 'sample-ga-1',
    airlineGroup: 'GA',
    registrasi: 'PK-GMW',
    flightNumber: 'GA112',
    parkingStand: '6',
    jobType: 'Interior Cleaning',
    vacuumType: 'Dry Vacuuming',
    timeStart: '20:30',
    timeFinish: '21:30',
    status: 'Closed',
  },
];

export function TemplateManagerView({
  templates,
  activeTemplateId,
  initialBotTab = 'bot1',
  flightEntries,
  emptySectionBehavior,
  startFinishMeta,
  onSelectTemplate,
  onUpdateTemplate,
  onCreateTemplate,
  onDeleteTemplate,
}: TemplateManagerViewProps) {
  const activeTemplate =
    templates.find((t) => t.id === activeTemplateId) ?? templates[0];

  const [activeBotTab, setActiveBotTab] = useState<EditableBotTab>(initialBotTab);
  const [newVarName, setNewVarName] = useState('');
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setActiveBotTab(initialBotTab);
  }, [initialBotTab]);

  const isUnifiedMode = isUnifiedFlightsMode(activeTemplate.mode);
  const botTemplates = getUnifiedBotTemplates(activeTemplate.botTemplates);
  const detectedVars = extractTemplateVariables(activeTemplate.body);
  const sampleNow = new Date();
  const sampleDate = formatReportDate(sampleNow, activeTemplate.dateFormat);

  const previewFlights = useMemo(() => {
    const hasFilledEntry = flightEntries.some(
      (e) => e.registrasi.trim() || e.flightNumber.trim()
    );
    return hasFilledEntry ? flightEntries : SAMPLE_PREVIEW_FLIGHTS;
  }, [flightEntries]);

  const liveBot1Preview = useMemo(() => {
    if (!isUnifiedMode) return '';
    return renderCleaningFlightsReport(
      sampleDate,
      previewFlights,
      emptySectionBehavior,
      botTemplates
    ).text;
  }, [isUnifiedMode, sampleDate, previewFlights, emptySectionBehavior, botTemplates]);

  const liveStartFinishPreview = useMemo(() => {
    if (!isUnifiedMode) return null;
    return renderStartFinishReports({
      dateValue: sampleDate,
      entries: previewFlights.slice(0, 1),
      greeting: startFinishMeta.greeting,
      recipientTeam: startFinishMeta.recipientTeam,
      timeZoneLabel: activeTemplate.timeZoneLabel || 'WIB',
      botTemplates,
    });
  }, [
    isUnifiedMode,
    sampleDate,
    previewFlights,
    startFinishMeta.greeting,
    startFinishMeta.recipientTeam,
    activeTemplate.timeZoneLabel,
    botTemplates,
  ]);

  const triggerSavedFeedback = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1600);
  };

  const handleFieldPatch = (patch: Partial<ReportTemplate>) => {
    onUpdateTemplate({
      ...activeTemplate,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
    triggerSavedFeedback();
  };

  const handleBotTemplatePatch = (patch: Partial<UnifiedBotTemplates>) => {
    const merged: UnifiedBotTemplates = {
      ...botTemplates,
      ...patch,
    };
    handleFieldPatch({
      botTemplates: merged,
      body: merged.bot1Cleaning,
    });
  };

  const handleAppendBotPlaceholder = (
    field: keyof UnifiedBotTemplates,
    varKey: string
  ) => {
    const current = botTemplates[field];
    const token = `{{${varKey}}}`;
    const spacer = current.endsWith(' ') || current.endsWith('\n') || !current ? '' : ' ';
    handleBotTemplatePatch({ [field]: `${current}${spacer}${token}` });
  };

  const handleResetActiveBotTab = () => {
    if (activeBotTab === 'bot1') {
      handleBotTemplatePatch({
        bot1Cleaning: DEFAULT_UNIFIED_BOT_TEMPLATES.bot1Cleaning,
        bot1QgHeader: DEFAULT_UNIFIED_BOT_TEMPLATES.bot1QgHeader,
        bot1GaHeader: DEFAULT_UNIFIED_BOT_TEMPLATES.bot1GaHeader,
        bot1FlightItem: DEFAULT_UNIFIED_BOT_TEMPLATES.bot1FlightItem,
        bot1FlightCancelItem: DEFAULT_UNIFIED_BOT_TEMPLATES.bot1FlightCancelItem,
      });
    } else if (activeBotTab === 'bot2') {
      handleBotTemplatePatch({
        bot2Start: DEFAULT_UNIFIED_BOT_TEMPLATES.bot2Start,
      });
    } else {
      handleBotTemplatePatch({
        bot3Finish: DEFAULT_UNIFIED_BOT_TEMPLATES.bot3Finish,
      });
    }
  };

  const handleInsertVariable = (rawKey: string) => {
    const cleanKey = rawKey
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')
      .replace(/[^a-z0-9_]/g, '');

    if (!cleanKey) return;

    const token = `{{${cleanKey}}}`;
    const updatedBody = activeTemplate.body.endsWith('\n')
      ? `${activeTemplate.body}• ${humanizeVariableKey(cleanKey)} : ${token}`
      : `${activeTemplate.body}\n• ${humanizeVariableKey(cleanKey)} : ${token}`;

    const nextFields = { ...activeTemplate.fields };
    if (!nextFields[cleanKey]) {
      nextFields[cleanKey] = {
        key: cleanKey,
        label: humanizeVariableKey(cleanKey),
        placeholder: `Masukkan ${humanizeVariableKey(cleanKey).toLowerCase()}`,
        defaultValue: '',
      };
    }

    handleFieldPatch({ body: updatedBody, fields: nextFields });
    setNewVarName('');
  };

  const handleCreateNewTemplate = () => {
    const id = `tpl-${Date.now()}`;
    const created: ReportTemplate = {
      id,
      name: 'Template Laporan Baru',
      category: 'Umum',
      description: 'Format laporan harian kustom sesuai kebutuhan tim Anda.',
      dateFormat: 'id_long',
      timeZoneLabel: 'WIB',
      body: `*LAPORAN HARIAN*
Tanggal : {{tanggal}}
Waktu   : {{waktu}}
Pelapor : {{pelapor}}

• Data Utama : {{data_utama}}
• Catatan    : {{catatan}}`,
      fields: {
        tanggal: { key: 'tanggal', label: 'Tanggal', placeholder: 'Otomatis', defaultValue: '', isSystem: true },
        waktu: { key: 'waktu', label: 'Waktu', placeholder: 'Otomatis', defaultValue: '', isSystem: true },
        pelapor: { key: 'pelapor', label: 'Nama Pelapor', placeholder: 'Nama Anda', defaultValue: '' },
        data_utama: { key: 'data_utama', label: 'Data Utama', placeholder: 'Isi angka / progres hari ini', defaultValue: '' },
        catatan: { key: 'catatan', label: 'Catatan', placeholder: 'Keterangan tambahan', defaultValue: 'Nihil', multiline: true },
      },
      updatedAt: new Date().toISOString(),
    };
    onCreateTemplate(created);
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
      {/* Left: Template List + Direct Bot 1/2/3 Navigation */}
      <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">Daftar Format Laporan</h2>
          <button
            type="button"
            onClick={handleCreateNewTemplate}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            Buat Baru
          </button>
        </div>

        <div className="divide-y divide-slate-200 border-t border-slate-200">
          {templates.map((tpl) => {
            const isSelected = tpl.id === activeTemplate.id;
            const isTplUnified = isUnifiedFlightsMode(tpl.mode);
            const varCount = extractTemplateVariables(tpl.body).length;
            return (
              <div
                key={tpl.id}
                className={`py-3 px-2.5 -mx-2.5 rounded-lg transition-colors space-y-2 ${
                  isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => onSelectTemplate(tpl.id)}
                    className="text-left flex-1 min-w-0"
                  >
                    <div
                      className={`text-sm font-semibold truncate ${
                        isSelected ? 'text-emerald-900' : 'text-slate-900'
                      }`}
                    >
                      {tpl.name}
                    </div>
                    <div className="text-xs text-slate-500 mt-0.5">
                      {isTplUnified ? (
                        <span>{tpl.category} · 3 Bot (Cleaning, Start, Finish)</span>
                      ) : (
                        <>
                          {tpl.category} · <span className="tabular-nums">{varCount}</span> variabel
                        </>
                      )}
                    </div>
                  </button>
                  {templates.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteTemplate(tpl.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                      aria-label={`Hapus template ${tpl.name}`}
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {isTplUnified && (
                  <div className="pl-2 border-l border-emerald-200 space-y-1">
                    {(
                      [
                        { id: 'bot1', label: 'Bot 1 · Cleaning Report' },
                        { id: 'bot2', label: 'Bot 2 · Start Report' },
                        { id: 'bot3', label: 'Bot 3 · Finish Report' },
                      ] as const
                    ).map((bot) => {
                      const activeSub = isSelected && activeBotTab === bot.id;
                      return (
                        <button
                          key={bot.id}
                          type="button"
                          onClick={() => {
                            onSelectTemplate(tpl.id);
                            setActiveBotTab(bot.id);
                          }}
                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-md text-xs transition-colors text-left ${
                            activeSub
                              ? 'bg-white text-emerald-900 font-semibold border border-emerald-200'
                              : 'text-slate-600 hover:bg-white/80 hover:text-slate-900'
                          }`}
                        >
                          <span className="truncate">{bot.label}</span>
                          <Pencil className="w-3 h-3 shrink-0 opacity-70" />
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Right: Template Editor */}
      <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
        <div className="flex items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">Editor Format &amp; Variabel</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              {isUnifiedMode
                ? 'Edit langsung struktur pesan Bot 1, Bot 2, dan Bot 3. Setiap perubahan langsung tersimpan dan diterapkan di halaman Kirim Laporan.'
                : 'Gunakan tanda {{nama_variabel}} untuk bagian yang berubah setiap hari.'}
            </p>
          </div>
          {savedNotice && (
            <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 whitespace-nowrap shrink-0">
              <Check className="w-3.5 h-3.5" />
              Tersimpan otomatis
            </span>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="tpl-name" className="text-xs font-semibold text-slate-700">
              Nama Template
            </label>
            <input
              id="tpl-name"
              type="text"
              value={activeTemplate.name}
              onChange={(e) => handleFieldPatch({ name: e.target.value })}
              className="w-full px-3.5 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>
          <div className="space-y-1.5">
            <label htmlFor="tpl-category" className="text-xs font-semibold text-slate-700">
              Kategori / Divisi
            </label>
            <input
              id="tpl-category"
              type="text"
              value={activeTemplate.category}
              onChange={(e) => handleFieldPatch({ category: e.target.value })}
              className="w-full px-3.5 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tpl-date-format" className="text-xs font-semibold text-slate-700">
              Format Tanggal Otomatis
            </label>
            <select
              id="tpl-date-format"
              value={activeTemplate.dateFormat}
              onChange={(e) =>
                handleFieldPatch({ dateFormat: e.target.value as DateFormatOption })
              }
              className="w-full px-3.5 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            >
              {DATE_FORMAT_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              Contoh: {sampleDate}
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="tpl-tz" className="text-xs font-semibold text-slate-700">
              Label Zona Waktu
            </label>
            <input
              id="tpl-tz"
              type="text"
              value={activeTemplate.timeZoneLabel}
              onChange={(e) => handleFieldPatch({ timeZoneLabel: e.target.value })}
              placeholder="WIB / WITA / WIT"
              className="w-full px-3.5 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <div className="text-[11px] text-slate-500 font-mono tabular-nums">
              Contoh: {formatReportTime(sampleNow, activeTemplate.timeZoneLabel)}
            </div>
          </div>
        </div>

        {isUnifiedMode ? (
          <div className="space-y-5 pt-2 border-t border-slate-200">
            {/* Bot 1 / 2 / 3 Tab Bar + Reset */}
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="grid grid-cols-3 gap-1 p-1 bg-slate-100 rounded-lg">
                {(
                  [
                    { id: 'bot1', label: 'Bot 1 · Cleaning' },
                    { id: 'bot2', label: 'Bot 2 · Start' },
                    { id: 'bot3', label: 'Bot 3 · Finish' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setActiveBotTab(tab.id)}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap ${
                      activeBotTab === tab.id
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                onClick={handleResetActiveBotTab}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                Kembalikan Bawaan
              </button>
            </div>

            {/* BOT 1 EDITOR */}
            {activeBotTab === 'bot1' && (
              <div className="space-y-5">
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label htmlFor="bot1-main-editor" className="text-xs font-semibold text-slate-700">
                      Struktur Pesan Bot 1 · Cleaning Report
                    </label>
                    <div className="flex flex-wrap items-center gap-1.5">
                      {BOT1_MAIN_VARS.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => handleAppendBotPlaceholder('bot1Cleaning', v)}
                          className="px-2 py-1 text-[11px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded transition-colors"
                        >
                          +{`{{${v}}}`}
                        </button>
                      ))}
                    </div>
                  </div>
                  <textarea
                    id="bot1-main-editor"
                    rows={8}
                    value={botTemplates.bot1Cleaning}
                    onChange={(e) => handleBotTemplatePatch({ bot1Cleaning: e.target.value })}
                    className="w-full px-4 py-3 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 leading-relaxed"
                  />
                  <div className="text-[11px] text-slate-500">
                    Variabel <code className="font-mono text-slate-700">{'{{sections}}'}</code> otomatis menampilkan daftar pesawat QG dan GA sesuai jumlah penerbangan hari ini.
                  </div>
                </div>

                {/* Sub-editors for QG/GA headers & item layout */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-3 border-t border-slate-200">
                  <div className="space-y-1.5">
                    <label htmlFor="bot1-qg-header" className="text-xs font-semibold text-slate-700">
                      Judul Bagian QG
                    </label>
                    <textarea
                      id="bot1-qg-header"
                      rows={2}
                      value={botTemplates.bot1QgHeader}
                      onChange={(e) => handleBotTemplatePatch({ bot1QgHeader: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="bot1-ga-header" className="text-xs font-semibold text-slate-700">
                      Judul Bagian GA
                    </label>
                    <textarea
                      id="bot1-ga-header"
                      rows={2}
                      value={botTemplates.bot1GaHeader}
                      onChange={(e) => handleBotTemplatePatch({ bot1GaHeader: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="bot1-flight-item" className="text-xs font-semibold text-slate-700">
                        Format Tiap Pesawat (Closed)
                      </label>
                    </div>
                    <textarea
                      id="bot1-flight-item"
                      rows={3}
                      value={botTemplates.bot1FlightItem}
                      onChange={(e) => handleBotTemplatePatch({ bot1FlightItem: e.target.value })}
                      className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <div className="flex flex-wrap gap-1">
                      {BOT1_ITEM_VARS.map((v) => (
                        <button
                          key={v}
                          type="button"
                          onClick={() => handleAppendBotPlaceholder('bot1FlightItem', v)}
                          className="px-1.5 py-0.5 text-[10px] font-mono text-slate-700 bg-slate-100 hover:bg-slate-200 rounded transition-colors"
                        >
                          +{`{{${v}}}`}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="bot1-flight-cancel" className="text-xs font-semibold text-slate-700">
                      Format Tiap Pesawat (Cancel)
                    </label>
                    <textarea
                      id="bot1-flight-cancel"
                      rows={3}
                      value={botTemplates.bot1FlightCancelItem}
                      onChange={(e) =>
                        handleBotTemplatePatch({ bot1FlightCancelItem: e.target.value })
                      }
                      className="w-full px-3 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                    <div className="text-[11px] text-slate-500">
                      Variabel tersedia: <code className="font-mono">{'{{no}}'}</code>, <code className="font-mono">{'{{registrasi}}'}</code>, <code className="font-mono">{'{{flight}}'}</code>.
                    </div>
                  </div>
                </div>

                {/* Live Preview Bot 1 */}
                <div className="space-y-1.5 pt-2 border-t border-slate-200">
                  <div className="text-xs font-semibold text-slate-700">
                    Pratinjau Langsung Bot 1 · Cleaning Report
                  </div>
                  <pre className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed max-h-[260px] overflow-y-auto">
                    {liveBot1Preview}
                  </pre>
                </div>
              </div>
            )}

            {/* BOT 2 EDITOR */}
            {activeBotTab === 'bot2' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="bot2-start-editor" className="text-xs font-semibold text-slate-700 block">
                    Struktur Pesan Bot 2 · Start Report (Per Pesawat)
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {BOT2_START_VARS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => handleAppendBotPlaceholder('bot2Start', v)}
                        className="px-2 py-1 text-[11px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded transition-colors"
                      >
                        +{`{{${v}}}`}
                      </button>
                    ))}
                  </div>
                  <textarea
                    id="bot2-start-editor"
                    rows={15}
                    value={botTemplates.bot2Start}
                    onChange={(e) => handleBotTemplatePatch({ bot2Start: e.target.value })}
                    className="w-full px-4 py-3 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 leading-relaxed"
                  />
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-200">
                  <div className="text-xs font-semibold text-slate-700">
                    Pratinjau Langsung Bot 2 · Start Report (Contoh 1 Pesawat)
                  </div>
                  <pre className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed max-h-[260px] overflow-y-auto">
                    {liveStartFinishPreview?.startMessages[0]?.report.text ??
                      liveStartFinishPreview?.startReport.text ??
                      ''}
                  </pre>
                </div>
              </div>
            )}

            {/* BOT 3 EDITOR */}
            {activeBotTab === 'bot3' && (
              <div className="space-y-4">
                <div className="space-y-2">
                  <label htmlFor="bot3-finish-editor" className="text-xs font-semibold text-slate-700 block">
                    Struktur Pesan Bot 3 · Finish Report (Per Pesawat)
                  </label>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {BOT3_FINISH_VARS.map((v) => (
                      <button
                        key={v}
                        type="button"
                        onClick={() => handleAppendBotPlaceholder('bot3Finish', v)}
                        className="px-2 py-1 text-[11px] font-mono text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded transition-colors"
                      >
                        +{`{{${v}}}`}
                      </button>
                    ))}
                  </div>
                  <textarea
                    id="bot3-finish-editor"
                    rows={17}
                    value={botTemplates.bot3Finish}
                    onChange={(e) => handleBotTemplatePatch({ bot3Finish: e.target.value })}
                    className="w-full px-4 py-3 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 leading-relaxed"
                  />
                </div>

                <div className="space-y-1.5 pt-2 border-t border-slate-200">
                  <div className="text-xs font-semibold text-slate-700">
                    Pratinjau Langsung Bot 3 · Finish Report (Contoh 1 Pesawat)
                  </div>
                  <pre className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed max-h-[260px] overflow-y-auto">
                    {liveStartFinishPreview?.finishMessages[0]?.report.text ??
                      liveStartFinishPreview?.finishReport.text ??
                      ''}
                  </pre>
                </div>
              </div>
            )}
          </div>
        ) : (
          /* Standard Template Editor (Format 3 & Custom Templates) */
          <div className="space-y-2">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label htmlFor="tpl-body" className="text-xs font-semibold text-slate-700">
                Struktur Teks Laporan
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newVarName}
                  onChange={(e) => setNewVarName(e.target.value)}
                  placeholder="Tambah variabel (misal: total_stok)"
                  className="px-3 py-1.5 text-xs text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  onClick={() => handleInsertVariable(newVarName)}
                  className="px-3 py-1.5 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  Sisipkan Variabel
                </button>
              </div>
            </div>

            <textarea
              id="tpl-body"
              rows={12}
              value={activeTemplate.body}
              onChange={(e) => handleFieldPatch({ body: e.target.value })}
              className="w-full px-4 py-3 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600 leading-relaxed"
            />

            <div className="text-xs text-slate-500">
              Variabel terdeteksi (<span className="tabular-nums">{detectedVars.length}</span>):{' '}
              <span className="font-mono text-slate-700">
                {detectedVars.map((v) => `{{${v}}}`).join(' · ')}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
