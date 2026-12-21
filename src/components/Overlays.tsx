import React from 'react';
import { GameSettings, RunSummary, ZONES, ZoneId } from '../game/types';

interface PauseOverlayProps {
  currentZone: ZoneId;
  highestZone: ZoneId;
  settings: GameSettings;
  onResume: () => void;
  onRestartZone: () => void;
  onWarpZone: (zone: ZoneId) => void;
  onUpdateSettings: (next: GameSettings) => void;
  onReturnTitle: () => void;
}

export const PauseOverlay: React.FC<PauseOverlayProps> = ({
  currentZone,
  highestZone,
  settings,
  onResume,
  onRestartZone,
  onWarpZone,
  onUpdateSettings,
  onReturnTitle,
}) => {
  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07080D]/84 p-4 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Game paused"
    >
      <div className="brass-frame w-full max-w-2xl p-6 text-[#ECE4D4]">
        <div className="flex items-center justify-between border-b border-[#9A7B4F]/45 pb-3 mb-5">
          <div>
            <h2 className="font-display font-black text-2xl tracking-[0.18em] text-[#FFE18C]">PAUSED</h2>
            <p className="font-retro text-base text-[#B6A78C]">
              ZONE {currentZone}: {ZONES[currentZone].name}
            </p>
          </div>
          <button
            type="button"
            onClick={onResume}
            className="px-5 py-2.5 font-display font-bold text-sm tracking-[0.16em] bg-[#8E161D] border border-[#FFE18C] text-white hover:bg-[#B81D24] cursor-pointer"
          >
            RESUME [ESC]
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Move List */}
          <div>
            <h3 className="font-display font-bold text-sm tracking-[0.15em] text-[#D9A434] mb-2.5">
              COMBAT MOVESET
            </h3>
            <ul className="space-y-1.5 font-retro text-lg text-[#DFD7C6]">
              <li><strong className="text-[#FFE18C]">WASD / Arrows</strong> — 8-Way Move</li>
              <li><strong className="text-[#FFE18C]">J / Left-Click</strong> — Blade Combo · Aerial Rave · Parry</li>
              <li><strong className="text-[#FFE18C]">K / Right-Click</strong> — Propeller Launch (Hold to Ascend) · Air Helm Breaker</li>
              <li><strong className="text-[#FFE18C]">L</strong> — Dual Brass Revolvers (Air Stall)</li>
              <li><strong className="text-[#2EE6D6]">Space / Shift</strong> — Air Trick Warp / Dash-Cancel</li>
              <li><strong className="text-[#D696FF]">Q</strong> — Resonance Trigger (3+ Bars)</li>
              <li><strong className="text-[#FF5B62]">E</strong> — Stylish Execution (&lt;25% HP) / Interact</li>
              <li><strong className="text-[#FFE18C]">Tab / 1 / 2</strong> — Toggle Blade / Revolvers</li>
            </ul>
          </div>

          {/* Zone Replay & Audio Settings */}
          <div className="flex flex-col justify-between gap-4">
            <div>
              <h3 className="font-display font-bold text-sm tracking-[0.15em] text-[#D9A434] mb-2.5">
                ZONE WARP
              </h3>
              <div className="grid grid-cols-2 gap-2">
                {([1, 2, 3, 4] as ZoneId[]).map((z) => {
                  const locked = z > highestZone;
                  return (
                    <button
                      key={z}
                      type="button"
                      disabled={locked}
                      onClick={() => onWarpZone(z)}
                      className={`px-2.5 py-2 text-left font-retro text-base border transition-colors ${
                        locked
                          ? 'border-[#3B3E4A] bg-[#12141B] text-[#5D6170] cursor-not-allowed'
                          : z === currentZone
                            ? 'border-[#FFE18C] bg-[#3B2616] text-[#FFE18C] cursor-pointer'
                            : 'border-[#9A7B4F]/60 bg-[#171A24] text-[#ECE4D4] hover:border-[#D9A434] cursor-pointer'
                      }`}
                    >
                      {z}. {ZONES[z].name}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 font-retro text-base border-t border-[#9A7B4F]/35 pt-3">
              <label className="flex items-center justify-between gap-3">
                <span>MUSIC</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.musicVolume * 100)}
                  onChange={(e) => onUpdateSettings({ ...settings, musicVolume: Number(e.target.value) / 100 })}
                  className="w-36 accent-[#D9A434]"
                />
              </label>
              <label className="flex items-center justify-between gap-3">
                <span>SFX</span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(settings.sfxVolume * 100)}
                  onChange={(e) => onUpdateSettings({ ...settings, sfxVolume: Number(e.target.value) / 100 })}
                  className="w-36 accent-[#D9A434]"
                />
              </label>
            </div>
          </div>
        </div>

        <div className="mt-6 pt-4 border-t border-[#9A7B4F]/40 flex flex-wrap justify-between gap-3">
          <button
            type="button"
            onClick={onRestartZone}
            className="px-4 py-2 font-display font-semibold text-xs tracking-[0.16em] bg-[#1A1D28] border border-[#9A7B4F] text-[#ECE4D4] hover:bg-[#2A2E40] cursor-pointer"
          >
            RESTART ZONE
          </button>
          <button
            type="button"
            onClick={onReturnTitle}
            className="px-4 py-2 font-display font-semibold text-xs tracking-[0.16em] bg-[#1A1418] border border-[#B81D24] text-[#FF8C92] hover:bg-[#6E0A10] hover:text-white cursor-pointer"
          >
            RETURN TO TITLE
          </button>
        </div>
      </div>
    </div>
  );
};

