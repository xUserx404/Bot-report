import { useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Plus,
  Search,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ChannelType,
  DeliveryLog,
  DestinationConfig,
} from '../types/report';
import { CHANNEL_LABELS } from '../lib/templateEngine';

interface DestinationsHistoryViewProps {
  destinations: DestinationConfig[];
  onSaveDestination: (dest: DestinationConfig) => void;
  onDeleteDestination: (id: string) => void;
  logs: DeliveryLog[];
  onClearLogs: () => void;
  telegramConfigured: boolean;
}

const CHANNEL_OPTIONS: Array<{ value: ChannelType; label: string; hint: string }> = [
  {
    value: 'google_chat',
    label: 'Google Chat Webhook',
    hint: 'Kirim otomatis ke Space Google Chat menggunakan Incoming Webhook (https://chat.googleapis.com/v1/spaces/...).',
  },
  {
    value: 'slack',
    label: 'Slack Webhook',
    hint: 'Kirim otomatis ke channel Slack menggunakan Incoming Webhook (https://hooks.slack.com/services/...).',
  },
  {
    value: 'discord',
    label: 'Discord Webhook',
    hint: 'Kirim otomatis ke channel Discord menggunakan Webhook URL (https://discord.com/api/webhooks/...).',
  },
  {
    value: 'telegram',
    label: 'Telegram Bot (Grup / Chat)',
    hint: 'Kirim otomatis ke grup/chat Telegram menggunakan Chat ID (memerlukan TELEGRAM_BOT_TOKEN di server Secrets).',
  },
  {
    value: 'whatsapp',
    label: 'WhatsApp (Grup / Chat)',
    hint: 'Siapkan tautan kirim cepat WhatsApp (wa.me) dengan pesan terformat otomatis.',
  },
  {
    value: 'sheets_only',
    label: 'Arsip Google Sheets Saja',
    hint: 'Hanya mencatat baris laporan terkonfirmasi langsung ke Google Sheets tanpa mengirim ke aplikasi chat.',
  },
];

