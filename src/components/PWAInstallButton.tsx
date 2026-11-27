import React, { useState } from 'react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';

export const PWAInstallButton: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={install}
        className="act-btn"
        style={{ background: '#0284c7', borderColor: '#0284c7', color: '#ffffff' }}
        title="Install UltraReport Pro as a desktop or mobile app"
      >
        <span>⬇</span>
        <span>Install App</span>
      </button>
    );
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setShowGuide(true)}
        className="act-btn"
        style={{ background: '#0369a1', borderColor: '#0284c7', color: '#ffffff' }}
        title="How to install UltraReport Pro on your device"
      >
        <span>⬇</span>
        <span>{isIOS ? 'Install on iOS' : 'Install App'}</span>
      </button>

      {showGuide && (
        <div className="modal-backdrop no-print" onClick={() => setShowGuide(false)}>
          <div className="modal-card" style={{ maxWidth: '420px' }} onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong style={{ fontSize: '14px' }}>
                {isIOS ? 'Install on iPhone / iPad' : 'Install UltraReport Pro'}
              </strong>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                style={{ background: 'none', border: 'none', color: '#fff', fontSize: '20px', cursor: 'pointer' }}
              >
                ×
              </button>
            </div>
            <div className="modal-body" style={{ fontSize: '13px', lineHeight: 1.6, color: '#1e293b' }}>
              {isIOS ? (
                <p style={{ margin: 0 }}>
                  1. Tap the <strong>Share</strong> button in Safari&apos;s toolbar.<br />
                  2. Scroll down and tap <strong>Add to Home Screen</strong>.<br />
                  3. Tap <strong>Add</strong> to install UltraReport Pro.
                </p>
              ) : (
                <p style={{ margin: 0 }}>
                  To install as a standalone desktop/mobile app:<br />
                  • <strong>Chrome / Edge (Desktop):</strong> Click the <strong>Install icon (⊕ / 🖥)</strong> on the right side of the address bar, or open browser menu <strong>⋮ → Cast, save, and share → Install UltraReport Pro</strong>.<br />
                  • <strong>Android Chrome:</strong> Tap menu <strong>⋮ → Install app / Add to Home screen</strong>.
                </p>
              )}
              <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: '14px' }}>
                <button
                  type="button"
                  className="act-btn save"
                  onClick={() => setShowGuide(false)}
                >
                  OK
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      className="no-print"
      style={{
        position: 'fixed',
        bottom: '16px',
        left: '16px',
        zIndex: 600,
        display: 'flex',
        alignItems: 'center',
        gap: '8px',
        background: '#d97706',
        color: '#ffffff',
        padding: '7px 12px',
        borderRadius: '6px',
        fontSize: '12px',
        fontWeight: 600,
        boxShadow: '0 8px 20px rgba(0,0,0,0.3)',
      }}
    >
      <span
        style={{
          width: '8px',
          height: '8px',
          borderRadius: '50%',
          background: '#ffffff',
        }}
      />
      <span>Offline Mode — App &amp; saved data available offline.</span>
    </div>
  );
};
