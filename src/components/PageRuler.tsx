import React from 'react';

interface HorizontalRulerProps {
  widthMm: number;
  leftMarginMm: number;
  rightMarginMm: number;
}

export const HorizontalRuler: React.FC<HorizontalRulerProps> = ({
  widthMm,
  leftMarginMm,
  rightMarginMm,
}) => {
  const totalCm = Math.floor(widthMm / 10);
  const ticks = [];
  for (let mm = 0; mm <= widthMm; mm += 5) {
    const isCm = mm % 10 === 0;
    const cmVal = mm / 10;
    ticks.push(
      <div
        key={mm}
        style={{
          position: 'absolute',
          left: `${mm}mm`,
          bottom: 0,
          height: isCm ? '9px' : '5px',
          borderLeft: isCm ? '1px solid #475569' : '1px solid #94a3b8',
          pointerEvents: 'none',
        }}
      >
        {isCm && cmVal > 0 && cmVal <= totalCm && (
          <span
            style={{
              position: 'absolute',
              top: '-10px',
              left: '-4px',
              fontSize: '8px',
              fontWeight: 600,
              color: '#334155',
            }}
          >
            {cmVal}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="ruler-top-row no-print">
      <div className="ruler-corner" title="Millimeters / Centimeters">
        cm
      </div>
      <div className="ruler-top" style={{ width: `${widthMm}mm` }}>
        {/* Left margin shaded zone */}
        <div
          style={{
            position: 'absolute',
            left: 0,
            top: 0,
            bottom: 0,
            width: `${leftMarginMm}mm`,
            background: '#cbd5e1',
            borderRight: '1px solid #3b82f6',
          }}
          title={`Left Margin: ${leftMarginMm}mm`}
        />
        {/* Right margin shaded zone */}
        <div
          style={{
            position: 'absolute',
            right: 0,
            top: 0,
            bottom: 0,
            width: `${rightMarginMm}mm`,
            background: '#cbd5e1',
            borderLeft: '1px solid #3b82f6',
          }}
          title={`Right Margin: ${rightMarginMm}mm`}
        />
        {ticks}
      </div>
    </div>
  );
};

interface VerticalRulerProps {
  heightMm: number;
  topMarginMm: number;
  bottomMarginMm: number;
}

export const VerticalRuler: React.FC<VerticalRulerProps> = ({
  heightMm,
  topMarginMm,
  bottomMarginMm,
}) => {
  const totalCm = Math.floor(heightMm / 10);
  const ticks = [];
  for (let mm = 0; mm <= heightMm; mm += 5) {
    const isCm = mm % 10 === 0;
    const cmVal = mm / 10;
    ticks.push(
      <div
        key={mm}
        style={{
          position: 'absolute',
          top: `${mm}mm`,
          right: 0,
          width: isCm ? '9px' : '5px',
          borderTop: isCm ? '1px solid #475569' : '1px solid #94a3b8',
          pointerEvents: 'none',
        }}
      >
        {isCm && cmVal > 0 && cmVal <= totalCm && (
          <span
            style={{
              position: 'absolute',
              left: '-11px',
              top: '-5px',
              fontSize: '8px',
              fontWeight: 600,
              color: '#334155',
            }}
          >
            {cmVal}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className="ruler-left no-print" style={{ minHeight: `${heightMm}mm` }}>
      {/* Top margin shaded zone */}
      <div
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: `${topMarginMm}mm`,
          background: '#cbd5e1',
          borderBottom: '1px solid #3b82f6',
        }}
        title={`Top Margin: ${topMarginMm}mm`}
      />
      {/* Bottom margin shaded zone */}
      <div
        style={{
          position: 'absolute',
          bottom: 0,
          left: 0,
          right: 0,
          height: `${bottomMarginMm}mm`,
          background: '#cbd5e1',
          borderTop: '1px solid #3b82f6',
        }}
        title={`Bottom Margin: ${bottomMarginMm}mm`}
      />
      {ticks}
    </div>
  );
};
