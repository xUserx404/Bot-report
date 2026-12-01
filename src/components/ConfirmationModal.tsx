import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Send,
  Sheet,
  X,
} from 'lucide-react';
import type {
  DestinationConfig,
  FlightCleaningEntry,
  ReportTemplate,
  SheetConnection,
} from '../types/report';
import {
  buildWhatsAppLink,
  CHANNEL_LABELS,
  formatFullFlight,
  formatFullReg,
  getFieldDefinition,
  isUnifiedFlightsMode,
  type RenderedReportResult,
} from '../lib/templateEngine';
import { GoogleSignInButton } from './GoogleSignInButton';

interface BotMessagePreviewItem {
  label: string;
  text: string;
}

interface SendReportConfirmationModalProps {
  open: boolean;
  onClose: () => void;
  onConfirmSend: () => Promise<void>;
  isSending: boolean;
  template: ReportTemplate;
  values: Record<string, string>;
  flightEntries?: FlightCleaningEntry[];
  messagesToSend?: BotMessagePreviewItem[];
  stageTitle?: string;
  rendered: RenderedReportResult;
  destination: DestinationConfig;
  sheetConnection: SheetConnection | null;
  logToSheets: boolean;
  hasGoogleSession: boolean;
  isLoggingIn: boolean;
  onSignIn: () => void;
  errorMessage: string | null;
}

