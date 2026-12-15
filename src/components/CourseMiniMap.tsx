import React, { useMemo } from 'react';
import { TOUGE_CONFIG, TougeTrack } from '../sim/tougeTrack';
import type { F40Telemetry } from '../sim/f40Physics';

import type { HudConfig } from '../sim/hudSettings';

interface CourseMiniMapProps {
  track: TougeTrack;
  telemetry: F40Telemetry;
  isGamepad: boolean;
  config?: HudConfig;
}

export const CourseMiniMap: React.FC<CourseMiniMapProps> = ({
  track,
  telemetry,
  isGamepad,
  config,
}) => {
  const mapData = useMemo(() => {
    const pts: { x: number; z: number; s: number; isHighway: boolean }[] = [];
    for (let i = 0; i < track.samples.length; i += 6) {
      const samp = track.samples[i];
      if (samp.s < TOUGE_CONFIG.startS - 20) continue;
      pts.push({
        x: samp.position.x,
        z: samp.position.z,
        s: samp.s,
        isHighway: samp.roadStyle === 'highway',
      });
    }
    const lastSamp = track.samples[track.samples.length - 1];
    pts.push({
      x: lastSamp.position.x,
      z: lastSamp.position.z,
      s: lastSamp.s,
      isHighway: false,
    });

    const spurPts: { x: number; z: number }[] = [];
    for (let i = 0; i < track.leftSpurSamples.length; i += 8) {
      const sp = track.leftSpurSamples[i];
      spurPts.push({ x: sp.position.x, z: sp.position.z });
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (const p of pts) {
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    for (const sp of spurPts) {
      if (sp.x < minX) minX = sp.x;
      if (sp.x > maxX) maxX = sp.x;
      if (sp.z < minZ) minZ = sp.z;
      if (sp.z > maxZ) maxZ = sp.z;
    }

    const pad = 12;
    const size = 144;
    const spanX = Math.max(1, maxX - minX);
    const spanZ = Math.max(1, maxZ - minZ);
    const scale = (size - pad * 2) / Math.max(spanX, spanZ);
    const offX = (size - spanX * scale) * 0.5;
    const offZ = (size - spanZ * scale) * 0.5;

    const toSvg = (wx: number, wz: number) => ({
      sx: offX + (maxX - wx) * scale,
      sy: offZ + (maxZ - wz) * scale,
    });

    const fullPath = pts
      .map((p, idx) => {
        const { sx, sy } = toSvg(p.x, p.z);
        return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
      })
      .join(' ');

    const hwPts = pts.filter((p) => p.isHighway);
    const highwayPath =
      hwPts.length > 1
        ? hwPts
            .map((p, idx) => {
              const { sx, sy } = toSvg(p.x, p.z);
              return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
            })
            .join(' ')
        : '';

    const spurPath =
      spurPts.length > 1
        ? spurPts
            .map((p, idx) => {
              const { sx, sy } = toSvg(p.x, p.z);
              return `${idx === 0 ? 'M' : 'L'}${sx.toFixed(1)},${sy.toFixed(1)}`;
            })
            .join(' ')
        : '';

    const finishPt = toSvg(lastSamp.position.x, lastSamp.position.z);

    return { size, fullPath, highwayPath, spurPath, finishPt, toSvg };
  }, [track]);

  const rawS = telemetry.trackS + TOUGE_CONFIG.startS;
  const callout = track.getUpcomingCallout(rawS);
  const carSvg = mapData.toSvg(telemetry.position.x, telemetry.position.z);

  const sectorName =
    rawS < TOUGE_CONFIG.highwayStartS
      ? 'Pine Ridge Downhill'
      : rawS < TOUGE_CONFIG.yForkS
      ? '4-Lane Valley Highway'
      : rawS < TOUGE_CONFIG.yForkS + 1400
      ? 'Bamboo Gorge Climb'
      : 'Upper Pine Summit';

  const calloutTone =
    callout?.severity === 'brake'
      ? 'text-red-400 border-red-500/40 bg-red-950/55'
      : callout?.severity === 'caution'
      ? 'text-amber-300 border-amber-400/35 bg-amber-950/45'
      : 'text-zinc-200 border-white/10 bg-[#0a0c10]/85';

  const showMiniMap = config ? config.showMiniMap && config.miniMapPosition !== 'hidden' : true;
  const showCallout = config ? config.showPaceCallouts : true;

  if (!showMiniMap && !showCallout) return null;

  const scaleClass =
    config?.scale === 'compact'
      ? 'scale-[0.85] origin-bottom-left'
      : config?.scale === 'large'
      ? 'scale-[1.12] origin-bottom-left'
      : 'scale-100';

  return (
    <div className={`pointer-events-none select-none flex flex-col gap-2 max-w-[260px] ${scaleClass} transition-transform duration-150`}>
      {showCallout && callout && (
        <div
          className={`border rounded-lg px-3 py-1.5 flex items-center justify-between gap-3 text-xs ${calloutTone}`}
        >
          <span className="font-semibold tracking-tight truncate">{callout.label}</span>
          <span className="font-mono-tech tabular-nums shrink-0 opacity-90">
            {callout.detail}
          </span>
        </div>
      )}

      {showMiniMap && (
        <div className="bg-[#0a0c10]/88 border border-white/10 rounded-xl p-3 flex items-center gap-3">
        <svg
          width={mapData.size}
          height={mapData.size}
          viewBox={`0 0 ${mapData.size} ${mapData.size}`}
          className="shrink-0 w-[104px] h-[104px]"
        >
          {mapData.spurPath && (
            <path
              d={mapData.spurPath}
              fill="none"
              stroke="#3f3f46"
              strokeWidth="2.5"
              strokeDasharray="3 3"
              strokeLinecap="round"
            />
          )}
          <path
            d={mapData.fullPath}
            fill="none"
            stroke="#52525b"
            strokeWidth="3.5"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {mapData.highwayPath && (
            <path
              d={mapData.highwayPath}
              fill="none"
              stroke="#f59e0b"
              strokeWidth="4.2"
              strokeLinecap="round"
              strokeLinejoin="round"
              opacity="0.72"
            />
          )}
          <rect
            x={mapData.finishPt.sx - 3}
            y={mapData.finishPt.sy - 3}
            width="6"
            height="6"
            fill="#f8fafc"
            rx="1"
          />
          <circle
            cx={carSvg.sx}
            cy={carSvg.sy}
            r="4.2"
            fill="#ef4444"
            stroke="#ffffff"
            strokeWidth="1.5"
          />
        </svg>

        <div className="flex flex-col justify-between min-w-0 gap-1.5">
          <div>
            <div className="text-[11px] text-amber-400 font-medium truncate">
              {sectorName}
            </div>
            <div className="text-[11px] text-zinc-400 font-mono-tech tabular-nums">
              {Math.round(telemetry.trackProgress * 100)}% complete
            </div>
          </div>

          <div className="pt-1.5 border-t border-white/10 grid grid-cols-1 gap-0.5 text-[10px] text-zinc-400">
            {isGamepad ? (
              <>
                <span>R2/L2 Pedals · L-Stick</span>
                <span>R1/L1 Shift · △ POV</span>
              </>
            ) : (
              <>
                <span>W/S/A/D · E/Q Shift</span>
                <span>C POV · H HUD · Esc</span>
              </>
            )}
          </div>
        </div>
      </div>
      )}
    </div>
  );
};
