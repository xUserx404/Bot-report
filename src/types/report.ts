export type ChannelType =
  | 'google_chat'
  | 'slack'
  | 'discord'
  | 'telegram'
  | 'whatsapp'
  | 'sheets_only';

export type DateFormatOption = 'id_long' | 'id_short' | 'ddmmyyyy' | 'iso';

export type EmptySectionBehavior = 'hide' | 'nihil';

export type BotDispatchStage =
  | 'cleaning'
  | 'start'
  | 'finish'
  | 'start_finish'
  | 'all_three';

export interface StartFinishMeta {
  greeting: string;
  recipientTeam: string;
  scope: string; // 'all' or specific FlightCleaningEntry.id
}

export interface FlightCleaningEntry {
  id: string;
  airlineGroup: 'QG' | 'GA';
  registrasi: string;
  flightNumber: string;
  parkingStand: string;
  jobType: string;
  vacuumType: string;
  timeStart: string;
  timeFinish: string;
  status: 'Closed' | 'Cancel';
}

export interface FieldDefinition {
  key: string;
  label: string;
  placeholder: string;
  defaultValue: string;
  multiline?: boolean;
  isSystem?: boolean;
}

export interface UnifiedBotTemplates {
  bot1Cleaning: string;
  bot1QgHeader: string;
  bot1GaHeader: string;
  bot1FlightItem: string;
  bot1FlightCancelItem: string;
  bot2Start: string;
  bot3Finish: string;
}

export interface ReportTemplate {
  id: string;
  name: string;
  category: string;
  description: string;
  mode?: 'standard' | 'gdps_unified' | 'cleaning_flights' | 'start_finish_flights';
  body: string;
  botTemplates?: UnifiedBotTemplates;
  dateFormat: DateFormatOption;
  timeZoneLabel: string;
  fields: Record<string, FieldDefinition>;
  updatedAt: string;
}

export interface DestinationConfig {
  id: string;
  name: string;
  channel: ChannelType;
  webhookUrl: string;
  telegramChatId: string;
  whatsappPhone: string;
  notes: string;
}

export interface SheetTabMeta {
  sheetId: number;
  title: string;
  rowCount: number;
  columnCount: number;
}

export interface SheetConnection {
  spreadsheetId: string;
  spreadsheetTitle: string;
  spreadsheetUrl: string;
  selectedSheetName: string;
  availableSheets: SheetTabMeta[];
  headers: string[];
  rows: string[][];
  lastSyncedAt: string | null;
  autoAppendOnSend: boolean;
  columnMapping: Record<string, string>;
}

export interface DeliveryLog {
  id: string;
  sentAt: string;
  reportDate: string;
  reportTime: string;
  templateName: string;
  destinationName: string;
  channel: ChannelType;
  status: 'sent' | 'failed';
  sheetsLogged: boolean;
  sheetName?: string;
  messagePreview: string;
  errorMessage?: string;
}

export interface ReportDraft {
  id: string;
  title: string;
  savedAt: string;
  templateId: string;
  templateName: string;
  values: Record<string, string>;
  flightEntries: FlightCleaningEntry[];
  emptySectionBehavior: EmptySectionBehavior;
  startFinishMeta: StartFinishMeta;
  destinationId: string;
}

export type ActiveTab = 'compose' | 'drafts' | 'templates' | 'sheets' | 'destinations';
