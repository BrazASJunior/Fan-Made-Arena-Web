import { BookOpen, Compass, Cpu, Database, Globe2, Scale, Sparkles, Swords, Users } from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import { loadAdventureBestWave, loadAdventureRun } from '../../engine/adventure';
import { resolveAssetUrl } from '../../utils/assets';

export type AppScreen =
  | 'home'
  | 'select'
  | 'adventure'
  | 'battle'
  | 'database'
  | 'forge'
  | 'balancing'
  | 'encyclopedia';

interface HomeScreenProps {
  onNavigate: (screen: AppScreen, modeHint?: 'ai' | 'hotseat' | 'online') => void;
  onOpenDbSettings: () => void;
}

export function HomeScreen({ onNavigate, onOpenDbSettings }: HomeScreenProps) {
  const { db, config } = useDatabase();
  const activeAdventure = loadAdventureRun();
  const bestAdventureWave = loadAdventureBestWave();

  return (
    <div className="relative min-h-[calc(100vh-56px)] overflow-hidden">
      {/* Subtle atmospheric backdrop */}
      <div
        className="pointer-events-none absolute inset-0 bg-cover bg-center opacity-15"
        style={{ backgroundImage: `url('${resolveAssetUrl('assets/images/backgrounds/RedVsBlue.jpg')}')` }}
      />
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-slate-950/70 via-slate-950/85 to-slate-950" />

      <div className="relative mx-auto flex max-w-6xl flex-col items-center px-4 py-12 text-center">
        <img
          src={resolveAssetUrl('assets/images/Tittle.png')}
          alt="Fan-Made Arena"
          fetchPriority="high"
          className="mb-4 h-28 w-auto drop-shadow-[0_0_24px_rgba(245,158,11,0.35)] sm:h-36"
        />
        <h1 className="bg-gradient-to-r from-amber-200 via-amber-400 to-orange-400 bg-clip-text text-4xl font-black tracking-tight text-transparent sm:text-5xl">
          FAN-MADE ARENA
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-slate-300 sm:text-base">
          Craft custom heroes, design reactive trigger combos, sync your roster with Grist or Supabase, and battle friends online directly from GitHub Pages.
        </p>

        <div className="mt-4 flex flex-wrap items-center justify-center gap-2 text-xs text-slate-400">
          <span className="rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1">
            {db.heroes.length} Heroes
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1">
            {db.skills.length} Skills
          </span>
          <span className="rounded-full border border-slate-700 bg-slate-900/80 px-3 py-1">
            {db.buffs.length + db.barriers.length + db.items.length + db.fields.length} Elements
          </span>
          <span className="rounded-full border border-amber-500/40 bg-amber-500/10 px-3 py-1 text-amber-300">
            DB: {config.mode.toUpperCase()}
          </span>
        </div>

        {/* Primary Play Cards */}
        <div className="mt-10 grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <button
            onClick={() => onNavigate('adventure')}
            className="group flex flex-col items-start rounded-2xl border border-emerald-500/45 bg-gradient-to-br from-emerald-950/35 to-slate-900/90 p-5 text-left shadow-lg transition hover:-translate-y-0.5 hover:border-emerald-400"
          >
            <div className="mb-3 flex w-full items-center justify-between gap-2">
              <div className="rounded-xl bg-emerald-500/20 p-2.5 text-emerald-300 transition group-hover:bg-emerald-500 group-hover:text-slate-950">
                <Compass className="h-6 w-6" />
              </div>
              {activeAdventure && activeAdventure.phase !== 'gameover' ? (
                <span className="rounded-full border border-emerald-400/50 bg-emerald-500/20 px-2.5 py-0.5 text-[10px] font-bold text-emerald-200">
                  Resume Wave {activeAdventure.wave}
                </span>
              ) : bestAdventureWave > 0 ? (
                <span className="rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-bold text-amber-200">
                  Best: {bestAdventureWave} Wins
                </span>
              ) : (
                <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-bold text-emerald-300">
                  ROGUELIKE
                </span>
              )}
            </div>
            <h2 className="text-lg font-bold text-white">Endless Adventure</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Battle escalating waves, draft ranked talents &amp; recruits after each fight, and swap persistent gear across your party.
            </p>
          </button>

          <button
            onClick={() => onNavigate('select', 'ai')}
            className="group flex flex-col items-start rounded-2xl border border-amber-500/40 bg-slate-900/85 p-5 text-left shadow-lg transition hover:-translate-y-0.5 hover:border-amber-400 hover:bg-slate-900"
          >
            <div className="mb-3 rounded-xl bg-amber-500/20 p-2.5 text-amber-300 group-hover:bg-amber-500 group-hover:text-slate-950 transition">
              <Cpu className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-white">Single Player vs AI</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Build a 1–5 hero squad and test your strategies or custom heroes against the tactical AI.
            </p>
          </button>

          <button
            onClick={() => onNavigate('select', 'online')}
            className="group flex flex-col items-start rounded-2xl border border-indigo-500/40 bg-slate-900/85 p-5 text-left shadow-lg transition hover:-translate-y-0.5 hover:border-indigo-400 hover:bg-slate-900"
          >
            <div className="mb-3 rounded-xl bg-indigo-500/20 p-2.5 text-indigo-300 group-hover:bg-indigo-500 group-hover:text-white transition">
              <Globe2 className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-white">Online vs Friend</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Share a PeerJS room code — custom heroes and skills automatically sync when the match starts!
            </p>
          </button>

          <button
            onClick={() => onNavigate('select', 'hotseat')}
            className="group flex flex-col items-start rounded-2xl border border-teal-500/40 bg-slate-900/85 p-5 text-left shadow-lg transition hover:-translate-y-0.5 hover:border-teal-400 hover:bg-slate-900"
          >
            <div className="mb-3 rounded-xl bg-teal-500/20 p-2.5 text-teal-300 group-hover:bg-teal-500 group-hover:text-slate-950 transition">
              <Users className="h-6 w-6" />
            </div>
            <h2 className="text-lg font-bold text-white">Local 2P Hotseat</h2>
            <p className="mt-1 text-xs leading-relaxed text-slate-400">
              Draft two squads on the same screen and play turn-by-turn with a friend beside you.
            </p>
          </button>
        </div>

        {/* Forge & Tools Row */}
        <div className="mt-5 grid w-full gap-4 sm:grid-cols-2 lg:grid-cols-5">
          <button
            onClick={() => onNavigate('database')}
            className="flex items-center gap-3.5 rounded-2xl border border-indigo-500/40 bg-indigo-950/25 p-4 text-left transition hover:border-indigo-400 hover:bg-indigo-950/40"
          >
            <div className="rounded-xl bg-indigo-500/20 p-2.5 text-indigo-300">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Database Viewer</div>
              <div className="text-xs text-slate-400">
                Browse Heroes, Skills &amp; Cards
              </div>
            </div>
          </button>

          <button
            onClick={() => onNavigate('forge')}
            className="flex items-center gap-3.5 rounded-2xl border border-emerald-500/40 bg-emerald-950/25 p-4 text-left transition hover:border-emerald-400 hover:bg-emerald-950/40"
          >
            <div className="rounded-xl bg-emerald-500/20 p-2.5 text-emerald-300">
              <Sparkles className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Character Forge</div>
              <div className="text-xs text-slate-400">
                Create Heroes, Skills &amp; Triggers
              </div>
            </div>
          </button>

          <button
            onClick={() => onNavigate('balancing')}
            className="flex items-center gap-3.5 rounded-2xl border border-amber-500/40 bg-amber-950/20 p-4 text-left transition hover:border-amber-400 hover:bg-amber-950/35"
          >
            <div className="rounded-xl bg-amber-500/20 p-2.5 text-amber-300">
              <Scale className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Balancing Center</div>
              <div className="text-xs text-slate-400">
                Tune Presets &amp; Balance Weights
              </div>
            </div>
          </button>

          <button
            onClick={() => onNavigate('encyclopedia')}
            className="flex items-center gap-3.5 rounded-2xl border border-slate-700 bg-slate-900/80 p-4 text-left transition hover:border-slate-500"
          >
            <div className="rounded-xl bg-slate-800 p-2.5 text-amber-300">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Encyclopedia</div>
              <div className="text-xs text-slate-400">
                Denials, Protections &amp; Forces
              </div>
            </div>
          </button>

          <button
            onClick={onOpenDbSettings}
            className="flex items-center gap-3.5 rounded-2xl border border-slate-700 bg-slate-900/80 p-4 text-left transition hover:border-slate-500"
          >
            <div className="rounded-xl bg-slate-800 p-2.5 text-sky-300">
              <Database className="h-5 w-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-white">Database &amp; Sync</div>
              <div className="text-xs text-slate-400">
                Connect Grist or Supabase
              </div>
            </div>
          </button>
        </div>

        <div className="mt-8 flex items-center gap-2 text-xs text-slate-500">
          <Swords className="h-3.5 w-3.5" />
          <span>Fan-Made Arena Web — Custom Heroes, Reactive Triggers &amp; Online Battles</span>
        </div>
      </div>
    </div>
  );
}
