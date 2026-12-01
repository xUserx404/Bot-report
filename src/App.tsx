import { useEffect, useMemo, useState } from 'react';
import type { User } from 'firebase/auth';
import { Menu } from 'lucide-react';
import type {
  ActiveTab,
  BotDispatchStage,
  DeliveryLog,
  DestinationConfig,
  EmptySectionBehavior,
  FlightCleaningEntry,
  ReportDraft,
  ReportTemplate,
  SheetConnection,
  StartFinishMeta,
} from './types/report';
import {
  clearAccessToken,
  getAccessToken,
  googleSignIn,
  initAuth,
  logout,
} from './lib/firebaseAuth';
import {
  appendReportRow,
  appendReportRows,
  createReportSpreadsheet,
  extractSpreadsheetId,
  getSpreadsheetMetadata,
  readSheetData,
} from './lib/googleSheets';
import {
  autoMatchSheetColumns,
  DEFAULT_CLEANING_ENTRIES,
  DEFAULT_DESTINATIONS,
  DEFAULT_TEMPLATES,
  extractTemplateVariables,
  formatFullFlight,
  formatFullReg,
  formatReportDate,
  formatReportTime,
  getAutoIndonesianGreeting,
  getFieldDefinition,
  isDateVariable,
  isSingleTimeVariable,
  isUnifiedFlightsMode,
  renderCleaningFlightsReport,
  renderReportTemplate,
  renderStartFinishReports,
} from './lib/templateEngine';
import { Sidebar } from './components/Sidebar';
import { ReportComposerView } from './components/ReportComposerView';
import { DraftsView } from './components/DraftsView';
import { TemplateManagerView, type EditableBotTab } from './components/TemplateManagerView';
import { GoogleSheetsView } from './components/GoogleSheetsView';
import { DestinationsHistoryView } from './components/DestinationsHistoryView';
import {
  SendReportConfirmationModal,
  SheetsMutationConfirmModal,
} from './components/ConfirmationModal';
import { GoogleSignInButton } from './components/GoogleSignInButton';

const STORAGE_KEYS = {
  templates: 'laporbot_templates_v5',
  destinations: 'laporbot_destinations_v1',
  logs: 'laporbot_delivery_logs_v1',
  drafts: 'laporbot_drafts_v1',
  sheetMeta: 'laporbot_sheet_meta_v1',
  lastSentValues: 'laporbot_last_sent_values_v1',
  flightEntries: 'laporbot_flight_entries_v2',
  emptySectionBehavior: 'laporbot_empty_section_v1',
  startFinishMeta: 'laporbot_start_finish_meta_v1',
};

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

function buildInitialFieldValues(template: ReportTemplate): Record<string, string> {
  const now = new Date();
  const vars = extractTemplateVariables(template.body);
  const next: Record<string, string> = {};
  for (const key of vars) {
    if (isDateVariable(key)) {
      next[key] = formatReportDate(now, template.dateFormat);
    } else if (isSingleTimeVariable(key)) {
      next[key] = formatReportTime(now, template.timeZoneLabel);
    } else {
      next[key] = template.fields[key]?.defaultValue ?? '';
    }
  }
  return next;
}

const TAB_TITLES: Record<ActiveTab, { title: string; subtitle: string }> = {
  compose: {
    title: 'Kirim Laporan Harian',
    subtitle: 'Isi otomatis tanggal, waktu, dan data Google Sheets — lalu konfirmasi bersama Bot sebelum dikirim.',
  },
  drafts: {
    title: 'Draf Laporan',
    subtitle: 'Simpan laporan sementara di tengah shift, lalu muat kembali kapan saja untuk diselesaikan dan dikirim.',
  },
  templates: {
    title: 'Template Format Laporan',
    subtitle: 'Susun format pesan tetap Anda sekali saja dan tentukan variabel dinamis yang berubah setiap hari.',
  },
  sheets: {
    title: 'Integrasi Google Sheets',
    subtitle: 'Tarik data langsung dari Google Sheets dan catat otomatis riwayat laporan terkonfirmasi.',
  },
  destinations: {
    title: 'Tujuan & Riwayat Pengiriman',
    subtitle: 'Atur grup atau chat tujuan serta pantau seluruh laporan yang telah dikirim.',
  },
};