interface RunEndOverlayProps {
  summary: RunSummary;
  onRetry: () => void;
  onPlayAgain: () => void;
  onReturnTitle: () => void;
}

export const RunEndOverlay: React.FC<RunEndOverlayProps> = ({
  summary,
  onRetry,
  onPlayAgain,
  onReturnTitle,
}) => {
  const mins = Math.floor(summary.elapsedSeconds / 60);
  const secs = String(summary.elapsedSeconds % 60).padStart(2, '0');

  return (
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-[#07080D]/88 p-4 pointer-events-auto"
      role="dialog"
      aria-modal="true"
      aria-label={summary.victory ? 'Victory Summary' : 'Defeated'}
    >
      <div className={`${summary.victory ? 'brass-frame' : 'brass-frame-crimson'} w-full max-w-lg p-7 text-center text-[#ECE4D4]`}>
        <div className="font-pixel text-[10px] tracking-[0.26em] text-[#FFB347]">
          {summary.victory ? 'INCURSION SEVERED · COREWORLD SAVED' : 'SWALLOWED BY THE ABYSS'}
        </div>

        <h2
          className={`mt-2 font-display font-black text-3xl tracking-[0.18em] hard-shadow ${
            summary.victory ? 'text-[#FFE18C]' : 'text-[#FF3840]'
          }`}
        >
          {summary.victory ? 'MISSION CLEAR' : 'YOU DIED'}
        </h2>

        {summary.victory && (
          <div className="my-5 py-4 border-y border-[#9A7B4F]/45 flex flex-col items-center">
            <span className="font-pixel text-[9px] text-[#CBBBA0] tracking-widest">TOTAL STYLE RANK</span>
            <span className="mt-2 font-pixel text-5xl text-[#FFCC33] animate-flame hard-shadow">
              {summary.totalStyleRank}
            </span>
          </div>
        )}

        <div className="my-5 grid grid-cols-2 gap-3 text-left">
          <div className="p-3 bg-[#101219] border border-[#9A7B4F]/45">
            <div className="font-pixel text-[8px] text-[#A99B82]">STYLE SCORE</div>
            <div className="mt-1 font-pixel text-base text-[#FFE18C] tabular-nums">
              {summary.styleScore.toLocaleString()}
            </div>
          </div>

          <div className="p-3 bg-[#101219] border border-[#9A7B4F]/45">
            <div className="font-pixel text-[8px] text-[#A99B82]">MAX COMBO</div>
            <div className="mt-1 font-pixel text-base text-[#FF5B62] tabular-nums">{summary.maxCombo} HITS</div>
          </div>

          <div className="p-3 bg-[#101219] border border-[#9A7B4F]/45">
            <div className="font-pixel text-[8px] text-[#A99B82]">
              {summary.victory ? 'EXECUTIONS' : 'ZONE REACHED'}
            </div>
            <div className="mt-1 font-pixel text-base text-[#2EE6D6] tabular-nums">
              {summary.victory ? summary.executions : `ZONE ${summary.zoneReached}/4`}
            </div>
          </div>

          <div className="p-3 bg-[#101219] border border-[#9A7B4F]/45">
            <div className="font-pixel text-[8px] text-[#A99B82]">
              {summary.victory ? 'CLEAR TIME' : 'PARRIES / EXECUTIONS'}
            </div>
            <div className="mt-1 font-pixel text-base text-[#ECE4D4] tabular-nums">
              {summary.victory ? `${mins}:${secs}` : `${summary.parries} / ${summary.executions}`}
            </div>
          </div>
        </div>

        <div className="mt-6 flex flex-col sm:flex-row justify-center gap-3">
          {summary.victory ? (
            <button
              type="button"
              data-start="true"
              onClick={onPlayAgain}
              className="px-6 py-3 font-display font-bold text-sm tracking-[0.18em] bg-[#8E161D] border-2 border-[#FFE18C] text-white hover:bg-[#B81D24] cursor-pointer"
            >
              PLAY AGAIN
            </button>
          ) : (
            <button
              type="button"
              data-start="true"
              onClick={onRetry}
              className="px-6 py-3 font-display font-bold text-sm tracking-[0.18em] bg-[#8E161D] border-2 border-[#FFE18C] text-white hover:bg-[#B81D24] cursor-pointer"
            >
              INSTANT RETRY
            </button>
          )}
          <button
            type="button"
            onClick={onReturnTitle}
            className="px-6 py-3 font-display font-semibold text-sm tracking-[0.18em] bg-[#161923] border border-[#9A7B4F] text-[#ECE4D4] hover:bg-[#242838] cursor-pointer"
          >
            TITLE SCREEN
          </button>
        </div>
      </div>
    </div>
  );
};
