export interface FindingRowData {
  id: string;
  label: string;
  html: string;
  isPageBreak?: boolean;
}

export interface UsgTemplate {
  code: string;
  pill: string;
  abn?: boolean;
  cat: string;
  name: string;
  title: string;
  rows: { label: string; text: string }[];
  extra: string;
  impression: string;
}

export interface PatientRecord {
  id: number;
  reportNo: string;
  date: string;
  gender: string;
  patientName: string;
  age: string;
  invoiceNo: string;
  invoiceDate: string;
  time: string;
  referrals: string;
  createdAt: string;
}

export interface SavedReportRecord {
  id: number;
  savedAt: string;
  code: string;
  title: string;
  rows: { label: string; html: string; isPageBreak?: boolean }[];
  extraDisplay: string;
  extraHtml: string;
  impression: string;
  patient: PatientRecord | null;
}

export type PaperSizeKey = 'A4' | 'A5' | 'Letter' | 'Legal' | 'B5' | 'Custom';
export type PageOrientation = 'portrait' | 'landscape';
export type MarginPresetKey = 'normal' | 'narrow' | 'moderate' | 'word-normal' | 'wide' | 'preprinted' | 'custom';
export type PadMode = 'lab' | 'clean';
export type PageBorderMode = 'none' | 'thin' | 'double';

export interface PageSetupConfig {
  paperSize: PaperSizeKey;
  customWidthMm: number;
  customHeightMm: number;
  orientation: PageOrientation;
  marginPreset: MarginPresetKey;
  marginTopMm: number;
  marginBottomMm: number;
  marginLeftMm: number;
  marginRightMm: number;
  gutterMm: number;
  columns: 1 | 2;
  lineNumbers: boolean;
  hyphenation: boolean;
  indentLeftMm: number;
  indentRightMm: number;
  spaceBeforePt: number;
  spaceAfterPt: number;
  lineHeight: string;
  organColWidthMm: number;
  zoomPercent: number;
  showMarginGuides: boolean;
  showRuler: boolean;
  pageBorder: PageBorderMode;
  padMode: PadMode;
  headerOffsetMm: number;
  signatureVisible: boolean;
  signatureOffsetMm: number;
  showFooterNote: boolean;
  showPatientBox: boolean;
  fontFamily: string;
  fontSizePt: number;
}

export interface ClinicHeaderData {
  clinicName: string;
  clinicAddr: string;
  deptBadge: string;
  deptSub: string;
  footerNote: string;
  docName: string;
  docDegree: string;
  docReg: string;
}
