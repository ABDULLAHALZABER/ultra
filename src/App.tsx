import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { HorizontalRuler, VerticalRuler } from './components/PageRuler';
import { PageSetupModal } from './components/PageSetupModal';
import { PatientEntryModal } from './components/PatientEntryModal';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { SavedReportsModal } from './components/SavedReportsModal';
import {
  DEFAULT_PAGE_SETUP,
  MARGIN_PRESETS,
  PAPER_SIZES,
  USG_TEMPLATES,
} from './data/templates';
import {
  ClinicHeaderData,
  FindingRowData,
  MarginPresetKey,
  PageBorderMode,
  PageOrientation,
  PageSetupConfig,
  PaperSizeKey,
  PatientRecord,
  SavedReportRecord,
} from './types/usg';

import {
  STORAGE_KEYS,
  exportFullBackupJson,
  importFullBackupJson,
  requestPersistentStorage,
  restoreMissingFromIndexedDB,
  saveWithBackup,
} from './utils/offlineStorage';

const DEFAULT_HEADER: ClinicHeaderData = {
  clinicName: 'MAYO DIAGNOSTIC & HOSPITAL',
  clinicAddr: 'Hospital Road, Main Town • Tel: 01700-000000, 01800-000000',
  deptBadge: 'Department of Ultrasonography',
  deptSub: 'High-Resolution 3D/4D Color Doppler',
  footerNote: '* Clinical correlation is suggested.',
  docName: 'Dr. S. Prakash',
  docDegree: 'M.B.B.S., M.D. (Radio)',
  docReg: 'Consultant Radiologist & Sonologist',
};

interface EditableBlockProps {
  resetKey: string | number;
  initialHtml: string;
  className?: string;
  style?: React.CSSProperties;
  tag?: 'div' | 'h1' | 'h2' | 'p' | 'span';
  dataNav?: boolean;
  onBlurSave?: (html: string) => void;
  innerRef?: React.Ref<HTMLElement>;
}

