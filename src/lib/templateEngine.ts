import type {
  DateFormatOption,
  DestinationConfig,
  EmptySectionBehavior,
  FieldDefinition,
  FlightCleaningEntry,
  ReportTemplate,
  UnifiedBotTemplates,
} from '../types/report';

const INDONESIAN_DAYS = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const INDONESIAN_MONTHS = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];
const INDONESIAN_MONTHS_SHORT = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function formatReportDate(date: Date, format: DateFormatOption): string {
  const dayName = INDONESIAN_DAYS[date.getDay()];
  const dd = String(date.getDate()).padStart(2, '0');
  const mm = String(date.getMonth() + 1).padStart(2, '0');
  const yyyy = date.getFullYear();

  switch (format) {
    case 'id_long':
      return `${dayName}, ${date.getDate()} ${INDONESIAN_MONTHS[date.getMonth()]} ${yyyy}`;
    case 'id_short':
      return `${date.getDate()} ${INDONESIAN_MONTHS_SHORT[date.getMonth()]} ${yyyy}`;
    case 'ddmmyyyy':
      return `${dd}/${mm}/${yyyy}`;
    case 'iso':
      return `${yyyy}-${mm}-${dd}`;
  }
}

export function formatReportTime(date: Date, timeZoneLabel = 'WIB'): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return timeZoneLabel ? `${hh}:${min} ${timeZoneLabel}` : `${hh}:${min}`;
}

export function formatClockHHMM(date: Date): string {
  const hh = String(date.getHours()).padStart(2, '0');
  const min = String(date.getMinutes()).padStart(2, '0');
  return `${hh}:${min}`;
}

export function getAutoIndonesianGreeting(referenceTime?: string): string {
  let hour = new Date().getHours();
  if (referenceTime) {
    const match = referenceTime.trim().match(/^(\d{1,2})[:.](\d{2})/);
    if (match) {
      const parsedHour = Number(match[1]);
      if (parsedHour >= 0 && parsedHour <= 23) {
        hour = parsedHour;
      }
    }
  }
  if (hour >= 4 && hour < 11) return 'Selamat Pagi';
  if (hour >= 11 && hour < 15) return 'Selamat Siang';
  if (hour >= 15 && hour < 18) return 'Selamat Sore';
  return 'Selamat Malam';
}

export function formatTimeWithZone(rawTime: string, timeZoneLabel = 'WIB'): string {
  const trimmed = rawTime.trim();
  if (!trimmed) return '';
  if (!timeZoneLabel) return trimmed;
  if (trimmed.toUpperCase().includes(timeZoneLabel.toUpperCase())) {
    return trimmed;
  }
  return `${trimmed} ${timeZoneLabel}`;
}

export function stripRegPrefix(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/^PK[\s-]*/i, '');
}

export function formatFullReg(raw: string): string {
  const suffix = stripRegPrefix(raw);
  return suffix ? `PK-${suffix}` : '';
}

export function stripFlightPrefix(raw: string, airlineGroup: 'QG' | 'GA'): string {
  const cleaned = raw.trim().toUpperCase();
  const groupRegex = new RegExp(`^${airlineGroup}[\\s-]*`, 'i');
  return cleaned.replace(groupRegex, '');
}

export function formatFullFlight(raw: string, airlineGroup: 'QG' | 'GA'): string {
  const num = stripFlightPrefix(raw, airlineGroup);
  return num ? `${airlineGroup}${num}` : '';
}

export function formatAutoColonTime(nextRaw: string, prevValue: string): string {
  const digits = nextRaw.replace(/\D/g, '').slice(0, 4);
  if (digits.length === 0) return '';

  const isDeleting = nextRaw.length < prevValue.length;
  if (digits.length <= 2) {
    if (digits.length === 2 && !isDeleting) {
      return `${digits}:`;
    }
    return digits;
  }

  return `${digits.slice(0, 2)}:${digits.slice(2, 4)}`;
}

export function isDateVariable(key: string): boolean {
  const lower = key.toLowerCase();
  return lower === 'date' || lower === 'tanggal';
}

