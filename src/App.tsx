import { Suspense, lazy, useRef, useState } from 'react';
import { flushSync } from 'react-dom';
import { BookOpen, Compass, Database, Home, Layers, Scale, Sparkles, Swords } from 'lucide-react';
import type { MatchLaunchConfig, PlayMode } from './components/lobby/HeroSelectScreen';
import { HomeScreen, type AppScreen } from './components/lobby/HomeScreen';
import { DatabaseSettingsModal } from './components/settings/DatabaseSettingsModal';
import { useDatabase } from './context/DatabaseContext';
import {
  compileAdventureBattleConfig,
  loadAdventureRun,
  recordAdventureBattleOutcome,
  saveAdventureRun,
} from './engine/adventure';
import type { AdventureRunState, EntityRef } from './types/game';
import { resolveAssetUrl } from './utils/assets';

const AdventureScreen = lazy(() =>
  import('./components/adventure/AdventureScreen').then((m) => ({ default: m.AdventureScreen }))
);
const BalancingCenter = lazy(() =>
  import('./components/balance/BalancingCenter').then((m) => ({ default: m.BalancingCenter }))
);
const BattleScreen = lazy(() =>
  import('./components/battle/BattleScreen').then((m) => ({ default: m.BattleScreen }))
);
const CreatorWorkshop = lazy(() =>
  import('./components/creator/CreatorWorkshop').then((m) => ({ default: m.CreatorWorkshop }))
);
const DatabaseViewer = lazy(() =>
  import('./components/database/DatabaseViewer').then((m) => ({ default: m.DatabaseViewer }))
);
const EncyclopediaScreen = lazy(() =>
  import('./components/encyclopedia/EncyclopediaScreen').then((m) => ({ default: m.EncyclopediaScreen }))
);
const HeroSelectScreen = lazy(() =>
  import('./components/lobby/HeroSelectScreen').then((m) => ({ default: m.HeroSelectScreen }))
);

