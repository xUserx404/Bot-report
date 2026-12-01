import { useState } from 'react';
import {
  AlertTriangle,
  Bookmark,
  BookmarkPlus,
  Calendar,
  Check,
  Clock,
  Copy,
  Download,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Send,
  Sheet,
  Trash2,
  X,
} from 'lucide-react';
import type {
  BotDispatchStage,
  DestinationConfig,
  EmptySectionBehavior,
  FlightCleaningEntry,
  ReportDraft,
  ReportTemplate,
  SheetConnection,
  StartFinishMeta,
} from '../types/report';
import {
  CHANNEL_LABELS,
  formatAutoColonTime,
  formatClockHHMM,
  formatFullFlight,
  formatFullReg,
  getAutoIndonesianGreeting,
  getFieldDefinition,
  isClockFieldVariable,
  isDateVariable,
  isSingleTimeVariable,
  isUnifiedFlightsMode,
  stripFlightPrefix,
  stripRegPrefix,
  type RenderedReportResult,
  type StartFinishRenderedPair,
} from '../lib/templateEngine';

interface ReportComposerViewProps {
  templates: ReportTemplate[];
  activeTemplate: ReportTemplate;
  onSelectTemplate: (templateId: string) => void;
  values: Record<string, string>;
  onChangeValue: (key: string, value: string) => void;
  flightEntries: FlightCleaningEntry[];
  onAddFlightEntry: (airlineGroup: 'QG' | 'GA') => void;
  onUpdateFlightEntry: (id: string, patch: Partial<FlightCleaningEntry>) => void;
  onRemoveFlightEntry: (id: string) => void;
  emptySectionBehavior: EmptySectionBehavior;
  onChangeEmptySectionBehavior: (behavior: EmptySectionBehavior) => void;
  startFinishMeta: StartFinishMeta;
  onChangeStartFinishMeta: (patch: Partial<StartFinishMeta>) => void;
  cleaningRendered: RenderedReportResult;
  startFinishRendered: StartFinishRenderedPair;
  onSyncNowDateTime: () => void;
  onApplyDefaultValues: () => void;
  rendered: RenderedReportResult;
  destinations: DestinationConfig[];
  selectedDestinationId: string;
  onSelectDestination: (destId: string) => void;
  sheetConnection: SheetConnection | null;
  logToSheets: boolean;
  onToggleLogToSheets: (enabled: boolean) => void;
  onPullLatestFromSheets: () => Promise<void>;
  isSyncingSheets: boolean;
  onOpenConfirmModal: (stage?: BotDispatchStage, entryId?: string) => void;
  onEditBotTemplate: (botTab: 'bot1' | 'bot2' | 'bot3') => void;
  draftCount: number;
  activeDraft: ReportDraft | null;
  onSaveNewDraft: (customTitle?: string) => void;
  onUpdateActiveDraft: () => void;
  onDetachActiveDraft: () => void;
  onNavigateToDrafts: () => void;
  onNavigateToSheets: () => void;
  onNavigateToDestinations: () => void;
  previousValues?: Record<string, string>;
  lastSuccessNotice: string | null;
}