export function isSingleTimeVariable(key: string): boolean {
  const lower = key.toLowerCase();
  return lower === 'time' || lower === 'waktu';
}

export function isClockFieldVariable(key: string): boolean {
  const lower = key.toLowerCase();
  return (
    lower === 'time' ||
    lower === 'waktu' ||
    lower.startsWith('time_') ||
    lower.endsWith('_time') ||
    lower.includes('waktu')
  );
}

export function extractTemplateVariables(body: string): string[] {
  const regex = /\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g;
  const seen = new Set<string>();
  const ordered: string[] = [];
  let match: RegExpExecArray | null = regex.exec(body);
  while (match !== null) {
    const key = match[1].trim();
    if (key && !seen.has(key)) {
      seen.add(key);
      ordered.push(key);
    }
    match = regex.exec(body);
  }
  return ordered;
}

export function humanizeVariableKey(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .split('_')
    .filter(Boolean)
    .map((part) => (part === part.toUpperCase() ? part : part.charAt(0).toUpperCase() + part.slice(1)))
    .join(' ');
}

export function getFieldDefinition(template: ReportTemplate, key: string): FieldDefinition {
  const existing = template.fields[key];
  if (existing) return existing;

  const isSystem = isDateVariable(key) || isSingleTimeVariable(key);
  return {
    key,
    label: humanizeVariableKey(key),
    placeholder: isClockFieldVariable(key)
      ? 'Contoh: 08:30'
      : `Masukkan ${humanizeVariableKey(key).toLowerCase()}`,
    defaultValue: '',
    multiline: key.includes('catatan') || key.includes('kendala') || key.includes('tindak_lanjut'),
    isSystem,
  };
}

export interface RenderedReportResult {
  text: string;
  variables: string[];
  missingVariables: string[];
  unchangedVariables: string[];
}

export function renderReportTemplate(
  template: ReportTemplate,
  values: Record<string, string>,
  previousValues?: Record<string, string>
): RenderedReportResult {
  const variables = extractTemplateVariables(template.body);
  const missingVariables: string[] = [];
  const unchangedVariables: string[] = [];

  for (const key of variables) {
    const val = (values[key] ?? '').trim();
    if (!val) {
      missingVariables.push(key);
    } else if (
      previousValues &&
      !isDateVariable(key) &&
      !isSingleTimeVariable(key) &&
      key !== 'pic' &&
      key !== 'outlet' &&
      key !== 'kasir' &&
      key !== 'petugas' &&
      previousValues[key] &&
      previousValues[key].trim() === val
    ) {
      unchangedVariables.push(key);
    }
  }

  const text = template.body.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_full, rawKey: string) => {
    const key = rawKey.trim();
    const val = (values[key] ?? '').trim();
    return val || `[Belum diisi: ${key}]`;
  });

  return {
    text,
    variables,
    missingVariables,
    unchangedVariables,
  };
}

export function autoMatchSheetColumns(
  variables: string[],
  headers: string[],
  template: ReportTemplate
): Record<string, string> {
  const mapping: Record<string, string> = {};
  const normalizedHeaders = headers.map((h) => ({
    raw: h,
    norm: h.toLowerCase().replace(/[^a-z0-9]/g, ''),
  }));

  for (const variable of variables) {
    const def = getFieldDefinition(template, variable);
    const candidates = [
      variable.toLowerCase().replace(/[^a-z0-9]/g, ''),
      def.label.toLowerCase().replace(/[^a-z0-9]/g, ''),
    ];

    if (isDateVariable(variable)) candidates.push('date', 'tanggal', 'tgl', 'hari');
    if (isSingleTimeVariable(variable)) candidates.push('time', 'waktu', 'jam', 'pukul');

    const exact = normalizedHeaders.find((h) => candidates.includes(h.norm));
    if (exact) {
      mapping[variable] = exact.raw;
      continue;
    }

    const partial = normalizedHeaders.find((h) =>
      candidates.some((c) => c.length >= 3 && (h.norm.includes(c) || c.includes(h.norm)))
    );
    if (partial) {
      mapping[variable] = partial.raw;
    }
  }

  return mapping;
}

