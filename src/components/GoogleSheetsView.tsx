import { useState } from 'react';
import {
  ArrowRight,
  ExternalLink,
  Link2,
  Loader2,
  Plus,
  RefreshCw,
  Sheet,
  Unlink,
} from 'lucide-react';
import type { ReportTemplate, SheetConnection } from '../types/report';
import {
  extractTemplateVariables,
  getFieldDefinition,
} from '../lib/templateEngine';
import { GoogleSignInButton } from './GoogleSignInButton';

interface GoogleSheetsViewProps {
  hasAccessToken: boolean;
  isLoggingIn: boolean;
  onSignIn: () => void;
  sheetConnection: SheetConnection | null;
  activeTemplate: ReportTemplate;
  isBusy: boolean;
  errorMessage: string | null;
  onConnectSpreadsheet: (urlOrId: string) => Promise<void>;
  onSelectSheetTab: (sheetName: string) => Promise<void>;
  onRefreshSheetData: () => Promise<void>;
  onRequestCreateSpreadsheet: (title: string) => void;
  onDisconnectSheet: () => void;
  onUpdateColumnMapping: (variableKey: string, columnHeader: string) => void;
  onLoadRowToComposer: (row: string[]) => void;
}

export function GoogleSheetsView({
  hasAccessToken,
  isLoggingIn,
  onSignIn,
  sheetConnection,
  activeTemplate,
  isBusy,
  errorMessage,
  onConnectSpreadsheet,
  onSelectSheetTab,
  onRefreshSheetData,
  onRequestCreateSpreadsheet,
  onDisconnectSheet,
  onUpdateColumnMapping,
  onLoadRowToComposer,
}: GoogleSheetsViewProps) {
  const [urlInput, setUrlInput] = useState(sheetConnection?.spreadsheetUrl ?? '');
  const [newSheetTitle, setNewSheetTitle] = useState(`Rekap ${activeTemplate.name}`);

  const templateVars = extractTemplateVariables(activeTemplate.body);

  if (!hasAccessToken) {
    return (
      <div className="bg-white border border-slate-200 rounded-xl p-8 max-w-2xl space-y-5">
        <div className="w-11 h-11 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-700 flex items-center justify-center">
          <Sheet className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h2 className="text-lg font-semibold text-slate-900">
            Hubungkan Google Sheets ke LaporBot
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed">
            Masuk dengan akun Google Anda untuk membaca data harian dari Google Sheets, memetakan kolom ke variabel laporan, serta mencatat otomatis setiap laporan yang sudah Anda konfirmasi ke baris baru.
          </p>
        </div>
        <div className="pt-1">
          <GoogleSignInButton
            onClick={onSignIn}
            loading={isLoggingIn}
            label="Masuk dengan Google untuk Google Sheets"
          />
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {errorMessage && (
        <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
          {errorMessage}
        </div>
      )}

      {/* Connect Existing or Create New Spreadsheet */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Hubungkan Spreadsheet yang Sudah Ada
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Tempelkan tautan (URL) Google Sheets atau ID Spreadsheet yang Anda miliki.
            </p>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onConnectSpreadsheet(urlInput);
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              type="text"
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://docs.google.com/spreadsheets/d/..."
              className="flex-1 px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="submit"
              disabled={isBusy || !urlInput.trim()}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Link2 className="w-4 h-4" />}
              Hubungkan
            </button>
          </form>
        </div>

        <div className="lg:col-span-5 bg-white border border-slate-200 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Buat Spreadsheet Laporan Otomatis
            </h2>
            <p className="text-xs text-slate-500 mt-1">
              Langsung buat file Google Sheets baru dengan kolom sesuai template aktif ({activeTemplate.name}).
            </p>
          </div>

          <div className="flex flex-col sm:flex-row gap-2.5">
            <input
              type="text"
              value={newSheetTitle}
              onChange={(e) => setNewSheetTitle(e.target.value)}
              placeholder="Nama spreadsheet baru"
              className="flex-1 px-3.5 py-2.5 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
            />
            <button
              type="button"
              disabled={isBusy || !newSheetTitle.trim()}
              onClick={() => onRequestCreateSpreadsheet(newSheetTitle.trim())}
              className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4" />
              Buat Baru
            </button>
          </div>
        </div>
      </div>

      {/* Connected Spreadsheet Workspace */}
      {sheetConnection ? (
        <div className="space-y-6">
          <div className="bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-slate-200 pb-4">
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2.5 flex-wrap">
                  <h3 className="text-base font-semibold text-slate-900 truncate">
                    {sheetConnection.spreadsheetTitle}
                  </h3>
                  <a
                    href={sheetConnection.spreadsheetUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap"
                  >
                    Buka di Google Sheets
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
                <div className="text-xs text-slate-500 tabular-nums">
                  {sheetConnection.headers.length} kolom · {sheetConnection.rows.length} baris data
                  {sheetConnection.lastSyncedAt && (
                    <>
                      {' '}
                      · Sinkron terakhir{' '}
                      {new Date(sheetConnection.lastSyncedAt).toLocaleTimeString('id-ID', {
                        hour: '2-digit',
                        minute: '2-digit',
                        second: '2-digit',
                      })}
                    </>
                  )}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <select
                  aria-label="Pilih Tab Sheet"
                  value={sheetConnection.selectedSheetName}
                  onChange={(e) => void onSelectSheetTab(e.target.value)}
                  disabled={isBusy}
                  className="px-3 py-2 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {sheetConnection.availableSheets.map((tab) => (
                    <option key={tab.sheetId} value={tab.title}>
                      Tab: {tab.title}
                    </option>
                  ))}
                </select>

                <button
                  type="button"
                  onClick={() => void onRefreshSheetData()}
                  disabled={isBusy}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${isBusy ? 'animate-spin' : ''}`} />
                  Muat Ulang
                </button>

                <button
                  type="button"
                  onClick={onDisconnectSheet}
                  className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-red-700 bg-slate-100 hover:bg-red-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
                >
                  <Unlink className="w-3.5 h-3.5" />
                  Putuskan
                </button>
              </div>
            </div>

            {/* Column Mapping Grid */}
            <div className="space-y-3">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Pemetaan Kolom Sheets ke Variabel Laporan
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Tentukan kolom Google Sheets yang mengisi setiap variabel di template &ldquo;{activeTemplate.name}&rdquo;.
                </p>
              </div>

              {sheetConnection.headers.length === 0 ? (
                <div className="text-xs text-slate-500 p-4 rounded-lg bg-slate-50 border border-slate-200">
                  Tab &ldquo;{sheetConnection.selectedSheetName}&rdquo; belum memiliki baris header di baris pertama (A1). Tambahkan nama kolom pada baris 1 spreadsheet Anda lalu klik Muat Ulang.
                </div>
              ) : (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                  {templateVars.map((varKey) => {
                    const def = getFieldDefinition(activeTemplate, varKey);
                    const mappedHeader = sheetConnection.columnMapping[varKey] ?? '';
                    return (
                      <div
                        key={varKey}
                        className="p-3 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-semibold text-slate-800 truncate">{def.label}</span>
                          <span className="font-mono text-[11px] text-slate-400">{`{{${varKey}}}`}</span>
                        </div>
                        <select
                          aria-label={`Pemetaan kolom untuk ${def.label}`}
                          value={mappedHeader}
                          onChange={(e) => onUpdateColumnMapping(varKey, e.target.value)}
                          className="w-full px-2.5 py-1.5 text-xs text-slate-900 bg-white border border-slate-300 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        >
                          <option value="">— Tidak dipetakan —</option>
                          {sheetConnection.headers.map((header) => (
                            <option key={header} value={header}>
                              {header}
                            </option>
                          ))}
                        </select>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Live Sheet Rows Table */}
          <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <h4 className="text-sm font-semibold text-slate-900">
                  Data Baris Google Sheets ({sheetConnection.selectedSheetName})
                </h4>
                <p className="text-xs text-slate-500 mt-0.5">
                  Klik &ldquo;Muat ke Form&rdquo; pada baris mana saja untuk langsung mengisi laporan hari ini tanpa input manual.
                </p>
              </div>
            </div>

            {sheetConnection.rows.length === 0 ? (
              <div className="p-8 text-center text-sm text-slate-500">
                Belum ada baris data pada tab ini. Kirim laporan pertama Anda untuk mencatat baris otomatis ke Google Sheets.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                      <th className="py-2.5 px-4 w-12 tabular-nums">#</th>
                      {sheetConnection.headers.slice(0, 7).map((header, idx) => (
                        <th key={`${header}-${idx}`} className="py-2.5 px-4 whitespace-nowrap">
                          {header || `Kolom ${idx + 1}`}
                        </th>
                      ))}
                      <th className="py-2.5 px-4 text-right whitespace-nowrap">Aksi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200 text-xs text-slate-700">
                    {sheetConnection.rows
                      .slice()
                      .reverse()
                      .slice(0, 20)
                      .map((row, revIndex) => {
                        const actualRowNumber = sheetConnection.rows.length - revIndex + 1;
                        return (
                          <tr key={actualRowNumber} className="hover:bg-slate-50 transition-colors">
                            <td className="py-2.5 px-4 font-mono tabular-nums text-slate-400">
                              {actualRowNumber}
                            </td>
                            {sheetConnection.headers.slice(0, 7).map((_, colIdx) => (
                              <td
                                key={colIdx}
                                className="py-2.5 px-4 max-w-[200px] truncate tabular-nums"
                                title={row[colIdx] ?? ''}
                              >
                                {row[colIdx] || '—'}
                              </td>
                            ))}
                            <td className="py-2.5 px-4 text-right whitespace-nowrap">
                              <button
                                type="button"
                                onClick={() => onLoadRowToComposer(row)}
                                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-emerald-800 bg-emerald-50 hover:bg-emerald-100 rounded-md transition-colors whitespace-nowrap"
                              >
                                Muat ke Form
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="bg-white border border-slate-200 rounded-xl p-8 text-center space-y-2">
          <div className="text-sm font-semibold text-slate-900">Belum Ada Spreadsheet Terhubung</div>
          <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
            Tempelkan tautan Google Sheets di atas atau buat spreadsheet laporan baru secara otomatis dalam satu klik.
          </p>
        </div>
      )}
    </div>
  );
}
