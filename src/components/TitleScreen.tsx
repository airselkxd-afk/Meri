import React, { useState } from 'react';
import { GameSettings, RELICS, SavedProgress, ZoneId } from '../game/types';

interface TitleScreenProps {
  progress: SavedProgress;
  onStartNewGame: (startZone?: ZoneId) => void;
  onUpdateSettings: (next: GameSettings) => void;
}

export const TitleScreen: React.FC<TitleScreenProps> = ({
  progress,
  onStartNewGame,
  onUpdateSettings,
}) => {
  const [modal, setModal] = useState<'none' | 'relics' | 'options'>('none');

  return (
    <div className="fixed inset-0 z-20 flex flex-col items-center justify-between px-6 py-8 pointer-events-none">
      {/* Subtle radial edge vignette so the 3D nebula, crimson rift, and waterfalls breathe behind the emblem */}
      <div
        className="fixed inset-0 pointer-events-none"
        style={{
          background:
            'radial-gradient(ellipse at 50% 42%, rgba(11,13,20,0.18) 0%, rgba(11,13,20,0.68) 68%, rgba(7,8,13,0.92) 100%)',
        }}
      />

      {/* Top spacer for balanced negative space */}
      <div className="relative z-10 h-6" />

      {/* Center Monumental Cracked Gold Rune Title Emblem + Menu */}
      <div className="relative z-10 flex flex-col items-center w-full max-w-2xl">
        {/* Custom Inline SVG Title Lockup */}
        <svg
          viewBox="0 0 760 220"
          className="w-full max-w-[660px] h-auto drop-shadow-[0_10px_28px_rgba(0,0,0,0.95)]"
          role="img"
          aria-label="The Lost Meridian"
        >
          <defs>
            <linearGradient id="goldRune" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#FFE9A3" />
              <stop offset="48%" stopColor="#D9A434" />
              <stop offset="100%" stopColor="#7C561B" />
            </linearGradient>
            <linearGradient id="crimsonRift" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#FF3B45" />
              <stop offset="50%" stopColor="#B81D24" />
              <stop offset="100%" stopColor="#5C090E" />
            </linearGradient>
          </defs>

          {/* Cracked Astrolabe Compass Crest behind title */}
          <g opacity="0.88">
            <circle cx="380" cy="108" r="78" fill="none" stroke="#9A7B4F" strokeWidth="2.5" strokeDasharray="18 6 4 6" />
            <circle cx="380" cy="108" r="62" fill="none" stroke="#D9A434" strokeWidth="1.5" opacity="0.65" />
            <polygon points="380,14 388,48 380,42 372,48" fill="#D9A434" />
            <polygon points="380,202 388,168 380,174 372,168" fill="#9A7B4F" />
            <polygon points="282,108 318,101 312,108 318,115" fill="#9A7B4F" />
            <polygon points="478,108 442,101 448,108 442,115" fill="#9A7B4F" />
          </g>

          {/* Jagged Crimson Reality Incursion Slash behind logo */}
          <path
            d="M210 182 L322 126 L352 134 L424 72 L456 80 L558 24 L468 94 L434 86 L360 148 L328 140 Z"
            fill="url(#crimsonRift)"
            opacity="0.92"
          />

          {/* "THE" Kicker */}
          <text
            x="380"
            y="62"
            textAnchor="middle"
            fill="#ECE4D4"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="700"
            fontSize="24"
            letterSpacing="12"
            stroke="#0B0D14"
            strokeWidth="4"
            paintOrder="stroke fill"
          >
            THE
          </text>

          {/* "LOST MERIDIAN" Main Cracked Gold Display */}
          <text
            x="380"
            y="128"
            textAnchor="middle"
            fill="url(#goldRune)"
            fontFamily="Cinzel, Georgia, serif"
            fontWeight="900"
            fontSize="62"
            letterSpacing="6"
            stroke="#0B0D14"
            strokeWidth="7"
            paintOrder="stroke fill"
          >
            LOST MERIDIAN
          </text>

          {/* Ornamental corroded brass underline */}
          <path d="M135 154 L348 154 L380 166 L412 154 L625 154" fill="none" stroke="#9A7B4F" strokeWidth="2.5" />
          <polygon points="380,159 387,166 380,173 373,166" fill="#FF2E38" stroke="#9A7B4F" strokeWidth="1.5" />
        </svg>

        {/* Centered Menu Actions (Strict 3-item layout matching Image 3) */}
        <nav aria-label="Main menu" className="mt-7 flex flex-col items-center gap-3 w-72 pointer-events-auto">
          <button
            type="button"
            data-start="true"
            onClick={(e) => {
              e.currentTarget.blur();
              onStartNewGame(1);
            }}
            className="group relative w-full py-3.5 px-6 font-display font-bold text-lg tracking-[0.22em] text-[#FFF4D6] bg-[#1A1216]/95 border-2 border-[#D9A434] hover:bg-[#8E161D] hover:border-[#FFE08A] focus-visible:outline-2 focus-visible:outline-[#2EE6D6] transition-colors duration-150 cursor-pointer hard-shadow-sm whitespace-nowrap"
          >
            NEW GAME
          </button>

          <button
            type="button"
            onClick={() => setModal('relics')}
            className="w-full py-3 px-6 font-display font-semibold text-base tracking-[0.2em] text-[#DDD2BE] bg-[#14161D]/92 border border-[#9A7B4F] hover:bg-[#232736] hover:text-[#FFE9A3] hover:border-[#D9A434] focus-visible:outline-2 focus-visible:outline-[#2EE6D6] transition-colors duration-150 cursor-pointer hard-shadow-sm whitespace-nowrap"
          >
            RELIC ARCHIVE
          </button>

          <button
            type="button"
            onClick={() => setModal('options')}
            className="w-full py-3 px-6 font-display font-semibold text-base tracking-[0.2em] text-[#DDD2BE] bg-[#14161D]/92 border border-[#9A7B4F] hover:bg-[#232736] hover:text-[#FFE9A3] hover:border-[#D9A434] focus-visible:outline-2 focus-visible:outline-[#2EE6D6] transition-colors duration-150 cursor-pointer hard-shadow-sm whitespace-nowrap"
          >
            OPTIONS
          </button>

          {progress.bestStyleScore > 0 && (
            <div className="mt-2 flex items-center gap-3 text-xs font-pixel text-[#C4B496] hard-shadow-sm tabular-nums">
              <span>BEST {progress.bestRank}</span>
              <span aria-hidden="true">·</span>
              <span>{progress.bestStyleScore.toLocaleString()} PTS</span>
              <span aria-hidden="true">·</span>
              <span>{progress.bestCombo} HITS</span>
            </div>
          )}
        </nav>
      </div>

      {/* Single Flat Borderless Control Hint Strip */}
      <footer className="relative z-10 w-full text-center text-sm md:text-base font-retro tracking-wider text-[#CBBBA0] hard-shadow-sm">
        WASD Move · J Slash · K Launch / Helm Breaker · L Revolvers · Space Air Trick · Q Resonance · E Execute · Esc Pause
      </footer>

      {/* RELIC ARCHIVE MODAL */}
      {modal === 'relics' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#07080D]/85 p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Relic Archive"
        >
          <div className="brass-frame w-full max-w-xl p-6 text-[#ECE4D4]">
            <div className="flex items-center justify-between border-b border-[#9A7B4F]/40 pb-3 mb-5">
              <h2 className="font-display font-bold text-xl tracking-[0.18em] text-[#FFE18C]">RELIC ARCHIVE</h2>
              <button
                type="button"
                onClick={() => setModal('none')}
                className="px-3 py-1.5 font-pixel text-[10px] text-[#ECE4D4] border border-[#9A7B4F] bg-[#1B1E28] hover:bg-[#8E161D] cursor-pointer"
              >
                CLOSE
              </button>
            </div>

            <div className="space-y-4">
              {(['astrolabe', 'sextant'] as const).map((id) => {
                const relic = RELICS[id];
                const unlocked = progress.unlockedRelics.includes(id);
                return (
                  <div
                    key={id}
                    className="p-4 bg-[#101219] border border-[#9A7B4F]/50 flex gap-4 items-start"
                  >
                    <div className="w-14 h-14 shrink-0 border border-[#9A7B4F] bg-[#171A24] flex items-center justify-center">
                      {id === 'astrolabe' ? (
                        <svg viewBox="0 0 40 40" className="w-10 h-10">
                          <circle cx="20" cy="20" r="15" fill="none" stroke={unlocked ? '#D9A434' : '#525768'} strokeWidth="2.5" />
                          <circle cx="20" cy="20" r="9" fill="none" stroke={unlocked ? '#FFE08A' : '#404452'} strokeWidth="1.5" />
                          <polygon points="20,12 25,20 20,28 15,20" fill={unlocked ? '#2EE6D6' : '#323642'} />
                        </svg>
                      ) : (
                        <svg viewBox="0 0 40 40" className="w-10 h-10">
                          <path d="M8 28 A16 16 0 0 0 32 28" fill="none" stroke={unlocked ? '#D9A434' : '#525768'} strokeWidth="2.5" />
                          <line x1="20" y1="8" x2="10" y2="28" stroke={unlocked ? '#D9A434' : '#525768'} strokeWidth="2" />
                          <line x1="20" y1="8" x2="30" y2="28" stroke={unlocked ? '#D9A434' : '#525768'} strokeWidth="2" />
                          <polygon points="20,9 24,30 20,34 16,30" fill={unlocked ? '#FF2E38' : '#323642'} />
                        </svg>
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center justify-between gap-2">
                        <h3 className="font-display font-bold text-base tracking-wider text-[#FFE18C]">
                          {relic.name}
                        </h3>
                        <span className={`font-pixel text-[9px] ${unlocked ? 'text-[#2EE6D6]' : 'text-[#8B8E9B]'}`}>
                          {unlocked ? 'RECOVERED' : 'UNDISCOVERED'}
                        </span>
                      </div>
                      <p className="text-xs text-[#A99B82] mt-0.5">{relic.zoneFound}</p>
                      <p className="text-sm font-retro text-[#D8D0C0] mt-2 leading-snug">{relic.description}</p>
                      <p className="text-xs font-retro text-[#2EE6D6] mt-1.5">{relic.gameplayEffect}</p>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* OPTIONS MODAL */}
      {modal === 'options' && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-[#07080D]/85 p-4 pointer-events-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Options"
        >
          <div className="brass-frame w-full max-w-md p-6 text-[#ECE4D4]">
            <div className="flex items-center justify-between border-b border-[#9A7B4F]/40 pb-3 mb-5">
              <h2 className="font-display font-bold text-xl tracking-[0.18em] text-[#FFE18C]">OPTIONS</h2>
              <button
                type="button"
                onClick={() => setModal('none')}
                className="px-3 py-1.5 font-pixel text-[10px] text-[#ECE4D4] border border-[#9A7B4F] bg-[#1B1E28] hover:bg-[#8E161D] cursor-pointer"
              >
                CLOSE
              </button>
            </div>

            <div className="space-y-5 font-retro text-lg">
              <label className="block">
                <div className="flex justify-between mb-1">
                  <span>COMBAT MUSIC VOLUME</span>
                  <span className="tabular-nums text-[#FFE18C]">{Math.round(progress.settings.musicVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(progress.settings.musicVolume * 100)}
                  onChange={(e) =>
                    onUpdateSettings({ ...progress.settings, musicVolume: Number(e.target.value) / 100 })
                  }
                  className="w-full accent-[#D9A434]"
                />
              </label>

              <label className="block">
                <div className="flex justify-between mb-1">
                  <span>SOUND EFFECTS VOLUME</span>
                  <span className="tabular-nums text-[#FFE18C]">{Math.round(progress.settings.sfxVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  value={Math.round(progress.settings.sfxVolume * 100)}
                  onChange={(e) =>
                    onUpdateSettings({ ...progress.settings, sfxVolume: Number(e.target.value) / 100 })
                  }
                  className="w-full accent-[#D9A434]"
                />
              </label>

              <div className="flex items-center justify-between pt-1">
                <span>IMPACT SCREEN SHAKE</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({ ...progress.settings, screenShake: !progress.settings.screenShake })
                  }
                  className={`px-4 py-1.5 font-pixel text-[10px] border cursor-pointer ${
                    progress.settings.screenShake
                      ? 'bg-[#8E161D] border-[#FFE18C] text-white'
                      : 'bg-[#171922] border-[#9A7B4F] text-[#9B9488]'
                  }`}
                >
                  {progress.settings.screenShake ? 'ON' : 'OFF'}
                </button>
              </div>

              <div className="flex items-center justify-between">
                <span>GORE &amp; BLOOD DECALS</span>
                <button
                  type="button"
                  onClick={() =>
                    onUpdateSettings({
                      ...progress.settings,
                      goreIntensity: progress.settings.goreIntensity === 'maximum' ? 'standard' : 'maximum',
                    })
                  }
                  className="px-4 py-1.5 font-pixel text-[10px] border border-[#9A7B4F] bg-[#1E1418] text-[#FF5B62] hover:border-[#FF2E38] cursor-pointer"
                >
                  {progress.settings.goreIntensity === 'maximum' ? 'MAXIMUM (R-RATED)' : 'STANDARD'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