export function buildWhatsAppLink(phone: string, message: string): string {
  const digits = phone.replace(/[^\d]/g, '');
  const encoded = encodeURIComponent(message);
  if (digits.length >= 8) {
    return `https://wa.me/${digits}?text=${encoded}`;
  }
  return `https://wa.me/?text=${encoded}`;
}

export const DEFAULT_CLEANING_ENTRIES: FlightCleaningEntry[] = [
  {
    id: 'flight-qg-1',
    airlineGroup: 'QG',
    registrasi: '',
    flightNumber: '',
    parkingStand: '',
    jobType: 'Daily Interior Cleaning',
    vacuumType: 'Dry Vacuuming',
    timeStart: '',
    timeFinish: '',
    status: 'Closed',
  },
  {
    id: 'flight-ga-1',
    airlineGroup: 'GA',
    registrasi: '',
    flightNumber: '',
    parkingStand: '',
    jobType: 'Interior Cleaning',
    vacuumType: 'Dry Vacuuming',
    timeStart: '',
    timeFinish: '',
    status: 'Closed',
  },
];

export const DEFAULT_UNIFIED_BOT_TEMPLATES: UnifiedBotTemplates = {
  bot1Cleaning: `*_CLEANING REPORT_* 
_*{{date}}*_

{{sections}}


Terima kasih
Sta, GDPS PLM`,
  bot1QgHeader: `*Daily Interior Cleaning*
===================`,
  bot1GaHeader: `*Interior Cleaning*
===================`,
  bot1FlightItem: `{{no}}.{{registrasi}} x{{flight}}
Start/Finish
({{time_start}}/{{time_finish}}) Closed `,
  bot1FlightCancelItem: `{{no}}.{{registrasi}} x{{flight}}
Cancel`,
  bot2Start: `*{{date}}*

*START REPORT – AIRCRAFT CLEANING*

{{sapaan}} {{tim_tujuan}}.

Izin menginformasikan bahwa pekerjaan Aircraft Cleaning akan dimulai dengan detail sebagai berikut:

*A/C Reg*       : {{registrasi}}
*Flight*            : {{flight}}
*Parking Stand* : {{parking_stand}}
*Job*                : {{job}}
*Vacuum*         : {{vacuum}}
*Start Time*    : {{time_start}}

Demikian informasi dimulainya pekerjaan kami sampaikan.

Terima kasih.

*PT. GDPS*
*Sta. PLM*`,
  bot3Finish: `*{{date}}*

*FINISH REPORT – AIRCRAFT CLEANING*

{{sapaan}} {{tim_tujuan}}.

Izin menginformasikan bahwa pekerjaan Aircraft Cleaning telah selesai dilaksanakan dengan detail sebagai berikut:

*A/C Reg*       : {{registrasi}}
*Flight*            : {{flight}}
*Parking Stand* : {{parking_stand}}
*Job*                : {{job}}
*Vacuum*         : {{vacuum}}
*Start Time*    : {{time_start}}
*Finish Time*   : {{time_finish}}
*Status*            : {{status}}

Dokumentasi pelaksanaan dan hasil pekerjaan akan disampaikan pada akhir shift.

Demikian informasi penyelesaian pekerjaan kami sampaikan.

Terima kasih.

*PT. GDPS*
*Sta. PLM*`,
};

export function getUnifiedBotTemplates(
  partial?: Partial<UnifiedBotTemplates>
): UnifiedBotTemplates {
  return {
    ...DEFAULT_UNIFIED_BOT_TEMPLATES,
    ...(partial ?? {}),
  };
}

function applyPlaceholders(templateStr: string, map: Record<string, string>): string {
  return templateStr.replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_full, rawKey: string) => {
    const key = rawKey.trim();
    return key in map ? map[key] : `{{${key}}}`;
  });
}