export function App() {
  const { db, config, syncStatus } = useDatabase();
  const mainRef = useRef<HTMLElement>(null);
  const [screen, setScreen] = useState<AppScreen>('home');
  const [selectModeHint, setSelectModeHint] = useState<PlayMode>('ai');
  const [activeMatch, setActiveMatch] = useState<MatchLaunchConfig | null>(null);
  const [adventureRun, setAdventureRun] = useState<AdventureRunState | null>(() => loadAdventureRun());
  const [showDbModal, setShowDbModal] = useState(false);
  const [databaseTargetRef, setDatabaseTargetRef] = useState<EntityRef | null>(null);
  const [forgeTargetRef, setForgeTargetRef] = useState<EntityRef | null>(null);

  const transitionScreen = (updateFn: () => void) => {
    const focusMain = () => {
      mainRef.current?.focus({ preventScroll: true });
    };

    const doc = document as Document & {
      startViewTransition?: (cb: () => void) => { finished: Promise<void> };
    };
    const prefersReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

    if (typeof doc.startViewTransition === 'function' && !prefersReduced) {
      const transition = doc.startViewTransition(() => {
        flushSync(updateFn);
      });
      void transition.finished.finally(focusMain);
    } else {
      updateFn();
      requestAnimationFrame(focusMain);
    }
  };

  const updateAdventureRun = (next: AdventureRunState | null) => {
    setAdventureRun(next);
    saveAdventureRun(next);
  };

  const launchAdventureBattle = (currentRun: AdventureRunState) => {
    const compiled = compileAdventureBattleConfig(currentRun, db);
    transitionScreen(() => {
      setActiveMatch({
        mode: 'ai',
        seed: compiled.seed,
        allyHeroIds: compiled.allyHeroIds,
        enemyHeroIds: compiled.enemyHeroIds,
        allyItems: compiled.allyItems,
        enemyItems: compiled.enemyItems,
        allyPersistentMods: compiled.allyPersistentMods,
        matchDb: compiled.matchDb,
        adventureMeta: {
          wave: compiled.wave,
          tier: compiled.tier,
          title: compiled.title,
        },
        localUsername: 'Expedition',
        opponentUsername: `Wave ${compiled.wave} (${compiled.tier.toUpperCase()})`,
      });
      setScreen('battle');
    });
  };

  const navigate = (nextScreen: AppScreen, modeHint?: PlayMode) => {
    transitionScreen(() => {
      if (modeHint) setSelectModeHint(modeHint);
      if (activeMatch && nextScreen !== 'battle') {
        activeMatch.peerSession?.close();
        setActiveMatch(null);
      }
      setScreen(nextScreen);
    });
  };

  const handleOpenInDatabase = (ref: EntityRef) => {
    setDatabaseTargetRef({ ...ref });
    navigate('database');
  };

  const handleOpenInForge = (ref: EntityRef) => {
    setForgeTargetRef({ ...ref });
    navigate('forge');
  };

  const handleTestHeroInArena = (heroId: string) => {
    const enemy = db.heroes.find((h) => h.id !== heroId) ?? db.heroes[0];
    transitionScreen(() => {
      setActiveMatch({
        mode: 'ai',
        seed: Date.now() >>> 0,
        allyHeroIds: [heroId],
        enemyHeroIds: [enemy.id],
        matchDb: structuredClone(db),
        localUsername: 'Sandbox Tester',
        opponentUsername: `${enemy.name} (AI)`,
      });
      setScreen('battle');
    });
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      {/* Top Navigation Bar */}
      <header className="app-header sticky top-0 z-30 border-b border-slate-800/80 bg-slate-950/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <div className="flex items-center gap-6">
            <button
              onClick={() => navigate('home')}
              className="flex items-center gap-2 text-sm font-black tracking-wide text-amber-300 hover:text-amber-200"
            >
              <img src={resolveAssetUrl('assets/images/Tittle.png')} alt="Logo" className="h-7 w-7 rounded object-contain" />
              <span className="hidden sm:inline">FAN-MADE ARENA</span>
            </button>

            <nav className="flex items-center gap-1">
              {(
                [
                  ['home', 'Lobby', Home],
                  ['adventure', 'Adventure', Compass],
                  ['select', 'Play', Swords],
                  ['database', 'Database', Layers],
                  ['forge', 'Character Forge', Sparkles],
                  ['balancing', 'Balancing', Scale],
                  ['encyclopedia', 'Encyclopedia', BookOpen],
                ] as const
              ).map(([key, label, Icon]) => {
                const active = screen === key;
                return (
                  <button
                    key={key}
                    type="button"
                    aria-current={active ? 'page' : undefined}
                    onClick={() => navigate(key)}
                    className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? 'bg-amber-500/20 text-amber-300'
                        : 'text-slate-400 hover:bg-slate-900 hover:text-white'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span className="hidden md:inline">{label}</span>
                  </button>
                );
              })}
            </nav>
          </div>

          <button
            onClick={() => setShowDbModal(true)}
            className="flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs font-medium text-slate-200 hover:border-amber-400"
          >
            <Database className="h-3.5 w-3.5 text-amber-400" />
            <span className="uppercase">{config.mode}</span>
            {syncStatus.state === 'error' && (
              <span className="h-2 w-2 rounded-full bg-rose-500" title={syncStatus.message} />
            )}
            {syncStatus.state === 'ok' && (
              <span className="h-2 w-2 rounded-full bg-emerald-400" title={syncStatus.message} />
            )}
          </button>
        </div>
      </header>

      {/* Active View */}
      <main ref={mainRef} tabIndex={-1} className="outline-none">
        <Suspense
          fallback={
            <div className="flex min-h-[60vh] items-center justify-center">
              <div className="flex items-center gap-3 rounded-xl border border-slate-800 bg-slate-900/70 px-5 py-3 text-xs font-semibold text-slate-300">
                <span className="h-3.5 w-3.5 animate-spin rounded-full border-2 border-amber-400 border-t-transparent" />
                Loading view...
              </div>
            </div>
          }
        >
          {screen === 'home' && (
            <HomeScreen onNavigate={navigate} onOpenDbSettings={() => setShowDbModal(true)} />
          )}
          {screen === 'select' && (
            <HeroSelectScreen
              initialMode={selectModeHint}
              onLaunchBattle={(cfg) => {
                transitionScreen(() => {
                  setActiveMatch(cfg);
                  setScreen('battle');
                });
              }}
            />
          )}
          {screen === 'adventure' && (
            <AdventureScreen
              run={adventureRun}
              onUpdateRun={updateAdventureRun}
              onStartEncounterBattle={launchAdventureBattle}
            />
          )}
          {screen === 'battle' && activeMatch && (
            <BattleScreen
              config={activeMatch}
              onExit={() => {
                const wasAdventure = Boolean(activeMatch.adventureMeta);
                activeMatch.peerSession?.close();
                transitionScreen(() => {
                  setActiveMatch(null);
                  setScreen(wasAdventure ? 'adventure' : 'select');
                });
              }}
              onAdventureResult={
                activeMatch.adventureMeta && adventureRun
                  ? ({ outcome, turns, persistentUpdates }) => {
                      const nextRun = recordAdventureBattleOutcome(
                        adventureRun,
                        outcome,
                        turns,
                        db,
                        persistentUpdates
                      );
                      updateAdventureRun(nextRun);
                      transitionScreen(() => {
                        setActiveMatch(null);
                        setScreen('adventure');
                      });
                    }
                  : undefined
              }
            />
          )}
          {screen === 'database' && (
            <DatabaseViewer
              initialRef={databaseTargetRef}
              onEditInForge={handleOpenInForge}
              onTestHeroInArena={handleTestHeroInArena}
            />
          )}
          {screen === 'forge' && (
            <CreatorWorkshop
              initialTarget={forgeTargetRef}
              onOpenInDatabase={handleOpenInDatabase}
              onTestHeroInArena={handleTestHeroInArena}
            />
          )}
          {screen === 'balancing' && (
            <BalancingCenter
              onOpenInDatabase={handleOpenInDatabase}
              onEditInForge={handleOpenInForge}
            />
          )}
          {screen === 'encyclopedia' && <EncyclopediaScreen />}
        </Suspense>
      </main>

      {showDbModal && <DatabaseSettingsModal onClose={() => setShowDbModal(false)} />}
    </div>
  );
}

export default App;