export function ReportComposerView({
  templates,
  activeTemplate,
  onSelectTemplate,
  values,
  onChangeValue,
  flightEntries,
  onAddFlightEntry,
  onUpdateFlightEntry,
  onRemoveFlightEntry,
  emptySectionBehavior,
  onChangeEmptySectionBehavior,
  startFinishMeta,
  onChangeStartFinishMeta,
  cleaningRendered,
  startFinishRendered,
  onSyncNowDateTime,
  onApplyDefaultValues,
  rendered,
  destinations,
  selectedDestinationId,
  onSelectDestination,
  sheetConnection,
  logToSheets,
  onToggleLogToSheets,
  onPullLatestFromSheets,
  isSyncingSheets,
  onOpenConfirmModal,
  onEditBotTemplate,
  draftCount,
  activeDraft,
  onSaveNewDraft,
  onUpdateActiveDraft,
  onDetachActiveDraft,
  onNavigateToDrafts,
  onNavigateToSheets,
  onNavigateToDestinations,
  previousValues,
  lastSuccessNotice,
}: ReportComposerViewProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [botFilter, setBotFilter] = useState<'all' | 'cleaning' | 'start' | 'finish'>('all');
  const [saveDraftOpen, setSaveDraftOpen] = useState(false);
  const [draftTitleInput, setDraftTitleInput] = useState('');

  const selectedDestination =
    destinations.find((d) => d.id === selectedDestinationId) ?? destinations[0];

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Fallback ignored if clipboard permission unavailable
    }
  };

  const isUnifiedMode = isUnifiedFlightsMode(activeTemplate.mode);
  const dateVarKey = isUnifiedMode
    ? 'date'
    : rendered.variables.find((v) => isDateVariable(v));
  const timeVarKey = isUnifiedMode
    ? undefined
    : rendered.variables.find((v) => isSingleTimeVariable(v));
  const dataVariables = rendered.variables.filter(
    (v) => v !== dateVarKey && v !== timeVarKey
  );

  const qgEntries = flightEntries.filter((e) => e.airlineGroup === 'QG');
  const gaEntries = flightEntries.filter((e) => e.airlineGroup === 'GA');

  const renderFlightGroup = (
    group: 'QG' | 'GA',
    title: string,
    items: FlightCleaningEntry[]
  ) => (
    <div className="pt-4 border-t border-slate-200 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-slate-900">{title}</h3>
          <div className="text-xs text-slate-500 tabular-nums">
            {items.length} pesawat ({group})
          </div>
        </div>
        <button
          type="button"
          onClick={() => onAddFlightEntry(group)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
        >
          <Plus className="w-3.5 h-3.5" />
          Tambah Pesawat {group}
        </button>
      </div>

      {items.length === 0 ? (
        <div className="px-4 py-3.5 rounded-lg bg-slate-50 border border-dashed border-slate-300 text-xs text-slate-500 flex items-center justify-between gap-3">
          <span>
            Tidak ada penerbangan {group} hari ini (
            {emptySectionBehavior === 'hide'
              ? 'bagian ini otomatis disembunyikan di laporan'
              : 'bagian ini akan tertulis "Nihil"'}
            ).
          </span>
          <button
            type="button"
            onClick={() => onAddFlightEntry(group)}
            className="text-xs font-semibold text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
          >
            + Tambah
          </button>
        </div>
      ) : (
        <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
          {items.map((entry, idx) => {
            const isCanceled = entry.status === 'Cancel';
            return (
              <div
                key={entry.id}
                className={`p-3.5 space-y-3 ${isCanceled ? 'bg-slate-50/80' : 'bg-white'}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold font-mono tabular-nums text-slate-700">
                    {group} #{idx + 1}
                  </span>

                  <div className="flex items-center gap-2">
                    <div className="flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md">
                      <button
                        type="button"
                        onClick={() => onUpdateFlightEntry(entry.id, { status: 'Closed' })}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                          !isCanceled
                            ? 'bg-white text-emerald-800 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Closed
                      </button>
                      <button
                        type="button"
                        onClick={() => onUpdateFlightEntry(entry.id, { status: 'Cancel' })}
                        className={`px-2 py-1 text-[11px] font-medium rounded transition-colors whitespace-nowrap ${
                          isCanceled
                            ? 'bg-white text-red-700 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Cancel
                      </button>
                    </div>

                    <button
                      type="button"
                      onClick={() => onRemoveFlightEntry(entry.id)}
                      className="p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors"
                      aria-label={`Hapus penerbangan ${group} #${idx + 1}`}
                      title="Hapus baris pesawat ini"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  <div className="space-y-1">
                    <label
                      htmlFor={`reg-${entry.id}`}
                      className="text-[11px] font-semibold text-slate-600"
                    >
                      Registrasi
                    </label>
                    <div
                      className={`flex items-center rounded-md border overflow-hidden focus-within:ring-2 focus-within:ring-emerald-600 ${
                        !stripRegPrefix(entry.registrasi)
                          ? 'border-amber-300 bg-amber-50/30'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      <span className="px-2 py-1.5 text-xs font-mono font-semibold text-slate-600 bg-slate-100 border-r border-slate-300 select-none shrink-0">
                        PK-
                      </span>
                      <input
                        id={`reg-${entry.id}`}
                        type="text"
                        value={stripRegPrefix(entry.registrasi)}
                        onChange={(e) => {
                          const suffix = stripRegPrefix(e.target.value);
                          onUpdateFlightEntry(entry.id, {
                            registrasi: suffix ? `PK-${suffix}` : '',
                          });
                        }}
                        placeholder={group === 'QG' ? 'GQM' : 'GMW'}
                        className="w-full min-w-0 px-2 py-1.5 text-xs font-mono text-slate-900 bg-transparent focus:outline-none uppercase"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <label
                      htmlFor={`flt-${entry.id}`}
                      className="text-[11px] font-semibold text-slate-600"
                    >
                      Flight No
                    </label>
                    <div
                      className={`flex items-center rounded-md border overflow-hidden focus-within:ring-2 focus-within:ring-emerald-600 ${
                        !stripFlightPrefix(entry.flightNumber, group)
                          ? 'border-amber-300 bg-amber-50/30'
                          : 'border-slate-300 bg-white'
                      }`}
                    >
                      <span className="px-2 py-1.5 text-xs font-mono font-semibold text-slate-600 bg-slate-100 border-r border-slate-300 select-none shrink-0">
                        {group}
                      </span>
                      <input
                        id={`flt-${entry.id}`}
                        type="text"
                        inputMode="numeric"
                        value={stripFlightPrefix(entry.flightNumber, group)}
                        onChange={(e) => {
                          const num = stripFlightPrefix(e.target.value, group);
                          onUpdateFlightEntry(entry.id, {
                            flightNumber: num ? `${group}${num}` : '',
                          });
                        }}
                        placeholder={group === 'QG' ? '986' : '112'}
                        className="w-full min-w-0 px-2 py-1.5 text-xs font-mono tabular-nums text-slate-900 bg-transparent focus:outline-none uppercase"
                      />
                    </div>
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <label
                        htmlFor={`start-${entry.id}`}
                        className="text-[11px] font-semibold text-slate-600"
                      >
                        Start
                      </label>
                      {!isCanceled && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateFlightEntry(entry.id, {
                              timeStart: formatClockHHMM(new Date()),
                            })
                          }
                          className="text-[10px] font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                        >
                          Sekarang
                        </button>
                      )}
                    </div>
                    <input
                      id={`start-${entry.id}`}
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      disabled={isCanceled}
                      value={entry.timeStart}
                      onChange={(e) =>
                        onUpdateFlightEntry(entry.id, {
                          timeStart: formatAutoColonTime(e.target.value, entry.timeStart),
                        })
                      }
                      placeholder="20:20"
                      className={`w-full px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 bg-white border rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-400 ${
                        !isCanceled && !entry.timeStart.trim()
                          ? 'border-amber-300 bg-amber-50/30'
                          : 'border-slate-300'
                      }`}
                    />
                  </div>

                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-1">
                      <label
                        htmlFor={`finish-${entry.id}`}
                        className="text-[11px] font-semibold text-slate-600"
                      >
                        Finish
                      </label>
                      {!isCanceled && (
                        <button
                          type="button"
                          onClick={() =>
                            onUpdateFlightEntry(entry.id, {
                              timeFinish: formatClockHHMM(new Date()),
                            })
                          }
                          className="text-[10px] font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                        >
                          Sekarang
                        </button>
                      )}
                    </div>
                    <input
                      id={`finish-${entry.id}`}
                      type="text"
                      inputMode="numeric"
                      maxLength={5}
                      disabled={isCanceled}
                      value={entry.timeFinish}
                      onChange={(e) =>
                        onUpdateFlightEntry(entry.id, {
                          timeFinish: formatAutoColonTime(e.target.value, entry.timeFinish),
                        })
                      }
                      placeholder="21:30"
                      className={`w-full px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 bg-white border rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600 disabled:bg-slate-100 disabled:text-slate-400 ${
                        !isCanceled && !entry.timeFinish.trim()
                          ? 'border-amber-300 bg-amber-50/30'
                          : 'border-slate-300'
                      }`}
                    />
                  </div>
                </div>

                {isUnifiedMode && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 pt-2 border-t border-slate-100">
                    <div className="space-y-1">
                      <label
                        htmlFor={`stand-${entry.id}`}
                        className="text-[11px] font-semibold text-slate-600"
                      >
                        Parking Stand
                      </label>
                      <input
                        id={`stand-${entry.id}`}
                        type="text"
                        value={entry.parkingStand}
                        onChange={(e) =>
                          onUpdateFlightEntry(entry.id, { parkingStand: e.target.value })
                        }
                        placeholder="Contoh: 6"
                        className={`w-full px-2.5 py-1.5 text-xs font-mono tabular-nums text-slate-900 bg-white border rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                          !entry.parkingStand.trim()
                            ? 'border-amber-300 bg-amber-50/30'
                            : 'border-slate-300'
                        }`}
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`job-${entry.id}`}
                        className="text-[11px] font-semibold text-slate-600"
                      >
                        Job
                      </label>
                      <input
                        id={`job-${entry.id}`}
                        type="text"
                        value={entry.jobType}
                        onChange={(e) =>
                          onUpdateFlightEntry(entry.id, { jobType: e.target.value })
                        }
                        placeholder={
                          group === 'QG' ? 'Daily Interior Cleaning' : 'Interior Cleaning'
                        }
                        className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    <div className="space-y-1">
                      <label
                        htmlFor={`vac-${entry.id}`}
                        className="text-[11px] font-semibold text-slate-600"
                      >
                        Vacuum
                      </label>
                      <input
                        id={`vac-${entry.id}`}
                        type="text"
                        value={entry.vacuumType}
                        onChange={(e) =>
                          onUpdateFlightEntry(entry.id, { vacuumType: e.target.value })
                        }
                        placeholder="Dry Vacuuming"
                        className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );

  return (
    <div className="space-y-6">
      {lastSuccessNotice && (
        <div className="px-4 py-3 rounded-lg bg-emerald-50 border border-emerald-200 text-sm text-emerald-900 flex items-center justify-between gap-4">
          <span>{lastSuccessNotice}</span>
        </div>
      )}

      {/* Top Toolbar: Template Switcher, Drafts & Google Sheets Pull */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 min-w-0">
            <label htmlFor="active-template-select" className="text-xs font-semibold text-slate-600 whitespace-nowrap">
              Format Laporan
            </label>
            <select
              id="active-template-select"
              value={activeTemplate.id}
              onChange={(e) => onSelectTemplate(e.target.value)}
              className="px-3 py-2 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 min-w-[260px]"
            >
              {templates.map((tpl) => (
                <option key={tpl.id} value={tpl.id}>
                  {tpl.name} ({tpl.category})
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={onSyncNowDateTime}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5 text-emerald-600" />
              Perbarui Waktu
            </button>

            <button
              type="button"
              onClick={() => {
                setSaveDraftOpen((prev) => !prev);
                setDraftTitleInput('');
              }}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <BookmarkPlus className="w-3.5 h-3.5 text-emerald-600" />
              Simpan Draf
            </button>

            <button
              type="button"
              onClick={onNavigateToDrafts}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Bookmark className="w-3.5 h-3.5 text-slate-600" />
              Draf (<span className="tabular-nums">{draftCount}</span>)
            </button>

            {sheetConnection ? (
              <button
                type="button"
                onClick={() => void onPullLatestFromSheets()}
                disabled={isSyncingSheets}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Download className={`w-3.5 h-3.5 ${isSyncingSheets ? 'animate-bounce' : ''}`} />
                {isSyncingSheets ? 'Menarik Data...' : 'Tarik dari Sheets'}
              </button>
            ) : (
              <button
                type="button"
                onClick={onNavigateToSheets}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <Sheet className="w-3.5 h-3.5 text-emerald-700" />
                Hubungkan Sheets
              </button>
            )}
          </div>
        </div>

        {/* Inline Save Draft Strip */}
        {saveDraftOpen && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              onSaveNewDraft(draftTitleInput.trim() || undefined);
              setDraftTitleInput('');
              setSaveDraftOpen(false);
            }}
            className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5"
          >
            <input
              type="text"
              value={draftTitleInput}
              onChange={(e) => setDraftTitleInput(e.target.value)}
              placeholder="Nama draf (opsional, otomatis pakai tanggal & jumlah pesawat jika dikosongkan)"
              autoFocus
              className="flex-1 px-3 py-2 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="submit"
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                Simpan ke Draf
              </button>
              <button
                type="button"
                onClick={() => setSaveDraftOpen(false)}
                className="p-2 text-slate-500 hover:text-slate-800 rounded-lg hover:bg-slate-100"
                aria-label="Tutup form simpan draf"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </form>
        )}

        {/* Active Loaded Draft Banner */}
        {activeDraft && (
          <div className="pt-3 border-t border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs">
            <div className="text-slate-600 min-w-0 truncate">
              Sedang mengedit draf:{' '}
              <span className="font-semibold text-slate-900">{activeDraft.title}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={onUpdateActiveDraft}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap"
              >
                <Save className="w-3.5 h-3.5" />
                Perbarui Draf Ini
              </button>
              <button
                type="button"
                onClick={onDetachActiveDraft}
                className="px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:text-slate-900 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors whitespace-nowrap"
              >
                Selesai / Lepas
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main 2-Column Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Auto Date/Time + Daily Data Form */}
        <section className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-6">
          <div className="flex items-start justify-between gap-4 border-b border-slate-200 pb-4">
            <div>
              <h2 className="text-base font-semibold text-slate-900">Data Laporan Hari Ini</h2>
              <p className="text-xs text-slate-500 mt-1">
                {isUnifiedMode
                  ? 'Isi data pesawat QG / GA satu kali saja — ketiga bot (Bot 1 Cleaning Report, Bot 2 Start Report, dan Bot 3 Finish Report) otomatis terisi bersamaan.'
                  : 'Tanggal terisi otomatis. Anda cukup ubah data harian atau klik tombol Jam Sekarang pada kolom waktu.'}
              </p>
            </div>
            <button
              type="button"
              onClick={onApplyDefaultValues}
              className="text-xs font-medium text-slate-500 hover:text-slate-900 whitespace-nowrap shrink-0"
            >
              Reset Form
            </button>
          </div>

          {/* Auto Date & Time Row */}
          {(dateVarKey || timeVarKey) && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {dateVarKey && (
                <div className={`space-y-1.5 ${!timeVarKey && !isUnifiedMode ? 'sm:col-span-2' : ''}`}>
                  <label htmlFor={`field-${dateVarKey}`} className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Calendar className="w-3.5 h-3.5 text-emerald-600" />
                    Tanggal Otomatis ({`{{${dateVarKey}}}`})
                  </label>
                  <input
                    id={`field-${dateVarKey}`}
                    type="text"
                    value={values[dateVarKey] ?? ''}
                    onChange={(e) => onChangeValue(dateVarKey, e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              )}

              {isUnifiedMode && (
                <>
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-slate-700">
                      Bot 1 · Jika Kategori Kosong (0 Pesawat)
                    </div>
                    <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg h-[42px]">
                      <button
                        type="button"
                        onClick={() => onChangeEmptySectionBehavior('hide')}
                        className={`flex-1 h-full px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          emptySectionBehavior === 'hide'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Sembunyikan Bagian
                      </button>
                      <button
                        type="button"
                        onClick={() => onChangeEmptySectionBehavior('nihil')}
                        className={`flex-1 h-full px-2.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                          emptySectionBehavior === 'nihil'
                            ? 'bg-white text-slate-900 shadow-sm'
                            : 'text-slate-600 hover:text-slate-900'
                        }`}
                      >
                        Tulis &ldquo;Nihil&rdquo;
                      </button>
                    </div>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label htmlFor="sf-greeting" className="text-xs font-semibold text-slate-700">
                        Bot 2 &amp; 3 · Sapaan Waktu
                      </label>
                      <button
                        type="button"
                        onClick={() =>
                          onChangeStartFinishMeta({
                            greeting: getAutoIndonesianGreeting(),
                          })
                        }
                        className="text-[11px] font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                      >
                        Sesuai Jam Sekarang
                      </button>
                    </div>
                    <select
                      id="sf-greeting"
                      value={startFinishMeta.greeting}
                      onChange={(e) => onChangeStartFinishMeta({ greeting: e.target.value })}
                      className="w-full px-3 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="Selamat Pagi">Selamat Pagi</option>
                      <option value="Selamat Siang">Selamat Siang</option>
                      <option value="Selamat Sore">Selamat Sore</option>
                      <option value="Selamat Malam">Selamat Malam</option>
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label htmlFor="sf-team" className="text-xs font-semibold text-slate-700">
                      Bot 2 &amp; 3 · Tim Penerima
                    </label>
                    <input
                      id="sf-team"
                      type="text"
                      value={startFinishMeta.recipientTeam}
                      onChange={(e) => onChangeStartFinishMeta({ recipientTeam: e.target.value })}
                      placeholder="Team TNL-7 & Team GMF CGK"
                      className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </>
              )}

              {timeVarKey && (
                <div className="space-y-1.5">
                  <label htmlFor={`field-${timeVarKey}`} className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
                    <Clock className="w-3.5 h-3.5 text-emerald-600" />
                    Waktu Otomatis ({`{{${timeVarKey}}}`})
                  </label>
                  <input
                    id={`field-${timeVarKey}`}
                    type="text"
                    value={values[timeVarKey] ?? ''}
                    onChange={(e) => onChangeValue(timeVarKey, e.target.value)}
                    className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
              )}
            </div>
          )}

          {isUnifiedMode ? (
            <div className="space-y-5">
              {renderFlightGroup('QG', 'Daily Interior Cleaning (QG)', qgEntries)}
              {renderFlightGroup('GA', 'Interior Cleaning (GA)', gaEntries)}
            </div>
          ) : (
            /* Dynamic Template Data Fields */
            <div className="pt-2 border-t border-slate-200 space-y-4">
              <div className="flex items-center justify-between text-xs text-slate-500">
                <span className="font-semibold text-slate-700">Variabel Data Harian</span>
                <span className="tabular-nums">{dataVariables.length} kolom aktif</span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {dataVariables.map((key) => {
                  const def = getFieldDefinition(activeTemplate, key);
                  const val = values[key] ?? '';
                  const prev = previousValues?.[key];
                  const isMissing = !val.trim();
                  const isClockField = isClockFieldVariable(key);
                  const mappedSheetCol = sheetConnection?.columnMapping?.[key];

                  return (
                    <div
                      key={key}
                      className={`space-y-1.5 ${def.multiline ? 'sm:col-span-2' : ''}`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label htmlFor={`field-${key}`} className="text-xs font-semibold text-slate-700 truncate">
                          {def.label}
                        </label>
                        {isClockField ? (
                          <button
                            type="button"
                            onClick={() => onChangeValue(key, formatClockHHMM(new Date()))}
                            className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0"
                          >
                            <Clock className="w-3 h-3" />
                            Jam Sekarang
                          </button>
                        ) : (
                          <span className="text-[11px] font-mono text-slate-400 truncate">
                            {mappedSheetCol ? `Sheets: ${mappedSheetCol}` : `{{${key}}}`}
                          </span>
                        )}
                      </div>

                      {def.multiline ? (
                        <textarea
                          id={`field-${key}`}
                          rows={2}
                          value={val}
                          onChange={(e) => onChangeValue(key, e.target.value)}
                          placeholder={def.placeholder}
                          className={`w-full px-3.5 py-2 text-sm text-slate-900 bg-white border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 ${
                            isMissing ? 'border-amber-300 bg-amber-50/30' : 'border-slate-300'
                          }`}
                        />
                      ) : (
                        <input
                          id={`field-${key}`}
                          type="text"
                          value={val}
                          onChange={(e) => onChangeValue(key, e.target.value)}
                          placeholder={def.placeholder}
                          className={`w-full px-3.5 py-2 text-sm text-slate-900 bg-white border rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600 tabular-nums ${
                            isClockField ? 'font-mono' : ''
                          } ${isMissing ? 'border-amber-300 bg-amber-50/30' : 'border-slate-300'}`}
                        />
                      )}

                      {prev && prev.trim() !== val.trim() && (
                        <div className="text-[11px] text-slate-500 truncate">
                          Sebelumnya: <span className="tabular-nums">{prev}</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* Google Sheets Auto-Append Option */}
          <div className="pt-4 border-t border-slate-200 flex items-start justify-between gap-4">
            <label className="flex items-start gap-3 cursor-pointer">
              <input
                type="checkbox"
                checked={logToSheets && Boolean(sheetConnection)}
                disabled={!sheetConnection}
                onChange={(e) => onToggleLogToSheets(e.target.checked)}
                className="mt-1 h-4 w-4 rounded border-slate-300 text-emerald-600 focus:ring-emerald-600 disabled:opacity-40"
              />
              <div>
                <div className="text-sm font-medium text-slate-900">
                  Catat otomatis ke Google Sheets setelah konfirmasi
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  {sheetConnection
                    ? `Menambahkan baris baru ke "${sheetConnection.spreadsheetTitle}" (${sheetConnection.selectedSheetName}).`
                    : 'Hubungkan Google Sheets terlebih dahulu untuk mengaktifkan pencatatan baris otomatis.'}
                </div>
              </div>
            </label>
          </div>
        </section>

        {/* Right: Live Message Preview + Destination & Bot Trigger */}
        <aside className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-5 lg:sticky lg:top-6">
          {isUnifiedMode ? (
            <>
              <div className="border-b border-slate-200 pb-4 space-y-3">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">
                    3 Bot Laporan Otomatis
                  </h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Pilih dan kirim langsung Bot 1 Cleaning Report, Bot 2 Start Report, atau Bot 3 Finish Report dari data yang sama.
                  </p>
                </div>

                {/* View Filter Bar */}
                <div className="grid grid-cols-4 gap-1 p-1 bg-slate-100 rounded-lg">
                  {(
                    [
                      { id: 'all', label: 'Semua (3)' },
                      { id: 'cleaning', label: 'Bot 1' },
                      { id: 'start', label: 'Bot 2' },
                      { id: 'finish', label: 'Bot 3' },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.id}
                      type="button"
                      onClick={() => setBotFilter(tab.id)}
                      className={`px-2 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                        botFilter === tab.id
                          ? 'bg-white text-slate-900 shadow-sm'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Destination Channel Selector */}
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <label htmlFor="destination-select" className="text-xs font-semibold text-slate-700">
                    Grup / Chat Tujuan
                  </label>
                  <button
                    type="button"
                    onClick={onNavigateToDestinations}
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                  >
                    Atur Tujuan
                  </button>
                </div>

                <select
                  id="destination-select"
                  value={selectedDestination?.id ?? ''}
                  onChange={(e) => onSelectDestination(e.target.value)}
                  className="w-full px-3.5 py-2 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {destinations.map((dest) => (
                    <option key={dest.id} value={dest.id}>
                      {dest.name} — {CHANNEL_LABELS[dest.channel]}
                    </option>
                  ))}
                </select>
              </div>

              {/* Bot 1: Cleaning Report (Format 1) */}
              {(botFilter === 'all' || botFilter === 'cleaning') && (
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900">
                        Bot 1 · Cleaning Report
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        Format 1
                        {cleaningRendered.missingVariables.length > 0 && (
                          <span className="text-amber-700">
                            {' '}· {cleaningRendered.missingVariables.length} kolom kosong
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditBotTemplate('bot1')}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                        title="Edit format Bot 1"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleCopyText(cleaningRendered.text, 'cleaning')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                      >
                        {copiedKey === 'cleaning' ? (
                          <Check className="w-3.5 h-3.5 text-emerald-600" />
                        ) : (
                          <Copy className="w-3.5 h-3.5" />
                        )}
                        {copiedKey === 'cleaning' ? 'Tersalin' : 'Salin'}
                      </button>
                      <button
                        type="button"
                        onClick={() => onOpenConfirmModal('cleaning')}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap"
                      >
                        <Send className="w-3.5 h-3.5" />
                        Kirim
                      </button>
                    </div>
                  </div>
                  <pre
                    className={`p-3 rounded-md bg-white border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed overflow-y-auto ${
                      botFilter === 'cleaning' ? 'max-h-[380px]' : 'max-h-[175px]'
                    }`}
                  >
                    {cleaningRendered.text}
                  </pre>
                </div>
              )}

              {/* Bot 2: Start Report (Separate Template per Aircraft) */}
              {(botFilter === 'all' || botFilter === 'start') && (
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900">
                        Bot 2 · Start Report
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {startFinishRendered.startMessages.length} template terpisah (1 per pesawat)
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditBotTemplate('bot2')}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                        title="Edit format Bot 2"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                      {startFinishRendered.startMessages.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onOpenConfirmModal('start')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Kirim Semua ({startFinishRendered.startMessages.length})
                        </button>
                      )}
                    </div>
                  </div>

                  {startFinishRendered.startMessages.length === 0 ? (
                    <div className="p-3 rounded-md bg-white border border-dashed border-slate-300 text-xs text-slate-500">
                      Belum ada pesawat ditambahkan. Tambahkan pesawat QG atau GA di sebelah kiri untuk membuat template Start Report otomatis.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {startFinishRendered.startMessages.map((item) => {
                        const copyId = `start-${item.entry.id}`;
                        return (
                          <div
                            key={copyId}
                            className="p-3 rounded-md bg-white border border-slate-200 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold font-mono text-slate-800 truncate">
                                  {item.label}
                                </div>
                                {item.report.missingVariables.length > 0 && (
                                  <div className="text-[11px] text-amber-700 tabular-nums">
                                    {item.report.missingVariables.length} kolom kosong
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleCopyText(item.report.text, copyId)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                                >
                                  {copiedKey === copyId ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  {copiedKey === copyId ? 'Tersalin' : 'Salin'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenConfirmModal('start', item.entry.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap"
                                >
                                  <Send className="w-3 h-3" />
                                  Kirim
                                </button>
                              </div>
                            </div>
                            <pre
                              className={`p-2.5 rounded bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed overflow-y-auto ${
                                botFilter === 'start' ? 'max-h-[280px]' : 'max-h-[165px]'
                              }`}
                            >
                              {item.report.text}
                            </pre>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Bot 3: Finish Report (Separate Template per Aircraft) */}
              {(botFilter === 'all' || botFilter === 'finish') && (
                <div className="p-3.5 rounded-lg border border-slate-200 bg-slate-50/50 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-slate-900">
                        Bot 3 · Finish Report
                      </div>
                      <div className="text-[11px] text-slate-500 tabular-nums">
                        {startFinishRendered.finishMessages.length} template terpisah (1 per pesawat)
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => onEditBotTemplate('bot3')}
                        className="inline-flex items-center gap-1 px-2 py-1.5 text-xs font-medium text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                        title="Edit format Bot 3"
                      >
                        <Pencil className="w-3 h-3" />
                        Edit
                      </button>
                      {startFinishRendered.finishMessages.length > 1 && (
                        <button
                          type="button"
                          onClick={() => onOpenConfirmModal('finish')}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap shrink-0"
                        >
                          <Send className="w-3.5 h-3.5" />
                          Kirim Semua ({startFinishRendered.finishMessages.length})
                        </button>
                      )}
                    </div>
                  </div>

                  {startFinishRendered.finishMessages.length === 0 ? (
                    <div className="p-3 rounded-md bg-white border border-dashed border-slate-300 text-xs text-slate-500">
                      Belum ada pesawat ditambahkan. Tambahkan pesawat QG atau GA di sebelah kiri untuk membuat template Finish Report otomatis.
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {startFinishRendered.finishMessages.map((item) => {
                        const copyId = `finish-${item.entry.id}`;
                        return (
                          <div
                            key={copyId}
                            className="p-3 rounded-md bg-white border border-slate-200 space-y-2"
                          >
                            <div className="flex items-center justify-between gap-2">
                              <div className="min-w-0">
                                <div className="text-xs font-semibold font-mono text-slate-800 truncate">
                                  {item.label}
                                </div>
                                {item.report.missingVariables.length > 0 && (
                                  <div className="text-[11px] text-amber-700 tabular-nums">
                                    {item.report.missingVariables.length} kolom kosong
                                  </div>
                                )}
                              </div>
                              <div className="flex items-center gap-1.5 shrink-0">
                                <button
                                  type="button"
                                  onClick={() => void handleCopyText(item.report.text, copyId)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium text-slate-700 bg-slate-50 border border-slate-300 hover:bg-slate-100 rounded-md transition-colors whitespace-nowrap"
                                >
                                  {copiedKey === copyId ? (
                                    <Check className="w-3 h-3 text-emerald-600" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                  {copiedKey === copyId ? 'Tersalin' : 'Salin'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => onOpenConfirmModal('finish', item.entry.id)}
                                  className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-md transition-colors whitespace-nowrap"
                                >
                                  <Send className="w-3 h-3" />
                                  Kirim
                                </button>
                              </div>
                            </div>
                            <pre
                              className={`p-2.5 rounded bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed overflow-y-auto ${
                                botFilter === 'finish' ? 'max-h-[280px]' : 'max-h-[165px]'
                              }`}
                            >
                              {item.report.text}
                            </pre>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}

              {/* Combined Multi-Bot Dispatch Buttons */}
              <div className="pt-2 border-t border-slate-200 space-y-2">
                <button
                  type="button"
                  onClick={() => onOpenConfirmModal('start_finish')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-emerald-900 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Kirim Semua Start &amp; Finish ({startFinishRendered.startMessages.length + startFinishRendered.finishMessages.length} Pesan)
                </button>
                <button
                  type="button"
                  onClick={() => onOpenConfirmModal('all_three')}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Send className="w-3.5 h-3.5" />
                  Tinjau &amp; Kirim Semua 3 Bot ({1 + startFinishRendered.startMessages.length + startFinishRendered.finishMessages.length} Pesan)
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="flex items-center justify-between gap-2 border-b border-slate-200 pb-4">
                <div>
                  <h2 className="text-base font-semibold text-slate-900">Pratinjau Pesan Bot</h2>
                  <p className="text-xs text-slate-500 mt-0.5">
                    Format akhir sesuai template sebelum dikonfirmasi.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopyText(rendered.text, 'single')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  {copiedKey === 'single' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  {copiedKey === 'single' ? 'Tersalin' : 'Salin'}
                </button>
              </div>

              <pre className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed min-h-[240px] max-h-[380px] overflow-y-auto">
                {rendered.text}
              </pre>

              {rendered.missingVariables.length > 0 && (
                <div className="flex items-start gap-2 text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                  <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    <span className="font-semibold tabular-nums">{rendered.missingVariables.length}</span> kolom masih kosong. Bot tetap akan menanyakan konfirmasi sebelum mengirim.
                  </span>
                </div>
              )}

              {/* Destination Channel Selector */}
              <div className="space-y-2 pt-1">
                <div className="flex items-center justify-between">
                  <label htmlFor="destination-select" className="text-xs font-semibold text-slate-700">
                    Grup / Chat Tujuan
                  </label>
                  <button
                    type="button"
                    onClick={onNavigateToDestinations}
                    className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                  >
                    Atur Tujuan
                  </button>
                </div>

                <select
                  id="destination-select"
                  value={selectedDestination?.id ?? ''}
                  onChange={(e) => onSelectDestination(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm text-slate-900 bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {destinations.map((dest) => (
                    <option key={dest.id} value={dest.id}>
                      {dest.name} — {CHANNEL_LABELS[dest.channel]}
                    </option>
                  ))}
                </select>

                {selectedDestination && (
                  <div className="text-xs text-slate-500 leading-relaxed">
                    {selectedDestination.notes}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => onOpenConfirmModal()}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 focus-visible:ring-offset-2"
              >
                <Send className="w-4 h-4" />
                Tinjau &amp; Konfirmasi Kirim Laporan
              </button>
            </>
          )}
        </aside>
      </div>
    </div>
  );
}