export function DestinationsHistoryView({
  destinations,
  onSaveDestination,
  onDeleteDestination,
  logs,
  onClearLogs,
  telegramConfigured,
}: DestinationsHistoryViewProps) {
  const [editingId, setEditingId] = useState<string>(destinations[0]?.id ?? '');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'sent' | 'failed'>('all');
  const [inspectedLog, setInspectedLog] = useState<DeliveryLog | null>(null);

  const activeDest =
    destinations.find((d) => d.id === editingId) ?? destinations[0];

  const handleAddDestination = () => {
    const created: DestinationConfig = {
      id: `dest-${Date.now()}`,
      name: 'Grup Tujuan Baru',
      channel: 'google_chat',
      webhookUrl: '',
      telegramChatId: '',
      whatsappPhone: '',
      notes: 'Saluran pengiriman laporan otomatis.',
    };
    onSaveDestination(created);
    setEditingId(created.id);
  };

  const handlePatchActive = (patch: Partial<DestinationConfig>) => {
    if (!activeDest) return;
    onSaveDestination({ ...activeDest, ...patch });
  };

  const filteredLogs = logs.filter((log) => {
    if (statusFilter !== 'all' && log.status !== statusFilter) return false;
    if (!searchQuery.trim()) return true;
    const q = searchQuery.toLowerCase();
    return (
      log.templateName.toLowerCase().includes(q) ||
      log.destinationName.toLowerCase().includes(q) ||
      log.reportDate.toLowerCase().includes(q) ||
      log.messagePreview.toLowerCase().includes(q)
    );
  });

  const activeChannelMeta = CHANNEL_OPTIONS.find((c) => c.value === activeDest?.channel);

  return (
    <div className="space-y-6">
      {/* Destinations Configuration */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        <div className="lg:col-span-4 bg-white border border-slate-200 rounded-xl p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-slate-900">Grup &amp; Chat Tujuan</h2>
            <button
              type="button"
              onClick={handleAddDestination}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <Plus className="w-3.5 h-3.5" />
              Tambah
            </button>
          </div>

          <div className="divide-y divide-slate-200 border-t border-slate-200">
            {destinations.map((dest) => {
              const isSelected = dest.id === activeDest?.id;
              return (
                <div
                  key={dest.id}
                  className={`py-3 px-2.5 -mx-2.5 rounded-lg transition-colors ${
                    isSelected ? 'bg-emerald-50/70' : 'hover:bg-slate-50'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingId(dest.id)}
                      className="text-left flex-1 min-w-0"
                    >
                      <div
                        className={`text-sm font-semibold truncate ${
                          isSelected ? 'text-emerald-900' : 'text-slate-900'
                        }`}
                      >
                        {dest.name}
                      </div>
                      <div className="text-xs text-slate-500 mt-0.5 truncate">
                        {CHANNEL_LABELS[dest.channel]}
                      </div>
                    </button>
                    {destinations.length > 1 && (
                      <button
                        type="button"
                        onClick={() => onDeleteDestination(dest.id)}
                        className="p-1.5 text-slate-400 hover:text-red-600 rounded"
                        aria-label={`Hapus tujuan ${dest.name}`}
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {activeDest && (
          <div className="lg:col-span-8 bg-white border border-slate-200 rounded-xl p-6 space-y-5">
            <div className="border-b border-slate-200 pb-4">
              <h2 className="text-base font-semibold text-slate-900">Pengaturan Saluran Tujuan</h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Konfigurasi alamat grup atau chat tujuan tempat bot akan mengirimkan laporan setelah Anda mengonfirmasi.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="dest-name" className="text-xs font-semibold text-slate-700">
                  Nama Grup / Tujuan
                </label>
                <input
                  id="dest-name"
                  type="text"
                  value={activeDest.name}
                  onChange={(e) => handlePatchActive({ name: e.target.value })}
                  className="w-full px-3.5 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="dest-channel" className="text-xs font-semibold text-slate-700">
                  Platform Pengiriman
                </label>
                <select
                  id="dest-channel"
                  value={activeDest.channel}
                  onChange={(e) =>
                    handlePatchActive({ channel: e.target.value as ChannelType })
                  }
                  className="w-full px-3.5 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  {CHANNEL_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {activeChannelMeta && (
              <p className="text-xs text-slate-500 leading-relaxed">{activeChannelMeta.hint}</p>
            )}

            {(activeDest.channel === 'google_chat' ||
              activeDest.channel === 'slack' ||
              activeDest.channel === 'discord') && (
              <div className="space-y-1.5">
                <label htmlFor="dest-webhook" className="text-xs font-semibold text-slate-700">
                  URL Incoming Webhook (HTTPS)
                </label>
                <input
                  id="dest-webhook"
                  type="url"
                  value={activeDest.webhookUrl}
                  onChange={(e) => handlePatchActive({ webhookUrl: e.target.value })}
                  placeholder={
                    activeDest.channel === 'google_chat'
                      ? 'https://chat.googleapis.com/v1/spaces/AAAA.../messages?key=...&token=...'
                      : activeDest.channel === 'slack'
                        ? 'https://hooks.slack.com/services/T000/B000/XXXX'
                        : 'https://discord.com/api/webhooks/123456/abcdef...'
                  }
                  className="w-full px-3.5 py-2 text-xs font-mono text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            )}

            {activeDest.channel === 'telegram' && (
              <div className="space-y-3">
                <div className="space-y-1.5">
                  <label htmlFor="dest-tg-chatid" className="text-xs font-semibold text-slate-700">
                    Chat ID Grup / Channel Telegram
                  </label>
                  <input
                    id="dest-tg-chatid"
                    type="text"
                    value={activeDest.telegramChatId}
                    onChange={(e) => handlePatchActive({ telegramChatId: e.target.value })}
                    placeholder="-1001234567890 atau @nama_channel"
                    className="w-full px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>
                <div
                  className={`p-3 rounded-lg border text-xs leading-relaxed ${
                    telegramConfigured
                      ? 'bg-emerald-50 border-emerald-200 text-emerald-900'
                      : 'bg-amber-50 border-amber-200 text-amber-900'
                  }`}
                >
                  {telegramConfigured
                    ? 'Token Bot Telegram sudah terpasang di server. Bot siap mengirim pesan otomatis ke Chat ID tujuan.'
                    : 'Token Bot Telegram (TELEGRAM_BOT_TOKEN) belum ditambahkan pada Secrets server. Tambahkan token dari @BotFather di pengaturan Secrets agar pengiriman Telegram berjalan otomatis.'}
                </div>
              </div>
            )}

            {activeDest.channel === 'whatsapp' && (
              <div className="space-y-1.5">
                <label htmlFor="dest-wa-phone" className="text-xs font-semibold text-slate-700">
                  Nomor WhatsApp Tujuan (Opsional — kosongkan untuk memilih grup saat mengirim)
                </label>
                <input
                  id="dest-wa-phone"
                  type="text"
                  value={activeDest.whatsappPhone}
                  onChange={(e) => handlePatchActive({ whatsappPhone: e.target.value })}
                  placeholder="Contoh: 6281234567890 (kode negara tanpa tanda +)"
                  className="w-full px-3.5 py-2 text-sm font-mono tabular-nums text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            )}

            <div className="space-y-1.5">
              <label htmlFor="dest-notes" className="text-xs font-semibold text-slate-700">
                Catatan Singkat
              </label>
              <input
                id="dest-notes"
                type="text"
                value={activeDest.notes}
                onChange={(e) => handlePatchActive({ notes: e.target.value })}
                className="w-full px-3.5 py-2 text-sm text-slate-900 border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>
          </div>
        )}
      </div>

      {/* Delivery Audit History Table */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div>
            <h3 className="text-base font-semibold text-slate-900">Riwayat Pengiriman Laporan</h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Catatan lengkap laporan yang telah dikonfirmasi dan dikirim melalui LaporBot.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari riwayat..."
                className="pl-8 pr-3 py-1.5 text-xs text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="flex items-center gap-1 p-1 bg-slate-100 rounded-lg">
              {(
                [
                  { id: 'all', label: 'Semua' },
                  { id: 'sent', label: 'Terkirim' },
                  { id: 'failed', label: 'Gagal' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`px-2.5 py-1 text-xs font-medium rounded-md transition-colors whitespace-nowrap ${
                    statusFilter === tab.id
                      ? 'bg-white text-slate-900 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            {logs.length > 0 && (
              <button
                type="button"
                onClick={onClearLogs}
                className="text-xs font-medium text-slate-500 hover:text-red-700 px-2 py-1 whitespace-nowrap"
              >
                Bersihkan Riwayat
              </button>
            )}
          </div>
        </div>

        {filteredLogs.length === 0 ? (
          <div className="p-10 text-center space-y-1.5">
            <div className="text-sm font-medium text-slate-700">Belum ada riwayat pengiriman</div>
            <p className="text-xs text-slate-500">
              Setiap laporan yang Anda konfirmasi dan kirim akan tercatat otomatis di tabel ini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50 text-xs font-semibold text-slate-600">
                  <th className="py-2.5 px-4 whitespace-nowrap">Waktu Kirim</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Format Laporan</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Tujuan</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Google Sheets</th>
                  <th className="py-2.5 px-4 whitespace-nowrap">Status</th>
                  <th className="py-2.5 px-4 text-right whitespace-nowrap">Detail</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-xs text-slate-700">
                {filteredLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50 transition-colors">
                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap text-slate-600">
                      {new Date(log.sentAt).toLocaleString('id-ID', {
                        day: '2-digit',
                        month: 'short',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </td>
                    <td className="py-3 px-4 font-medium text-slate-900 whitespace-nowrap">
                      {log.templateName}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <span className="text-slate-900">{log.destinationName}</span>
                      <span className="text-slate-400"> · {CHANNEL_LABELS[log.channel]}</span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap text-slate-600">
                      {log.sheetsLogged ? `Tercatat (${log.sheetName ?? 'Sheets'})` : 'Tidak dicatat'}
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      {log.status === 'sent' ? (
                        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          Terkirim
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1.5 font-medium text-red-700">
                          <XCircle className="w-3.5 h-3.5" />
                          Gagal
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setInspectedLog(log)}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Lihat
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Inspect Delivery Message Modal */}
      {inspectedLog && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/50"
          role="dialog"
          aria-modal="true"
          aria-labelledby="inspect-log-title"
        >
          <div className="w-full max-w-lg bg-white rounded-xl border border-slate-200 shadow-xl overflow-hidden">
            <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-3">
              <div>
                <h3 id="inspect-log-title" className="text-sm font-semibold text-slate-900">
                  {inspectedLog.templateName}
                </h3>
                <div className="text-xs text-slate-500 mt-0.5 tabular-nums">
                  {inspectedLog.destinationName} · {new Date(inspectedLog.sentAt).toLocaleString('id-ID')}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInspectedLog(null)}
                className="p-1.5 text-slate-400 hover:text-slate-700 rounded"
                aria-label="Tutup pratinjau riwayat"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-5 space-y-3">
              {inspectedLog.errorMessage && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-800">
                  {inspectedLog.errorMessage}
                </div>
              )}
              <pre className="p-4 rounded-lg bg-slate-50 border border-slate-200 text-xs font-mono text-slate-800 whitespace-pre-wrap leading-relaxed max-h-80 overflow-y-auto">
                {inspectedLog.messagePreview}
              </pre>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