export interface PerFlightBotMessage {
  entry: FlightCleaningEntry;
  airlineIndex: number;
  label: string;
  report: RenderedReportResult;
}

export interface StartFinishRenderedPair {
  startMessages: PerFlightBotMessage[];
  finishMessages: PerFlightBotMessage[];
  startReport: RenderedReportResult;
  finishReport: RenderedReportResult;
  targetEntries: FlightCleaningEntry[];
}

export function renderStartFinishReports(params: {
  dateValue: string;
  entries: FlightCleaningEntry[];
  scope?: string;
  greeting: string;
  recipientTeam: string;
  timeZoneLabel: string;
  botTemplates?: Partial<UnifiedBotTemplates>;
}): StartFinishRenderedPair {
  const { dateValue, entries, greeting, recipientTeam, timeZoneLabel, botTemplates } = params;
  const tpl = getUnifiedBotTemplates(botTemplates);
  const trimmedDate = dateValue.trim();

  // Order consistently: all QG entries first (QG #1, QG #2, ...), then all GA entries (GA #1, GA #2, ...)
  const qgEntries = entries.filter((e) => e.airlineGroup === 'QG');
  const gaEntries = entries.filter((e) => e.airlineGroup === 'GA');
  const orderedEntries: Array<{ entry: FlightCleaningEntry; airlineIndex: number }> = [
    ...qgEntries.map((entry, idx) => ({ entry, airlineIndex: idx + 1 })),
    ...gaEntries.map((entry, idx) => ({ entry, airlineIndex: idx + 1 })),
  ];

  const safeTeam = recipientTeam.trim() || 'Team TNL-7 & Team GMF CGK';

  const startMessages: PerFlightBotMessage[] = [];
  const finishMessages: PerFlightBotMessage[] = [];
  const allStartMissing: string[] = [];
  const allFinishMissing: string[] = [];

  if (!trimmedDate) {
    allStartMissing.push('Tanggal');
    allFinishMissing.push('Tanggal');
  }

  if (orderedEntries.length === 0) {
    allStartMissing.push('Minimal 1 data pesawat');
    allFinishMissing.push('Minimal 1 data pesawat');
  }

  for (const { entry, airlineIndex } of orderedEntries) {
    const tag = `${entry.airlineGroup} #${airlineIndex}`;
    const regDisplay = formatFullReg(entry.registrasi) || 'PK-...';
    const fltDisplay =
      formatFullFlight(entry.flightNumber, entry.airlineGroup) || `${entry.airlineGroup}...`;
    const label = `${tag} · ${regDisplay} · ${fltDisplay}`;

    const entryStartMissing: string[] = [];
    const entryFinishMissing: string[] = [];

    if (!trimmedDate) {
      entryStartMissing.push('Tanggal');
      entryFinishMissing.push('Tanggal');
    }
    if (!stripRegPrefix(entry.registrasi)) {
      entryStartMissing.push(`A/C Reg (${tag})`);
      entryFinishMissing.push(`A/C Reg (${tag})`);
    }
    if (!stripFlightPrefix(entry.flightNumber, entry.airlineGroup)) {
      entryStartMissing.push(`Flight (${tag})`);
      entryFinishMissing.push(`Flight (${tag})`);
    }
    if (!entry.parkingStand.trim()) {
      entryStartMissing.push(`Parking Stand (${tag})`);
      entryFinishMissing.push(`Parking Stand (${tag})`);
    }
    if (entry.status !== 'Cancel') {
      if (!entry.timeStart.trim()) {
        entryStartMissing.push(`Start Time (${tag})`);
        entryFinishMissing.push(`Start Time (${tag})`);
      }
      if (!entry.timeFinish.trim()) {
        entryFinishMissing.push(`Finish Time (${tag})`);
      }
    }

    allStartMissing.push(...entryStartMissing);
    allFinishMissing.push(...entryFinishMissing);

    const safeGreeting = greeting.trim() || getAutoIndonesianGreeting(entry.timeStart);
    const reg = formatFullReg(entry.registrasi) || `PK-[${entry.airlineGroup}]`;
    const flt =
      formatFullFlight(entry.flightNumber, entry.airlineGroup) || `${entry.airlineGroup}[No]`;
    const stand = entry.parkingStand.trim() || '-';
    const job =
      entry.jobType.trim() ||
      (entry.airlineGroup === 'QG' ? 'Daily Interior Cleaning' : 'Interior Cleaning');
    const vacuum = entry.vacuumType.trim() || 'Dry Vacuuming';
    const isCanceled = entry.status === 'Cancel';

    const startTimeForStartBot = isCanceled
      ? 'CANCELLED'
      : formatTimeWithZone(entry.timeStart, timeZoneLabel) || `[Start Time ${timeZoneLabel}]`;
    const startTimeForFinishBot = isCanceled
      ? '-'
      : formatTimeWithZone(entry.timeStart, timeZoneLabel) || `[Start Time ${timeZoneLabel}]`;
    const finishTimeForFinishBot = isCanceled
      ? '-'
      : formatTimeWithZone(entry.timeFinish, timeZoneLabel) || `[Finish Time ${timeZoneLabel}]`;
    const statusText = isCanceled ? 'CANCELLED' : 'COMPLETED';

    const startText = applyPlaceholders(tpl.bot2Start, {
      date: trimmedDate || '[Tanggal]',
      sapaan: safeGreeting,
      tim_tujuan: safeTeam,
      registrasi: reg,
      flight: flt,
      parking_stand: stand,
      job,
      vacuum,
      time_start: startTimeForStartBot,
      time_finish: finishTimeForFinishBot,
      status: isCanceled ? 'CANCELLED' : 'IN PROGRESS',
    });

    const finishText = applyPlaceholders(tpl.bot3Finish, {
      date: trimmedDate || '[Tanggal]',
      sapaan: safeGreeting,
      tim_tujuan: safeTeam,
      registrasi: reg,
      flight: flt,
      parking_stand: stand,
      job,
      vacuum,
      time_start: startTimeForFinishBot,
      time_finish: finishTimeForFinishBot,
      status: statusText,
    });

    startMessages.push({
      entry,
      airlineIndex,
      label,
      report: {
        text: startText,
        variables: ['date'],
        missingVariables: entryStartMissing,
        unchangedVariables: [],
      },
    });

    finishMessages.push({
      entry,
      airlineIndex,
      label,
      report: {
        text: finishText,
        variables: ['date'],
        missingVariables: entryFinishMissing,
        unchangedVariables: [],
      },
    });
  }

  const fallbackGreeting = greeting.trim() || getAutoIndonesianGreeting();
  const emptyStartText = `*${trimmedDate || '[Tanggal]'}*

*START REPORT – AIRCRAFT CLEANING*

${fallbackGreeting} ${safeTeam}.

Belum ada jadwal pesawat aktif hari ini.

*PT. GDPS*
*Sta. PLM*`;

  const emptyFinishText = `*${trimmedDate || '[Tanggal]'}*

*FINISH REPORT – AIRCRAFT CLEANING*

${fallbackGreeting} ${safeTeam}.

Belum ada jadwal pesawat aktif hari ini.

*PT. GDPS*
*Sta. PLM*`;

  return {
    targetEntries: orderedEntries.map((o) => o.entry),
    startMessages,
    finishMessages,
    startReport: {
      text:
        startMessages.length > 0
          ? startMessages.map((m) => m.report.text).join('\n\n────────────\n\n')
          : emptyStartText,
      variables: ['date'],
      missingVariables: Array.from(new Set(allStartMissing)),
      unchangedVariables: [],
    },
    finishReport: {
      text:
        finishMessages.length > 0
          ? finishMessages.map((m) => m.report.text).join('\n\n────────────\n\n')
          : emptyFinishText,
      variables: ['date'],
      missingVariables: Array.from(new Set(allFinishMissing)),
      unchangedVariables: [],
    },
  };
}

