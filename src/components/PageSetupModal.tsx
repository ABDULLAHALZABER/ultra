import React, { useState } from 'react';
import { DEFAULT_PAGE_SETUP, MARGIN_PRESETS, PAPER_SIZES } from '../data/templates';
import { MarginPresetKey, PageBorderMode, PageSetupConfig, PaperSizeKey } from '../types/usg';

interface PageSetupModalProps {
  isOpen: boolean;
  config: PageSetupConfig;
  onClose: () => void;
  onApply: (next: PageSetupConfig) => void;
}

export const PageSetupModal: React.FC<PageSetupModalProps> = ({ isOpen, config, onClose, onApply }) => {
  const [draft, setDraft] = useState<PageSetupConfig>(config);
  const [tab, setTab] = useState<'margins' | 'paper' | 'layout'>('margins');

  React.useEffect(() => {
    if (isOpen) {
      setDraft(config);
    }
  }, [isOpen, config]);

  if (!isOpen) return null;

  const baseDims =
    draft.paperSize === 'Custom'
      ? { widthMm: draft.customWidthMm, heightMm: draft.customHeightMm }
      : PAPER_SIZES[draft.paperSize];

  const effectiveW = draft.orientation === 'portrait' ? baseDims.widthMm : baseDims.heightMm;
  const effectiveH = draft.orientation === 'portrait' ? baseDims.heightMm : baseDims.widthMm;

  const applyMarginPreset = (preset: Exclude<MarginPresetKey, 'custom'>) => {
    const p = MARGIN_PRESETS[preset];
    setDraft((prev) => ({
      ...prev,
      marginPreset: preset,
      marginTopMm: p.top,
      marginBottomMm: p.bottom,
      marginLeftMm: p.left,
      marginRightMm: p.right,
    }));
  };

  const handlePaperSizeChange = (paperSize: PaperSizeKey) => {
    if (paperSize === 'Custom') {
      setDraft((prev) => ({ ...prev, paperSize }));
    } else {
      const dims = PAPER_SIZES[paperSize];
      setDraft((prev) => ({
        ...prev,
        paperSize,
        customWidthMm: dims.widthMm,
        customHeightMm: dims.heightMm,
      }));
    }
  };

  const toInches = (mm: number) => (mm / 25.4).toFixed(2) + '"';

  // Preview scale
  const maxPreviewW = 140;
  const maxPreviewH = 175;
  const scale = Math.min(maxPreviewW / Math.max(effectiveW, 50), maxPreviewH / Math.max(effectiveH, 50));
  const pvW = effectiveW * scale;
  const pvH = effectiveH * scale;

  return (
    <div className="modal-backdrop no-print" onClick={onClose}>
      <div
        className="modal-card"
        style={{ maxWidth: '720px' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <strong style={{ fontSize: '14px' }}>Page Setup (A4 Size &amp; Margins)</strong>
            <div style={{ fontSize: '11px', color: '#94a3b8' }}>
              Configure exact paper size, 4-sided margins, orientation, and print layout
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            style={{ background: 'none', border: 'none', color: '#fff', fontSize: '20px', cursor: 'pointer' }}
          >
            ×
          </button>
        </div>

        {/* Tabs */}
        <div
          style={{
            display: 'flex',
            gap: '4px',
            background: '#f1f5f9',
            padding: '8px 16px 0 16px',
            borderBottom: '1px solid #cbd5e1',
          }}
        >
          {(['margins', 'paper', 'layout'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              style={{
                padding: '7px 16px',
                fontSize: '12px',
                fontWeight: 700,
                border: '1px solid',
                borderColor: tab === t ? '#cbd5e1' : 'transparent',
                borderBottom: 'none',
                borderRadius: '5px 5px 0 0',
                background: tab === t ? '#ffffff' : 'transparent',
                color: tab === t ? '#0f172a' : '#475569',
                cursor: 'pointer',
                textTransform: 'capitalize',
              }}
            >
              {t === 'margins' ? 'Margins & Orientation' : t === 'paper' ? 'Paper Size' : 'Layout & Pad'}
            </button>
          ))}
        </div>

        <div className="modal-body" style={{ display: 'grid', gridTemplateColumns: '1fr 200px', gap: '18px' }}>
          {/* Left Settings Column */}
          <div>
            {tab === 'margins' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Quick Margin Presets
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '6px' }}>
                    {(Object.keys(MARGIN_PRESETS) as Exclude<MarginPresetKey, 'custom'>[]).map((key) => {
                      const p = MARGIN_PRESETS[key];
                      const active = draft.marginPreset === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => applyMarginPreset(key)}
                          style={{
                            textAlign: 'left',
                            padding: '7px 9px',
                            borderRadius: '6px',
                            border: active ? '1.5px solid #059669' : '1px solid #cbd5e1',
                            background: active ? '#ecfdf5' : '#ffffff',
                            cursor: 'pointer',
                          }}
                        >
                          <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#0f172a' }}>{p.label}</div>
                          <div style={{ fontSize: '10px', color: '#64748b' }}>{p.desc}</div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Custom Margins (millimeters)
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                    <label style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <span>Top Margin (mm) — <span style={{ color: '#64748b' }}>{toInches(draft.marginTopMm)}</span></span>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        step={0.5}
                        value={draft.marginTopMm}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, marginPreset: 'custom', marginTopMm: Math.max(0, Number(e.target.value) || 0) }))
                        }
                        style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '6px 8px', fontSize: '12px' }}
                      />
                    </label>
                    <label style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <span>Bottom Margin (mm) — <span style={{ color: '#64748b' }}>{toInches(draft.marginBottomMm)}</span></span>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        step={0.5}
                        value={draft.marginBottomMm}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, marginPreset: 'custom', marginBottomMm: Math.max(0, Number(e.target.value) || 0) }))
                        }
                        style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '6px 8px', fontSize: '12px' }}
                      />
                    </label>
                    <label style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <span>Left Margin (mm) — <span style={{ color: '#64748b' }}>{toInches(draft.marginLeftMm)}</span></span>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        step={0.5}
                        value={draft.marginLeftMm}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, marginPreset: 'custom', marginLeftMm: Math.max(0, Number(e.target.value) || 0) }))
                        }
                        style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '6px 8px', fontSize: '12px' }}
                      />
                    </label>
                    <label style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <span>Right Margin (mm) — <span style={{ color: '#64748b' }}>{toInches(draft.marginRightMm)}</span></span>
                      <input
                        type="number"
                        min={0}
                        max={80}
                        step={0.5}
                        value={draft.marginRightMm}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, marginPreset: 'custom', marginRightMm: Math.max(0, Number(e.target.value) || 0) }))
                        }
                        style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '6px 8px', fontSize: '12px' }}
                      />
                    </label>
                    <label style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                      <span>Binding / Gutter Left (mm)</span>
                      <input
                        type="number"
                        min={0}
                        max={40}
                        step={0.5}
                        value={draft.gutterMm}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, gutterMm: Math.max(0, Number(e.target.value) || 0) }))
                        }
                        style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '6px 8px', fontSize: '12px' }}
                      />
                    </label>
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Orientation
                  </div>
                  <div style={{ display: 'flex', gap: '10px' }}>
                    {(['portrait', 'landscape'] as const).map((o) => (
                      <button
                        key={o}
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, orientation: o }))}
                        style={{
                          flex: 1,
                          padding: '8px',
                          borderRadius: '6px',
                          border: draft.orientation === o ? '1.5px solid #059669' : '1px solid #cbd5e1',
                          background: draft.orientation === o ? '#ecfdf5' : '#ffffff',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer',
                          textTransform: 'capitalize',
                        }}
                      >
                        {o === 'portrait' ? '📄 Portrait' : '🖼️ Landscape'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            )}

            {tab === 'paper' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <div style={{ fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                    Paper Size
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {(Object.keys(PAPER_SIZES) as Exclude<PaperSizeKey, 'Custom'>[]).map((key) => {
                      const info = PAPER_SIZES[key];
                      const active = draft.paperSize === key;
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => handlePaperSizeChange(key)}
                          style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            padding: '8px 10px',
                            borderRadius: '6px',
                            border: active ? '1.5px solid #059669' : '1px solid #cbd5e1',
                            background: active ? '#ecfdf5' : '#fff',
                            fontSize: '12px',
                            cursor: 'pointer',
                          }}
                        >
                          <strong>{key}</strong>
                          <span style={{ color: '#64748b' }}>{info.widthMm} × {info.heightMm} mm</span>
                        </button>
                      );
                    })}

                    <button
                      type="button"
                      onClick={() => handlePaperSizeChange('Custom')}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '8px 10px',
                        borderRadius: '6px',
                        border: draft.paperSize === 'Custom' ? '1.5px solid #059669' : '1px solid #cbd5e1',
                        background: draft.paperSize === 'Custom' ? '#ecfdf5' : '#fff',
                        fontSize: '12px',
                        cursor: 'pointer',
                      }}
                    >
                      <strong>Custom Size</strong>
                      <span style={{ color: '#64748b' }}>{draft.customWidthMm} × {draft.customHeightMm} mm</span>
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <label style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <span>Width (mm)</span>
                    <input
                      type="number"
                      min={80}
                      max={450}
                      value={draft.customWidthMm}
                      disabled={draft.paperSize !== 'Custom'}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, paperSize: 'Custom', customWidthMm: Number(e.target.value) || 210 }))
                      }
                      style={{
                        border: '1px solid #cbd5e1',
                        borderRadius: '4px',
                        padding: '6px 8px',
                        fontSize: '12px',
                        background: draft.paperSize === 'Custom' ? '#fff' : '#f1f5f9',
                      }}
                    />
                  </label>
                  <label style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <span>Height (mm)</span>
                    <input
                      type="number"
                      min={100}
                      max={600}
                      value={draft.customHeightMm}
                      disabled={draft.paperSize !== 'Custom'}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, paperSize: 'Custom', customHeightMm: Number(e.target.value) || 297 }))
                      }
                      style={{
                        border: '1px solid #cbd5e1',
                        borderRadius: '4px',
                        padding: '6px 8px',
                        fontSize: '12px',
                        background: draft.paperSize === 'Custom' ? '#fff' : '#f1f5f9',
                      }}
                    />
                  </label>
                </div>
              </div>
            )}

            {tab === 'layout' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                  <label style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <span>Header Top Space (mm)</span>
                    <input
                      type="number"
                      min={-10}
                      max={90}
                      value={draft.headerOffsetMm}
                      onChange={(e) => setDraft((p) => ({ ...p, headerOffsetMm: Number(e.target.value) || 0 }))}
                      style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '6px 8px', fontSize: '12px' }}
                    />
                  </label>
                  <label style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <span>Signature Y-Offset (mm)</span>
                    <input
                      type="number"
                      min={-60}
                      max={60}
                      value={draft.signatureOffsetMm}
                      onChange={(e) => setDraft((p) => ({ ...p, signatureOffsetMm: Number(e.target.value) || 0 }))}
                      style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '6px 8px', fontSize: '12px' }}
                    />
                  </label>
                  <label style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <span>Organ Label Column Width (mm)</span>
                    <input
                      type="number"
                      min={25}
                      max={80}
                      value={draft.organColWidthMm}
                      onChange={(e) => setDraft((p) => ({ ...p, organColWidthMm: Number(e.target.value) || 44 }))}
                      style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '6px 8px', fontSize: '12px' }}
                    />
                  </label>
                  <label style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px' }}>
                    <span>Page Border (Print &amp; Screen)</span>
                    <select
                      value={draft.pageBorder}
                      onChange={(e) => setDraft((p) => ({ ...p, pageBorder: e.target.value as PageBorderMode }))}
                      style={{ border: '1px solid #cbd5e1', borderRadius: '4px', padding: '6px 8px', fontSize: '12px' }}
                    >
                      <option value="none">None</option>
                      <option value="thin">Thin Single Border</option>
                      <option value="double">Double Classic Border</option>
                    </select>
                  </label>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', paddingTop: '4px' }}>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={draft.showMarginGuides}
                      onChange={(e) => setDraft((p) => ({ ...p, showMarginGuides: e.target.checked }))}
                    />
                    Show Margin Guides (Screen)
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={draft.showRuler}
                      onChange={(e) => setDraft((p) => ({ ...p, showRuler: e.target.checked }))}
                    />
                    Show mm/cm Rulers
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={draft.showPatientBox}
                      onChange={(e) => setDraft((p) => ({ ...p, showPatientBox: e.target.checked }))}
                    />
                    Show Patient Info Box
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={draft.signatureVisible}
                      onChange={(e) => setDraft((p) => ({ ...p, signatureVisible: e.target.checked }))}
                    />
                    Show Doctor Signature
                  </label>
                  <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={draft.showFooterNote}
                      onChange={(e) => setDraft((p) => ({ ...p, showFooterNote: e.target.checked }))}
                    />
                    Show Footer Clinical Note
                  </label>
                </div>
              </div>
            )}
          </div>

          {/* Right Live Page Preview */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '8px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: 700, color: '#475569' }}>Live Page Preview</div>
            <div
              style={{
                width: `${pvW}px`,
                height: `${pvH}px`,
                background: '#fff',
                border: '1px solid #94a3b8',
                boxShadow: '0 4px 10px rgba(0,0,0,0.12)',
                position: 'relative',
                margin: '10px 0',
              }}
            >
              {/* Margin box */}
              <div
                style={{
                  position: 'absolute',
                  top: `${draft.marginTopMm * scale}px`,
                  bottom: `${draft.marginBottomMm * scale}px`,
                  left: `${(draft.marginLeftMm + draft.gutterMm) * scale}px`,
                  right: `${draft.marginRightMm * scale}px`,
                  border: '1px dashed #3b82f6',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  padding: '3px',
                }}
              >
                <div>
                  <div
                    style={{
                      height: `${Math.max(4, Math.max(0, draft.headerOffsetMm) * scale * 0.4)}px`,
                      background: draft.padMode === 'clean' ? '#e2e8f0' : '#0f172a',
                      opacity: draft.padMode === 'clean' ? 0.65 : 0.2,
                      marginBottom: '3px',
                    }}
                  />
                  {draft.showPatientBox && (
                    <div style={{ height: '12px', border: '1px solid #64748b', marginBottom: '4px' }} />
                  )}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                    <div style={{ height: '3px', width: '60%', background: '#94a3b8', margin: '0 auto 3px' }} />
                    <div style={{ height: '2px', width: '95%', background: '#cbd5e1' }} />
                    <div style={{ height: '2px', width: '88%', background: '#cbd5e1' }} />
                    <div style={{ height: '2px', width: '92%', background: '#cbd5e1' }} />
                    <div style={{ height: '2px', width: '78%', background: '#cbd5e1' }} />
                  </div>
                </div>
                {draft.signatureVisible && (
                  <div style={{ alignSelf: 'flex-end', width: '35%', borderTop: '1px solid #334155', height: '4px' }} />
                )}
              </div>
            </div>
            <div style={{ fontSize: '10.5px', color: '#475569', textAlign: 'center', lineHeight: 1.4 }}>
              <strong>{draft.paperSize}</strong> ({effectiveW} × {effectiveH} mm)
              <br />
              Printable: {(effectiveW - draft.marginLeftMm - draft.marginRightMm - draft.gutterMm).toFixed(1)} ×{' '}
              {(effectiveH - draft.marginTopMm - draft.marginBottomMm).toFixed(1)} mm
            </div>
          </div>
        </div>

        <div
          style={{
            padding: '10px 16px',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <button
            type="button"
            className="act-btn"
            style={{ background: '#ffffff', color: '#334155', borderColor: '#cbd5e1' }}
            onClick={() => setDraft({ ...DEFAULT_PAGE_SETUP })}
          >
            Reset A4 Default
          </button>
          <div style={{ display: 'flex', gap: '8px' }}>
            <button
              type="button"
              className="act-btn"
              style={{ background: '#ffffff', color: '#334155', borderColor: '#cbd5e1' }}
              onClick={onClose}
            >
              Cancel
            </button>
            <button
              type="button"
              className="act-btn save"
              onClick={() => {
                onApply(draft);
                onClose();
              }}
            >
              Apply Page Setup
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