export default function App() {
  const [activeTab, setActiveTab] = useState<ActiveTab>('compose');
  const [templateEditorBotTab, setTemplateEditorBotTab] = useState<EditableBotTab>('bot1');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);

  // Google Workspace Auth state (access token is kept strictly in memory via firebaseAuth.ts)
  const [user, setUser] = useState<User | null>(null);
  const [hasAccessToken, setHasAccessToken] = useState(false);
  const [isLoggingIn, setIsLoggingIn] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  // Server capabilities
  const [telegramConfigured, setTelegramConfigured] = useState(false);

  // Domain state
  const [templates, setTemplates] = useState<ReportTemplate[]>(() =>
    loadJsonStorage(STORAGE_KEYS.templates, DEFAULT_TEMPLATES)
  );
  const [activeTemplateId, setActiveTemplateId] = useState<string>(
    () => loadJsonStorage(STORAGE_KEYS.templates, DEFAULT_TEMPLATES)[0]?.id ?? DEFAULT_TEMPLATES[0].id
  );
  const activeTemplate = useMemo(
    () => templates.find((t) => t.id === activeTemplateId) ?? templates[0],
    [templates, activeTemplateId]
  );

  const [fieldValues, setFieldValues] = useState<Record<string, string>>(() =>
    buildInitialFieldValues(
      loadJsonStorage(STORAGE_KEYS.templates, DEFAULT_TEMPLATES)[0] ?? DEFAULT_TEMPLATES[0]
    )
  );
  const [flightEntries, setFlightEntries] = useState<FlightCleaningEntry[]>(() => {
    const loaded = loadJsonStorage<FlightCleaningEntry[]>(
      STORAGE_KEYS.flightEntries,
      DEFAULT_CLEANING_ENTRIES
    );
    return loaded.map((entry) => ({
      ...entry,
      parkingStand: entry.parkingStand ?? '',
      jobType:
        entry.jobType ??
        (entry.airlineGroup === 'QG' ? 'Daily Interior Cleaning' : 'Interior Cleaning'),
      vacuumType: entry.vacuumType ?? 'Dry Vacuuming',
    }));
  });
  const [emptySectionBehavior, setEmptySectionBehavior] = useState<EmptySectionBehavior>(() =>
    loadJsonStorage<EmptySectionBehavior>(STORAGE_KEYS.emptySectionBehavior, 'hide')
  );
  const [startFinishMeta, setStartFinishMeta] = useState<StartFinishMeta>(() =>
    loadJsonStorage<StartFinishMeta>(STORAGE_KEYS.startFinishMeta, {
      greeting: getAutoIndonesianGreeting(),
      recipientTeam: 'Team TNL-7 & Team GMF CGK',
      scope: 'all',
    })
  );
  const [lastSentValuesByTemplate, setLastSentValuesByTemplate] = useState<
    Record<string, Record<string, string>>
  >(() => loadJsonStorage(STORAGE_KEYS.lastSentValues, {}));

  const [destinations, setDestinations] = useState<DestinationConfig[]>(() =>
    loadJsonStorage(STORAGE_KEYS.destinations, DEFAULT_DESTINATIONS)
  );
  const [selectedDestinationId, setSelectedDestinationId] = useState<string>(
    () => loadJsonStorage(STORAGE_KEYS.destinations, DEFAULT_DESTINATIONS)[0]?.id ?? DEFAULT_DESTINATIONS[0].id
  );

  const [sheetConnection, setSheetConnection] = useState<SheetConnection | null>(() =>
    loadJsonStorage<SheetConnection | null>(STORAGE_KEYS.sheetMeta, null)
  );
  const [logToSheets, setLogToSheets] = useState<boolean>(true);
  const [isSyncingSheets, setIsSyncingSheets] = useState(false);
  const [sheetsError, setSheetsError] = useState<string | null>(null);

  const [logs, setLogs] = useState<DeliveryLog[]>(() =>
    loadJsonStorage(STORAGE_KEYS.logs, [])
  );
  const [drafts, setDrafts] = useState<ReportDraft[]>(() =>
    loadJsonStorage(STORAGE_KEYS.drafts, [])
  );
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);
  const activeDraft = useMemo(
    () => drafts.find((d) => d.id === activeDraftId) ?? null,
    [drafts, activeDraftId]
  );

  // Bot Confirmation & Sheets Mutation Modals
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [pendingDispatchStage, setPendingDispatchStage] = useState<BotDispatchStage>('cleaning');
  const [pendingDispatchEntryId, setPendingDispatchEntryId] = useState<string | null>(null);
  const [isSendingReport, setIsSendingReport] = useState(false);
  const [sendError, setSendError] = useState<string | null>(null);
  const [lastSuccessNotice, setLastSuccessNotice] = useState<string | null>(null);

  const [pendingCreateSheetTitle, setPendingCreateSheetTitle] = useState<string | null>(null);

  // Persist non-sensitive UI preferences & logs to localStorage
  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.templates, JSON.stringify(templates));
  }, [templates]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.destinations, JSON.stringify(destinations));
  }, [destinations]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.logs, JSON.stringify(logs));
  }, [logs]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.drafts, JSON.stringify(drafts));
  }, [drafts]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.lastSentValues, JSON.stringify(lastSentValuesByTemplate));
  }, [lastSentValuesByTemplate]);

  useEffect(() => {
    window.localStorage.setItem(STORAGE_KEYS.flightEntries, JSON.stringify(flightEntries));
  }, [flightEntries]);

  useEffect(() => {
    window.localStorage.setItem(
      STORAGE_KEYS.emptySectionBehavior,
      JSON.stringify(emptySectionBehavior)
    );
  }, [emptySectionBehavior]);

  useEffect(() => {
    window.localStorage.setItem(
      STORAGE_KEYS.startFinishMeta,
      JSON.stringify(startFinishMeta)
    );
  }, [startFinishMeta]);

  useEffect(() => {
    if (sheetConnection) {
      window.localStorage.setItem(STORAGE_KEYS.sheetMeta, JSON.stringify(sheetConnection));
    } else {
      window.localStorage.removeItem(STORAGE_KEYS.sheetMeta);
    }
  }, [sheetConnection]);

  // Initialize Firebase auth state listener & check server capabilities
  useEffect(() => {
    const unsubscribe = initAuth(
      (authUser) => {
        setUser(authUser);
        setHasAccessToken(Boolean(getAccessToken()));
      },
      (authUser) => {
        setUser(authUser);
        setHasAccessToken(false);
      }
    );

    fetch('/api/capabilities')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { telegramConfigured?: boolean } | null) => {
        if (data && typeof data.telegramConfigured === 'boolean') {
          setTelegramConfigured(data.telegramConfigured);
        }
      })
      .catch(() => {
        // Non-blocking capability check
      });

    return () => unsubscribe();
  }, []);

  const handleGoogleSignIn = async () => {
    setIsLoggingIn(true);
    setAuthError(null);
    try {
      const result = await googleSignIn();
      setUser(result.user);
      setHasAccessToken(true);
      if (sheetConnection?.spreadsheetId) {
        void refreshConnectedSheet(sheetConnection.spreadsheetId, sheetConnection.selectedSheetName, result.accessToken);
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Gagal masuk dengan akun Google. Silakan coba lagi.'
      );
    } finally {
      setIsLoggingIn(false);
    }
  };

  const handleSignOut = async () => {
    await logout();
    setUser(null);
    setHasAccessToken(false);
  };

  const handleExpiredToken = () => {
    clearAccessToken();
    setHasAccessToken(false);
    setSheetsError('Sesi akses Google Sheets Anda sudah berakhir. Silakan klik Masuk dengan Google kembali.');
  };

  const handleSelectTemplate = (templateId: string) => {
    setActiveTemplateId(templateId);
    const found = templates.find((t) => t.id === templateId);
    if (found) {
      setFieldValues(buildInitialFieldValues(found));
      if (sheetConnection && sheetConnection.headers.length > 0) {
        const vars = extractTemplateVariables(found.body);
        setSheetConnection((prev) =>
          prev
            ? {
                ...prev,
                columnMapping: autoMatchSheetColumns(vars, prev.headers, found),
              }
            : null
        );
      }
    }
  };

  const handleSyncNowDateTime = () => {
    const now = new Date();
    const vars = extractTemplateVariables(activeTemplate.body);
    setFieldValues((prev) => {
      const next = { ...prev };
      for (const key of vars) {
        if (isDateVariable(key)) {
          next[key] = formatReportDate(now, activeTemplate.dateFormat);
        } else if (isSingleTimeVariable(key)) {
          next[key] = formatReportTime(now, activeTemplate.timeZoneLabel);
        }
      }
      if (isUnifiedFlightsMode(activeTemplate.mode)) {
        next.date = formatReportDate(now, activeTemplate.dateFormat);
      }
      return next;
    });
    if (isUnifiedFlightsMode(activeTemplate.mode)) {
      setStartFinishMeta((prev) => ({
        ...prev,
        greeting: getAutoIndonesianGreeting(),
      }));
    }
  };

  const handleApplyDefaultValues = () => {
    setFieldValues(buildInitialFieldValues(activeTemplate));
    if (isUnifiedFlightsMode(activeTemplate.mode)) {
      setFlightEntries(DEFAULT_CLEANING_ENTRIES);
      setStartFinishMeta((prev) => ({
        ...prev,
        greeting: getAutoIndonesianGreeting(),
        scope: 'all',
      }));
    }
  };

  const handleAddFlightEntry = (airlineGroup: 'QG' | 'GA') => {
    const created: FlightCleaningEntry = {
      id: `flight-${airlineGroup.toLowerCase()}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      airlineGroup,
      registrasi: '',
      flightNumber: '',
      parkingStand: '',
      jobType: airlineGroup === 'QG' ? 'Daily Interior Cleaning' : 'Interior Cleaning',
      vacuumType: 'Dry Vacuuming',
      timeStart: '',
      timeFinish: '',
      status: 'Closed',
    };
    setFlightEntries((prev) => [...prev, created]);
  };

  const handleUpdateFlightEntry = (id: string, patch: Partial<FlightCleaningEntry>) => {
    setFlightEntries((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
  };

  const handleRemoveFlightEntry = (id: string) => {
    setFlightEntries((prev) => prev.filter((item) => item.id !== id));
    setStartFinishMeta((prev) => (prev.scope === id ? { ...prev, scope: 'all' } : prev));
  };

  const buildAutoDraftTitle = () => {
    const dateLabel =
      fieldValues.date ||
      fieldValues.tanggal ||
      formatReportDate(new Date(), 'id_short');
    if (isUnifiedFlightsMode(activeTemplate.mode)) {
      const qgCount = flightEntries.filter((e) => e.airlineGroup === 'QG').length;
      const gaCount = flightEntries.filter((e) => e.airlineGroup === 'GA').length;
      return `Draf ${dateLabel} · ${qgCount} QG, ${gaCount} GA`;
    }
    return `Draf ${activeTemplate.name} · ${dateLabel}`;
  };

  const handleSaveNewDraft = (customTitle?: string) => {
    const title = customTitle?.trim() || buildAutoDraftTitle();
    const created: ReportDraft = {
      id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title,
      savedAt: new Date().toISOString(),
      templateId: activeTemplate.id,
      templateName: activeTemplate.name,
      values: { ...fieldValues },
      flightEntries: flightEntries.map((e) => ({ ...e })),
      emptySectionBehavior,
      startFinishMeta: { ...startFinishMeta },
      destinationId: selectedDestinationId,
    };
    setDrafts((prev) => [created, ...prev]);
    setActiveDraftId(created.id);
    setLastSuccessNotice(`Draf "${created.title}" berhasil disimpan.`);
  };

  const handleUpdateActiveDraft = () => {
    if (!activeDraftId) return;
    const nowIso = new Date().toISOString();
    let updatedTitle = '';
    setDrafts((prev) =>
      prev.map((d) => {
        if (d.id !== activeDraftId) return d;
        updatedTitle = d.title;
        return {
          ...d,
          savedAt: nowIso,
          templateId: activeTemplate.id,
          templateName: activeTemplate.name,
          values: { ...fieldValues },
          flightEntries: flightEntries.map((e) => ({ ...e })),
          emptySectionBehavior,
          startFinishMeta: { ...startFinishMeta },
          destinationId: selectedDestinationId,
        };
      })
    );
    if (updatedTitle) {
      setLastSuccessNotice(`Perubahan pada draf "${updatedTitle}" berhasil diperbarui.`);
    }
  };

  const handleLoadDraft = (draft: ReportDraft) => {
    const templateExists = templates.some((t) => t.id === draft.templateId);
    if (templateExists) {
      setActiveTemplateId(draft.templateId);
    }
    setFieldValues({ ...draft.values });
    setFlightEntries(draft.flightEntries.map((e) => ({ ...e })));
    setEmptySectionBehavior(draft.emptySectionBehavior);
    setStartFinishMeta({ ...draft.startFinishMeta });
    if (destinations.some((d) => d.id === draft.destinationId)) {
      setSelectedDestinationId(draft.destinationId);
    }
    setActiveDraftId(draft.id);
    setActiveTab('compose');
    setLastSuccessNotice(`Draf "${draft.title}" berhasil dimuat ke formulir.`);
  };

  const handleRenameDraft = (id: string, newTitle: string) => {
    setDrafts((prev) =>
      prev.map((d) => (d.id === id ? { ...d, title: newTitle } : d))
    );
  };

  const handleDuplicateDraft = (draft: ReportDraft) => {
    const copy: ReportDraft = {
      ...draft,
      id: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      title: `${draft.title} (Salinan)`,
      savedAt: new Date().toISOString(),
      values: { ...draft.values },
      flightEntries: draft.flightEntries.map((e) => ({ ...e })),
      startFinishMeta: { ...draft.startFinishMeta },
    };
    setDrafts((prev) => [copy, ...prev]);
    setLastSuccessNotice(`Draf "${copy.title}" berhasil diduplikat.`);
  };

  const handleDeleteDraft = (id: string) => {
    setDrafts((prev) => prev.filter((d) => d.id !== id));
    if (activeDraftId === id) {
      setActiveDraftId(null);
    }
  };

  const refreshConnectedSheet = async (
    spreadsheetId: string,
    preferredSheetName?: string,
    explicitToken?: string
  ) => {
    const token = explicitToken ?? getAccessToken();
    if (!token) {
      handleExpiredToken();
      return;
    }

    setIsSyncingSheets(true);
    setSheetsError(null);
    try {
      const meta = await getSpreadsheetMetadata(token, spreadsheetId);
      const chosenSheet =
        meta.sheets.find((s) => s.title === preferredSheetName)?.title ??
        meta.sheets[0]?.title;

      if (!chosenSheet) {
        throw new Error('Spreadsheet ini tidak memiliki tab sheet yang dapat dibaca.');
      }

      const data = await readSheetData(token, meta.spreadsheetId, chosenSheet);
      const vars = extractTemplateVariables(activeTemplate.body);
      const autoMap = autoMatchSheetColumns(vars, data.headers, activeTemplate);

      setSheetConnection((prev) => ({
        spreadsheetId: meta.spreadsheetId,
        spreadsheetTitle: meta.title,
        spreadsheetUrl: meta.spreadsheetUrl,
        selectedSheetName: chosenSheet,
        availableSheets: meta.sheets,
        headers: data.headers,
        rows: data.rows,
        lastSyncedAt: new Date().toISOString(),
        autoAppendOnSend: prev?.autoAppendOnSend ?? true,
        columnMapping:
          prev && prev.spreadsheetId === meta.spreadsheetId && prev.selectedSheetName === chosenSheet
            ? { ...autoMap, ...prev.columnMapping }
            : autoMap,
      }));
    } catch (err) {
      if (err instanceof Error && err.message === 'TOKEN_EXPIRED') {
        handleExpiredToken();
      } else {
        setSheetsError(
          err instanceof Error ? err.message : 'Gagal membaca data dari Google Sheets.'
        );
      }
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const handleConnectSpreadsheet = async (urlOrId: string) => {
    const parsedId = extractSpreadsheetId(urlOrId);
    if (!parsedId) {
      setSheetsError('URL atau ID Google Sheets tidak dikenali. Pastikan tautan berasal dari docs.google.com/spreadsheets/d/...');
      return;
    }
    await refreshConnectedSheet(parsedId);
  };

  const handleSelectSheetTab = async (sheetName: string) => {
    if (!sheetConnection) return;
    await refreshConnectedSheet(sheetConnection.spreadsheetId, sheetName);
  };

  const handleConfirmCreateSpreadsheet = async () => {
    if (!pendingCreateSheetTitle) return;
    const token = getAccessToken();
    if (!token) {
      setPendingCreateSheetTitle(null);
      handleExpiredToken();
      return;
    }

    setIsSyncingSheets(true);
    setSheetsError(null);
    try {
      const now = new Date();
      let headers: string[];
      let sampleRow: string[];

      const isFlightsTemplate = isUnifiedFlightsMode(activeTemplate.mode);

      if (isFlightsTemplate) {
        headers = [
          'Tanggal',
          'Kategori',
          'Registrasi',
          'Flight Number',
          'Parking Stand',
          'Job',
          'Vacuum',
          'Time Start',
          'Time Finish',
          'Status',
          'Tujuan Pengiriman',
        ];
        const firstEntry = flightEntries[0];
        sampleRow = [
          formatReportDate(now, activeTemplate.dateFormat),
          firstEntry?.airlineGroup ?? 'GA',
          firstEntry?.registrasi || 'PK-GMW',
          firstEntry?.flightNumber || 'GA 112',
          firstEntry?.parkingStand || '6',
          firstEntry?.jobType || 'Interior Cleaning',
          firstEntry?.vacuumType || 'Dry Vacuuming',
          firstEntry?.timeStart || '20:30',
          firstEntry?.timeFinish || '21:30',
          firstEntry?.status ?? 'Closed',
          destinations.find((d) => d.id === selectedDestinationId)?.name ?? 'Grup Operasional',
        ];
      } else {
        const vars = extractTemplateVariables(activeTemplate.body);
        headers = [
          ...vars.map((k) => getFieldDefinition(activeTemplate, k).label),
          'Tujuan Pengiriman',
          'Status',
        ];
        sampleRow = [
          ...vars.map((k) => {
            if (isDateVariable(k)) return formatReportDate(now, activeTemplate.dateFormat);
            if (isSingleTimeVariable(k)) return formatReportTime(now, activeTemplate.timeZoneLabel);
            return fieldValues[k] || activeTemplate.fields[k]?.defaultValue || '';
          }),
          destinations.find((d) => d.id === selectedDestinationId)?.name ?? 'Grup Operasional',
          'Contoh Awal',
        ];
      }

      const created = await createReportSpreadsheet(
        token,
        pendingCreateSheetTitle,
        'Laporan Harian',
        headers,
        sampleRow
      );

      setPendingCreateSheetTitle(null);
      await refreshConnectedSheet(created.spreadsheetId, created.sheets[0]?.title, token);
      setLastSuccessNotice(
        `Spreadsheet "${created.title}" berhasil dibuat dan langsung terhubung ke LaporBot.`
      );
    } catch (err) {
      setPendingCreateSheetTitle(null);
      if (err instanceof Error && err.message === 'TOKEN_EXPIRED') {
        handleExpiredToken();
      } else {
        setSheetsError(
          err instanceof Error ? err.message : 'Gagal membuat spreadsheet baru di Google Sheets.'
        );
      }
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const parseSheetRowsToFlightEntries = (
    rows: string[][],
    headers: string[]
  ): FlightCleaningEntry[] | null => {
    const norm = headers.map((h) => h.toLowerCase().replace(/[^a-z0-9]/g, ''));
    const idxCat = norm.findIndex((h) => h.includes('kategori') || h.includes('airline') || h.includes('maskapai'));
    const idxReg = norm.findIndex((h) => h.includes('registrasi') || h.includes('reg'));
    const idxFlt = norm.findIndex((h) => h.includes('flight') || h.includes('flt'));
    const idxStand = norm.findIndex((h) => h.includes('stand') || h.includes('parking'));
    const idxJob = norm.findIndex((h) => h.includes('job') || h.includes('pekerjaan'));
    const idxVac = norm.findIndex((h) => h.includes('vacuum') || h.includes('vakum'));
    const idxStart = norm.findIndex((h) => h.includes('start') || h.includes('mulai'));
    const idxFinish = norm.findIndex((h) => h.includes('finish') || h.includes('selesai'));
    const idxStatus = norm.findIndex((h) => h.includes('status'));
    const idxDate = norm.findIndex((h) => h.includes('tanggal') || h.includes('date'));

    if (idxReg < 0 && idxFlt < 0) return null;

    const latestDate = idxDate >= 0 ? (rows[rows.length - 1]?.[idxDate] ?? '').trim() : '';
    const matchingRows =
      idxDate >= 0 && latestDate
        ? rows.filter((r) => (r[idxDate] ?? '').trim() === latestDate)
        : [rows[rows.length - 1]];

    const parsed: FlightCleaningEntry[] = matchingRows
      .filter((r) => r && r.some((cell) => cell.trim() !== ''))
      .map((r, i) => {
        const rawCat = idxCat >= 0 ? (r[idxCat] ?? '').toUpperCase() : '';
        const rawFlt = idxFlt >= 0 ? (r[idxFlt] ?? '').toUpperCase() : '';
        const airlineGroup: 'QG' | 'GA' =
          rawCat.includes('GA') || (!rawCat.includes('QG') && rawFlt.startsWith('GA'))
            ? 'GA'
            : 'QG';
        const rawStatus = idxStatus >= 0 ? (r[idxStatus] ?? '').toLowerCase() : '';
        return {
          id: `sheet-flight-${Date.now()}-${i}`,
          airlineGroup,
          registrasi: idxReg >= 0 ? (r[idxReg] ?? '').trim() : '',
          flightNumber: idxFlt >= 0 ? (r[idxFlt] ?? '').trim() : '',
          parkingStand: idxStand >= 0 ? (r[idxStand] ?? '').trim() : '',
          jobType:
            (idxJob >= 0 ? (r[idxJob] ?? '').trim() : '') ||
            (airlineGroup === 'QG' ? 'Daily Interior Cleaning' : 'Interior Cleaning'),
          vacuumType:
            (idxVac >= 0 ? (r[idxVac] ?? '').trim() : '') || 'Dry Vacuuming',
          timeStart: idxStart >= 0 ? (r[idxStart] ?? '').trim() : '',
          timeFinish: idxFinish >= 0 ? (r[idxFinish] ?? '').trim() : '',
          status: rawStatus.includes('cancel') ? 'Cancel' : 'Closed',
        };
      });

    return parsed.length > 0 ? parsed : null;
  };

  const applyRowToComposer = (row: string[], headers: string[], mapping: Record<string, string>) => {
    const now = new Date();
    if (isUnifiedFlightsMode(activeTemplate.mode)) {
      const parsed = parseSheetRowsToFlightEntries([row], headers);
      if (parsed && parsed.length > 0) {
        setFlightEntries((prev) => [...prev, ...parsed]);
        setFieldValues((prev) => ({
          ...prev,
          date: formatReportDate(now, activeTemplate.dateFormat),
        }));
        return;
      }
    }

    const vars = extractTemplateVariables(activeTemplate.body);
    const updated: Record<string, string> = { ...fieldValues };

    for (const [varKey, headerName] of Object.entries(mapping)) {
      if (!headerName) continue;
      const colIdx = headers.indexOf(headerName);
      if (colIdx >= 0 && row[colIdx] !== undefined && row[colIdx].trim() !== '') {
        updated[varKey] = row[colIdx];
      }
    }

    // Always keep date & single time fresh to today/now
    for (const key of vars) {
      if (isDateVariable(key)) {
        updated[key] = formatReportDate(now, activeTemplate.dateFormat);
      } else if (isSingleTimeVariable(key)) {
        updated[key] = formatReportTime(now, activeTemplate.timeZoneLabel);
      }
    }
    setFieldValues(updated);
  };

  const handlePullLatestFromSheets = async () => {
    if (!sheetConnection) return;
    const token = getAccessToken();
    if (!token) {
      handleExpiredToken();
      setActiveTab('sheets');
      return;
    }

    setIsSyncingSheets(true);
    setSheetsError(null);
    try {
      const data = await readSheetData(
        token,
        sheetConnection.spreadsheetId,
        sheetConnection.selectedSheetName
      );
      const vars = extractTemplateVariables(activeTemplate.body);
      const mergedMap = {
        ...autoMatchSheetColumns(vars, data.headers, activeTemplate),
        ...sheetConnection.columnMapping,
      };

      setSheetConnection((prev) =>
        prev
          ? {
              ...prev,
              headers: data.headers,
              rows: data.rows,
              lastSyncedAt: new Date().toISOString(),
              columnMapping: mergedMap,
            }
          : null
      );

      if (data.rows.length > 0) {
        if (isUnifiedFlightsMode(activeTemplate.mode)) {
          const parsedFlights = parseSheetRowsToFlightEntries(data.rows, data.headers);
          if (parsedFlights && parsedFlights.length > 0) {
            setFlightEntries(parsedFlights);
            setFieldValues((prev) => ({
              ...prev,
              date: formatReportDate(new Date(), activeTemplate.dateFormat),
            }));
            setLastSuccessNotice(
              `${parsedFlights.length} penerbangan dari tanggal terbaru di "${sheetConnection.spreadsheetTitle}" berhasil dimuat otomatis.`
            );
            return;
          }
        }

        const latestRow = data.rows[data.rows.length - 1];
        applyRowToComposer(latestRow, data.headers, mergedMap);
        setLastSuccessNotice(
          `Data baris terbaru dari "${sheetConnection.spreadsheetTitle}" berhasil dimuat. Tanggal & waktu otomatis disesuaikan ke hari ini.`
        );
      } else {
        setLastSuccessNotice('Spreadsheet terhubung, namun belum ada baris data untuk ditarik.');
      }
    } catch (err) {
      if (err instanceof Error && err.message === 'TOKEN_EXPIRED') {
        handleExpiredToken();
      } else {
        setSheetsError(
          err instanceof Error ? err.message : 'Gagal menarik baris terbaru dari Google Sheets.'
        );
      }
    } finally {
      setIsSyncingSheets(false);
    }
  };

  const cleaningRendered = useMemo(
    () =>
      renderCleaningFlightsReport(
        fieldValues.date ?? '',
        flightEntries,
        emptySectionBehavior,
        activeTemplate.botTemplates
      ),
    [fieldValues.date, flightEntries, emptySectionBehavior, activeTemplate.botTemplates]
  );

  const startFinishRendered = useMemo(
    () =>
      renderStartFinishReports({
        dateValue: fieldValues.date ?? '',
        entries: flightEntries,
        scope: startFinishMeta.scope,
        greeting: startFinishMeta.greeting,
        recipientTeam: startFinishMeta.recipientTeam,
        timeZoneLabel: activeTemplate.timeZoneLabel || 'WIB',
        botTemplates: activeTemplate.botTemplates,
      }),
    [
      fieldValues.date,
      flightEntries,
      startFinishMeta,
      activeTemplate.timeZoneLabel,
      activeTemplate.botTemplates,
    ]
  );

  const renderedReport = useMemo(() => {
    if (isUnifiedFlightsMode(activeTemplate.mode)) {
      if (pendingDispatchStage === 'cleaning') return cleaningRendered;
      if (pendingDispatchStage === 'start') {
        if (pendingDispatchEntryId) {
          const single = startFinishRendered.startMessages.find(
            (m) => m.entry.id === pendingDispatchEntryId
          );
          if (single) return single.report;
        }
        return startFinishRendered.startReport;
      }
      if (pendingDispatchStage === 'finish') {
        if (pendingDispatchEntryId) {
          const single = startFinishRendered.finishMessages.find(
            (m) => m.entry.id === pendingDispatchEntryId
          );
          if (single) return single.report;
        }
        return startFinishRendered.finishReport;
      }
      if (pendingDispatchStage === 'start_finish') {
        return {
          text: `${startFinishRendered.startReport.text}\n\n────────────\n\n${startFinishRendered.finishReport.text}`,
          variables: ['date'],
          missingVariables: Array.from(
            new Set([
              ...startFinishRendered.startReport.missingVariables,
              ...startFinishRendered.finishReport.missingVariables,
            ])
          ),
          unchangedVariables: [],
        };
      }
      return {
        text: `${cleaningRendered.text}\n\n────────────\n\n${startFinishRendered.startReport.text}\n\n────────────\n\n${startFinishRendered.finishReport.text}`,
        variables: ['date'],
        missingVariables: Array.from(
          new Set([
            ...cleaningRendered.missingVariables,
            ...startFinishRendered.startReport.missingVariables,
            ...startFinishRendered.finishReport.missingVariables,
          ])
        ),
        unchangedVariables: [],
      };
    }
    return renderReportTemplate(
      activeTemplate,
      fieldValues,
      lastSentValuesByTemplate[activeTemplate.id]
    );
  }, [
    activeTemplate,
    fieldValues,
    cleaningRendered,
    pendingDispatchStage,
    pendingDispatchEntryId,
    startFinishRendered,
    lastSentValuesByTemplate,
  ]);

  const messagesToSend = useMemo(() => {
    if (!isUnifiedFlightsMode(activeTemplate.mode)) {
      return [{ label: 'Pratinjau Pesan Final', text: renderedReport.text }];
    }
    if (pendingDispatchStage === 'cleaning') {
      return [{ label: 'Bot 1 · Cleaning Report (Format 1)', text: cleaningRendered.text }];
    }
    if (pendingDispatchStage === 'start') {
      const list = pendingDispatchEntryId
        ? startFinishRendered.startMessages.filter((m) => m.entry.id === pendingDispatchEntryId)
        : startFinishRendered.startMessages;
      if (list.length === 0) {
        return [{ label: 'Bot 2 · Start Report', text: startFinishRendered.startReport.text }];
      }
      return list.map((m) => ({
        label: `Bot 2 · Start Report (${m.label})`,
        text: m.report.text,
      }));
    }
    if (pendingDispatchStage === 'finish') {
      const list = pendingDispatchEntryId
        ? startFinishRendered.finishMessages.filter((m) => m.entry.id === pendingDispatchEntryId)
        : startFinishRendered.finishMessages;
      if (list.length === 0) {
        return [{ label: 'Bot 3 · Finish Report', text: startFinishRendered.finishReport.text }];
      }
      return list.map((m) => ({
        label: `Bot 3 · Finish Report (${m.label})`,
        text: m.report.text,
      }));
    }
    if (pendingDispatchStage === 'start_finish') {
      return [
        ...startFinishRendered.startMessages.map((m) => ({
          label: `Bot 2 · Start Report (${m.label})`,
          text: m.report.text,
        })),
        ...startFinishRendered.finishMessages.map((m) => ({
          label: `Bot 3 · Finish Report (${m.label})`,
          text: m.report.text,
        })),
      ];
    }
    return [
      { label: 'Bot 1 · Cleaning Report (Format 1)', text: cleaningRendered.text },
      ...startFinishRendered.startMessages.map((m) => ({
        label: `Bot 2 · Start Report (${m.label})`,
        text: m.report.text,
      })),
      ...startFinishRendered.finishMessages.map((m) => ({
        label: `Bot 3 · Finish Report (${m.label})`,
        text: m.report.text,
      })),
    ];
  }, [
    activeTemplate.mode,
    pendingDispatchStage,
    pendingDispatchEntryId,
    renderedReport.text,
    cleaningRendered.text,
    startFinishRendered,
  ]);

  const modalStageTitle = useMemo(() => {
    if (!isUnifiedFlightsMode(activeTemplate.mode)) return undefined;
    switch (pendingDispatchStage) {
      case 'cleaning':
        return 'Bot 1 · Cleaning Report';
      case 'start': {
        const single = pendingDispatchEntryId
          ? startFinishRendered.startMessages.find((m) => m.entry.id === pendingDispatchEntryId)
          : null;
        return single
          ? `Bot 2 · Start Report (${single.label})`
          : `Bot 2 · Semua Start Report (${startFinishRendered.startMessages.length} Pesan)`;
      }
      case 'finish': {
        const single = pendingDispatchEntryId
          ? startFinishRendered.finishMessages.find((m) => m.entry.id === pendingDispatchEntryId)
          : null;
        return single
          ? `Bot 3 · Finish Report (${single.label})`
          : `Bot 3 · Semua Finish Report (${startFinishRendered.finishMessages.length} Pesan)`;
      }
      case 'start_finish':
        return `Bot 2 & 3 · Semua Start & Finish (${startFinishRendered.startMessages.length + startFinishRendered.finishMessages.length} Pesan)`;
      case 'all_three':
        return `Semua 3 Bot (${1 + startFinishRendered.startMessages.length + startFinishRendered.finishMessages.length} Pesan)`;
    }
  }, [activeTemplate.mode, pendingDispatchStage, pendingDispatchEntryId, startFinishRendered]);

  const modalFlightEntries = useMemo(() => {
    if (!isUnifiedFlightsMode(activeTemplate.mode)) return flightEntries;
    if (
      (pendingDispatchStage === 'start' || pendingDispatchStage === 'finish') &&
      pendingDispatchEntryId
    ) {
      return startFinishRendered.targetEntries.filter((e) => e.id === pendingDispatchEntryId);
    }
    return startFinishRendered.targetEntries;
  }, [
    activeTemplate.mode,
    pendingDispatchStage,
    pendingDispatchEntryId,
    startFinishRendered.targetEntries,
    flightEntries,
  ]);

  const selectedDestination =
    destinations.find((d) => d.id === selectedDestinationId) ?? destinations[0];

  const handleConfirmSendReport = async () => {
    setIsSendingReport(true);
    setSendError(null);

    const token = getAccessToken();
    const isFlightsTemplate = isUnifiedFlightsMode(activeTemplate.mode);
    const shouldWriteSheet = Boolean(
      sheetConnection && (logToSheets || selectedDestination.channel === 'sheets_only')
    );

    const outgoingPayloads = messagesToSend.map((m) => m.text);
    const combinedPreview = outgoingPayloads.join('\n\n────────────\n\n');

    try {
      // 1. Dispatch 1 or 2 messages sequentially to destination channel
      if (
        selectedDestination.channel === 'google_chat' ||
        selectedDestination.channel === 'slack' ||
        selectedDestination.channel === 'discord' ||
        selectedDestination.channel === 'telegram'
      ) {
        if (!token) {
          throw new Error('Silakan masuk dengan akun Google terlebih dahulu sebelum mengirim laporan otomatis.');
        }

        for (const msgText of outgoingPayloads) {
          const res = await fetch('/api/dispatch', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
            },
            body: JSON.stringify({
              channel: selectedDestination.channel,
              message: msgText,
              webhookUrl: selectedDestination.webhookUrl,
              chatId: selectedDestination.telegramChatId,
            }),
          });

          const payload = (await res.json().catch(() => ({}))) as { error?: string };
          if (!res.ok) {
            throw new Error(payload.error || 'Pengiriman otomatis ke saluran tujuan gagal.');
          }
        }
      } else if (selectedDestination.channel === 'whatsapp') {
        try {
          await navigator.clipboard.writeText(combinedPreview);
        } catch {
          // Clipboard copy is best-effort
        }
      }

      // 2. Append confirmed row(s) to Google Sheets if enabled
      let loggedToSheet = false;
      if (shouldWriteSheet && sheetConnection) {
        if (!token) {
          throw new Error('Sesi Google berakhir sebelum mencatat ke Google Sheets. Silakan masuk ulang.');
        }

        if (isFlightsTemplate && modalFlightEntries.length > 0) {
          const rowsToAppend = modalFlightEntries.map((entry) => [
            fieldValues.date ?? '',
            entry.airlineGroup,
            formatFullReg(entry.registrasi),
            formatFullFlight(entry.flightNumber, entry.airlineGroup),
            entry.parkingStand || '-',
            entry.jobType ||
              (entry.airlineGroup === 'QG' ? 'Daily Interior Cleaning' : 'Interior Cleaning'),
            entry.vacuumType || 'Dry Vacuuming',
            entry.status === 'Cancel' ? '-' : entry.timeStart,
            entry.status === 'Cancel' ? '-' : entry.timeFinish,
            entry.status === 'Cancel'
              ? 'CANCELLED'
              : pendingDispatchStage === 'start'
                ? 'IN PROGRESS'
                : pendingDispatchStage === 'cleaning'
                  ? 'Closed'
                  : 'COMPLETED',
            selectedDestination.name,
          ]);
          await appendReportRows(
            token,
            sheetConnection.spreadsheetId,
            sheetConnection.selectedSheetName,
            rowsToAppend
          );
          loggedToSheet = true;
        } else {
          const headers = sheetConnection.headers;
          let rowValues: string[];

          if (headers.length > 0) {
            rowValues = headers.map((header) => {
              const matchedVar = Object.entries(sheetConnection.columnMapping).find(
                ([, mappedHeader]) => mappedHeader === header
              )?.[0];
              if (matchedVar) {
                return fieldValues[matchedVar] ?? '';
              }
              const normHeader = header.toLowerCase();
              if (normHeader.includes('tujuan')) return selectedDestination.name;
              if (normHeader.includes('status')) return 'Terkirim';
              return '';
            });
          } else {
            rowValues = [
              ...renderedReport.variables.map((k) => fieldValues[k] ?? ''),
              selectedDestination.name,
              'Terkirim',
            ];
          }

          await appendReportRow(
            token,
            sheetConnection.spreadsheetId,
            sheetConnection.selectedSheetName,
            rowValues
          );
          loggedToSheet = true;
        }

        // Refresh rows silently in background
        void refreshConnectedSheet(
          sheetConnection.spreadsheetId,
          sheetConnection.selectedSheetName,
          token
        );
      }

      const stageSuffix = isFlightsTemplate
        ? pendingDispatchStage === 'cleaning'
          ? ' (Bot 1 · Cleaning Report)'
          : pendingDispatchStage === 'start'
            ? ' (Bot 2 · Start Report)'
            : pendingDispatchStage === 'finish'
              ? ' (Bot 3 · Finish Report)'
              : pendingDispatchStage === 'start_finish'
                ? ' (Bot 2 & 3 · Start & Finish)'
                : ' (Semua 3 Bot)'
        : '';

      const newLog: DeliveryLog = {
        id: `log-${Date.now()}`,
        sentAt: new Date().toISOString(),
        reportDate: fieldValues.date ?? fieldValues.tanggal ?? '',
        reportTime: fieldValues.waktu ?? fieldValues.time ?? modalFlightEntries[0]?.timeFinish ?? modalFlightEntries[0]?.timeStart ?? '',
        templateName: `${activeTemplate.name}${stageSuffix}`,
        destinationName: selectedDestination.name,
        channel: selectedDestination.channel,
        status: 'sent',
        sheetsLogged: loggedToSheet,
        sheetName: sheetConnection?.selectedSheetName,
        messagePreview: combinedPreview,
      };

      setLogs((prev) => [newLog, ...prev]);
      setLastSentValuesByTemplate((prev) => ({
        ...prev,
        [activeTemplate.id]: { ...fieldValues },
      }));
      setConfirmSendOpen(false);
      setLastSuccessNotice(
        selectedDestination.channel === 'whatsapp'
          ? `Laporan${stageSuffix} terkonfirmasi & disalin untuk WhatsApp${loggedToSheet ? ' serta tercatat di Google Sheets' : ''}.`
          : selectedDestination.channel === 'sheets_only'
            ? `Laporan${stageSuffix} berhasil dikonfirmasi dan dicatat ke Google Sheets (${sheetConnection?.selectedSheetName}).`
            : `${outgoingPayloads.length} pesan laporan${stageSuffix} berhasil dikirim otomatis ke "${selectedDestination.name}"${loggedToSheet ? ' dan dicatat ke Google Sheets' : ''}.`
      );
    } catch (err) {
      const message =
        err instanceof Error ? err.message : 'Terjadi kesalahan saat mengirim laporan.';
      if (message === 'TOKEN_EXPIRED') {
        handleExpiredToken();
        setSendError('Sesi Google Anda berakhir. Silakan masuk ulang lalu coba kirim kembali.');
      } else {
        setSendError(message);
      }

      const failedLog: DeliveryLog = {
        id: `log-${Date.now()}`,
        sentAt: new Date().toISOString(),
        reportDate: fieldValues.date ?? fieldValues.tanggal ?? '',
        reportTime: fieldValues.waktu ?? fieldValues.time ?? '',
        templateName: activeTemplate.name,
        destinationName: selectedDestination.name,
        channel: selectedDestination.channel,
        status: 'failed',
        sheetsLogged: false,
        messagePreview: combinedPreview,
        errorMessage: message,
      };
      setLogs((prev) => [failedLog, ...prev]);
    } finally {
      setIsSendingReport(false);
    }
  };

  const currentHeader = TAB_TITLES[activeTab];

  return (
    <div className="min-h-screen flex bg-slate-50 text-slate-900">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          setLastSuccessNotice(null);
        }}
        user={user}
        hasAccessToken={hasAccessToken}
        isLoggingIn={isLoggingIn}
        onSignIn={() => void handleGoogleSignIn()}
        onSignOut={() => void handleSignOut()}
        sheetConnection={sheetConnection}
        draftCount={drafts.length}
        deliveryCount={logs.length}
        mobileOpen={mobileNavOpen}
        onCloseMobile={() => setMobileNavOpen(false)}
      />

      <div className="flex-1 min-w-0 flex flex-col">
        {/* Workspace Top Header */}
        <header className="h-16 bg-white border-b border-slate-200 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileNavOpen(true)}
              className="lg:hidden p-2 -ml-2 text-slate-600 hover:text-slate-900 rounded-md"
              aria-label="Buka menu navigasi"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="min-w-0">
              <div className="text-xs text-slate-500 hidden sm:block">
                LaporBot / {currentHeader.title}
              </div>
              <h1 className="text-base sm:text-lg font-semibold text-slate-900 truncate">
                {currentHeader.title}
              </h1>
            </div>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            {!hasAccessToken ? (
              <GoogleSignInButton
                onClick={() => void handleGoogleSignIn()}
                loading={isLoggingIn}
                label="Masuk Google"
              />
            ) : (
              <div className="hidden sm:flex items-center gap-2 text-xs text-slate-600 whitespace-nowrap">
                <span>Terhubung ke Google Sheets</span>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-slate-900">{user?.email}</span>
              </div>
            )}
          </div>
        </header>

        {/* Main Content Viewport */}
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-6 max-w-[1280px] w-full mx-auto space-y-6">
          {authError && (
            <div className="px-4 py-3 rounded-lg bg-red-50 border border-red-200 text-sm text-red-800">
              {authError}
            </div>
          )}

          {activeTab === 'compose' && (
            <ReportComposerView
              templates={templates}
              activeTemplate={activeTemplate}
              onSelectTemplate={handleSelectTemplate}
              values={fieldValues}
              onChangeValue={(key, val) =>
                setFieldValues((prev) => ({ ...prev, [key]: val }))
              }
              flightEntries={flightEntries}
              onAddFlightEntry={handleAddFlightEntry}
              onUpdateFlightEntry={handleUpdateFlightEntry}
              onRemoveFlightEntry={handleRemoveFlightEntry}
              emptySectionBehavior={emptySectionBehavior}
              onChangeEmptySectionBehavior={setEmptySectionBehavior}
              startFinishMeta={startFinishMeta}
              onChangeStartFinishMeta={(patch) =>
                setStartFinishMeta((prev) => ({ ...prev, ...patch }))
              }
              cleaningRendered={cleaningRendered}
              startFinishRendered={startFinishRendered}
              onSyncNowDateTime={handleSyncNowDateTime}
              onApplyDefaultValues={handleApplyDefaultValues}
              rendered={renderedReport}
              destinations={destinations}
              selectedDestinationId={selectedDestination.id}
              onSelectDestination={setSelectedDestinationId}
              sheetConnection={sheetConnection}
              logToSheets={logToSheets}
              onToggleLogToSheets={setLogToSheets}
              onPullLatestFromSheets={handlePullLatestFromSheets}
              isSyncingSheets={isSyncingSheets}
              onOpenConfirmModal={(stage, entryId) => {
                if (stage) setPendingDispatchStage(stage);
                setPendingDispatchEntryId(entryId ?? null);
                setSendError(null);
                setConfirmSendOpen(true);
              }}
              onEditBotTemplate={(botTab) => {
                setTemplateEditorBotTab(botTab);
                setActiveTab('templates');
              }}
              draftCount={drafts.length}
              activeDraft={activeDraft}
              onSaveNewDraft={handleSaveNewDraft}
              onUpdateActiveDraft={handleUpdateActiveDraft}
              onDetachActiveDraft={() => setActiveDraftId(null)}
              onNavigateToDrafts={() => {
                setActiveTab('drafts');
                setLastSuccessNotice(null);
              }}
              onNavigateToSheets={() => setActiveTab('sheets')}
              onNavigateToDestinations={() => setActiveTab('destinations')}
              previousValues={lastSentValuesByTemplate[activeTemplate.id]}
              lastSuccessNotice={lastSuccessNotice}
            />
          )}

          {activeTab === 'drafts' && (
            <DraftsView
              drafts={drafts}
              activeDraftId={activeDraftId}
              onSaveCurrentAsDraft={handleSaveNewDraft}
              onLoadDraft={handleLoadDraft}
              onRenameDraft={handleRenameDraft}
              onDuplicateDraft={handleDuplicateDraft}
              onDeleteDraft={handleDeleteDraft}
              onNavigateToCompose={() => setActiveTab('compose')}
            />
          )}

          {activeTab === 'templates' && (
            <TemplateManagerView
              templates={templates}
              activeTemplateId={activeTemplate.id}
              initialBotTab={templateEditorBotTab}
              flightEntries={flightEntries}
              emptySectionBehavior={emptySectionBehavior}
              startFinishMeta={startFinishMeta}
              onSelectTemplate={handleSelectTemplate}
              onUpdateTemplate={(updated) => {
                setTemplates((prev) =>
                  prev.map((t) => (t.id === updated.id ? updated : t))
                );
              }}
              onCreateTemplate={(created) => {
                setTemplates((prev) => [...prev, created]);
                setActiveTemplateId(created.id);
                setFieldValues(buildInitialFieldValues(created));
              }}
              onDeleteTemplate={(id) => {
                setTemplates((prev) => {
                  const next = prev.filter((t) => t.id !== id);
                  if (activeTemplateId === id && next[0]) {
                    setActiveTemplateId(next[0].id);
                    setFieldValues(buildInitialFieldValues(next[0]));
                  }
                  return next;
                });
              }}
            />
          )}

          {activeTab === 'sheets' && (
            <GoogleSheetsView
              hasAccessToken={hasAccessToken}
              isLoggingIn={isLoggingIn}
              onSignIn={() => void handleGoogleSignIn()}
              sheetConnection={sheetConnection}
              activeTemplate={activeTemplate}
              isBusy={isSyncingSheets}
              errorMessage={sheetsError}
              onConnectSpreadsheet={handleConnectSpreadsheet}
              onSelectSheetTab={handleSelectSheetTab}
              onRefreshSheetData={() =>
                sheetConnection
                  ? refreshConnectedSheet(
                      sheetConnection.spreadsheetId,
                      sheetConnection.selectedSheetName
                    )
                  : Promise.resolve()
              }
              onRequestCreateSpreadsheet={(title) => setPendingCreateSheetTitle(title)}
              onDisconnectSheet={() => setSheetConnection(null)}
              onUpdateColumnMapping={(varKey, colHeader) => {
                setSheetConnection((prev) =>
                  prev
                    ? {
                        ...prev,
                        columnMapping: {
                          ...prev.columnMapping,
                          [varKey]: colHeader,
                        },
                      }
                    : null
                );
              }}
              onLoadRowToComposer={(row) => {
                if (!sheetConnection) return;
                applyRowToComposer(row, sheetConnection.headers, sheetConnection.columnMapping);
                setActiveTab('compose');
                setLastSuccessNotice(
                  'Data baris dari Google Sheets berhasil dimuat ke formulir. Tanggal & waktu sudah diperbarui ke hari ini.'
                );
              }}
            />
          )}

          {activeTab === 'destinations' && (
            <DestinationsHistoryView
              destinations={destinations}
              onSaveDestination={(dest) => {
                setDestinations((prev) => {
                  const exists = prev.some((d) => d.id === dest.id);
                  return exists
                    ? prev.map((d) => (d.id === dest.id ? dest : d))
                    : [...prev, dest];
                });
              }}
              onDeleteDestination={(id) => {
                setDestinations((prev) => {
                  const next = prev.filter((d) => d.id !== id);
                  if (selectedDestinationId === id && next[0]) {
                    setSelectedDestinationId(next[0].id);
                  }
                  return next;
                });
              }}
              logs={logs}
              onClearLogs={() => setLogs([])}
              telegramConfigured={telegramConfigured}
            />
          )}
        </main>
      </div>

      {/* Mandatory Bot Confirmation Dialog before Sending Report / Logging to Google Sheets */}
      <SendReportConfirmationModal
        open={confirmSendOpen}
        onClose={() => setConfirmSendOpen(false)}
        onConfirmSend={handleConfirmSendReport}
        isSending={isSendingReport}
        template={activeTemplate}
        values={fieldValues}
        flightEntries={modalFlightEntries}
        messagesToSend={messagesToSend}
        stageTitle={modalStageTitle}
        rendered={renderedReport}
        destination={selectedDestination}
        sheetConnection={sheetConnection}
        logToSheets={logToSheets || selectedDestination.channel === 'sheets_only'}
        hasGoogleSession={hasAccessToken}
        isLoggingIn={isLoggingIn}
        onSignIn={() => void handleGoogleSignIn()}
        errorMessage={sendError}
      />

      {/* Mandatory Explicit Confirmation Dialog before Creating a Google Spreadsheet */}
      <SheetsMutationConfirmModal
        open={Boolean(pendingCreateSheetTitle)}
        title="Konfirmasi Pembuatan Spreadsheet Baru"
        description={`Apakah Anda ingin LaporBot membuat file Google Sheets baru di akun Google Anda dengan judul "${pendingCreateSheetTitle ?? ''}"?`}
        details={[
          `Tab awal: "Laporan Harian"`,
          `Kolom otomatis mengikuti variabel template "${activeTemplate.name}"`,
          `Menambahkan 1 baris header dan 1 baris contoh awal`,
        ]}
        confirmLabel="Ya, Buat Spreadsheet"
        isBusy={isSyncingSheets}
        onCancel={() => setPendingCreateSheetTitle(null)}
        onConfirm={handleConfirmCreateSpreadsheet}
      />
    </div>
  );
}
