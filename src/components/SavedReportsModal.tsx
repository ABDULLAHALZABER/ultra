import React, { useRef } from 'react';
import { SavedReportRecord } from '../types/usg';

interface SavedReportsModalProps {
  isOpen: boolean;
  reports: SavedReportRecord[];
  onClose: () => void;
  onLoad: (report: SavedReportRecord) => void;
  onDelete: (id: number) => void;
  onClearAll: () => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
}

export const SavedReportsModal: React.FC<SavedReportsModalProps> = ({
  isOpen,
  reports,
  onClose,
  onLoad,
  onDelete,
  onClearAll,
  onExportBackup,
  onImportBackup,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  if (!isOpen) return null;

  return (
    <div className="modal-backdrop no-print" onClick={onClose}>
      <div className="modal-card" onClick={(e) => e.stopPropagation()}>
        <div className="modal-head">
          <div>
            <strong style={{ fontSize: '13.5px' }}>Saved USG Reports &amp; Offline Backup</strong>
            <div style={{ fontSize: '11px', color: '#94a3b8' }}>
              Click &quot;Load&quot; to edit or reprint any saved patient report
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

        <div className="modal-body">
          {!reports.length ? (
            <div style={{ textAlign: 'center', padding: '30px', color: '#64748b', fontSize: '12.5px' }}>
              No saved reports yet. Click <b>Save</b> after editing a report.
            </div>
          ) : (
            reports.map((item) => (
              <div className="saved-item" key={item.id}>
                <div>
                  <div style={{ fontSize: '12.5px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <span
                      style={{
                        fontSize: '11px',
                        background: '#d1fae5',
                        color: '#065f46',
                        padding: '1px 6px',
                        borderRadius: '3px',
                      }}
                    >
                      {item.code || 'USG Report'}
                    </span>
                    {item.patient?.patientName && <span>{item.patient.patientName}</span>}
                  </div>
                  <div style={{ fontSize: '11px', color: '#475569', marginTop: '2px' }}>{item.savedAt || ''}</div>
                </div>
                <div style={{ display: 'flex', gap: '6px' }}>
                  <button type="button" className="act-btn save" onClick={() => onLoad(item)}>
                    Load
                  </button>
                  <button
                    type="button"
                    className="act-btn"
                    style={{ color: '#dc2626', background: '#fff', borderColor: '#fca5a5' }}
                    onClick={() => onDelete(item.id)}
                  >
                    Delete
                  </button>
                </div>
              </div>
            ))
          )}
        </div>

        <div
          style={{
            padding: '10px 16px',
            background: '#f8fafc',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            flexWrap: 'wrap',
            gap: '8px',
            justifyContent: 'space-between',
            alignItems: 'center',
          }}
        >
          <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="act-btn"
              style={{ background: '#0284c7', color: '#fff', borderColor: '#0284c7' }}
              onClick={onExportBackup}
              title="Download full backup (patients, doctors, reports, settings)"
            >
              ⬇ Backup (.json)
            </button>
            <button
              type="button"
              className="act-btn"
              style={{ background: '#ffffff', color: '#0f172a', borderColor: '#cbd5e1' }}
              onClick={() => fileInputRef.current?.click()}
              title="Restore from a previously exported .json backup file"
            >
              ⬆ Restore
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/json,.json"
              style={{ display: 'none' }}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  onImportBackup(file);
                  e.target.value = '';
                }
              }}
            />
          </div>

          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="act-btn"
              style={{ background: '#fee2e2', color: '#b91c1c', borderColor: '#fca5a5' }}
              onClick={onClearAll}
            >
              Clear All
            </button>
            <button
              type="button"
              className="act-btn"
              style={{ background: '#fff', color: '#334155', borderColor: '#cbd5e1' }}
              onClick={onClose}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
