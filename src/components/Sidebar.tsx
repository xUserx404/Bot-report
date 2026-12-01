import {
  Bookmark,
  FileText,
  History,
  LogOut,
  Send,
  Sheet,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { ActiveTab, SheetConnection } from '../types/report';
import { GoogleSignInButton } from './GoogleSignInButton';

interface SidebarProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  user: User | null;
  hasAccessToken: boolean;
  isLoggingIn: boolean;
  onSignIn: () => void;
  onSignOut: () => void;
  sheetConnection: SheetConnection | null;
  draftCount: number;
  deliveryCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

const NAV_ITEMS: Array<{ id: ActiveTab; label: string; icon: typeof Send }> = [
  { id: 'compose', label: 'Kirim Laporan', icon: Send },
  { id: 'drafts', label: 'Draf Laporan', icon: Bookmark },
  { id: 'templates', label: 'Template Format', icon: FileText },
  { id: 'sheets', label: 'Google Sheets', icon: Sheet },
  { id: 'destinations', label: 'Tujuan & Riwayat', icon: History },
];

export function Sidebar({
  activeTab,
  onSelectTab,
  user,
  hasAccessToken,
  isLoggingIn,
  onSignIn,
  onSignOut,
  sheetConnection,
  draftCount,
  deliveryCount,
  mobileOpen,
  onCloseMobile,
}: SidebarProps) {
  const handleNavClick = (tab: ActiveTab) => {
    onSelectTab(tab);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-white border-r border-slate-200">
      <div className="flex items-center justify-between px-5 h-16 border-b border-slate-200 shrink-0">
        <button
          type="button"
          onClick={() => handleNavClick('compose')}
          className="text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 rounded"
        >
          LaporBot
        </button>
        <button
          type="button"
          onClick={onCloseMobile}
          className="lg:hidden p-2 -mr-2 text-slate-500 hover:text-slate-900 rounded-md"
          aria-label="Tutup navigasi"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto" aria-label="Navigasi Utama">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = activeTab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleNavClick(item.id)}
              className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                isActive
                  ? 'bg-emerald-50 text-emerald-800'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                />
                <span className="truncate">{item.label}</span>
              </span>
              {item.id === 'drafts' && draftCount > 0 && (
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {draftCount}
                </span>
              )}
              {item.id === 'destinations' && deliveryCount > 0 && (
                <span className="text-xs font-mono tabular-nums text-slate-500">
                  {deliveryCount}
                </span>
              )}
            </button>
          );
        })}

        <div className="pt-5 mt-5 border-t border-slate-200 px-3 space-y-2">
          <div className="text-xs font-medium text-slate-500">Status Integrasi Sheets</div>
          {sheetConnection ? (
            <div className="space-y-1">
              <div className="text-sm font-medium text-slate-900 truncate" title={sheetConnection.spreadsheetTitle}>
                {sheetConnection.spreadsheetTitle}
              </div>
              <div className="text-xs text-slate-500 truncate">
                Tab: {sheetConnection.selectedSheetName} · <span className="tabular-nums">{sheetConnection.rows.length}</span> baris
              </div>
            </div>
          ) : (
            <div className="text-xs text-slate-500 leading-relaxed">
              Belum ada spreadsheet terhubung. Hubungkan di menu Google Sheets.
            </div>
          )}
        </div>
      </nav>

      <div className="p-4 border-t border-slate-200 shrink-0">
        {user && hasAccessToken ? (
          <div className="space-y-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {user.photoURL ? (
                <img
                  src={user.photoURL}
                  alt={user.displayName ?? 'Akun Google'}
                  referrerPolicy="no-referrer"
                  className="w-8 h-8 rounded-full object-cover shrink-0 border border-slate-200"
                />
              ) : (
                <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 text-xs font-semibold flex items-center justify-center shrink-0">
                  {(user.displayName || user.email || 'U').charAt(0).toUpperCase()}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-semibold text-slate-900 truncate">
                  {user.displayName || 'Pengguna Google'}
                </div>
                <div className="text-xs text-slate-500 truncate">{user.email}</div>
              </div>
            </div>
            <button
              type="button"
              onClick={onSignOut}
              className="w-full flex items-center justify-center gap-2 px-3 py-2 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
            >
              <LogOut className="w-3.5 h-3.5" />
              Keluar Akun Google
            </button>
          </div>
        ) : (
          <div className="space-y-2">
            <div className="text-xs text-slate-500 leading-relaxed">
              Masuk dengan Google untuk menyinkronkan Google Sheets &amp; mengirim otomatis.
            </div>
            <GoogleSignInButton
              onClick={onSignIn}
              loading={isLoggingIn}
              label="Masuk dengan Google"
              className="w-full"
            />
          </div>
        )}
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block w-64 shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative w-72 max-w-[85vw] h-full z-10">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}
