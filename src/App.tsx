import { useCallback, useEffect, useRef, useState } from 'react';
import { CombatHud } from './components/CombatHud';
import { DialogueBox } from './components/DialogueBox';
import { PauseOverlay, RunEndOverlay } from './components/Overlays';
import { RelicBanner } from './components/RelicBanner';
import { TitleScreen } from './components/TitleScreen';
import { GameEngine } from './game/GameEngine';
import {
  GameSettings,
  GameShellState,
  HudSnapshot,
  PortraitId,
  RunSummary,
  SavedProgress,
  StyleRankLetter,
  WeaponMode,
  ZoneId,
} from './game/types';

const STORAGE_KEY = 'the_lost_meridian_save_v1';

const DEFAULT_PROGRESS: SavedProgress = {
  bestStyleScore: 0,
  bestRank: 'D',
  bestCombo: 0,
  unlockedRelics: [],
  highestZone: 1,
  settings: {
    musicVolume: 0.45,
    sfxVolume: 0.72,
    screenShake: true,
    goreIntensity: 'maximum',
  },
};

const RANK_ORDER: StyleRankLetter[] = ['NONE', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS'];

function loadProgress(): SavedProgress {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<SavedProgress>;
    return {
      ...DEFAULT_PROGRESS,
      ...parsed,
      settings: {
        ...DEFAULT_PROGRESS.settings,
        ...(parsed.settings || {}),
      },
    };
  } catch {
    return DEFAULT_PROGRESS;
  }
}

function saveProgress(progress: SavedProgress): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors
  }
}

