import { useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  Check,
  Copy,
  FilePenLine,
  FolderOpen,
  Pencil,
  Trash2,
  X,
} from 'lucide-react';
import type { ReportDraft } from '../types/report';
import { formatFullFlight, formatFullReg } from '../lib/templateEngine';

interface DraftsViewProps {
  drafts: ReportDraft[];
  activeDraftId: string | null;
  onSaveCurrentAsDraft: (customTitle?: string) => void;
  onLoadDraft: (draft: ReportDraft) => void;
  onRenameDraft: (id: string, newTitle: string) => void;
  onDuplicateDraft: (draft: ReportDraft) => void;
  onDeleteDraft: (id: string) => void;
  onNavigateToCompose: () => void;
}

export function DraftsView({
  drafts,
  activeDraftId,
  onSaveCurrentAsDraft,
  onLoadDraft,
  onRenameDraft,
  onDuplicateDraft,
  onDeleteDraft,
  onNavigateToCompose,
}: DraftsViewProps) {
  const [newDraftTitle, setNewDraftTitle] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState('');

  const handleQuickSave = (e: React.FormEvent) => {
    e.preventDefault();
    onSaveCurrentAsDraft(newDraftTitle.trim() || undefined);
    setNewDraftTitle('');
  };

  const startRename = (draft: ReportDraft) => {
    setEditingId(draft.id);
    setEditingTitle(draft.title);
  };

  const commitRename = (id: string) => {
    const trimmed = editingTitle.trim();
    if (trimmed) {
      onRenameDraft(id, trimmed);
    }
    setEditingId(null);
    setEditingTitle('');
  };

  return (
    <div className="space-y-6">
      {/* Quick Save Current Form Bar */}
      <div className="bg-white border border-slate-200 rounded-xl p-5 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-slate-900">
              Simpan Form Aktif ke Draf
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Simpan data pesawat, jam Start/Finish, dan pengaturan saat ini agar bisa dilanjutkan kapan saja tanpa mengetik ulang.
            </p>
          </div>
          <button
            type="button"
            onClick={onNavigateToCompose}
            className="text-xs font-medium text-emerald-700 hover:text-emerald-800 whitespace-nowrap shrink-0 self-start sm:self-center"
          >
            Kembali ke Kirim Laporan
          </button>
        </div>

        <form onSubmit={handleQuickSave} className="flex flex-col sm:flex-row gap-2.5">
          <input
            type="text"
            value={newDraftTitle}
            onChange={(e) => setNewDraftTitle(e.target.value)}
            placeholder="Nama draf (opsional, misal: Shift Malam 1 Des — 2 QG 1 GA)"
            className="flex-1 px-3.5 py-2 text-sm text-slate-900 bg-slate-50 border border-slate-300 rounded-lg focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-600"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-2 px-4 py-2 text-sm font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            <BookmarkPlus className="w-4 h-4" />
            Simpan Form Saat Ini
          </button>
        </form>
      </div>

      {/* Saved Drafts List */}
      <div className="bg-white border border-slate-200 rounded-xl overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div>
            <h3 className="text-sm font-semibold text-slate-900">Daftar Draf Tersimpan</h3>
            <p className="text-xs text-slate-500 mt-0.5 tabular-nums">
              {drafts.length} draf tersimpan di perangkat ini
            </p>
          </div>
        </div>

        {drafts.length === 0 ? (
          <div className="p-10 text-center space-y-3">
            <div className="w-11 h-11 rounded-lg bg-slate-100 text-slate-500 flex items-center justify-center mx-auto">
              <FolderOpen className="w-5 h-5" />
            </div>
            <div className="space-y-1">
              <div className="text-sm font-semibold text-slate-900">Belum Ada Draf Laporan</div>
              <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
                Gunakan tombol &ldquo;Simpan Draf&rdquo; di halaman Kirim Laporan atau formulir di atas untuk menyimpan laporan sementara sebelum dikirim.
              </p>
            </div>
          </div>
        ) : (
          <div className="divide-y divide-slate-200">
            {drafts.map((draft) => {
              const isActive = draft.id === activeDraftId;
              const isEditing = editingId === draft.id;
              const qgCount = draft.flightEntries.filter((e) => e.airlineGroup === 'QG').length;
              const gaCount = draft.flightEntries.filter((e) => e.airlineGroup === 'GA').length;
              const flightPreview = draft.flightEntries
                .map((e) => {
                  const reg = formatFullReg(e.registrasi);
                  const flt = formatFullFlight(e.flightNumber, e.airlineGroup);
                  if (!reg && !flt) return null;
                  return `${reg || 'PK-...'} ${flt || ''}`.trim();
                })
                .filter(Boolean)
                .slice(0, 4);

              const savedLabel = new Date(draft.savedAt).toLocaleString('id-ID', {
                day: 'numeric',
                month: 'short',
                year: 'numeric',
                hour: '2-digit',
                minute: '2-digit',
              });

              return (
                <div
                  key={draft.id}
                  className={`px-6 py-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 transition-colors ${
                    isActive ? 'bg-emerald-50/40' : 'hover:bg-slate-50/60'
                  }`}
                >
                  <div className="min-w-0 flex-1 space-y-1.5">
                    {isEditing ? (
                      <div className="flex items-center gap-2 max-w-md">
                        <input
                          type="text"
                          value={editingTitle}
                          onChange={(e) => setEditingTitle(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') commitRename(draft.id);
                            if (e.key === 'Escape') setEditingId(null);
                          }}
                          autoFocus
                          className="flex-1 px-2.5 py-1 text-sm text-slate-900 bg-white border border-emerald-400 rounded-md focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                        <button
                          type="button"
                          onClick={() => commitRename(draft.id)}
                          className="p-1.5 text-emerald-700 hover:bg-emerald-100 rounded-md"
                          aria-label="Simpan nama draf"
                        >
                          <Check className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingId(null)}
                          className="p-1.5 text-slate-500 hover:bg-slate-100 rounded-md"
                          aria-label="Batal ubah nama"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                    ) : (
                      <div className="flex items-center gap-2 flex-wrap">
                        <FilePenLine className="w-4 h-4 text-emerald-600 shrink-0" />
                        <span className="text-sm font-semibold text-slate-900 truncate">
                          {draft.title}
                        </span>
                        {isActive && (
                          <span className="text-xs font-medium text-emerald-700">
                            · Sedang dibuka di form
                          </span>
                        )}
                      </div>
                    )}

                    <div className="text-xs text-slate-500 flex flex-wrap items-center gap-x-2 gap-y-0.5 tabular-nums">
                      <span>{draft.templateName}</span>
                      <span aria-hidden="true">·</span>
                      <span>Tanggal: {draft.values.date || draft.values.tanggal || '—'}</span>
                      <span aria-hidden="true">·</span>
                      <span>Disimpan {savedLabel}</span>
                    </div>

                    {draft.flightEntries.length > 0 && (
                      <div className="text-xs text-slate-600 font-mono tabular-nums">
                        {qgCount} QG, {gaCount} GA
                        {flightPreview.length > 0 && (
                          <span className="text-slate-500">
                            {' '}— {flightPreview.join(' · ')}
                            {draft.flightEntries.length > 4 ? ' …' : ''}
                          </span>
                        )}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => onLoadDraft(draft)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-emerald-600 hover:bg-emerald-700 rounded-lg transition-colors whitespace-nowrap"
                    >
                      Muat ke Form
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => startRename(draft)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                      title="Ubah nama draf"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      Ubah Nama
                    </button>
                    <button
                      type="button"
                      onClick={() => onDuplicateDraft(draft)}
                      className="inline-flex items-center gap-1 px-2.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-lg transition-colors whitespace-nowrap"
                      title="Duplikat draf"
                    >
                      <Copy className="w-3.5 h-3.5" />
                      Duplikat
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteDraft(draft.id)}
                      className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                      aria-label={`Hapus draf ${draft.title}`}
                      title="Hapus draf"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