function formatSingleFlightBlock(
  entry: FlightCleaningEntry,
  index: number,
  tpl: UnifiedBotTemplates
): string {
  const reg = formatFullReg(entry.registrasi) || `PK-[${entry.airlineGroup}]`;
  const flt = formatFullFlight(entry.flightNumber, entry.airlineGroup) || `${entry.airlineGroup}[No]`;

  if (entry.status === 'Cancel') {
    return applyPlaceholders(tpl.bot1FlightCancelItem, {
      no: String(index),
      registrasi: reg,
      flight: flt,
      parking_stand: entry.parkingStand.trim() || '-',
      job: entry.jobType.trim() || '-',
      vacuum: entry.vacuumType.trim() || '-',
      time_start: '-',
      time_finish: '-',
      status: 'Cancel',
    });
  }

  const start = entry.timeStart.trim() || '[start]';
  const finish = entry.timeFinish.trim() || '[finish]';
  return applyPlaceholders(tpl.bot1FlightItem, {
    no: String(index),
    registrasi: reg,
    flight: flt,
    parking_stand: entry.parkingStand.trim() || '-',
    job: entry.jobType.trim() || '-',
    vacuum: entry.vacuumType.trim() || '-',
    time_start: start,
    time_finish: finish,
    status: 'Closed',
  });
}