export default function App() {
  const canvasMountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<GameEngine | null>(null);

  const [shellState, setShellState] = useState<GameShellState>('title');
  const [progress, setProgress] = useState<SavedProgress>(() => loadProgress());
  const [hud, setHud] = useState<HudSnapshot | null>(null);
  const [portraits, setPortraits] = useState<Record<PortraitId, string> | null>(null);
  const [runSummary, setRunSummary] = useState<RunSummary | null>(null);
  const [muted, setMuted] = useState(false);

  const progressRef = useRef(progress);
  progressRef.current = progress;
  const shellStateRef = useRef(shellState);
  shellStateRef.current = shellState;

  // Mirror shell state to document.body.dataset.state
  useEffect(() => {
    document.body.dataset.state = shellState;
  }, [shellState]);

  // Mount Three.js WebGL GameEngine once cleanly outside React HUD re-renders
  useEffect(() => {
    const mount = canvasMountRef.current;
    if (!mount) return;

    const engine = new GameEngine(mount, {
      onHudUpdate: (snapshot) => {
        setHud(snapshot);
      },
      onRunEnd: (summary) => {
        setRunSummary(summary);
        setShellState('gameover');
        setProgress((prev) => {
          const betterRank =
            RANK_ORDER.indexOf(summary.totalStyleRank) > RANK_ORDER.indexOf(prev.bestRank)
              ? summary.totalStyleRank
              : prev.bestRank;
          const next: SavedProgress = {
            ...prev,
            bestStyleScore: Math.max(prev.bestStyleScore, summary.styleScore),
            bestCombo: Math.max(prev.bestCombo, summary.maxCombo),
            bestRank: betterRank,
          };
          saveProgress(next);
          return next;
        });
      },
      onRelicUnlocked: (relicId) => {
        setProgress((prev) => {
          if (prev.unlockedRelics.includes(relicId)) return prev;
          const next: SavedProgress = {
            ...prev,
            unlockedRelics: [...prev.unlockedRelics, relicId],
          };
          saveProgress(next);
          return next;
        });
      },
      onZoneReached: (zoneId) => {
        setProgress((prev) => {
          if (zoneId <= prev.highestZone) return prev;
          const next: SavedProgress = { ...prev, highestZone: zoneId };
          saveProgress(next);
          return next;
        });
      },
    });

    engineRef.current = engine;
    engine.setSettings(progressRef.current.settings);
    setPortraits(engine.getPortraits());

    // Support ?autostart=1 and optional ?zone=1..4 for instant launch
    const params = new URLSearchParams(window.location.search);
    if (params.get('autostart') === '1') {
      const zParam = Number(params.get('zone') || '1');
      const startZone = ([1, 2, 3, 4].includes(zParam) ? zParam : 1) as ZoneId;
      document.body.dataset.state = 'playing';
      setShellState('playing');
      engine.startNewGame(startZone, progressRef.current.unlockedRelics);
    }

    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  const handleStartNewGame = useCallback((startZone: ZoneId = 1) => {
    document.body.dataset.state = 'playing';
    setRunSummary(null);
    setShellState('playing');
    engineRef.current?.startNewGame(startZone, progressRef.current.unlockedRelics);
  }, []);

  const handlePauseToggle = useCallback(() => {
    const cur = shellStateRef.current;
    if (cur === 'playing') {
      setShellState('paused');
      engineRef.current?.setShellState('paused');
    } else if (cur === 'paused') {
      setShellState('playing');
      engineRef.current?.setShellState('playing');
    }
  }, []);

  const handleReturnTitle = useCallback(() => {
    setRunSummary(null);
    setShellState('title');
    engineRef.current?.setShellState('title');
  }, []);

  const handleRetryZone = useCallback(() => {
    document.body.dataset.state = 'playing';
    setRunSummary(null);
    setShellState('playing');
    engineRef.current?.retryCurrentZone();
  }, []);

  const handleWarpZone = useCallback((zone: ZoneId) => {
    setShellState('playing');
    engineRef.current?.setShellState('playing');
    engineRef.current?.warpToZone(zone);
  }, []);

  const handleUpdateSettings = useCallback((nextSettings: GameSettings) => {
    setProgress((prev) => {
      const next = { ...prev, settings: nextSettings };
      saveProgress(next);
      return next;
    });
    engineRef.current?.setSettings(nextSettings);
  }, []);

  const handleToggleMute = useCallback(() => {
    if (!engineRef.current) return;
    setMuted(engineRef.current.toggleMute());
  }, []);

  const handleToggleWeapon = useCallback((mode?: WeaponMode) => {
    engineRef.current?.toggleWeaponMode(mode);
  }, []);

  // Global shell shortcuts: Enter/Space starts on title; Escape/P pauses; M mutes
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const st = shellStateRef.current;
      if (st === 'title') {
        const dialogOpen = document.querySelector('[role="dialog"]');
        if (!dialogOpen && (e.code === 'Enter' || e.code === 'Space')) {
          e.preventDefault();
          handleStartNewGame(1);
        }
      } else if (st === 'playing' || st === 'paused') {
        if (e.code === 'Escape' || e.code === 'KeyP') {
          e.preventDefault();
          handlePauseToggle();
        } else if (e.code === 'KeyM') {
          e.preventDefault();
          handleToggleMute();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handlePauseToggle, handleStartNewGame, handleToggleMute]);

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-[#0B0D14]">
      {/* Dedicated Isolated WebGL Canvas Container */}
      <div ref={canvasMountRef} className="fixed inset-0 w-full h-full" />

      {/* Title Screen Overlay */}
      {shellState === 'title' && (
        <TitleScreen
          progress={progress}
          onStartNewGame={handleStartNewGame}
          onUpdateSettings={handleUpdateSettings}
        />
      )}

      {/* Active Gameplay HUD, Dialogue Box & Relic Acquired Banner */}
      {(shellState === 'playing' || shellState === 'paused') && hud && portraits && (
        <>
          <CombatHud
            hud={hud}
            portraits={portraits}
            muted={muted}
            onToggleMute={handleToggleMute}
            onPause={handlePauseToggle}
            onToggleWeapon={handleToggleWeapon}
          />

          {hud.relicBanner && <RelicBanner relic={hud.relicBanner} />}

          {hud.activeDialogue && shellState === 'playing' && (
            <DialogueBox
              line={hud.activeDialogue}
              portraits={portraits}
              onAdvance={() => engineRef.current?.advanceDialogue()}
            />
          )}
        </>
      )}

      {/* Pause & Controls Modal */}
      {shellState === 'paused' && hud && (
        <PauseOverlay
          currentZone={hud.zoneId}
          highestZone={progress.highestZone}
          settings={progress.settings}
          onResume={handlePauseToggle}
          onRestartZone={handleRetryZone}
          onWarpZone={handleWarpZone}
          onUpdateSettings={handleUpdateSettings}
          onReturnTitle={handleReturnTitle}
        />
      )}

      {/* Victory / Defeat Summary Modal */}
      {shellState === 'gameover' && runSummary && (
        <RunEndOverlay
          summary={runSummary}
          onRetry={handleRetryZone}
          onPlayAgain={() => handleStartNewGame(1)}
          onReturnTitle={handleReturnTitle}
        />
      )}
    </main>
  );
}