const EditableBlock: React.FC<EditableBlockProps> = React.memo(
  ({ resetKey, initialHtml, className, style, tag = 'div', dataNav, onBlurSave, innerRef }) => {
    const localRef = useRef<HTMLElement | null>(null);

    const setRefs = (el: HTMLElement | null) => {
      localRef.current = el;
      if (typeof innerRef === 'function') {
        innerRef(el);
      } else if (innerRef && 'current' in innerRef) {
        (innerRef as React.MutableRefObject<HTMLElement | null>).current = el;
      }
    };

    useEffect(() => {
      if (localRef.current) {
        localRef.current.innerHTML = initialHtml;
      }
      // Only re-populate DOM when resetKey changes
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [resetKey]);

    const Tag = tag as React.ElementType;
    return (
      <Tag
        ref={setRefs}
        contentEditable
        suppressContentEditableWarning
        className={className}
        style={style}
        data-nav={dataNav ? 'true' : undefined}
        onBlur={(e: React.FocusEvent<HTMLElement>) => {
          if (onBlurSave) onBlurSave(e.currentTarget.innerHTML);
        }}
      />
    );
  },
  (prev, next) =>
    prev.resetKey === next.resetKey &&
    prev.className === next.className &&
    JSON.stringify(prev.style) === JSON.stringify(next.style)
);

export default function App() {
  // ---------------- Page Setup & Ribbon State ----------------
  const [pageSetup, setPageSetup] = useState<PageSetupConfig>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.PAGE_SETUP);
      if (saved) {
        return { ...DEFAULT_PAGE_SETUP, ...JSON.parse(saved) };
      }
      const legacy = localStorage.getItem(STORAGE_KEYS.LEGACY_PREFS);
      if (legacy) {
        const lp = JSON.parse(legacy);
        return {
          ...DEFAULT_PAGE_SETUP,
          padMode: lp.padMode || DEFAULT_PAGE_SETUP.padMode,
          headerOffsetMm: typeof lp.headerOffsetMm === 'number' ? lp.headerOffsetMm : DEFAULT_PAGE_SETUP.headerOffsetMm,
          signatureVisible: typeof lp.signatureVisible === 'boolean' ? lp.signatureVisible : DEFAULT_PAGE_SETUP.signatureVisible,
          signatureOffsetMm: typeof lp.signatureOffsetMm === 'number' ? lp.signatureOffsetMm : DEFAULT_PAGE_SETUP.signatureOffsetMm,
        };
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_PAGE_SETUP;
  });

  const [activeRibbonTab, setActiveRibbonTab] = useState<'home' | 'layout'>('layout');
  const [isRibbonHidden, setIsRibbonHidden] = useState(false);
  const [openPopover, setOpenPopover] = useState<string | null>(null);
  const [isPageSetupOpen, setIsPageSetupOpen] = useState(false);

  // ---------------- Clinic Header State ----------------
  const [headerData, setHeaderData] = useState<ClinicHeaderData>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.HEADER);
      if (saved) return { ...DEFAULT_HEADER, ...JSON.parse(saved) };
    } catch {
      // ignore
    }
    return DEFAULT_HEADER;
  });

  // ---------------- Report Content State (with Draft Recovery) ----------------
  const [initialDraft] = useState<{
    code: string;
    title: string;
    rows: FindingRowData[];
    extraHtml: string;
    showExtra: boolean;
    impressionHtml: string;
  } | null>(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEYS.ACTIVE_DRAFT);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && Array.isArray(parsed.rows) && parsed.rows.length > 0) {
          return parsed;
        }
      }
    } catch {
      // ignore
    }
    return null;
  });

  const [currentCode, setCurrentCode] = useState<string>(() => initialDraft?.code || 'WA-M');
  const [reportVersion, setReportVersion] = useState<number>(1);
  const [reportTitle, setReportTitle] = useState<string>(() => initialDraft?.title || USG_TEMPLATES[0].title);
  const [rows, setRows] = useState<FindingRowData[]>(() =>
    initialDraft?.rows ||
    USG_TEMPLATES[0].rows.map((r, i) => ({
      id: `row-${i}-${Date.now()}`,
      label: r.label,
      html: r.text.replace(/\n/g, '<br>'),
    }))
  );
  const [extraHtml, setExtraHtml] = useState<string>(() => initialDraft?.extraHtml ?? USG_TEMPLATES[0].extra);
  const [showExtra, setShowExtra] = useState<boolean>(() =>
    initialDraft ? Boolean(initialDraft.showExtra) : Boolean(USG_TEMPLATES[0].extra)
  );
  const [impressionHtml, setImpressionHtml] = useState<string>(
    () => initialDraft?.impressionHtml || USG_TEMPLATES[0].impression
  );
  const [impressionBoxed, setImpressionBoxed] = useState<boolean>(false);

  // ---------------- Search & Dropdown ----------------
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  // ---------------- Patients, Doctors & Saved Reports ----------------
  const [patients, setPatients] = useState<PatientRecord[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.PATIENTS) || '[]') || [];
    } catch {
      return [];
    }
  });
  const [activePatientId, setActivePatientId] = useState<string | null>(() =>
    localStorage.getItem(STORAGE_KEYS.ACTIVE_PATIENT)
  );
  const [nextInvoiceNo, setNextInvoiceNo] = useState<number>(() => {
    try {
      const saved = parseInt(localStorage.getItem(STORAGE_KEYS.INVOICE_COUNTER) || '', 10);
      if (!isNaN(saved) && saved >= 1) return saved;
    } catch {
      // ignore
    }
    return 1001;
  });
  const [doctors, setDoctors] = useState<string[]>(() => {
    try {
      const d = JSON.parse(localStorage.getItem(STORAGE_KEYS.DOCTORS) || '[]');
      return Array.isArray(d) ? d : [];
    } catch {
      return [];
    }
  });
  const [savedReports, setSavedReports] = useState<SavedReportRecord[]>(() => {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEYS.REPORTS) || '[]') || [];
    } catch {
      return [];
    }
  });

  const [isPatientModalOpen, setIsPatientModalOpen] = useState(false);
  const [isSavedModalOpen, setIsSavedModalOpen] = useState(false);

  // ---------------- Home Ribbon Formatting State ----------------
  const [boldActive, setBoldActive] = useState(false);
  const [italicActive, setItalicActive] = useState(false);
  const [underlineActive, setUnderlineActive] = useState(false);
  const [strikeActive, setStrikeActive] = useState(false);
  const [subActive, setSubActive] = useState(false);
  const [supActive, setSupActive] = useState(false);
  const [highlightColor, setHighlightColor] = useState('#ffff00');
  const [fontColor, setFontColor] = useState('#dc2626');
  const [shadingColor, setShadingColor] = useState('#f3f4f6');
  const [formatPainterStyle, setFormatPainterStyle] = useState<Partial<CSSStyleDeclaration> | null>(null);

  // ---------------- Toast ----------------
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMsg(msg);
    if (toastTimerRef.current) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToastMsg(null), 2300);
  }, []);

  // ---------------- DOM Refs for Live Content Saving ----------------
  const a4SheetRef = useRef<HTMLDivElement | null>(null);
  const reportTitleRef = useRef<HTMLElement | null>(null);
  const findingsListRef = useRef<HTMLDivElement | null>(null);
  const extraNoteRef = useRef<HTMLElement | null>(null);
  const impressionRef = useRef<HTMLElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);

  // ---------------- Persist Page Setup & Protect Offline Storage ----------------
  useEffect(() => {
    saveWithBackup(STORAGE_KEYS.PAGE_SETUP, JSON.stringify(pageSetup));
  }, [pageSetup]);

  const hydrateAllFromStorage = useCallback(() => {
    try {
      const ps = localStorage.getItem(STORAGE_KEYS.PAGE_SETUP);
      if (ps) setPageSetup({ ...DEFAULT_PAGE_SETUP, ...JSON.parse(ps) });

      const hd = localStorage.getItem(STORAGE_KEYS.HEADER);
      if (hd) setHeaderData({ ...DEFAULT_HEADER, ...JSON.parse(hd) });

      const pts = localStorage.getItem(STORAGE_KEYS.PATIENTS);
      if (pts) setPatients(JSON.parse(pts) || []);

      const act = localStorage.getItem(STORAGE_KEYS.ACTIVE_PATIENT);
      if (act !== null) setActivePatientId(act);

      const inv = parseInt(localStorage.getItem(STORAGE_KEYS.INVOICE_COUNTER) || '', 10);
      if (!isNaN(inv) && inv >= 1) setNextInvoiceNo(inv);

      const docs = localStorage.getItem(STORAGE_KEYS.DOCTORS);
      if (docs) {
        const parsedDocs = JSON.parse(docs);
        if (Array.isArray(parsedDocs)) setDoctors(parsedDocs);
      }

      const reps = localStorage.getItem(STORAGE_KEYS.REPORTS);
      if (reps) setSavedReports(JSON.parse(reps) || []);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    void requestPersistentStorage();
    void restoreMissingFromIndexedDB().then((restored) => {
      if (restored) {
        hydrateAllFromStorage();
      }
    });
  }, [hydrateAllFromStorage]);

  const saveActiveDraftSnapshot = useCallback(() => {
    try {
      const liveRows: FindingRowData[] = [];
      if (findingsListRef.current) {
        Array.from(findingsListRef.current.children).forEach((el, idx) => {
          if (el.classList.contains('page-break-marker')) {
            liveRows.push({ id: `draft-pb-${idx}`, label: '', html: '', isPageBreak: true });
          } else if (el.classList.contains('finding-row')) {
            const organEl = el.querySelector('.organ-col');
            const descEl = el.querySelector('.desc-col');
            liveRows.push({
              id: `draft-row-${idx}`,
              label: organEl ? organEl.innerHTML : '',
              html: descEl ? descEl.innerHTML : '',
            });
          }
        });
      }
      const draftPayload = {
        code: currentCode,
        title: reportTitleRef.current ? reportTitleRef.current.innerHTML : reportTitle,
        rows: liveRows.length ? liveRows : rows,
        extraHtml: extraNoteRef.current ? extraNoteRef.current.innerHTML : extraHtml,
        showExtra,
        impressionHtml: impressionRef.current ? impressionRef.current.innerHTML : impressionHtml,
      };
      saveWithBackup(STORAGE_KEYS.ACTIVE_DRAFT, JSON.stringify(draftPayload));
    } catch {
      // ignore
    }
  }, [currentCode, extraHtml, impressionHtml, reportTitle, rows, showExtra]);

  useEffect(() => {
    saveActiveDraftSnapshot();
  }, [currentCode, reportVersion, rows.length, showExtra, saveActiveDraftSnapshot]);

  const effectiveDims = useMemo(() => {
    const base =
      pageSetup.paperSize === 'Custom'
        ? { widthMm: pageSetup.customWidthMm, heightMm: pageSetup.customHeightMm }
        : PAPER_SIZES[pageSetup.paperSize];
    return {
      widthMm: pageSetup.orientation === 'portrait' ? base.widthMm : base.heightMm,
      heightMm: pageSetup.orientation === 'portrait' ? base.heightMm : base.widthMm,
    };
  }, [pageSetup.paperSize, pageSetup.customWidthMm, pageSetup.customHeightMm, pageSetup.orientation]);

  useEffect(() => {
    const styleId = 'dynamicPagePrintStyle';
    let styleEl = document.getElementById(styleId) as HTMLStyleElement | null;
    if (!styleEl) {
      styleEl = document.createElement('style');
      styleEl.id = styleId;
      document.head.appendChild(styleEl);
    }
    const leftTotal = pageSetup.marginLeftMm + pageSetup.gutterMm;
    styleEl.innerHTML = `
      @page {
        size: ${effectiveDims.widthMm}mm ${effectiveDims.heightMm}mm;
        margin: ${pageSetup.marginTopMm}mm ${pageSetup.marginRightMm}mm ${pageSetup.marginBottomMm}mm ${leftTotal}mm;
      }
    `;
  }, [
    effectiveDims.widthMm,
    effectiveDims.heightMm,
    pageSetup.marginTopMm,
    pageSetup.marginRightMm,
    pageSetup.marginBottomMm,
    pageSetup.marginLeftMm,
    pageSetup.gutterMm,
  ]);

  const updatePageSetup = useCallback((patch: Partial<PageSetupConfig>, toast?: string) => {
    setPageSetup((prev) => ({ ...prev, ...patch }));
    if (toast) showToast(toast);
  }, [showToast]);

  // ---------------- Filtered Templates ----------------
  const filteredTemplates = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return USG_TEMPLATES;
    const starts = USG_TEMPLATES.filter((t) => t.code.toLowerCase().startsWith(q));
    const rest = USG_TEMPLATES.filter(
      (t) =>
        !t.code.toLowerCase().startsWith(q) &&
        (t.code.toLowerCase().includes(q) || t.name.toLowerCase().includes(q))
    );
    return [...starts, ...rest];
  }, [searchQuery]);

  const groupedTemplates = useMemo(() => {
    const groups: Record<string, typeof USG_TEMPLATES> = {};
    filteredTemplates.forEach((t) => {
      if (!groups[t.cat]) groups[t.cat] = [];
      groups[t.cat].push(t);
    });
    return groups;
  }, [filteredTemplates]);

  // ---------------- Load Template ----------------
  const loadTemplate = useCallback(
    (code: string, notify = true) => {
      const tpl = USG_TEMPLATES.find((t) => t.code === code);
      if (!tpl) return;
      setCurrentCode(tpl.code);
      setReportTitle(tpl.title);
      setRows(
        tpl.rows.map((r, idx) => ({
          id: `tpl-${tpl.code}-${idx}-${Date.now()}`,
          label: r.label,
          html: r.text.replace(/\n/g, '<br>'),
        }))
      );
      setExtraHtml(tpl.extra);
      setShowExtra(Boolean(tpl.extra && tpl.extra.trim() !== ''));
      setImpressionHtml(tpl.impression);
      setReportVersion((v) => v + 1);
      setIsDropdownOpen(false);
      if (notify) showToast(`Loaded [${tpl.code}] ${tpl.name}`);
    },
    [showToast]
  );

  // ---------------- Add Row / Page Break / Delete Row ----------------
  const addOrganRow = () => {
    setRows((prev) => [
      ...prev,
      {
        id: `custom-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        label: 'ORGAN:',
        html: 'Normal in shape, size and echotexture.',
      },
    ]);
    showToast('Added new finding row');
  };

  const insertPageBreak = () => {
    setOpenPopover(null);
    setRows((prev) => [
      ...prev,
      {
        id: `pb-${Date.now()}`,
        label: '',
        html: '',
        isPageBreak: true,
      },
    ]);
    showToast('Page break inserted');
  };

  const clearPageBreaks = () => {
    setOpenPopover(null);
    setRows((prev) => prev.filter((r) => !r.isPageBreak));
    showToast('All page breaks cleared');
  };

  const removeRow = (id: string) => {
    setRows((prev) => prev.filter((r) => r.id !== id));
  };

  // ---------------- Save / Load Reports ----------------
  const saveReport = useCallback(() => {
    const liveRows: { label: string; html: string; isPageBreak?: boolean }[] = [];
    if (findingsListRef.current) {
      Array.from(findingsListRef.current.children).forEach((el) => {
        if (el.classList.contains('page-break-marker')) {
          liveRows.push({ label: '', html: '', isPageBreak: true });
        } else if (el.classList.contains('finding-row')) {
          const organEl = el.querySelector('.organ-col');
          const descEl = el.querySelector('.desc-col');
          liveRows.push({
            label: organEl ? organEl.innerHTML : '',
            html: descEl ? descEl.innerHTML : '',
          });
        }
      });
    }

    const activePt = patients.find((p) => String(p.id) === String(activePatientId)) || null;
    const record: SavedReportRecord = {
      id: Date.now(),
      savedAt: new Date().toLocaleString(),
      code: currentCode,
      title: reportTitleRef.current ? reportTitleRef.current.innerHTML : reportTitle,
      rows: liveRows,
      extraDisplay: showExtra ? 'block' : 'none',
      extraHtml: extraNoteRef.current ? extraNoteRef.current.innerHTML : extraHtml,
      impression: impressionRef.current ? impressionRef.current.innerHTML : impressionHtml,
      patient: activePt,
    };

    const next = [record, ...savedReports].slice(0, 100);
    setSavedReports(next);
    saveWithBackup(STORAGE_KEYS.REPORTS, JSON.stringify(next));
    showToast('Report saved successfully');
  }, [activePatientId, currentCode, extraHtml, impressionHtml, patients, reportTitle, savedReports, showExtra, showToast]);

  const loadSavedItem = (item: SavedReportRecord) => {
    setCurrentCode(item.code);
    if (item.patient) {
      setPatients((prev) => {
        if (prev.some((p) => String(p.id) === String(item.patient!.id))) return prev;
        const next = [item.patient!, ...prev].slice(0, 500);
        saveWithBackup(STORAGE_KEYS.PATIENTS, JSON.stringify(next));
        return next;
      });
      setActivePatientId(String(item.patient.id));
      saveWithBackup(STORAGE_KEYS.ACTIVE_PATIENT, String(item.patient.id));
    }
    setReportTitle(item.title);
    setRows(
      item.rows.map((r, i) => ({
        id: `loaded-${item.id}-${i}`,
        label: r.label,
        html: r.html,
        isPageBreak: r.isPageBreak,
      }))
    );
    setShowExtra(item.extraDisplay !== 'none');
    setExtraHtml(item.extraHtml || '');
    setImpressionHtml(item.impression);
    setReportVersion((v) => v + 1);
    setIsSavedModalOpen(false);
    showToast('Saved report loaded');
  };

  const deleteSavedItem = (id: number) => {
    const next = savedReports.filter((r) => r.id !== id);
    setSavedReports(next);
    saveWithBackup(STORAGE_KEYS.REPORTS, JSON.stringify(next));
  };

  const clearSavedHistory = () => {
    setSavedReports([]);
    saveWithBackup(STORAGE_KEYS.REPORTS, '[]');
    showToast('Cleared saved history');
  };

  const handleExportBackup = () => {
    const json = exportFullBackupJson();
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `UltraReport-Backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('Full offline backup downloaded');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const res = importFullBackupJson(text);
      if (!res.ok) {
        showToast('Invalid backup file');
        return;
      }
      hydrateAllFromStorage();
      setReportVersion((v) => v + 1);
      setIsSavedModalOpen(false);
      showToast('Backup restored successfully');
    } catch {
      showToast('Could not read backup file');
    }
  };

  // ---------------- Patient & Doctor Handlers ----------------
  const activePatient = useMemo(
    () => patients.find((p) => String(p.id) === String(activePatientId)) || null,
    [patients, activePatientId]
  );

  const handleSavePatient = (patient: PatientRecord) => {
    const usedInvoices = new Set(patients.map((p) => String(p.invoiceNo).trim()).filter(Boolean));
    const usedReports = new Set(patients.map((p) => String(p.reportNo).trim()).filter(Boolean));

    const requestedInv = String(patient.invoiceNo || '').trim();
    let finalInvoiceNo = requestedInv;
    let updatedNextCounter = nextInvoiceNo;

    if (!finalInvoiceNo || usedInvoices.has(finalInvoiceNo)) {
      let candidate = /^\d+$/.test(finalInvoiceNo) ? Math.max(parseInt(finalInvoiceNo, 10), nextInvoiceNo) : nextInvoiceNo;
      while (usedInvoices.has(String(candidate))) {
        candidate += 1;
      }
      finalInvoiceNo = String(candidate);
      updatedNextCounter = candidate + 1;
    } else if (/^\d+$/.test(finalInvoiceNo)) {
      updatedNextCounter = parseInt(finalInvoiceNo, 10) + 1;
    } else {
      updatedNextCounter = nextInvoiceNo + 1;
    }

    while (usedInvoices.has(String(updatedNextCounter))) {
      updatedNextCounter += 1;
    }

    let finalReportNo = String(patient.reportNo || '').trim() || String(Date.now()).slice(-9);
    while (usedReports.has(finalReportNo)) {
      finalReportNo = String(Number(finalReportNo) + 1);
    }

    const finalPatient: PatientRecord = {
      ...patient,
      invoiceNo: finalInvoiceNo,
      reportNo: finalReportNo,
    };

    const next = [finalPatient, ...patients].slice(0, 500);
    setPatients(next);
    saveWithBackup(STORAGE_KEYS.PATIENTS, JSON.stringify(next));
    setActivePatientId(String(finalPatient.id));
    saveWithBackup(STORAGE_KEYS.ACTIVE_PATIENT, String(finalPatient.id));
    setNextInvoiceNo(updatedNextCounter);
    saveWithBackup(STORAGE_KEYS.INVOICE_COUNTER, String(updatedNextCounter));
    showToast(`Patient saved (Invoice #${finalInvoiceNo})`);
  };

  const handleUpdatePatient = (updated: PatientRecord) => {
    const usedByOthers = new Set(
      patients
        .filter((p) => p.id !== updated.id)
        .map((p) => String(p.invoiceNo).trim())
        .filter(Boolean)
    );
    let finalInv = String(updated.invoiceNo || '').trim();
    if (!finalInv || usedByOthers.has(finalInv)) {
      let candidate = /^\d+$/.test(finalInv) ? Math.max(parseInt(finalInv, 10), nextInvoiceNo) : nextInvoiceNo;
      while (usedByOthers.has(String(candidate))) {
        candidate += 1;
      }
      finalInv = String(candidate);
      showToast(`Invoice No already used; assigned #${finalInv}`);
    } else {
      showToast(`Patient updated (Invoice #${finalInv})`);
    }

    const finalUpdated: PatientRecord = { ...updated, invoiceNo: finalInv };
    const next = patients.map((p) => (p.id === finalUpdated.id ? finalUpdated : p));
    setPatients(next);
    saveWithBackup(STORAGE_KEYS.PATIENTS, JSON.stringify(next));
    setActivePatientId(String(finalUpdated.id));
    saveWithBackup(STORAGE_KEYS.ACTIVE_PATIENT, String(finalUpdated.id));

    if (/^\d+$/.test(finalInv)) {
      const parsed = parseInt(finalInv, 10);
      if (parsed >= nextInvoiceNo) {
        let nextCnt = parsed + 1;
        while (usedByOthers.has(String(nextCnt))) nextCnt += 1;
        setNextInvoiceNo(nextCnt);
        saveWithBackup(STORAGE_KEYS.INVOICE_COUNTER, String(nextCnt));
      }
    }
  };

  const handleInlinePatientEdit = (
    field: 'reportNo' | 'invoiceNo' | 'patientName' | 'gender' | 'referrals',
    rawVal: string
  ) => {
    if (!activePatient) return;
    const val = rawVal.trim();
    if (!val || val === '—') return;
    if (String(activePatient[field] || '') === val) return;
    handleUpdatePatient({ ...activePatient, [field]: val });
  };

  const handleSelectPatient = (patient: PatientRecord) => {
    setActivePatientId(String(patient.id));
    saveWithBackup(STORAGE_KEYS.ACTIVE_PATIENT, String(patient.id));
    setIsPatientModalOpen(false);
    showToast('Patient selected for report');
  };

  const handleDeletePatient = (id: number) => {
    const next = patients.filter((p) => p.id !== id);
    setPatients(next);
    saveWithBackup(STORAGE_KEYS.PATIENTS, JSON.stringify(next));
    if (String(activePatientId) === String(id)) {
      setActivePatientId(null);
      saveWithBackup(STORAGE_KEYS.ACTIVE_PATIENT, '');
    }
  };

  const handleAddDoctor = (name: string) => {
    if (doctors.some((d) => d.toLowerCase() === name.toLowerCase())) {
      showToast('This doctor is already in the list');
      return { ok: false, index: -1, message: 'Duplicate' };
    }
    const next = [...doctors, name];
    setDoctors(next);
    saveWithBackup(STORAGE_KEYS.DOCTORS, JSON.stringify(next));
    showToast('Doctor added to list');
    return { ok: true, index: next.length - 1, message: 'Added' };
  };

  // ---------------- Clinic Header Persistence ----------------
  const saveHeaderField = (field: keyof ClinicHeaderData, value: string) => {
    setHeaderData((prev) => {
      const next = { ...prev, [field]: value };
      saveWithBackup(STORAGE_KEYS.HEADER, JSON.stringify(next));
      return next;
    });
  };

  // ---------------- Selection & MS Word Ribbon Commands ----------------
  const saveSelection = () => {
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0 && a4SheetRef.current) {
      const range = sel.getRangeAt(0);
      if (a4SheetRef.current.contains(range.commonAncestorContainer)) {
        savedRangeRef.current = range.cloneRange();
      }
    }
  };

  const restoreSelection = () => {
    if (savedRangeRef.current) {
      const sel = window.getSelection();
      if (sel) {
        sel.removeAllRanges();
        sel.addRange(savedRangeRef.current);
      }
    }
  };

  const updateRibbonStates = () => {
    try {
      setBoldActive(document.queryCommandState('bold'));
      setItalicActive(document.queryCommandState('italic'));
      setUnderlineActive(document.queryCommandState('underline'));
      setStrikeActive(document.queryCommandState('strikeThrough'));
      setSubActive(document.queryCommandState('subscript'));
      setSupActive(document.queryCommandState('superscript'));
    } catch {
      // ignore
    }
  };

  const execWordCmd = (cmd: string, val?: string) => {
    restoreSelection();
    document.execCommand(cmd, false, val);
    saveSelection();
    updateRibbonStates();
  };

  const execPaste = async () => {
    restoreSelection();
    try {
      const text = await navigator.clipboard.readText();
      document.execCommand('insertText', false, text);
    } catch {
      document.execCommand('paste');
    }
  };

  const applyFontFamily = (font: string) => {
    restoreSelection();
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) {
      document.execCommand('fontName', false, font);
    } else {
      updatePageSetup({ fontFamily: font });
    }
  };

  const applyFontSizePt = (pt: number) => {
    restoreSelection();
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed && a4SheetRef.current) {
      document.execCommand('fontSize', false, '4');
      const anchorEl =
        sel.anchorNode?.nodeType === 3 ? sel.anchorNode.parentElement : (sel.anchorNode as HTMLElement | null);
      const container = anchorEl?.closest('[contenteditable="true"]') || a4SheetRef.current;
      container.querySelectorAll('font[size="4"]').forEach((el) => {
        el.removeAttribute('size');
        (el as HTMLElement).style.fontSize = pt + 'pt';
      });
    } else {
      updatePageSetup({ fontSizePt: pt });
    }
  };

  const applyHighlightColor = (color: string) => {
    restoreSelection();
    if (!document.execCommand('hiliteColor', false, color)) {
      document.execCommand('backColor', false, color);
    }
  };

  const applyFontColor = (color: string) => {
    restoreSelection();
    document.execCommand('foreColor', false, color);
  };

  const changeTextCase = (mode: 'sentence' | 'lower' | 'upper' | 'capitalize') => {
    setOpenPopover(null);
    restoreSelection();
    const sel = window.getSelection();
    if (!sel || sel.isCollapsed) {
      showToast('Select text first to change case');
      return;
    }
    const txt = sel.toString();
    let converted = txt;
    if (mode === 'upper') converted = txt.toUpperCase();
    else if (mode === 'lower') converted = txt.toLowerCase();
    else if (mode === 'capitalize') converted = txt.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase());
    else if (mode === 'sentence')
      converted = txt.toLowerCase().replace(/(^\s*\w|[.!?]\s+\w)/g, (c) => c.toUpperCase());
    document.execCommand('insertText', false, converted);
  };

  const applyBlockShading = (color: string) => {
    restoreSelection();
    const sel = window.getSelection();
    if (sel && sel.anchorNode) {
      const block =
        sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : (sel.anchorNode as HTMLElement);
      const target = block?.closest('.impression-row, .finding-row, [contenteditable="true"]') as HTMLElement | null;
      if (target) target.style.backgroundColor = color;
    }
  };

  const toggleFormatPainter = () => {
    if (formatPainterStyle) {
      setFormatPainterStyle(null);
      showToast('Format Painter turned off');
      return;
    }
    const sel = window.getSelection();
    if (!sel || !sel.anchorNode) {
      showToast('Click or select formatted text first');
      return;
    }
    const el =
      sel.anchorNode.nodeType === 3 ? sel.anchorNode.parentElement : (sel.anchorNode as HTMLElement);
    if (!el) return;
    const cs = window.getComputedStyle(el);
    setFormatPainterStyle({
      fontWeight: cs.fontWeight,
      fontStyle: cs.fontStyle,
      textDecoration: cs.textDecorationLine,
      color: cs.color,
      backgroundColor: cs.backgroundColor,
      fontFamily: cs.fontFamily,
    });
    showToast('Format copied! Now select target text to apply');
  };

  const applyFormatPainterIfActive = () => {
    if (!formatPainterStyle) return;
    const sel = window.getSelection();
    if (sel && !sel.isCollapsed) {
      const span = document.createElement('span');
      Object.assign(span.style, formatPainterStyle);
      const range = sel.getRangeAt(0);
      span.appendChild(range.extractContents());
      range.insertNode(span);
      setFormatPainterStyle(null);
      showToast('Formatting applied!');
    }
  };

  // ---------------- Global Click & Keyboard Shortcuts ----------------
  useEffect(() => {
    const handleDocClick = (e: MouseEvent) => {
      const target = e.target as HTMLElement;
      if (searchContainerRef.current && !searchContainerRef.current.contains(target)) {
        setIsDropdownOpen(false);
      }
      if (!target.closest('.rb-dropdown-wrap')) {
        setOpenPopover(null);
      }
    };
    document.addEventListener('click', handleDocClick);
    return () => document.removeEventListener('click', handleDocClick);
  }, []);

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveReport();
        return;
      }
      const target = e.target as HTMLElement | null;
      if (e.key === 'Enter' && !e.shiftKey && target?.getAttribute('data-nav') === 'true') {
        e.preventDefault();
        const fields = Array.from(document.querySelectorAll<HTMLElement>('[data-nav="true"]'));
        const idx = fields.indexOf(target);
        if (idx > -1 && idx + 1 < fields.length) {
          fields[idx + 1].focus();
        }
      }
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [saveReport]);

  // ---------------- Formatting Helpers for Patient Display ----------------
  const formatPatientDate = (value?: string) => {
    if (!value) return '—';
    const d = new Date(value + 'T00:00:00');
    if (isNaN(d.getTime())) return value;
    return d.toLocaleDateString('en-US', {
      weekday: 'long',
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  };

  const formatPatientTime = (value?: string) => {
    if (!value) return '—';
    const normalized = value.length === 5 ? `${value}:00` : value;
    const d = new Date(`1970-01-01T${normalized}`);
    if (isNaN(d.getTime())) return value;
    return d.toLocaleTimeString('en-US', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  };

  const renderFormattedAge = (value?: string) => {
    if (!value || !value.trim()) return '—';
    const trimmed = value.trim();
    const match = trimmed.match(/^(\d+(?:\.\d+)?)\s*(.*)$/);
    if (!match) return trimmed;
    const num = match[1];
    const unit = match[2] || 'Years';
    return (
      <>
        <span>{num}</span>{' '}
        <span className="patient-info-age-unit">{unit}</span>
      </>
    );
  };

  // ---------------- Margin Preset Helper ----------------
  const applyMarginPreset = (preset: Exclude<MarginPresetKey, 'custom'>) => {
    const p = MARGIN_PRESETS[preset];
    updatePageSetup(
      {
        marginPreset: preset,
        marginTopMm: p.top,
        marginBottomMm: p.bottom,
        marginLeftMm: p.left,
        marginRightMm: p.right,
      },
      `Margins: ${p.label} (${p.top}/${p.bottom}/${p.left}/${p.right} mm)`
    );
    setOpenPopover(null);
  };

  const applyPaperSize = (size: PaperSizeKey) => {
    if (size === 'Custom') {
      setOpenPopover(null);
      setIsPageSetupOpen(true);
      return;
    }
    const dims = PAPER_SIZES[size];
    updatePageSetup(
      {
        paperSize: size,
        customWidthMm: dims.widthMm,
        customHeightMm: dims.heightMm,
      },
      `Paper Size: ${dims.label}`
    );
    setOpenPopover(null);
  };

  const leftTotalMarginMm = pageSetup.marginLeftMm + pageSetup.gutterMm;
  const zoomScale = pageSetup.zoomPercent / 100;

  return (
    <div>
      {/* =========================================================
          TOP HEADER + MS WORD FORMATTING RIBBON (HIDDEN ON PRINT)
         ========================================================= */}
      <header className="top-bar no-print">
        {/* Row 1: Brand, Search, Actions */}
        <div className="nav-row">
          <div className="brand-box">
            <span className="brand-badge">USG</span>
            <div>
              <div className="brand-title">UltraReport Pro</div>
              <div className="brand-sub">Single-Page Fast Editor • A4 Ready</div>
            </div>
          </div>

          {/* Shortcode / List Search */}
          <div className="search-wrap" ref={searchContainerRef}>
            <span className="search-tag">CODE:</span>
            <input
              ref={searchInputRef}
              type="text"
              className="search-input"
              value={searchQuery}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setIsDropdownOpen(true);
              }}
              onFocus={() => setIsDropdownOpen(true)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  if (filteredTemplates.length > 0) {
                    loadTemplate(filteredTemplates[0].code);
                    setSearchQuery('');
                  }
                } else if (e.key === 'Escape') {
                  setIsDropdownOpen(false);
                }
              }}
              placeholder="Type WA-M, KUB, PG, EP, HBS, FAT, GS... & Enter"
              autoComplete="off"
            />
            <button
              type="button"
              className="list-btn"
              onClick={() => {
                setIsDropdownOpen((o) => !o);
                searchInputRef.current?.focus();
              }}
            >
              All List ▾
            </button>

            {isDropdownOpen && (
              <div className="dropdown-menu">
                {!filteredTemplates.length ? (
                  <div style={{ padding: '12px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
                    No matching USG template. Try WA-M, KUB, PG, EP, HBS...
                  </div>
                ) : (
                  Object.entries(groupedTemplates).map(([cat, items]) => (
                    <React.Fragment key={cat}>
                      <div className="dd-cat">{cat}</div>
                      {items.map((t) => {
                        const isTop = searchQuery.trim() !== '' && filteredTemplates[0]?.code === t.code;
                        return (
                          <button
                            key={t.code}
                            type="button"
                            className={`dd-item ${isTop ? 'highlight' : ''}`}
                            onClick={() => loadTemplate(t.code)}
                          >
                            <span>
                              <span className="dd-code">{t.code}</span> &nbsp;<b>{t.name}</b>
                            </span>
                            {isTop && (
                              <span style={{ fontSize: '10px', color: '#059669', fontWeight: 700 }}>
                                Enter ↵
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </React.Fragment>
                  ))
                )}
              </div>
            )}
          </div>

          {/* Primary Actions */}
          <div className="nav-actions">
            <div
              className="pad-mode-group"
              title="Switch between Full Lab Report Pad and Blank Clean Pad for pre-printed stationery"
            >
              <button
                type="button"
                className={`pad-mode-btn ${pageSetup.padMode === 'lab' ? 'active' : ''}`}
                onClick={() =>
                  updatePageSetup({ padMode: 'lab' }, 'Lab Report Pad Mode: Full clinic header visible')
                }
              >
                Lab Report Pad
              </button>
              <button
                type="button"
                className={`pad-mode-btn ${pageSetup.padMode === 'clean' ? 'active' : ''}`}
                onClick={() =>
                  updatePageSetup(
                    { padMode: 'clean' },
                    'Clean Pad Mode: Blank header space preserved for pre-printed pad'
                  )
                }
              >
                Clean Pad (Blank)
              </button>
            </div>

            <button
              type="button"
              className="act-btn"
              style={{ borderColor: pageSetup.signatureVisible ? '#10b981' : '#f59e0b' }}
              onClick={() =>
                updatePageSetup(
                  { signatureVisible: !pageSetup.signatureVisible },
                  !pageSetup.signatureVisible ? 'Signature Block Visible' : 'Signature Block Hidden'
                )
              }
              title="Show or Hide Doctor Signature"
            >
              {pageSetup.signatureVisible ? 'Sig: ON' : 'Sig: HIDDEN'}
            </button>

            <button
              type="button"
              className="act-btn"
              style={{ background: '#0e7490', borderColor: '#0e7490' }}
              onClick={() => setIsPatientModalOpen(true)}
            >
              Patient Entry
            </button>

            <button type="button" className="act-btn" onClick={() => setIsPatientModalOpen(true)}>
              Select Patient
            </button>

            <button type="button" className="act-btn" onClick={addOrganRow}>
              + Add Line
            </button>

            <button
              type="button"
              className="act-btn"
              onClick={() => loadTemplate(currentCode, true)}
              title="Reset current template text"
            >
              Reset
            </button>

            <button type="button" className="act-btn saved" onClick={() => setIsSavedModalOpen(true)}>
              Saved (<span>{savedReports.length}</span>)
            </button>

            <button type="button" className="act-btn save" onClick={saveReport}>
              Save
            </button>

            <button type="button" className="act-btn print" onClick={() => window.print()}>
              Print {pageSetup.paperSize}
            </button>

            <PWAInstallButton />
          </div>
        </div>

        {/* Row 2: Instant Clickable Shortcode Pills */}
        <div className="pills-strip">
          {USG_TEMPLATES.map((t) => (
            <button
              key={t.code}
              type="button"
              className={`pill-btn ${t.abn ? 'abn' : ''} ${currentCode === t.code ? 'active' : ''}`}
              onClick={() => loadTemplate(t.code)}
            >
              {t.pill}
            </button>
          ))}
        </div>

        {/* Row 3: MS WORD RIBBON TABS */}
        <div className="ribbon-tabs-bar">
          <div className="ribbon-tabs-left">
            <button
              type="button"
              className={`rb-tab ${activeRibbonTab === 'home' && !isRibbonHidden ? 'active' : ''}`}
              onClick={() => {
                setActiveRibbonTab('home');
                setIsRibbonHidden(false);
              }}
              onDoubleClick={() => setIsRibbonHidden((h) => !h)}
            >
              Home
            </button>
            <button
              type="button"
              className={`rb-tab ${activeRibbonTab === 'layout' && !isRibbonHidden ? 'active' : ''}`}
              onClick={() => {
                setActiveRibbonTab('layout');
                setIsRibbonHidden(false);
              }}
              onDoubleClick={() => setIsRibbonHidden((h) => !h)}
            >
              Page Layout
            </button>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              type="button"
              className="ribbon-status-pill"
              onClick={() => setIsPageSetupOpen(true)}
              title="Click to open full Page Setup dialog"
              style={{ cursor: 'pointer' }}
            >
              <span>
                📄 <strong>{pageSetup.paperSize}</strong> ({effectiveDims.widthMm}×{effectiveDims.heightMm}mm{' '}
                {pageSetup.orientation === 'portrait' ? 'Portrait' : 'Landscape'})
              </span>
              <span style={{ color: '#64748b' }}>|</span>
              <span>
                Margins T:{pageSetup.marginTopMm} B:{pageSetup.marginBottomMm} L:{pageSetup.marginLeftMm} R:
                {pageSetup.marginRightMm}mm
              </span>
            </button>

            <button
              type="button"
              className="ribbon-hide-btn"
              onClick={() => setIsRibbonHidden((h) => !h)}
              title="Hide or Unhide Ribbon Toolbar"
            >
              <span>{isRibbonHidden ? '▼' : '▲'}</span>
              <span>{isRibbonHidden ? 'Show Ribbon' : 'Hide Ribbon'}</span>
            </button>
          </div>
        </div>

        {/* TAB 1: HOME RIBBON PANEL */}
        {!isRibbonHidden && activeRibbonTab === 'home' && (
          <div className="word-ribbon">
            {/* 1. CLIPBOARD GROUP */}
            <div className="ribbon-group">
              <div className="ribbon-row">
                <button
                  type="button"
                  className="rb-btn rb-btn-tall"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={execPaste}
                  title="Paste (Ctrl+V)"
                >
                  <span style={{ fontSize: '16px' }}>📋</span>
                  <span>Paste</span>
                </button>
                <div className="ribbon-controls">
                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('cut')}
                    title="Cut (Ctrl+X)"
                  >
                    ✂ Cut
                  </button>
                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('copy')}
                    title="Copy (Ctrl+C)"
                  >
                    📄 Copy
                  </button>
                  <button
                    type="button"
                    className={`rb-btn ${formatPainterStyle ? 'active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={toggleFormatPainter}
                    title="Format Painter"
                  >
                    🖌 Format Painter
                  </button>
                </div>
              </div>
              <div className="ribbon-label">Clipboard</div>
            </div>

            {/* 2. FONT GROUP */}
            <div className="ribbon-group">
              <div className="ribbon-controls">
                <div className="ribbon-row">
                  <select
                    className="rb-select"
                    style={{ width: '122px' }}
                    value={pageSetup.fontFamily}
                    onChange={(e) => applyFontFamily(e.target.value)}
                    title="Font Family"
                  >
                    <option value="Arial, Helvetica, sans-serif">Arial</option>
                    <option value="Calibri, sans-serif">Calibri (Body)</option>
                    <option value="'Times New Roman', Times, serif">Times New Roman</option>
                    <option value="'Segoe UI', sans-serif">Segoe UI</option>
                    <option value="Georgia, serif">Georgia</option>
                    <option value="Verdana, sans-serif">Verdana</option>
                    <option value="'Courier New', monospace">Courier New</option>
                  </select>

                  <select
                    className="rb-select"
                    style={{ width: '52px' }}
                    value={String(pageSetup.fontSizePt)}
                    onChange={(e) => applyFontSizePt(parseFloat(e.target.value))}
                    title="Font Size (pt)"
                  >
                    {[8, 9, 10, 10.5, 11, 12, 13, 14, 16, 18, 20, 24].map((sz) => (
                      <option key={sz} value={String(sz)}>
                        {sz}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFontSizePt(Math.min(28, pageSetup.fontSizePt + 1))}
                    title="Increase Font Size"
                  >
                    <b>A</b>
                    <span style={{ fontSize: '9px', verticalAlign: 'top' }}>▲</span>
                  </button>
                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyFontSizePt(Math.max(8, pageSetup.fontSizePt - 1))}
                    title="Decrease Font Size"
                  >
                    <b>A</b>
                    <span style={{ fontSize: '8px', verticalAlign: 'top' }}>▼</span>
                  </button>

                  <div className="rb-dropdown-wrap">
                    <button
                      type="button"
                      className="rb-btn"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setOpenPopover((p) => (p === 'case' ? null : 'case'))}
                      title="Change Case"
                    >
                      Aa ▾
                    </button>
                    {openPopover === 'case' && (
                      <div className="rb-popover">
                        <button
                          type="button"
                          className="rb-pop-item"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => changeTextCase('sentence')}
                        >
                          Sentence case.
                        </button>
                        <button
                          type="button"
                          className="rb-pop-item"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => changeTextCase('lower')}
                        >
                          lowercase
                        </button>
                        <button
                          type="button"
                          className="rb-pop-item"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => changeTextCase('upper')}
                        >
                          UPPERCASE
                        </button>
                        <button
                          type="button"
                          className="rb-pop-item"
                          onMouseDown={(e) => e.preventDefault()}
                          onClick={() => changeTextCase('capitalize')}
                        >
                          Capitalize Each Word
                        </button>
                      </div>
                    )}
                  </div>

                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('removeFormat')}
                    title="Clear All Formatting"
                  >
                    A<span style={{ color: '#ec4899', fontSize: '10px' }}>⌫</span>
                  </button>
                </div>

                <div className="ribbon-row">
                  <button
                    type="button"
                    className={`rb-btn ${boldActive ? 'active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('bold')}
                    title="Bold (Ctrl+B)"
                  >
                    <b>B</b>
                  </button>
                  <button
                    type="button"
                    className={`rb-btn ${italicActive ? 'active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('italic')}
                    title="Italic (Ctrl+I)"
                  >
                    <i>I</i>
                  </button>
                  <button
                    type="button"
                    className={`rb-btn ${underlineActive ? 'active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('underline')}
                    title="Underline (Ctrl+U)"
                  >
                    <u>U</u>
                  </button>
                  <button
                    type="button"
                    className={`rb-btn ${strikeActive ? 'active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('strikeThrough')}
                    title="Strikethrough"
                  >
                    <s>abc</s>
                  </button>
                  <button
                    type="button"
                    className={`rb-btn ${subActive ? 'active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('subscript')}
                    title="Subscript"
                  >
                    x<sub>2</sub>
                  </button>
                  <button
                    type="button"
                    className={`rb-btn ${supActive ? 'active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('superscript')}
                    title="Superscript"
                  >
                    x<sup>2</sup>
                  </button>

                  <span className="rb-sep" />

                  <div className="color-btn-wrap" title="Text Highlight Color">
                    <button
                      type="button"
                      className="rb-btn"
                      style={{ padding: '0 3px' }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyHighlightColor(highlightColor)}
                    >
                      <span style={{ fontSize: '11px', lineHeight: 1 }}>
                        ab
                        <span className="color-swatch-bar" style={{ background: highlightColor }} />
                      </span>
                    </button>
                    <input
                      type="color"
                      className="hidden-color-picker"
                      value={highlightColor}
                      onChange={(e) => {
                        setHighlightColor(e.target.value);
                        applyHighlightColor(e.target.value);
                      }}
                    />
                  </div>

                  <div className="color-btn-wrap" title="Font Color">
                    <button
                      type="button"
                      className="rb-btn"
                      style={{ padding: '0 3px' }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyFontColor(fontColor)}
                    >
                      <span style={{ fontWeight: 700, fontSize: '12px', lineHeight: 1 }}>
                        A<span className="color-swatch-bar" style={{ background: fontColor }} />
                      </span>
                    </button>
                    <input
                      type="color"
                      className="hidden-color-picker"
                      value={fontColor}
                      onChange={(e) => {
                        setFontColor(e.target.value);
                        applyFontColor(e.target.value);
                      }}
                    />
                  </div>
                </div>
              </div>
              <div className="ribbon-label">Font</div>
            </div>

            {/* 3. PARAGRAPH GROUP */}
            <div className="ribbon-group">
              <div className="ribbon-controls">
                <div className="ribbon-row">
                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('insertUnorderedList')}
                    title="Bullets"
                  >
                    •≡
                  </button>
                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('insertOrderedList')}
                    title="Numbering"
                  >
                    1≡
                  </button>
                  <span className="rb-sep" />
                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('outdent')}
                    title="Decrease Indent"
                  >
                    ⇤
                  </button>
                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('indent')}
                    title="Increase Indent"
                  >
                    ⇥
                  </button>
                  <span className="rb-sep" />
                  <button
                    type="button"
                    className={`rb-btn ${impressionBoxed ? 'active' : ''}`}
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => setImpressionBoxed((b) => !b)}
                    title="Toggle Border Box on Impression"
                  >
                    田 Box
                  </button>
                </div>

                <div className="ribbon-row">
                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('justifyLeft')}
                    title="Align Left"
                  >
                    ⫷
                  </button>
                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('justifyCenter')}
                    title="Center"
                  >
                    ≡
                  </button>
                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('justifyRight')}
                    title="Align Right"
                  >
                    ⫸
                  </button>
                  <button
                    type="button"
                    className="rb-btn"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => execWordCmd('justifyFull')}
                    title="Justify"
                  >
                    ≣
                  </button>
                  <span className="rb-sep" />

                  <div className="rb-dropdown-wrap">
                    <button
                      type="button"
                      className="rb-btn"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => setOpenPopover((p) => (p === 'spacing' ? null : 'spacing'))}
                      title="Line Spacing"
                    >
                      ↕≡ ▾
                    </button>
                    {openPopover === 'spacing' && (
                      <div className="rb-popover">
                        {[
                          { val: '1.15', label: '1.15 (Compact)' },
                          { val: '1.3', label: '1.30 (Tight)' },
                          { val: '1.45', label: '1.45 (Standard)' },
                          { val: '1.7', label: '1.70 (Relaxed)' },
                          { val: '2.0', label: '2.00 (Double)' },
                        ].map((sp) => (
                          <button
                            key={sp.val}
                            type="button"
                            className={`rb-pop-item ${pageSetup.lineHeight === sp.val ? 'selected' : ''}`}
                            onMouseDown={(e) => e.preventDefault()}
                            onClick={() => {
                              updatePageSetup({ lineHeight: sp.val }, `Line spacing set to ${sp.val}`);
                              setOpenPopover(null);
                            }}
                          >
                            {sp.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="color-btn-wrap" title="Paragraph Shading">
                    <button
                      type="button"
                      className="rb-btn"
                      style={{ padding: '0 3px' }}
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => applyBlockShading(shadingColor)}
                    >
                      <span style={{ fontSize: '11px', lineHeight: 1 }}>
                        🪣
                        <span className="color-swatch-bar" style={{ background: shadingColor }} />
                      </span>
                    </button>
                    <input
                      type="color"
                      className="hidden-color-picker"
                      value={shadingColor}
                      onChange={(e) => {
                        setShadingColor(e.target.value);
                        applyBlockShading(e.target.value);
                      }}
                    />
                  </div>
                </div>
              </div>
              <div className="ribbon-label">Paragraph</div>
            </div>
          </div>
        )}

        {/* TAB 2: PAGE LAYOUT RIBBON PANEL */}
        {!isRibbonHidden && activeRibbonTab === 'layout' && (
          <div className="word-ribbon">
            {/* 1. PAGE SETUP GROUP */}
            <div className="ribbon-group">
              <div className="ribbon-row" style={{ alignItems: 'stretch', gap: '4px' }}>
                {/* Margins Dropdown */}
                <div className="rb-dropdown-wrap">
                  <button
                    type="button"
                    className="rb-btn rb-btn-tall"
                    onClick={() => setOpenPopover((p) => (p === 'margins' ? null : 'margins'))}
                    title="Page Margins"
                  >
                    <span style={{ fontSize: '15px' }}>📏</span>
                    <span>Margins ▾</span>
                  </button>
                  {openPopover === 'margins' && (
                    <div className="rb-popover" style={{ minWidth: '235px' }}>
                      {(Object.keys(MARGIN_PRESETS) as Exclude<MarginPresetKey, 'custom'>[]).map((key) => {
                        const preset = MARGIN_PRESETS[key];
                        return (
                          <button
                            key={key}
                            type="button"
                            className={`rb-pop-item ${pageSetup.marginPreset === key ? 'selected' : ''}`}
                            onClick={() => applyMarginPreset(key)}
                          >
                            <span>{preset.label}</span>
                            <span style={{ fontSize: '10px', color: '#64748b', fontWeight: 400 }}>
                              {preset.desc}
                            </span>
                          </button>
                        );
                      })}
                      <div className="custom-margin-grid" onClick={(e) => e.stopPropagation()}>
                        <label>
                          Top (mm)
                          <input
                            type="number"
                            min={0}
                            max={80}
                            step={0.5}
                            value={pageSetup.marginTopMm}
                            onChange={(e) =>
                              updatePageSetup({
                                marginPreset: 'custom',
                                marginTopMm: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </label>
                        <label>
                          Bot (mm)
                          <input
                            type="number"
                            min={0}
                            max={80}
                            step={0.5}
                            value={pageSetup.marginBottomMm}
                            onChange={(e) =>
                              updatePageSetup({
                                marginPreset: 'custom',
                                marginBottomMm: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </label>
                        <label>
                          Left (mm)
                          <input
                            type="number"
                            min={0}
                            max={80}
                            step={0.5}
                            value={pageSetup.marginLeftMm}
                            onChange={(e) =>
                              updatePageSetup({
                                marginPreset: 'custom',
                                marginLeftMm: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </label>
                        <label>
                          Right (mm)
                          <input
                            type="number"
                            min={0}
                            max={80}
                            step={0.5}
                            value={pageSetup.marginRightMm}
                            onChange={(e) =>
                              updatePageSetup({
                                marginPreset: 'custom',
                                marginRightMm: Math.max(0, Number(e.target.value) || 0),
                              })
                            }
                          />
                        </label>
                      </div>
                      <button
                        type="button"
                        className="rb-pop-item"
                        style={{ borderTop: '1px solid #e2e8f0', fontWeight: 700, color: '#059669' }}
                        onClick={() => {
                          setOpenPopover(null);
                          setIsPageSetupOpen(true);
                        }}
                      >
                        ⚙ Custom Margins &amp; Page Setup...
                      </button>
                    </div>
                  )}
                </div>

                {/* Orientation Dropdown */}
                <div className="rb-dropdown-wrap">
                  <button
                    type="button"
                    className="rb-btn rb-btn-tall"
                    onClick={() => setOpenPopover((p) => (p === 'orient' ? null : 'orient'))}
                    title="Page Orientation"
                  >
                    <span style={{ fontSize: '15px' }}>🔄</span>
                    <span>Orientation ▾</span>
                  </button>
                  {openPopover === 'orient' && (
                    <div className="rb-popover">
                      {(['portrait', 'landscape'] as PageOrientation[]).map((o) => (
                        <button
                          key={o}
                          type="button"
                          className={`rb-pop-item ${pageSetup.orientation === o ? 'selected' : ''}`}
                          onClick={() => {
                            updatePageSetup({ orientation: o }, `Orientation: ${o.toUpperCase()}`);
                            setOpenPopover(null);
                          }}
                        >
                          {o === 'portrait' ? '📄 Portrait' : '🖼️ Landscape'}
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                {/* Size Dropdown */}
                <div className="rb-dropdown-wrap">
                  <button
                    type="button"
                    className="rb-btn rb-btn-tall"
                    onClick={() => setOpenPopover((p) => (p === 'size' ? null : 'size'))}
                    title="Paper Size"
                  >
                    <span style={{ fontSize: '15px' }}>📐</span>
                    <span>Size ▾</span>
                  </button>
                  {openPopover === 'size' && (
                    <div className="rb-popover" style={{ minWidth: '195px' }}>
                      {(Object.keys(PAPER_SIZES) as Exclude<PaperSizeKey, 'Custom'>[]).map((key) => (
                        <button
                          key={key}
                          type="button"
                          className={`rb-pop-item ${pageSetup.paperSize === key ? 'selected' : ''}`}
                          onClick={() => applyPaperSize(key)}
                        >
                          {PAPER_SIZES[key].label}
                        </button>
                      ))}
                      <button
                        type="button"
                        className={`rb-pop-item ${pageSetup.paperSize === 'Custom' ? 'selected' : ''}`}
                        onClick={() => applyPaperSize('Custom')}
                      >
                        Custom Size ({pageSetup.customWidthMm} × {pageSetup.customHeightMm} mm)...
                      </button>
                    </div>
                  )}
                </div>

                {/* Columns Dropdown */}
                <div className="rb-dropdown-wrap">
                  <button
                    type="button"
                    className="rb-btn rb-btn-tall"
                    onClick={() => setOpenPopover((p) => (p === 'cols' ? null : 'cols'))}
                    title="Findings Columns"
                  >
                    <span style={{ fontSize: '15px' }}>📰</span>
                    <span>Columns ▾</span>
                  </button>
                  {openPopover === 'cols' && (
                    <div className="rb-popover">
                      <button
                        type="button"
                        className={`rb-pop-item ${pageSetup.columns === 1 ? 'selected' : ''}`}
                        onClick={() => {
                          updatePageSetup({ columns: 1 }, 'Columns set to 1');
                          setOpenPopover(null);
                        }}
                      >
                        One Column (Standard)
                      </button>
                      <button
                        type="button"
                        className={`rb-pop-item ${pageSetup.columns === 2 ? 'selected' : ''}`}
                        onClick={() => {
                          updatePageSetup({ columns: 2 }, 'Columns set to 2');
                          setOpenPopover(null);
                        }}
                      >
                        Two Columns
                      </button>
                    </div>
                  )}
                </div>

                {/* Breaks, Line Numbers, Hyphenation Stack */}
                <div className="ribbon-controls" style={{ justifyContent: 'center', paddingLeft: '4px' }}>
                  <div className="rb-dropdown-wrap">
                    <button
                      type="button"
                      className="rb-btn"
                      onClick={() => setOpenPopover((p) => (p === 'breaks' ? null : 'breaks'))}
                      title="Page Breaks"
                    >
                      ↦ Breaks ▾
                    </button>
                    {openPopover === 'breaks' && (
                      <div className="rb-popover">
                        <button type="button" className="rb-pop-item" onClick={insertPageBreak}>
                          Insert Page Break
                        </button>
                        <button type="button" className="rb-pop-item" onClick={clearPageBreaks}>
                          Remove All Breaks
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="rb-dropdown-wrap">
                    <button
                      type="button"
                      className="rb-btn"
                      onClick={() => setOpenPopover((p) => (p === 'linenum' ? null : 'linenum'))}
                      title="Finding Line Numbers"
                    >
                      🔢 Line Numbers ▾
                    </button>
                    {openPopover === 'linenum' && (
                      <div className="rb-popover">
                        <button
                          type="button"
                          className={`rb-pop-item ${!pageSetup.lineNumbers ? 'selected' : ''}`}
                          onClick={() => {
                            updatePageSetup({ lineNumbers: false }, 'Line numbers hidden');
                            setOpenPopover(null);
                          }}
                        >
                          None
                        </button>
                        <button
                          type="button"
                          className={`rb-pop-item ${pageSetup.lineNumbers ? 'selected' : ''}`}
                          onClick={() => {
                            updatePageSetup({ lineNumbers: true }, 'Line numbers enabled');
                            setOpenPopover(null);
                          }}
                        >
                          Continuous
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="rb-dropdown-wrap">
                    <button
                      type="button"
                      className="rb-btn"
                      onClick={() => setOpenPopover((p) => (p === 'hyphen' ? null : 'hyphen'))}
                      title="Word Hyphenation"
                    >
                      a- Hyphenation ▾
                    </button>
                    {openPopover === 'hyphen' && (
                      <div className="rb-popover">
                        <button
                          type="button"
                          className={`rb-pop-item ${!pageSetup.hyphenation ? 'selected' : ''}`}
                          onClick={() => {
                            updatePageSetup({ hyphenation: false }, 'Hyphenation OFF');
                            setOpenPopover(null);
                          }}
                        >
                          None
                        </button>
                        <button
                          type="button"
                          className={`rb-pop-item ${pageSetup.hyphenation ? 'selected' : ''}`}
                          onClick={() => {
                            updatePageSetup({ hyphenation: true }, 'Automatic hyphenation ON');
                            setOpenPopover(null);
                          }}
                        >
                          Automatic
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  className="rb-btn rb-btn-tall"
                  style={{ border: '1px solid #cbd5e1', background: '#ffffff' }}
                  onClick={() => setIsPageSetupOpen(true)}
                  title="Open Full Page Setup Dialog"
                >
                  <span style={{ fontSize: '15px' }}>⚙️</span>
                  <span>Page Setup</span>
                </button>
              </div>
              <div className="ribbon-label">
                Page Setup ({pageSetup.paperSize} • {pageSetup.orientation})
              </div>
            </div>

            {/* 2. 4-SIDED MARGIN CONTROLS (DIRECT MM INPUTS) */}
            <div className="ribbon-group">
              <div className="ribbon-row" style={{ gap: '8px', alignItems: 'center', height: '48px' }}>
                <div className="ribbon-controls">
                  <div className="pl-field-row">
                    <span>Top (mm):</span>
                    <input
                      type="number"
                      className="pl-num-input"
                      min={0}
                      max={80}
                      step={0.5}
                      value={pageSetup.marginTopMm}
                      onChange={(e) =>
                        updatePageSetup({
                          marginPreset: 'custom',
                          marginTopMm: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                  <div className="pl-field-row">
                    <span>Bot (mm):</span>
                    <input
                      type="number"
                      className="pl-num-input"
                      min={0}
                      max={80}
                      step={0.5}
                      value={pageSetup.marginBottomMm}
                      onChange={(e) =>
                        updatePageSetup({
                          marginPreset: 'custom',
                          marginBottomMm: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                </div>

                <div className="ribbon-controls">
                  <div className="pl-field-row">
                    <span>Left (mm):</span>
                    <input
                      type="number"
                      className="pl-num-input"
                      min={0}
                      max={80}
                      step={0.5}
                      value={pageSetup.marginLeftMm}
                      onChange={(e) =>
                        updatePageSetup({
                          marginPreset: 'custom',
                          marginLeftMm: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                  <div className="pl-field-row">
                    <span>Right (mm):</span>
                    <input
                      type="number"
                      className="pl-num-input"
                      min={0}
                      max={80}
                      step={0.5}
                      value={pageSetup.marginRightMm}
                      onChange={(e) =>
                        updatePageSetup({
                          marginPreset: 'custom',
                          marginRightMm: Math.max(0, Number(e.target.value) || 0),
                        })
                      }
                    />
                  </div>
                </div>
              </div>
              <div className="ribbon-label">4-Side Margins (mm)</div>
            </div>

            {/* 3. VIEW, GUIDES, BORDER & ZOOM */}
            <div className="ribbon-group">
              <div className="ribbon-row" style={{ gap: '8px', alignItems: 'center', height: '48px' }}>
                <div className="ribbon-controls">
                  <div className="ribbon-row">
                    <button
                      type="button"
                      className={`rb-btn ${pageSetup.showMarginGuides ? 'active' : ''}`}
                      onClick={() => updatePageSetup({ showMarginGuides: !pageSetup.showMarginGuides })}
                      title="Toggle dotted margin guides on screen"
                    >
                      ⊞ Guides
                    </button>
                    <button
                      type="button"
                      className={`rb-btn ${pageSetup.showRuler ? 'active' : ''}`}
                      onClick={() => updatePageSetup({ showRuler: !pageSetup.showRuler })}
                      title="Toggle cm/mm page rulers"
                    >
                      📏 Ruler
                    </button>
                  </div>
                  <div className="pl-field-row">
                    <span>Border:</span>
                    <select
                      className="rb-select"
                      style={{ height: '22px', fontSize: '11px' }}
                      value={pageSetup.pageBorder}
                      onChange={(e) => updatePageSetup({ pageBorder: e.target.value as PageBorderMode })}
                    >
                      <option value="none">None</option>
                      <option value="thin">Thin Box</option>
                      <option value="double">Double Box</option>
                    </select>
                  </div>
                </div>

                <div className="ribbon-controls">
                  <div className="pl-field-row">
                    <span>Zoom:</span>
                    <select
                      className="rb-select"
                      style={{ height: '22px', fontSize: '11px' }}
                      value={pageSetup.zoomPercent}
                      onChange={(e) => updatePageSetup({ zoomPercent: Number(e.target.value) })}
                    >
                      <option value={75}>75%</option>
                      <option value={90}>90%</option>
                      <option value={100}>100%</option>
                      <option value={115}>115%</option>
                      <option value={125}>125%</option>
                    </select>
                  </div>
                  <div className="pl-field-row">
                    <span>Label Col (mm):</span>
                    <input
                      type="number"
                      className="pl-num-input"
                      min={25}
                      max={80}
                      value={pageSetup.organColWidthMm}
                      onChange={(e) =>
                        updatePageSetup({ organColWidthMm: Math.max(25, Math.min(80, Number(e.target.value) || 44)) })
                      }
                    />
                  </div>
                </div>
              </div>
              <div className="ribbon-label">View, Guides &amp; Border</div>
            </div>

            {/* 4. PARAGRAPH (INDENT & SPACING) GROUP */}
            <div className="ribbon-group">
              <div className="ribbon-row" style={{ gap: '10px', alignItems: 'center', height: '48px' }}>
                <div className="ribbon-controls">
                  <div className="pl-field-row">
                    <span>⇥ Left (mm):</span>
                    <input
                      type="number"
                      className="pl-num-input"
                      min={0}
                      max={60}
                      step={1}
                      value={pageSetup.indentLeftMm}
                      onChange={(e) => updatePageSetup({ indentLeftMm: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                  <div className="pl-field-row">
                    <span>⇤ Right (mm):</span>
                    <input
                      type="number"
                      className="pl-num-input"
                      min={0}
                      max={60}
                      step={1}
                      value={pageSetup.indentRightMm}
                      onChange={(e) => updatePageSetup({ indentRightMm: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                </div>

                <span className="rb-sep" style={{ height: '40px' }} />

                <div className="ribbon-controls">
                  <div className="pl-field-row">
                    <span>↕ Before (pt):</span>
                    <input
                      type="number"
                      className="pl-num-input"
                      min={0}
                      max={30}
                      step={1}
                      value={pageSetup.spaceBeforePt}
                      onChange={(e) => updatePageSetup({ spaceBeforePt: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                  <div className="pl-field-row">
                    <span>↕ After (pt):</span>
                    <input
                      type="number"
                      className="pl-num-input"
                      min={0}
                      max={30}
                      step={1}
                      value={pageSetup.spaceAfterPt}
                      onChange={(e) => updatePageSetup({ spaceAfterPt: Math.max(0, Number(e.target.value) || 0) })}
                    />
                  </div>
                </div>
              </div>
              <div className="ribbon-label">Indent &amp; Spacing</div>
            </div>

            {/* 5. LAB PAD, HEADER & SIGNATURE POSITION GROUP */}
            <div className="ribbon-group">
              <div className="ribbon-row" style={{ gap: '10px', alignItems: 'center', height: '48px' }}>
                <div className="ribbon-controls">
                  <div className="pl-field-row">
                    <span>Header Space (mm):</span>
                    <button
                      type="button"
                      className="nudge-btn"
                      onClick={() => {
                        const next = Math.max(-10, pageSetup.headerOffsetMm - 2);
                        updatePageSetup({ headerOffsetMm: next }, `Header Position: ${next} mm`);
                      }}
                      title="Move Header Up (-2mm)"
                    >
                      ▲ Up
                    </button>
                    <input
                      type="number"
                      className="pl-num-input"
                      style={{ width: '48px' }}
                      min={-10}
                      max={90}
                      value={pageSetup.headerOffsetMm}
                      onChange={(e) =>
                        updatePageSetup({
                          headerOffsetMm: Math.max(-10, Math.min(90, Number(e.target.value) || 0)),
                        })
                      }
                    />
                    <button
                      type="button"
                      className="nudge-btn"
                      onClick={() => {
                        const next = Math.min(90, pageSetup.headerOffsetMm + 2);
                        updatePageSetup({ headerOffsetMm: next }, `Header Position: ${next} mm`);
                      }}
                      title="Move Header Down (+2mm)"
                    >
                      ▼ Dn
                    </button>
                  </div>

                  <div className="pl-field-row">
                    <span>Signature Pos (mm):</span>
                    <button
                      type="button"
                      className="nudge-btn"
                      onClick={() => {
                        const next = Math.max(-60, pageSetup.signatureOffsetMm - 2);
                        updatePageSetup({ signatureOffsetMm: next }, `Signature Position: ${next} mm`);
                      }}
                      title="Move Signature Up (-2mm)"
                    >
                      ▲ Up
                    </button>
                    <input
                      type="number"
                      className="pl-num-input"
                      style={{ width: '48px' }}
                      min={-60}
                      max={60}
                      value={pageSetup.signatureOffsetMm}
                      onChange={(e) =>
                        updatePageSetup({
                          signatureOffsetMm: Math.max(-60, Math.min(60, Number(e.target.value) || 0)),
                        })
                      }
                    />
                    <button
                      type="button"
                      className="nudge-btn"
                      onClick={() => {
                        const next = Math.min(60, pageSetup.signatureOffsetMm + 2);
                        updatePageSetup({ signatureOffsetMm: next }, `Signature Position: ${next} mm`);
                      }}
                      title="Move Signature Down (+2mm)"
                    >
                      ▼ Dn
                    </button>
                  </div>
                </div>

                <span className="rb-sep" style={{ height: '40px' }} />

                <button
                  type="button"
                  className="rb-btn rb-btn-tall"
                  onClick={() =>
                    updatePageSetup(
                      { signatureVisible: !pageSetup.signatureVisible },
                      !pageSetup.signatureVisible ? 'Signature Block Visible' : 'Signature Block Hidden'
                    )
                  }
                  title="Show or Hide Signature Block"
                >
                  <span style={{ fontSize: '15px' }}>✍️</span>
                  <span>{pageSetup.signatureVisible ? 'Hide Sig' : 'Show Sig'}</span>
                </button>
              </div>
              <div className="ribbon-label">Pad, Header &amp; Signature Position</div>
            </div>
          </div>
        )}
      </header>

      {/* =========================================================
          SINGLE ACTIVE A4 REPORT PAGE WITH RULERS & MARGIN GUIDES
         ========================================================= */}
      <main className="workspace-area">
        <div
          className="page-zoom-frame"
          style={{
            transform: zoomScale !== 1 ? `scale(${zoomScale})` : undefined,
            marginBottom: zoomScale > 1 ? `${(zoomScale - 1) * 180}px` : undefined,
          }}
        >
          {pageSetup.showRuler && (
            <HorizontalRuler
              widthMm={effectiveDims.widthMm}
              leftMarginMm={leftTotalMarginMm}
              rightMarginMm={pageSetup.marginRightMm}
            />
          )}

          <div className="ruler-body-row">
            {pageSetup.showRuler && (
              <VerticalRuler
                heightMm={effectiveDims.heightMm}
                topMarginMm={pageSetup.marginTopMm}
                bottomMarginMm={pageSetup.marginBottomMm}
              />
            )}

            <div
              ref={a4SheetRef}
              className={`a4-page ${pageSetup.hyphenation ? 'hyphen-auto' : ''}`}
              style={{
                width: `${effectiveDims.widthMm}mm`,
                minHeight: `${effectiveDims.heightMm}mm`,
                padding: `${pageSetup.marginTopMm}mm ${pageSetup.marginRightMm}mm ${pageSetup.marginBottomMm}mm ${leftTotalMarginMm}mm`,
                fontFamily: pageSetup.fontFamily,
                fontSize: `${pageSetup.fontSizePt}pt`,
                lineHeight: pageSetup.lineHeight,
              }}
              onKeyUp={() => {
                saveSelection();
                updateRibbonStates();
                saveActiveDraftSnapshot();
              }}
              onBlur={saveActiveDraftSnapshot}
              onMouseUp={() => {
                saveSelection();
                updateRibbonStates();
                applyFormatPainterIfActive();
              }}
            >
              {/* Page Border (Screen + Print) */}
              {pageSetup.pageBorder !== 'none' && (
                <div
                  className={pageSetup.pageBorder === 'thin' ? 'page-border-thin' : 'page-border-double'}
                  style={{
                    top: `${Math.max(4, pageSetup.marginTopMm - 4)}mm`,
                    right: `${Math.max(4, pageSetup.marginRightMm - 4)}mm`,
                    bottom: `${Math.max(4, pageSetup.marginBottomMm - 4)}mm`,
                    left: `${Math.max(4, leftTotalMarginMm - 4)}mm`,
                  }}
                />
              )}

              {/* Screen-Only Dotted Margin Guides */}
              {pageSetup.showMarginGuides && (
                <div
                  className="margin-guide-overlay no-print"
                  style={{
                    top: `${pageSetup.marginTopMm}mm`,
                    right: `${pageSetup.marginRightMm}mm`,
                    bottom: `${pageSetup.marginBottomMm}mm`,
                    left: `${leftTotalMarginMm}mm`,
                  }}
                >
                  <span className="margin-guide-badge">
                    {pageSetup.paperSize} Printable Area ({(effectiveDims.widthMm - leftTotalMarginMm - pageSetup.marginRightMm).toFixed(0)} ×{' '}
                    {(effectiveDims.heightMm - pageSetup.marginTopMm - pageSetup.marginBottomMm).toFixed(0)} mm)
                  </span>
                </div>
              )}

              <div>
                {/* 1. CLINIC / HOSPITAL LETTERHEAD ZONE */}
                <div
                  className={`clinic-header-zone ${pageSetup.padMode === 'clean' ? 'clean-pad-mode' : ''}`}
                  style={{
                    paddingTop: `${Math.max(0, pageSetup.headerOffsetMm)}mm`,
                    marginTop: `${pageSetup.headerOffsetMm < 0 ? pageSetup.headerOffsetMm : 0}mm`,
                  }}
                >
                  <div className="clean-pad-guide no-print">
                    CLEAN PAD MODE — Blank Header Space for Pre-Printed Lab Pad ({pageSetup.headerOffsetMm}mm • Adjust Up/Down in Page Layout)
                  </div>
                  <div className="clinic-header">
                    <div>
                      <EditableBlock
                        resetKey="header-clinicName"
                        tag="h1"
                        className="clinic-name"
                        initialHtml={headerData.clinicName}
                        onBlurSave={(html) => saveHeaderField('clinicName', html)}
                      />
                      <EditableBlock
                        resetKey="header-clinicAddr"
                        tag="p"
                        className="clinic-sub"
                        initialHtml={headerData.clinicAddr}
                        onBlurSave={(html) => saveHeaderField('clinicAddr', html)}
                      />
                    </div>
                    <div className="dept-box">
                      <EditableBlock
                        resetKey="header-deptBadge"
                        tag="span"
                        className="dept-badge"
                        initialHtml={headerData.deptBadge}
                        onBlurSave={(html) => saveHeaderField('deptBadge', html)}
                      />
                      <EditableBlock
                        resetKey="header-deptSub"
                        tag="div"
                        style={{ marginTop: '3px' }}
                        initialHtml={headerData.deptSub}
                        onBlurSave={(html) => saveHeaderField('deptSub', html)}
                      />
                    </div>
                  </div>
                </div>

                {/* 2. PATIENT INFORMATION (Invoice in Gender's spot, Gender after Age) */}
                {pageSetup.showPatientBox && (
                  <section className="patient-info-box">
                    <div className="patient-info-item">
                      <span className="patient-info-label">Report No</span>
                      <span className="patient-info-colon">:</span>
                      <span
                        key={`pt-rep-${activePatient?.id}-${activePatient?.reportNo}`}
                        className="patient-info-value"
                        contentEditable={Boolean(activePatient)}
                        suppressContentEditableWarning
                        onBlur={(e) => handleInlinePatientEdit('reportNo', e.currentTarget.textContent || '')}
                      >
                        {activePatient?.reportNo || '—'}
                      </span>
                    </div>
                    <div className="patient-info-item col-date">
                      <span className="patient-info-label">Date</span>
                      <span className="patient-info-colon">:</span>
                      <span className="patient-info-value">{formatPatientDate(activePatient?.date)}</span>
                    </div>
                    <div className="patient-info-item col-short">
                      <span className="patient-info-label">Invoice No</span>
                      <span className="patient-info-colon">:</span>
                      <span
                        key={`pt-inv-${activePatient?.id}-${activePatient?.invoiceNo}`}
                        className="patient-info-value"
                        contentEditable={Boolean(activePatient)}
                        suppressContentEditableWarning
                        title={activePatient ? 'Click to edit Invoice No' : undefined}
                        onBlur={(e) => handleInlinePatientEdit('invoiceNo', e.currentTarget.textContent || '')}
                      >
                        {activePatient?.invoiceNo || '—'}
                      </span>
                    </div>

                    <div className="patient-info-item">
                      <span className="patient-info-label">Patient Name</span>
                      <span className="patient-info-colon">:</span>
                      <span
                        key={`pt-name-${activePatient?.id}-${activePatient?.patientName}`}
                        className="patient-info-value"
                        contentEditable={Boolean(activePatient)}
                        suppressContentEditableWarning
                        onBlur={(e) => handleInlinePatientEdit('patientName', e.currentTarget.textContent || '')}
                      >
                        {activePatient?.patientName || '—'}
                      </span>
                    </div>
                    <div className="patient-info-item col-date">
                      <span className="patient-info-label"> </span>
                      <span className="patient-info-colon"></span>
                      <span className="patient-info-value"></span>
                    </div>
                    <div className="patient-info-item col-short">
                      <span className="patient-info-label">Age</span>
                      <span className="patient-info-colon">:</span>
                      <span className="patient-info-value">{renderFormattedAge(activePatient?.age)}</span>
                    </div>

                    <div className="patient-info-item">
                      <span className="patient-info-label">Time</span>
                      <span className="patient-info-colon">:</span>
                      <span className="patient-info-value">{formatPatientTime(activePatient?.time)}</span>
                    </div>
                    <div className="patient-info-item col-date">
                      <span className="patient-info-label">Invoice Date</span>
                      <span className="patient-info-colon">:</span>
                      <span className="patient-info-value">{formatPatientDate(activePatient?.invoiceDate)}</span>
                    </div>
                    <div className="patient-info-item col-short">
                      <span className="patient-info-label">Gender</span>
                      <span className="patient-info-colon">:</span>
                      <span
                        key={`pt-gen-${activePatient?.id}-${activePatient?.gender}`}
                        className="patient-info-value"
                        contentEditable={Boolean(activePatient)}
                        suppressContentEditableWarning
                        onBlur={(e) => handleInlinePatientEdit('gender', e.currentTarget.textContent || '')}
                      >
                        {activePatient?.gender || '—'}
                      </span>
                    </div>

                    <div className="patient-info-item patient-info-referral">
                      <span className="patient-info-label">Referrals Details</span>
                      <span className="patient-info-colon">:</span>
                      <span
                        key={`pt-ref-${activePatient?.id}-${activePatient?.referrals}`}
                        className="patient-info-value"
                        contentEditable={Boolean(activePatient)}
                        suppressContentEditableWarning
                        onBlur={(e) => handleInlinePatientEdit('referrals', e.currentTarget.textContent || '')}
                      >
                        {activePatient?.referrals || '—'}
                      </span>
                    </div>
                  </section>
                )}

                {/* 3. REPORT TITLE */}
                <div className="report-title-wrap">
                  <EditableBlock
                    resetKey={`title-${reportVersion}`}
                    tag="h2"
                    className="report-title"
                    initialHtml={reportTitle}
                    innerRef={reportTitleRef}
                  />
                </div>

                {/* 4. CLINICAL FINDINGS CONTAINER */}
                <div
                  ref={findingsListRef}
                  className={`findings-list ${pageSetup.columns === 2 ? 'two-columns' : ''} ${
                    pageSetup.lineNumbers ? 'show-line-nums' : ''
                  }`}
                  style={{
                    paddingLeft: `${pageSetup.indentLeftMm}mm`,
                    paddingRight: `${pageSetup.indentRightMm}mm`,
                  }}
                >
                  {rows.map((row) =>
                    row.isPageBreak ? (
                      <div key={row.id} className="page-break-marker">
                        <span>--- Page Break ---</span>
                        <button
                          type="button"
                          className="row-del-btn no-print"
                          style={{ opacity: 1, position: 'relative', top: '-8px', marginLeft: '8px' }}
                          onClick={() => removeRow(row.id)}
                          title="Remove Page Break"
                        >
                          ×
                        </button>
                      </div>
                    ) : (
                      <div
                        key={row.id}
                        className="finding-row"
                        style={{
                          marginTop: `${pageSetup.spaceBeforePt}pt`,
                          marginBottom: `${pageSetup.spaceAfterPt}pt`,
                        }}
                      >
                        <EditableBlock
                          resetKey={`${reportVersion}-${row.id}-lbl`}
                          className="organ-col"
                          style={{
                            width: `${pageSetup.organColWidthMm}mm`,
                            minWidth: `${pageSetup.organColWidthMm}mm`,
                          }}
                          initialHtml={row.label}
                        />
                        <EditableBlock
                          resetKey={`${reportVersion}-${row.id}-desc`}
                          className="desc-col"
                          initialHtml={row.html}
                          dataNav
                        />
                        <button
                          type="button"
                          className="row-del-btn no-print"
                          onClick={() => removeRow(row.id)}
                          title="Delete Row"
                        >
                          ×
                        </button>
                      </div>
                    )
                  )}
                </div>

                {/* 5. EXTRA CLINICAL NOTE */}
                {showExtra && (
                  <div className="extra-note">
                    <EditableBlock
                      resetKey={`extra-${reportVersion}`}
                      initialHtml={extraHtml}
                      dataNav
                      innerRef={extraNoteRef}
                    />
                  </div>
                )}

                {/* 6. IMPRESSION SECTION */}
                <div
                  className="impression-row"
                  style={
                    impressionBoxed
                      ? { border: '1.5px solid #000', padding: '8px 10px' }
                      : undefined
                  }
                >
                  <div
                    className="organ-col"
                    style={{
                      fontSize: '14px',
                      width: `${pageSetup.organColWidthMm}mm`,
                      minWidth: `${pageSetup.organColWidthMm}mm`,
                    }}
                  >
                    IMPRESSION:
                  </div>
                  <EditableBlock
                    resetKey={`imp-${reportVersion}`}
                    className="impression-val"
                    initialHtml={impressionHtml}
                    dataNav
                    innerRef={impressionRef}
                  />
                </div>
              </div>

              {/* 7. DOCTOR SIGNATURE & FOOTER */}
              <div className="report-footer">
                <div
                  className="sig-flex"
                  style={{ transform: `translateY(${pageSetup.signatureOffsetMm}mm)` }}
                >
                  {pageSetup.showFooterNote ? (
                    <EditableBlock
                      resetKey="header-footerNote"
                      style={{ fontSize: '11px', color: '#333' }}
                      initialHtml={headerData.footerNote}
                      onBlurSave={(html) => saveHeaderField('footerNote', html)}
                    />
                  ) : (
                    <div />
                  )}

                  <div className={`sig-box ${!pageSetup.signatureVisible ? 'sig-hidden' : ''}`}>
                    <EditableBlock
                      resetKey="header-docName"
                      style={{ fontWeight: 700, fontSize: '13px' }}
                      initialHtml={headerData.docName}
                      onBlurSave={(html) => saveHeaderField('docName', html)}
                    />
                    <EditableBlock
                      resetKey="header-docDegree"
                      style={{ fontSize: '11.5px' }}
                      initialHtml={headerData.docDegree}
                      onBlurSave={(html) => saveHeaderField('docDegree', html)}
                    />
                    <EditableBlock
                      resetKey="header-docReg"
                      style={{ fontSize: '11px' }}
                      initialHtml={headerData.docReg}
                      onBlurSave={(html) => saveHeaderField('docReg', html)}
                    />
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      {/* MODALS */}
      <PageSetupModal
        isOpen={isPageSetupOpen}
        config={pageSetup}
        onClose={() => setIsPageSetupOpen(false)}
        onApply={(next) => {
          setPageSetup(next);
          showToast(
            `Page Setup updated: ${next.paperSize} ${next.orientation}, Margins ${next.marginTopMm}/${next.marginBottomMm}/${next.marginLeftMm}/${next.marginRightMm} mm`
          );
        }}
      />

      <PatientEntryModal
        isOpen={isPatientModalOpen}
        patients={patients}
        doctors={doctors}
        nextInvoiceNo={nextInvoiceNo}
        onClose={() => setIsPatientModalOpen(false)}
        onSavePatient={handleSavePatient}
        onUpdatePatient={handleUpdatePatient}
        onSelectPatient={handleSelectPatient}
        onDeletePatient={handleDeletePatient}
        onAddDoctor={handleAddDoctor}
      />

      <SavedReportsModal
        isOpen={isSavedModalOpen}
        reports={savedReports}
        onClose={() => setIsSavedModalOpen(false)}
        onLoad={loadSavedItem}
        onDelete={deleteSavedItem}
        onClearAll={clearSavedHistory}
        onExportBackup={handleExportBackup}
        onImportBackup={handleImportBackup}
      />

      {/* TOAST BANNER */}
      {toastMsg && (
        <div className="toast no-print">
          <span className="toast-dot" />
          <span>{toastMsg}</span>
        </div>
      )}

      <OfflineIndicator />
    </div>
  );
}