export function renderCleaningFlightsReport(
  dateValue: string,
  entries: FlightCleaningEntry[],
  emptySectionBehavior: EmptySectionBehavior,
  botTemplates?: Partial<UnifiedBotTemplates>
): RenderedReportResult {
  const tpl = getUnifiedBotTemplates(botTemplates);
  const missingVariables: string[] = [];
  const trimmedDate = dateValue.trim();
  if (!trimmedDate) {
    missingVariables.push('date');
  }

  const qgEntries = entries.filter((e) => e.airlineGroup === 'QG');
  const gaEntries = entries.filter((e) => e.airlineGroup === 'GA');

  entries.forEach((entry, idx) => {
    const labelPrefix = `${entry.airlineGroup} #${idx + 1}`;
    if (!stripRegPrefix(entry.registrasi)) missingVariables.push(`Registrasi (${labelPrefix})`);
    if (!stripFlightPrefix(entry.flightNumber, entry.airlineGroup)) {
      missingVariables.push(`Flight No (${labelPrefix})`);
    }
    if (entry.status !== 'Cancel') {
      if (!entry.timeStart.trim()) missingVariables.push(`Start (${labelPrefix})`);
      if (!entry.timeFinish.trim()) missingVariables.push(`Finish (${labelPrefix})`);
    }
  });

  if (entries.length === 0) {
    missingVariables.push('Minimal 1 data pesawat');
  }

  const sections: string[] = [];

  if (qgEntries.length > 0) {
    const blocks = qgEntries.map((entry, idx) => formatSingleFlightBlock(entry, idx + 1, tpl));
    sections.push(`${tpl.bot1QgHeader}\n\n${blocks.join('\n\n')}`);
  } else if (emptySectionBehavior === 'nihil') {
    sections.push(`${tpl.bot1QgHeader}\n\nNihil`);
  }

  if (gaEntries.length > 0) {
    const blocks = gaEntries.map((entry, idx) => formatSingleFlightBlock(entry, idx + 1, tpl));
    sections.push(`${tpl.bot1GaHeader}\n\n${blocks.join('\n\n')}`);
  } else if (emptySectionBehavior === 'nihil') {
    sections.push(`${tpl.bot1GaHeader}\n\nNihil`);
  }

  const sectionsBody =
    sections.length > 0 ? sections.join('\n\n\n') : `${tpl.bot1QgHeader}\n\nNihil`;

  const text = applyPlaceholders(tpl.bot1Cleaning, {
    date: trimmedDate || '[date]',
    sections: sectionsBody,
  });

  return {
    text,
    variables: ['date'],
    missingVariables,
    unchangedVariables: [],
  };
}

export function isUnifiedFlightsMode(mode?: ReportTemplate['mode']): boolean {
  return (
    mode === 'gdps_unified' ||
    mode === 'cleaning_flights' ||
    mode === 'start_finish_flights'
  );
}