export function SendReportConfirmationModal({
  open,
  onClose,
  onConfirmSend,
  isSending,
  template,
  values,
  flightEntries = [],
  messagesToSend,
  stageTitle,
  rendered,
  destination,
  sheetConnection,
  logToSheets,
  hasGoogleSession,
  isLoggingIn,
  onSignIn,
  errorMessage,
}: SendReportConfirmationModalProps) {
  if (!open) return null;

  const isFlightsTemplate = isUnifiedFlightsMode(template.mode);
  const effectiveMessages: BotMessagePreviewItem[] =
    messagesToSend && messagesToSend.length > 0
      ? messagesToSend
      : [{ label: 'Pratinjau Pesan Final', text: rendered.text }];
  const combinedWhatsAppText = effectiveMessages.map((m) => m.text).join('\n\n────────────\n\n');

  const needsGoogleAuthForAction =
    destination.channel === 'google_chat' ||
    destination.channel === 'slack' ||
    destination.channel === 'discord' ||
    destination.channel === 'telegram' ||
    destination.channel === 'sheets_only' ||
    (logToSheets && Boolean(sheetConnection));

  const missingWebhookConfig =
    (destination.channel === 'google_chat' ||
      destination.channel === 'slack' ||
      destination.channel === 'discord') &&
    !destination.webhookUrl.trim();

  const missingTelegramChat =
    destination.channel === 'telegram' && !destination.telegramChatId.trim();

  const missingSheetForSheetsOnly =
    destination.channel === 'sheets_only' && !sheetConnection;

  const isWhatsApp = destination.channel === 'whatsapp';
  const whatsAppHref = buildWhatsAppLink(destination.whatsappPhone, combinedWhatsAppText);

  const canExecute =
    !isSending &&
    !missingWebhookConfig &&
    !missingTelegramChat &&
    !missingSheetForSheetsOnly &&
    (!needsGoogleAuthForAction || hasGoogleSession);

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="bot-confirm-title"
    >
      <div className="w-full max-w-2xl bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden max-h-[90vh] flex flex-col">
        <div className="flex items-start justify-between gap-4 px-6 py-4 border-b border-slate-200 bg-slate-50">
          <div className="flex items-start gap-3">
            <div className="w-9 h-9 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 mt-0.5">
              <Bot className="w-5 h-5" />
            </div>
            <div>
              <h2 id="bot-confirm-title" className="text-base font-semibold text-slate-900">
                {stageTitle
                  ? `Konfirmasi Bot — ${stageTitle}`
                  : 'Konfirmasi Bot Sebelum Mengirim Laporan'}
              </h2>
              <p className="text-xs text-slate-600 mt-0.5">
                Periksa tanggal, waktu, dan seluruh data di bawah ini. Bot hanya akan mengirim setelah Anda mengonfirmasi.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isSending}
            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-md"
            aria-label="Tutup dialog konfirmasi"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-5">
          {(rendered.missingVariables.length > 0 || rendered.unchangedVariables.length > 0) && (
            <div className="p-4 rounded-lg bg-amber-50 border border-amber-200 space-y-1.5">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-900">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                Peringatan Pemeriksaan Data Otomatis
              </div>
              {rendered.missingVariables.length > 0 && (
                <p className="text-xs text-amber-800 leading-relaxed">
                  Terdapat <span className="font-semibold tabular-nums">{rendered.missingVariables.length}</span> kolom yang masih kosong:{' '}
                  {rendered.missingVariables
                    .map((key) =>
                      isFlightsTemplate ? key : getFieldDefinition(template, key).label
                    )
                    .join(', ')}
                  .
                </p>
              )}
              {rendered.unchangedVariables.length > 0 && (
                <p className="text-xs text-amber-800 leading-relaxed">
                  Nilai berikut masih sama persis dengan laporan terakhir yang dikirim:{' '}
                  {rendered.unchangedVariables
                    .map((key) => getFieldDefinition(template, key).label)
                    .join(', ')}
                  . Pastikan data memang tidak berubah hari ini.
                </p>
              )}
            </div>
          )}

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-700">Ringkasan Data yang Akan Dikirim</div>
            {isFlightsTemplate ? (
              <div className="border border-slate-200 rounded-lg overflow-hidden">
                <div className="px-3.5 py-2.5 bg-slate-50 border-b border-slate-200 flex items-center justify-between text-xs">
                  <span className="text-slate-600 font-medium">Tanggal Laporan</span>
                  <span className="font-mono font-semibold text-slate-900 tabular-nums">
                    {values.date || 'Belum diisi'}
                  </span>
                </div>
                {flightEntries.length === 0 ? (
                  <div className="px-3.5 py-3 text-xs text-amber-800 bg-amber-50/40">
                    Belum ada baris pesawat ditambahkan.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-200">
                    {flightEntries.map((entry, idx) => (
                      <div
                        key={entry.id}
                        className="px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="font-mono text-slate-900">
                          <span className="text-slate-400 mr-1.5 tabular-nums">#{idx + 1}</span>
                          <span className="font-semibold">{entry.airlineGroup}</span> ·{' '}
                          {formatFullReg(entry.registrasi) || 'PK-...'} x
                          {formatFullFlight(entry.flightNumber, entry.airlineGroup) || `${entry.airlineGroup}...`}
                          <span className="text-slate-500">
                            {' '}
                            · Stand {entry.parkingStand || '-'} · {entry.jobType || '-'} · {entry.vacuumType || '-'}
                          </span>
                        </div>
                        <div className="font-mono tabular-nums text-slate-600">
                          {entry.status === 'Cancel'
                            ? 'CANCELLED'
                            : `${entry.timeStart || '--:--'} / ${entry.timeFinish || '--:--'} · Closed`}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="border border-slate-200 rounded-lg divide-y divide-slate-200">
                {rendered.variables.map((key) => {
                  const def = getFieldDefinition(template, key);
                  const val = (values[key] ?? '').trim();
                  const isEmpty = !val;
                  return (
                    <div
                      key={key}
                      className="grid grid-cols-1 sm:grid-cols-3 gap-1 sm:gap-4 px-3.5 py-2.5 text-sm"
                    >
                      <div className="text-slate-500 text-xs sm:text-sm font-medium">{def.label}</div>
                      <div
                        className={`sm:col-span-2 break-words tabular-nums ${
                          isEmpty ? 'text-amber-700 font-medium' : 'text-slate-900'
                        }`}
                      >
                        {isEmpty ? 'Belum diisi' : val}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="space-y-3">
            {effectiveMessages.map((msg, idx) => (
              <div key={idx} className="space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                  <span className="font-semibold text-slate-700">{msg.label}</span>
                  <div className="flex items-center gap-2 shrink-0">
                    {isWhatsApp && effectiveMessages.length > 1 ? (
                      <a
                        href={buildWhatsAppLink(destination.whatsappPhone, msg.text)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 rounded transition-colors whitespace-nowrap"
                      >
                        <ExternalLink className="w-3 h-3" />
                        Buka WA Pesan #{idx + 1}
                      </a>
                    ) : (
                      <span>
                        {CHANNEL_LABELS[destination.channel]} · {destination.name}
                      </span>
                    )}
                  </div>
                </div>
                <pre className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed max-h-52 overflow-y-auto">
                  {msg.text}
                </pre>
              </div>
            ))}
          </div>

          <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1.5 text-xs text-slate-700">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Tujuan Pengiriman</span>
              <span className="font-semibold text-slate-900">
                {destination.name} ({CHANNEL_LABELS[destination.channel]})
                {effectiveMessages.length > 1 ? ` · ${effectiveMessages.length} pesan` : ''}
              </span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500">Catat ke Google Sheets</span>
              <span className="font-semibold text-slate-900">
                {logToSheets && sheetConnection
                  ? isFlightsTemplate
                    ? `Ya — tambah ${flightEntries.length} baris (1 per pesawat) ke "${sheetConnection.spreadsheetTitle}" (${sheetConnection.selectedSheetName})`
                    : `Ya — tambah 1 baris ke "${sheetConnection.spreadsheetTitle}" (${sheetConnection.selectedSheetName})`
                  : 'Tidak dicatat ke Sheets'}
              </span>
            </div>
          </div>

          {(missingWebhookConfig || missingTelegramChat || missingSheetForSheetsOnly) && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {missingWebhookConfig &&
                'URL Webhook grup tujuan belum diisi. Silakan lengkapi URL Webhook di menu Tujuan & Riwayat terlebih dahulu.'}
              {missingTelegramChat &&
                'Chat ID Grup Telegram belum diisi. Silakan lengkapi Chat ID di menu Tujuan & Riwayat terlebih dahulu.'}
              {missingSheetForSheetsOnly &&
                'Spreadsheet Google Sheets belum terhubung. Silakan hubungkan atau buat spreadsheet di menu Google Sheets terlebih dahulu.'}
            </div>
          )}

          {needsGoogleAuthForAction && !hasGoogleSession && (
            <div className="p-4 rounded-lg bg-slate-50 border border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="text-xs text-slate-700 leading-relaxed">
                Masuk dengan akun Google Anda terlebih dahulu agar Bot dapat mengirim laporan otomatis dan mencatat ke Google Sheets.
              </div>
              <GoogleSignInButton
                onClick={onSignIn}
                loading={isLoggingIn}
                label="Masuk dengan Google"
              />
            </div>
          )}

          {errorMessage && (
            <div className="p-3.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
              {errorMessage}
            </div>
          )}
        </div>

        <div className="px-6 py-4 border-t border-slate-200 bg-slate-50 flex flex-col sm:flex-row items-stretch sm:items-center justify-end gap-3">
          <button
            type="button"
            onClick={onClose}
            disabled={isSending}
            className="px-4 py-2.5 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Batal, Periksa Ulang
          </button>

          {isWhatsApp ? (
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <button
                type="button"
                onClick={onConfirmSend}
                disabled={!canExecute}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                {isSending ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                {logToSheets && sheetConnection ? 'Konfirmasi & Catat Sheets' : 'Konfirmasi & Salin'}
              </button>
              <a
                href={whatsAppHref}
                target="_blank"
                rel="noopener noreferrer"
                onClick={() => {
                  if (canExecute) {
                    void onConfirmSend();
                  }
                }}
                className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
              >
                <ExternalLink className="w-4 h-4" />
                Konfirmasi &amp; Buka WhatsApp
              </a>
            </div>
          ) : (
            <button
              type="button"
              onClick={onConfirmSend}
              disabled={!canExecute}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 disabled:cursor-not-allowed rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              {isSending ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Mengirim Laporan...
                </>
              ) : (
                <>
                  <Send className="w-4 h-4" />
                  Ya, Konfirmasi &amp; Kirim Sekarang
                </>
              )}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

interface SheetsMutationConfirmModalProps {
  open: boolean;
  title: string;
  description: string;
  details: string[];
  confirmLabel: string;
  isBusy: boolean;
  onCancel: () => void;
  onConfirm: () => Promise<void>;
}

export function SheetsMutationConfirmModal({
  open,
  title,
  description,
  details,
  confirmLabel,
  isBusy,
  onCancel,
  onConfirm,
}: SheetsMutationConfirmModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
      role="dialog"
      aria-modal="true"
      aria-labelledby="sheets-mutation-confirm-title"
    >
      <div className="w-full max-w-md bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-start gap-3">
          <div className="w-9 h-9 rounded-lg bg-emerald-50 text-emerald-700 border border-emerald-200 flex items-center justify-center shrink-0">
            <Sheet className="w-5 h-5" />
          </div>
          <div className="flex-1 min-w-0">
            <h2 id="sheets-mutation-confirm-title" className="text-base font-semibold text-slate-900">
              {title}
            </h2>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">{description}</p>
          </div>
        </div>

        {details.length > 0 && (
          <div className="px-6 py-4 space-y-2 bg-slate-50 border-b border-slate-200">
            {details.map((line, index) => (
              <div key={index} className="text-xs text-slate-700 leading-relaxed">
                • {line}
              </div>
            ))}
          </div>
        )}

        <div className="px-6 py-4 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            disabled={isBusy}
            className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-100 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Batal
          </button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isBusy}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            {isBusy && <Loader2 className="w-4 h-4 animate-spin" />}
            {confirmLabel}
          </button>
        </div>
      </div>
    </div>
  );
}
