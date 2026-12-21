import React from 'react';
import { HudSnapshot, PortraitId, StyleRankLetter, WeaponMode } from '../game/types';

interface CombatHudProps {
  hud: HudSnapshot;
  portraits: Record<PortraitId, string>;
  muted: boolean;
  onToggleMute: () => void;
  onPause: () => void;
  onToggleWeapon: (mode?: WeaponMode) => void;
}

const RANK_COLORS: Record<StyleRankLetter, string> = {
  NONE: '#6E7280',
  D: '#78A6C8',
  C: '#4CE0B3',
  B: '#E2B74B',
  A: '#FF7E33',
  S: '#FF353D',
  SS: '#E34BFF',
  SSS: '#FFCC33',
};

export const CombatHud: React.FC<CombatHudProps> = ({
  hud,
  portraits,
  muted,
  onToggleMute,
  onPause,
  onToggleWeapon,
}) => {
  const hpPct = Math.max(0, Math.min(100, (hud.hp / hud.maxHp) * 100));
  const ghostPct = Math.max(hpPct, Math.min(100, (hud.ghostHp / hud.maxHp) * 100));
  const totalSegments = Math.round(hud.maxResonance / 100);
  const fullSegments = Math.floor(hud.resonance / 100);
  const partialFill = (hud.resonance % 100) / 100;
  const resonanceReady = hud.resonance >= 300 || hud.resonanceActive;

  return (
    <div className="fixed inset-0 z-10 pointer-events-none overflow-hidden">
      {/* Low-HP peripheral crimson vignette */}
      {hud.lowHpVignette && (
        <div
          className="fixed inset-0 pointer-events-none"
          style={{
            boxShadow: 'inset 0 0 110px rgba(184, 29, 36, 0.72)',
          }}
        />
      )}

      {/* Execution cinematic letterbox framing */}
      {hud.executionCinematic && (
        <>
          <div className="fixed top-0 left-0 right-0 h-11 bg-[#07080D] border-b border-[#B81D24]/60" />
          <div className="fixed bottom-0 left-0 right-0 h-11 bg-[#07080D] border-t border-[#B81D24]/60" />
        </>
      )}

      {/* TOP-LEFT: Weathered Brass Portrait + Crimson HP Bar + Segmented Purple/Cyan Resonance Trigger Bar */}
      <div className="fixed top-4 left-4 flex items-start gap-3">
        {/* Brass Portrait Frame */}
        <div
          className={`relative w-16 h-16 shrink-0 border-2 ${
            hud.resonanceActive ? 'border-[#2EE6D6]' : 'border-[#9A7B4F]'
          } bg-[#14161D] shadow-[0_4px_14px_rgba(0,0,0,0.85)] overflow-hidden`}
        >
          <img
            src={portraits.mara}
            alt="Capt. Mara Vance"
            className="w-full h-full object-cover pixel-crisp"
          />
          {hud.resonanceActive && (
            <div className="absolute inset-0 border-2 border-[#B44CFF] pointer-events-none" />
          )}
        </div>

        {/* Vitality & Resonance Meters */}
        <div className="flex flex-col gap-1.5 w-[228px]">
          <div className="flex items-baseline justify-between">
            <span className="font-display font-bold text-xs tracking-[0.14em] text-[#ECE4D4] hard-shadow-sm whitespace-nowrap">
              CAPT. MARA VANCE
            </span>
            <span className="font-pixel text-[10px] text-[#FFE18C] tabular-nums hard-shadow-sm whitespace-nowrap">
              {hud.hp}/{hud.maxHp}
            </span>
          </div>

          {/* Crimson HP Bar with delayed trailing ghost bar */}
          <div className="relative h-4 w-full bg-[#120D10] border-2 border-[#9A7B4F] shadow-[0_2px_8px_rgba(0,0,0,0.85)] overflow-hidden">
            <div
              className="absolute inset-y-0 left-0 bg-[#FFB347]/75 transition-[width] duration-150"
              style={{ width: `${ghostPct}%` }}
            />
            <div
              className="absolute inset-y-0 left-0"
              style={{
                width: `${hpPct}%`,
                background: 'linear-gradient(180deg, #E82C35 0%, #9E141B 60%, #6B0A10 100%)',
              }}
            />
            <div className="absolute inset-x-0 top-0 h-[2px] bg-white/25" />
          </div>

          {/* Segmented Purple/Cyan RESONANCE TRIGGER Bar */}
          <div className="flex flex-col gap-0.5">
            <div className="flex items-center justify-between">
              <span
                className={`font-pixel text-[8px] tracking-wider hard-shadow-sm whitespace-nowrap ${
                  hud.resonanceActive
                    ? 'text-[#2EE6D6]'
                    : resonanceReady
                      ? 'text-[#D696FF]'
                      : 'text-[#A299AE]'
                }`}
              >
                {hud.resonanceActive
                  ? `RESONANCE ACTIVE ${hud.resonanceTimeLeft.toFixed(1)}S`
                  : resonanceReady
                    ? '[Q] RESONANCE READY'
                    : 'RESONANCE TRIGGER'}
              </span>
            </div>
            <div className="flex gap-1">
              {Array.from({ length: totalSegments }).map((_, idx) => {
                const isFull = idx < fullSegments;
                const isPartial = idx === fullSegments;
                const fillPct = isFull ? 100 : isPartial ? Math.round(partialFill * 100) : 0;
                return (
                  <div
                    key={idx}
                    className={`relative h-2.5 flex-1 bg-[#141220] border ${
                      hud.resonanceActive
                        ? 'border-[#2EE6D6]'
                        : idx < 3 && resonanceReady
                          ? 'border-[#B44CFF]'
                          : 'border-[#6E5A3C]'
                    } overflow-hidden`}
                  >
                    <div
                      className="absolute inset-y-0 left-0"
                      style={{
                        width: `${fillPct}%`,
                        background: hud.resonanceActive
                          ? 'linear-gradient(90deg, #2EE6D6, #B44CFF)'
                          : 'linear-gradient(90deg, #7C2AE8, #2EE6D6)',
                      }}
                    />
                  </div>
                );
              })}
            </div>
          </div>

          {/* Quiet Zone & Objective Line */}
          <div className="mt-0.5 text-[13px] leading-tight font-retro tracking-wide text-[#D2C3A6] hard-shadow-sm max-w-[260px]">
            <span className="text-[#FFE18C]">{hud.zoneName}</span>
            <span aria-hidden="true"> · </span>
            <span>{hud.objectiveText}</span>
          </div>
        </div>
      </div>

      {/* TOP-CENTER: Targeted Enemy HP Bar OR Wide Ornate Crimson Boss Bar (LORD VAELIS) */}
      {hud.target && !hud.activeDialogue && (
        <div className="fixed top-4 left-1/2 -translate-x-1/2 flex flex-col items-center">
          {hud.target.isBoss ? (
            /* Ornate Boss Bar matching Image 2 — guaranteed clear of left/right HUD clusters */
            <div className="w-[min(480px,42vw)]">
              <div className="flex items-baseline justify-between gap-2 mb-1 px-0.5">
                <div className="flex items-baseline gap-2 min-w-0">
                  <span className="font-display font-black text-sm md:text-base tracking-[0.16em] text-[#FFE18C] hard-shadow whitespace-nowrap shrink-0">
                    {hud.target.name}
                  </span>
                  <span className="font-display font-semibold text-[11px] tracking-[0.12em] text-[#D2B690] hard-shadow-sm truncate">
                    — {hud.target.subtitle}
                  </span>
                </div>
                <span className="font-pixel text-[8px] text-[#FF5B62] tabular-nums hard-shadow-sm whitespace-nowrap shrink-0">
                  {hud.bossWaveLabel}
                </span>
              </div>
              <div className="relative h-5 w-full bg-[#120A0D] border-2 border-[#D9A434] shadow-[0_4px_18px_rgba(0,0,0,0.92)]">
                <div
                  className="absolute inset-y-0 left-0 transition-[width] duration-100"
                  style={{
                    width: `${Math.max(0, (hud.target.hp / hud.target.maxHp) * 100)}%`,
                    background:
                      hud.target.phase === 2
                        ? 'linear-gradient(90deg, #6E0A10 0%, #D91E28 50%, #FF5844 100%)'
                        : 'linear-gradient(90deg, #7A0E15 0%, #C41C24 65%, #E63940 100%)',
                  }}
                />
                {/* Phase 2 50% marker notch */}
                <div className="absolute top-0 bottom-0 left-1/2 w-[2px] bg-[#FFE18C]/85" />
                <div className="absolute inset-x-0 top-0 h-[2px] bg-white/25" />
              </div>
            </div>
          ) : (
            /* Targeted Enemy Bar matching Image 1 */
            <div className="w-[290px]">
              <div className="flex items-center justify-between mb-1">
                <span className="font-display font-bold text-xs tracking-[0.16em] text-[#ECE4D4] hard-shadow-sm truncate">
                  {hud.target.name}
                </span>
                <span className="font-pixel text-[9px] text-[#FF6B70] tabular-nums hard-shadow-sm">
                  {hud.target.hp}/{hud.target.maxHp}
                </span>
              </div>
              <div className="relative h-3 w-full bg-[#140D10] border border-[#9A7B4F] shadow-[0_2px_10px_rgba(0,0,0,0.85)] overflow-hidden">
                <div
                  className="absolute inset-y-0 left-0 transition-[width] duration-75"
                  style={{
                    width: `${Math.max(0, (hud.target.hp / hud.target.maxHp) * 100)}%`,
                    background: 'linear-gradient(90deg, #8F131A, #E82C35)',
                  }}
                />
              </div>
            </div>
          )}
        </div>
      )}

      {/* TOP-RIGHT: Utility Controls + Flaming Style Rank Gauge + HITS + Boss Abyssal Minimap */}
      <div className="fixed top-4 right-4 flex flex-col items-end gap-2.5">
        {/* Compact Square SVG Utility Buttons (Mute [M] & Pause [Esc]) */}
        <div className="flex items-center gap-2 pointer-events-auto">
          <button
            type="button"
            tabIndex={-1}
            aria-label={muted ? 'Unmute audio' : 'Mute audio'}
            title="Mute [M]"
            onClick={(e) => {
              e.currentTarget.blur();
              onToggleMute();
            }}
            className="w-9 h-9 flex items-center justify-center bg-[#14161D]/92 border border-[#9A7B4F] text-[#ECE4D4] hover:border-[#FFE18C] hover:bg-[#232736] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
              <polygon points="11 5 6 9 2 9 2 15 6 15 11 19 11 5" />
              {muted ? (
                <>
                  <line x1="22" y1="9" x2="16" y2="15" />
                  <line x1="16" y1="9" x2="22" y2="15" />
                </>
              ) : (
                <path d="M15.5 8.5a5 5 0 0 1 0 7M19 5a10 10 0 0 1 0 14" />
              )}
            </svg>
          </button>

          <button
            type="button"
            tabIndex={-1}
            aria-label="Pause game"
            title="Pause [Esc]"
            onClick={(e) => {
              e.currentTarget.blur();
              onPause();
            }}
            className="w-9 h-9 flex items-center justify-center bg-[#14161D]/92 border border-[#9A7B4F] text-[#ECE4D4] hover:border-[#FFE18C] hover:bg-[#232736] cursor-pointer"
          >
            <svg viewBox="0 0 24 24" className="w-4 h-4 fill-current">
              <rect x="6" y="4" width="4" height="16" />
              <rect x="14" y="4" width="4" height="16" />
            </svg>
          </button>
        </div>

        {/* Live DMC Style Rank Gauge */}
        {hud.styleRank !== 'NONE' && (
          <div className="flex flex-col items-end pr-1" data-testid="style-gauge">
            <div
              key={hud.styleRank}
              className={`font-pixel text-4xl leading-none tracking-tight hard-shadow animate-rank-pop ${
                hud.styleRank === 'SSS' || hud.styleRank === 'SS' ? 'animate-flame' : ''
              }`}
              style={{ color: RANK_COLORS[hud.styleRank] }}
            >
              {hud.styleRank}
            </div>
            <div
              className="mt-1 font-pixel text-[9px] tracking-wider hard-shadow-sm text-right"
              style={{ color: RANK_COLORS[hud.styleRank] }}
            >
              {hud.styleTitle}
            </div>

            {/* Style Tier Progress & Decay Bar */}
            <div className="mt-1.5 w-36 h-2 bg-[#14161D] border border-[#9A7B4F] overflow-hidden">
              <div
                className="h-full transition-[width] duration-75"
                style={{
                  width: `${Math.max(8, Math.round(hud.styleMeter * 100))}%`,
                  background:
                    hud.styleRank === 'SSS'
                      ? 'linear-gradient(90deg, #B81D24, #FFB347, #FFF0A8)'
                      : RANK_COLORS[hud.styleRank],
                }}
              />
            </div>

            {/* Large Red HITS Counter */}
            <div className="mt-1.5 flex items-baseline gap-1.5 tabular-nums">
              <span className="font-pixel text-xl text-[#FF2E38] hard-shadow">{hud.hitCount}</span>
              <span className="font-pixel text-[9px] text-[#ECE4D4] hard-shadow-sm">HITS</span>
            </div>
          </div>
        )}

        {/* Boss Arena Crimson-Cracked Abyssal Minimap (Image 2) */}
        {hud.showBossMinimap && (
          <div
            className="relative w-28 h-28 rounded-full border-2 border-[#9A7B4F] bg-[#0F0B12]/95 shadow-[0_4px_16px_rgba(0,0,0,0.9)] overflow-hidden"
            aria-label="Boss arena minimap"
          >
            <svg viewBox="-100 -100 200 200" className="w-full h-full">
              <circle cx="0" cy="0" r="88" fill="#14101A" stroke="#B81D24" strokeWidth="2.5" opacity="0.8" />
              {/* Crimson rift cracks across minimap */}
              <path d="M-75 -40 L-10 -8 L25 32 L78 52" fill="none" stroke="#B81D24" strokeWidth="2" opacity="0.65" />
              <path d="M40 -75 L8 -12 L-45 64" fill="none" stroke="#B81D24" strokeWidth="1.5" opacity="0.55" />
              {hud.minimapActors.map((a, idx) => {
                const cx = Math.max(-80, Math.min(80, a.x * 78));
                const cy = Math.max(-80, Math.min(80, a.z * 78));
                if (a.kind === 'player') {
                  return <circle key={idx} cx={cx} cy={cy} r="7" fill="#D9A434" stroke="#000" strokeWidth="2" />;
                }
                if (a.kind === 'boss') {
                  return <polygon key={idx} points={`${cx},${cy - 10} ${cx + 9},${cy + 7} ${cx - 9},${cy + 7}`} fill="#FF2E38" stroke="#FFE18C" strokeWidth="1.5" />;
                }
                return <circle key={idx} cx={cx} cy={cy} r="5" fill="#FF6B70" opacity="0.7" />;
              })}
            </svg>
          </div>
        )}
      </div>

      {/* WORLD-PROJECTED TARGET CROSSHAIR RETICLE */}
      {hud.target && hud.target.onScreen && !hud.activeDialogue && (
        <div
          className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none"
          style={{ left: hud.target.screenX, top: hud.target.screenY }}
        >
          <svg viewBox="0 0 36 36" className="w-9 h-9 opacity-85">
            <circle cx="18" cy="18" r="12" fill="none" stroke="#FF2E38" strokeWidth="1.8" strokeDasharray="6 4" />
            <line x1="18" y1="2" x2="18" y2="9" stroke="#FF2E38" strokeWidth="2" />
            <line x1="18" y1="27" x2="18" y2="34" stroke="#FF2E38" strokeWidth="2" />
            <line x1="2" y1="18" x2="9" y2="18" stroke="#FF2E38" strokeWidth="2" />
            <line x1="27" y1="18" x2="34" y2="18" stroke="#FF2E38" strokeWidth="2" />
          </svg>
        </div>
      )}

      {/* WORLD-PROJECTED FLOATING PIXEL DAMAGE NUMBERS & CALLOUTS */}
      {hud.callouts.map((c) => {
        const color =
          c.kind === 'crit'
            ? '#FFB347'
            : c.kind === 'juggle'
              ? '#2EE6D6'
              : c.kind === 'parry'
                ? '#FFE888'
                : c.kind === 'execute'
                  ? '#FF2E38'
                  : c.kind === 'player_hurt'
                    ? '#FF444C'
                    : '#FFF6E6';
        const sizeClass =
          c.kind === 'execute' || c.kind === 'parry'
            ? 'text-sm'
            : c.kind === 'crit' || c.kind === 'juggle'
              ? 'text-xs'
              : 'text-[11px]';
        return (
          <div
            key={c.id}
            className={`fixed font-pixel ${sizeClass} font-bold hard-shadow animate-damage-pop whitespace-nowrap pointer-events-none`}
            style={{ left: c.screenX, top: c.screenY, color }}
          >
            {c.text}
          </div>
        );
      })}

      {/* WORLD-PROJECTED [E] EXECUTE / RELIC / PORTAL PROMPTS */}
      {!hud.activeDialogue &&
        hud.prompts.map((pr) => (
          <div
            key={pr.id}
            className="fixed -translate-x-1/2 -translate-y-1/2 pointer-events-none"
            style={{ left: pr.screenX, top: pr.screenY }}
          >
            <div
              className={`px-2.5 py-1 border-2 font-pixel text-[9px] tracking-wider hard-shadow-sm whitespace-nowrap ${
                pr.kind === 'execute'
                  ? 'bg-[#6E0A10]/95 border-[#FF444C] text-[#FFE888]'
                  : pr.kind === 'relic'
                    ? 'bg-[#2B2010]/95 border-[#D9A434] text-[#FFE18C]'
                    : 'bg-[#0F2429]/95 border-[#2EE6D6] text-[#E6FFFF]'
              }`}
            >
              [{pr.keyHint}] {pr.label}
            </div>
          </div>
        ))}

      {/* BOTTOM-CENTER: Weapon Focus Toggle (Sword / Revolvers) + Clean Keybind Strip (Image 1) */}
      {!hud.activeDialogue && !hud.executionCinematic && (
        <div className="fixed bottom-4 left-1/2 -translate-x-1/2 flex flex-col items-center gap-2">
          {/* Interactive Weapon Focus Toggle */}
          <div
            className="flex items-center gap-1.5 p-1 bg-[#12141B]/95 border border-[#9A7B4F] shadow-[0_4px_14px_rgba(0,0,0,0.85)] pointer-events-auto"
            data-ui-control="true"
          >
            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleWeapon('blade');
              }}
              className={`flex items-center gap-2 px-3 py-1.5 font-pixel text-[9px] transition-colors cursor-pointer whitespace-nowrap ${
                hud.weaponMode === 'blade'
                  ? 'bg-[#7A1219] text-[#FFE18C] border border-[#D9A434]'
                  : 'bg-[#181B24] text-[#9E978A] border border-transparent hover:text-[#ECE4D4]'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
                <path d="M19 3L9 13M14 3h5v5M5 19l4-4M7 11l6 6" />
              </svg>
              <span>{hud.hasSextant ? 'SEXTANT BLADE [1]' : 'BOARDING BLADE [1]'}</span>
            </button>

            <button
              type="button"
              tabIndex={-1}
              onClick={(e) => {
                e.currentTarget.blur();
                onToggleWeapon('revolver');
              }}
              className={`flex items-center gap-2 px-3 py-1.5 font-pixel text-[9px] transition-colors cursor-pointer whitespace-nowrap ${
                hud.weaponMode === 'revolver'
                  ? 'bg-[#5E4117] text-[#FFE9A3] border border-[#D9A434]'
                  : 'bg-[#181B24] text-[#9E978A] border border-transparent hover:text-[#ECE4D4]'
              }`}
            >
              <svg viewBox="0 0 24 24" className="w-4 h-4 fill-none stroke-current" strokeWidth="2">
                <path d="M3 10h13l3-2v4l-3 2H9l-2 5H4l1-5H3z" />
              </svg>
              <span>DUAL REVOLVERS [2]</span>
            </button>
          </div>

          {/* Compact Single-Row Keybind Strip */}
          <div className="flex items-center justify-center gap-x-3.5 px-3.5 py-1 bg-[#0D0F16]/92 border border-[#9A7B4F]/65 font-retro text-sm tracking-wide text-[#DDD2BE] hard-shadow-sm whitespace-nowrap">
            <span>
              <strong className="text-[#FFE18C]">[J]</strong> {hud.isPlayerAirborne ? 'AERIAL RAVE' : 'BLADE'}
            </span>
            <span>
              <strong className="text-[#FFE18C]">[K]</strong> {hud.isPlayerAirborne ? 'HELM BREAKER' : 'LAUNCH'}
            </span>
            <span>
              <strong className="text-[#FFE18C]">[L]</strong> REVOLVERS
            </span>
            <span>
              <strong className="text-[#2EE6D6]">[SPACE]</strong> AIR TRICK
            </span>
            <span>
              <strong className="text-[#D696FF]">[Q]</strong> RESONANCE
            </span>
            <span>
              <strong className="text-[#FF5B62]">[E]</strong> EXECUTE
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