export const DEFAULT_TEMPLATES: ReportTemplate[] = [
  {
    id: 'tpl-gdps-unified-plm',
    name: 'Format 1 & 2 — Cleaning, Start & Finish Report (3 Bot)',
    category: 'GDPS PLM',
    mode: 'gdps_unified',
    description:
      '1 halaman terpadu untuk 3 Bot otomatis: Bot 1 Cleaning Report (Format 1), Bot 2 Start Report, dan Bot 3 Finish Report (Format 2) dengan daftar pesawat dinamis QG & GA.',
    dateFormat: 'id_long',
    timeZoneLabel: 'WIB',
    body: DEFAULT_UNIFIED_BOT_TEMPLATES.bot1Cleaning,
    botTemplates: { ...DEFAULT_UNIFIED_BOT_TEMPLATES },
    fields: {
      date: {
        key: 'date',
        label: 'Tanggal (date)',
        placeholder: 'Otomatis hari ini',
        defaultValue: '',
        isSystem: true,
      },
    },
    updatedAt: new Date().toISOString(),
  },
  {
    id: 'tpl-custom-3',
    name: 'Format 3 — Siap Disesuaikan',
    category: 'GDPS PLM',
    description: 'Slot template ke-3 milik Anda. Edit di menu Template Format atau kirim formatnya di chat untuk dipasang otomatis.',
    dateFormat: 'id_long',
    timeZoneLabel: 'WIB',
    body: `*_LAPORAN FORMAT 3_*
_*{{date}}*_
Waktu: {{waktu}}

1. {{data_1}}
2. {{data_2}}

Terima kasih
Sta, GDPS PLM`,
    fields: {
      date: { key: 'date', label: 'Tanggal (date)', placeholder: 'Otomatis', defaultValue: '', isSystem: true },
      waktu: { key: 'waktu', label: 'Waktu', placeholder: 'Otomatis', defaultValue: '', isSystem: true },
      data_1: { key: 'data_1', label: 'Data 1', placeholder: 'Isi data 1', defaultValue: '' },
      data_2: { key: 'data_2', label: 'Data 2', placeholder: 'Isi data 2', defaultValue: '' },
    },
    updatedAt: new Date().toISOString(),
  },
];

export const DEFAULT_DESTINATIONS: DestinationConfig[] = [
  {
    id: 'dest-whatsapp-grup',
    name: 'WhatsApp Grup / Chat Tujuan',
    channel: 'whatsapp',
    webhookUrl: '',
    telegramChatId: '',
    whatsappPhone: '',
    notes: 'Membuka pesan terformat siap kirim di WhatsApp atau salin otomatis ke grup.',
  },
  {
    id: 'dest-gchat-ops',
    name: 'Google Chat — Grup Operasional',
    channel: 'google_chat',
    webhookUrl: '',
    telegramChatId: '',
    whatsappPhone: '',
    notes: 'Kirim otomatis via Incoming Webhook Google Chat.',
  },
  {
    id: 'dest-telegram-ops',
    name: 'Telegram — Grup Laporan Tim',
    channel: 'telegram',
    webhookUrl: '',
    telegramChatId: '',
    whatsappPhone: '',
    notes: 'Kirim otomatis ke grup Telegram via Bot Server.',
  },
  {
    id: 'dest-sheets-only',
    name: 'Arsip Google Sheets Saja',
    channel: 'sheets_only',
    webhookUrl: '',
    telegramChatId: '',
    whatsappPhone: '',
    notes: 'Hanya mencatat baris laporan terkonfirmasi langsung ke Google Sheets.',
  },
];

export const CHANNEL_LABELS: Record<string, string> = {
  google_chat: 'Google Chat Webhook',
  slack: 'Slack Webhook',
  discord: 'Discord Webhook',
  telegram: 'Telegram Bot',
  whatsapp: 'WhatsApp',
  sheets_only: 'Google Sheets Saja',
};
