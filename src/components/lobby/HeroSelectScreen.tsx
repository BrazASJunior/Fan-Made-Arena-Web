import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Cpu,
  Globe2,
  Info,
  Minus,
  Play,
  Plus,
  Shuffle,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import { exportHeroBundle, mergeBundleIntoDatabase } from '../../db/bundle';
import { generateRoomCode, PeerSession, type PeerConnectionStatus } from '../../net/peerMultiplayer';
import type { GameDatabase, HeroDef } from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
import { playSfx } from '../../utils/sound';
import { DetailsModal } from '../common/DetailsModal';

export type PlayMode = 'ai' | 'hotseat' | 'online';

export interface MatchLaunchConfig {
  mode: PlayMode;
  seed: number;
  allyHeroIds: string[];
  enemyHeroIds: string[];
  matchDb: GameDatabase;
  localRole?: 'host' | 'guest';
  peerSession?: PeerSession;
  localUsername?: string;
  opponentUsername?: string;
}

interface HeroSelectScreenProps {
  initialMode: PlayMode;
  onLaunchBattle: (cfg: MatchLaunchConfig) => void;
}

export function HeroSelectScreen({ initialMode, onLaunchBattle }: HeroSelectScreenProps) {
  const { db } = useDatabase();
  const [mode, setMode] = useState<PlayMode>(initialMode);
  const [groupSize, setGroupSize] = useState(3);
  const [activeDraftSide, setActiveDraftSide] = useState<'p1' | 'p2'>('p1');
  const [randomEnemies, setRandomEnemies] = useState(true);

  const [p1Squad, setP1Squad] = useState<string[]>(() =>
    db.heroes.slice(0, 3).map((h) => h.id)
  );
  const [p2Squad, setP2Squad] = useState<string[]>(() =>
    db.heroes.slice(0, 3).map((h) => h.id)
  );

  const [inspectHero, setInspectHero] = useState<HeroDef | null>(null);

  // Online PeerJS state
  const [username, setUsername] = useState('Player');
  const [roomInput, setRoomInput] = useState(() => generateRoomCode());
  const [peerStatus, setPeerStatus] = useState<PeerConnectionStatus>('disconnected');
  const [peerDetail, setPeerDetail] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);
  const [localLocked, setLocalLocked] = useState(false);
  const [remoteLocked, setRemoteLocked] = useState<{
    heroIds: string[];
    mergedDb: GameDatabase;
    username?: string;
  } | null>(null);
  const [remoteUsername, setRemoteUsername] = useState('Friend');

  const sessionRef = useRef<PeerSession | null>(null);
  const matchLaunchedRef = useRef(false);
  const remoteMergedDbRef = useRef<GameDatabase | null>(null);
  const remoteUsernameRef = useRef('Friend');

  useEffect(() => {
    return () => {
      // Only close session if user leaves HeroSelect WITHOUT launching a battle
      if (!matchLaunchedRef.current && sessionRef.current) {
        sessionRef.current.close();
        sessionRef.current = null;
      }
    };
  }, []);

  const ensureSize = (arr: string[], size: number): string[] => {
    const next = arr.slice(0, size);
    while (next.length < size) {
      const unused = db.heroes.find((h) => !next.includes(h.id)) ?? db.heroes[0];
      next.push(unused?.id ?? '');
    }
    return next;
  };

  const changeGroupSize = (delta: number) => {
    const nextSize = Math.max(1, Math.min(5, groupSize + delta));
    if (nextSize === groupSize) {
      playSfx('cancel');
      return;
    }
    playSfx('mid');
    setGroupSize(nextSize);
    setP1Squad((prev) => ensureSize(prev, nextSize));
    setP2Squad((prev) => ensureSize(prev, nextSize));
  };

  const activeSquad = activeDraftSide === 'p1' ? p1Squad : p2Squad;
  const setActiveSquad = activeDraftSide === 'p1' ? setP1Squad : setP2Squad;

  const toggleHeroInSquad = (heroId: string) => {
    playSfx('pop');
    setActiveSquad((prev) => {
      const sized = ensureSize(prev, groupSize);
      const existingIdx = sized.indexOf(heroId);
      if (existingIdx >= 0) {
        // Rotate or keep if only 1
        return sized;
      }
      // Put in first slot not yet edited or shift
      const copy = [...sized];
      copy.shift();
      copy.push(heroId);
      return copy;
    });
  };

  const assignHeroToSlot = (slotIdx: number, heroId: string) => {
    playSfx('minor');
    setActiveSquad((prev) => {
      const copy = ensureSize(prev, groupSize);
      copy[slotIdx] = heroId;
      return copy;
    });
  };

  const handleStartOffline = () => {
    playSfx('major');
    const allyHeroIds = ensureSize(p1Squad, groupSize);
    let enemyHeroIds: string[];
    if (mode === 'ai' && randomEnemies) {
      enemyHeroIds = Array.from({ length: groupSize }, () => {
        const pick = db.heroes[Math.floor(Math.random() * db.heroes.length)];
        return pick.id;
      });
    } else {
      enemyHeroIds = ensureSize(p2Squad, groupSize);
    }

    onLaunchBattle({
      mode,
      seed: Date.now() >>> 0,
      allyHeroIds,
      enemyHeroIds,
      matchDb: structuredClone(db),
    });
  };

  const startOnlineSession = (role: 'host' | 'guest') => {
    sessionRef.current?.close();
    setLocalLocked(false);
    setRemoteLocked(null);
    const code = role === 'host' ? roomInput || generateRoomCode() : roomInput;
    if (role === 'host') setRoomInput(code);

    const session = new PeerSession(role, code, {
      onStatus: (status, detail) => {
        setPeerStatus(status);
        if (detail) setPeerDetail(detail);
        if (status === 'connected') {
          session.send({ type: 'HELLO', username });
        }
      },
      onMessage: (msg) => {
        if (msg.type === 'HELLO') {
          const name = msg.username || 'Friend';
          remoteUsernameRef.current = name;
          setRemoteUsername(name);
        } else if (msg.type === 'TEAM_SUBMIT') {
          const merged = mergeBundleIntoDatabase(msg.bundle, db);
          remoteMergedDbRef.current = merged;
          setRemoteLocked({ heroIds: msg.heroIds, mergedDb: merged, username: remoteUsernameRef.current });
        } else if (msg.type === 'MATCH_START') {
          if (!sessionRef.current) return;
          matchLaunchedRef.current = true;
          onLaunchBattle({
            mode: 'online',
            seed: msg.seed,
            allyHeroIds: msg.hostHeroIds,
            enemyHeroIds: msg.guestHeroIds,
            matchDb: remoteMergedDbRef.current ?? structuredClone(db),
            localRole: sessionRef.current.role,
            peerSession: sessionRef.current,
            localUsername: username,
            opponentUsername: remoteUsernameRef.current,
          });
        }
      },
    });

    sessionRef.current = session;
    session.start();
  };

  // Host triggers MATCH_START as soon as both players are locked
  useEffect(() => {
    const sess = sessionRef.current;
    if (!sess || sess.role !== 'host' || !localLocked || !remoteLocked || matchLaunchedRef.current) {
      return;
    }
    const hostHeroIds = ensureSize(p1Squad, groupSize);
    const guestHeroIds = remoteLocked.heroIds;
    const seed = (Date.now() ^ Math.floor(Math.random() * 999999)) >>> 0;
    const myBundle = exportHeroBundle(hostHeroIds, db);
    const combinedDb = mergeBundleIntoDatabase(myBundle, remoteLocked.mergedDb);

    sess.send({ type: 'MATCH_START', seed, hostHeroIds, guestHeroIds });
    matchLaunchedRef.current = true;
    playSfx('major');
    onLaunchBattle({
      mode: 'online',
      seed,
      allyHeroIds: hostHeroIds,
      enemyHeroIds: guestHeroIds,
      matchDb: combinedDb,
      localRole: 'host',
      peerSession: sess,
      localUsername: username,
      opponentUsername: remoteUsername,
    });
  }, [localLocked, remoteLocked]);

  const handleLockOnlineSquad = () => {
    const sess = sessionRef.current;
    if (!sess || peerStatus !== 'connected') return;
    const myHeroes = ensureSize(p1Squad, groupSize);
    const bundle = exportHeroBundle(myHeroes, db);
    sess.send({ type: 'TEAM_SUBMIT', heroIds: myHeroes, bundle });
    setLocalLocked(true);
    playSfx('mid');
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-4 pb-12">
      {/* Mode & Squad Size Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-800 bg-slate-900/90 p-4">
        <div className="flex flex-wrap gap-2">
          {(
            [
              ['ai', 'vs AI', Cpu],
              ['online', 'Online vs Friend', Globe2],
              ['hotseat', 'Local 2P Hotseat', Users],
            ] as const
          ).map(([mKey, label, Icon]) => (
            <button
              key={mKey}
              onClick={() => {
                setMode(mKey);
                setActiveDraftSide('p1');
              }}
              className={`flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                mode === mKey
                  ? 'bg-amber-500 text-slate-950 shadow'
                  : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-medium text-slate-400">Squad Size:</span>
          <button
            onClick={() => changeGroupSize(-1)}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-white hover:bg-slate-700"
          >
            <Minus className="h-4 w-4" />
          </button>
          <span className="w-6 text-center text-sm font-black text-amber-300">{groupSize}</span>
          <button
            onClick={() => changeGroupSize(1)}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-white hover:bg-slate-700"
          >
            <Plus className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Online PeerJS Room Panel */}
      {mode === 'online' && (
        <div className="rounded-2xl border border-indigo-500/40 bg-indigo-950/20 p-4">
          <div className="flex flex-wrap items-end gap-3">
            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Your Nickname</label>
              <input
                type="text"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                className="rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs text-white"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] text-slate-400">Room Code</label>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={roomInput}
                  onChange={(e) => setRoomInput(e.target.value.toUpperCase())}
                  className="w-32 rounded-lg border border-slate-700 bg-slate-950 px-3 py-1.5 text-xs font-bold tracking-wider text-amber-300"
                />
                <button
                  type="button"
                  onClick={() => {
                    void navigator.clipboard.writeText(roomInput);
                    setCopiedCode(true);
                    setTimeout(() => setCopiedCode(false), 1800);
                  }}
                  className="rounded-lg border border-slate-700 bg-slate-800 px-2.5 text-xs text-slate-200 hover:bg-slate-700"
                  title="Copy Room Code"
                >
                  {copiedCode ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
                </button>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                const code = generateRoomCode();
                setRoomInput(code);
                startOnlineSession('host');
              }}
              className="rounded-xl bg-indigo-500 px-4 py-2 text-xs font-bold text-white hover:bg-indigo-400"
            >
              Host New Room
            </button>
            <button
              type="button"
              onClick={() => startOnlineSession('guest')}
              className="rounded-xl border border-indigo-400/50 bg-indigo-500/20 px-4 py-2 text-xs font-bold text-indigo-200 hover:bg-indigo-500/30"
            >
              Join Friend's Room
            </button>

            <div className="ml-auto flex items-center gap-2 text-xs">
              {peerStatus === 'connected' ? (
                <span className="flex items-center gap-1.5 rounded-full bg-emerald-500/20 px-3 py-1 font-semibold text-emerald-300">
                  <Wifi className="h-3.5 w-3.5" />
                  Connected to {remoteUsername}
                </span>
              ) : (
                <span className="flex items-center gap-1.5 rounded-full bg-slate-800 px-3 py-1 text-slate-300">
                  <WifiOff className="h-3.5 w-3.5 text-slate-400" />
                  {peerDetail || 'Not connected'}
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Draft Side Switcher (AI custom or Hotseat) */}
      {(mode === 'hotseat' || mode === 'ai') && (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setActiveDraftSide('p1')}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                activeDraftSide === 'p1'
                  ? 'bg-emerald-500 text-slate-950'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {mode === 'hotseat' ? 'Player 1 Squad' : 'Your Squad'}
            </button>
            <button
              onClick={() => {
                setActiveDraftSide('p2');
                if (mode === 'ai') setRandomEnemies(false);
              }}
              className={`rounded-xl px-4 py-2 text-xs font-bold ${
                activeDraftSide === 'p2'
                  ? 'bg-rose-500 text-white'
                  : 'bg-slate-800 text-slate-300'
              }`}
            >
              {mode === 'hotseat' ? 'Player 2 Squad' : 'Enemy Squad'}
            </button>
          </div>

          {mode === 'ai' && (
            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={randomEnemies}
                onChange={(e) => setRandomEnemies(e.target.checked)}
                className="rounded border-slate-600 bg-slate-900 text-amber-500"
              />
              <Shuffle className="h-3.5 w-3.5 text-amber-400" />
              Randomize AI Enemy Squad
            </label>
          )}
        </div>
      )}

      {/* Selected Squad Slots */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 p-4">
        <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
          {activeDraftSide === 'p1' ? 'Squad Slots' : 'Opponent Slots'} (Pick from roster below)
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
          {ensureSize(activeSquad, groupSize).map((heroId, idx) => {
            const hero = db.heroes.find((h) => h.id === heroId) ?? db.heroes[0];
            return (
              <div
                key={idx}
                className="flex flex-col items-center rounded-xl border border-amber-500/40 bg-slate-950/80 p-3 text-center"
              >
                <img
                  src={resolveAssetUrl(hero?.icon)}
                  alt={hero?.name}
                  className="h-16 w-16 rounded-xl object-cover shadow"
                />
                <div className="mt-2 w-full">
                  <select
                    value={heroId}
                    onChange={(e) => assignHeroToSlot(idx, e.target.value)}
                    className="w-full rounded-lg border border-slate-700 bg-slate-900 px-2 py-1 text-xs font-bold text-white"
                  >
                    {db.heroes.map((h) => (
                      <option key={h.id} value={h.id}>
                        {h.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Hero Roster Grid */}
      <div>
        <h3 className="mb-3 text-sm font-bold text-white">
          Available Roster ({db.heroes.length} Heroes — Click to Draft, or Inspect Kit)
        </h3>
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {db.heroes.map((hero) => {
            const univ = db.universes.find((u) => u.id === hero.universeId);
            const inSquad = ensureSize(activeSquad, groupSize).includes(hero.id);
            return (
              <div
                key={hero.id}
                onClick={() => toggleHeroInSquad(hero.id)}
                className={`group relative cursor-pointer rounded-2xl border p-3.5 transition ${
                  inSquad
                    ? 'border-amber-400 bg-amber-500/10 shadow-lg'
                    : 'border-slate-800 bg-slate-900/80 hover:border-slate-600'
                }`}
              >
                <div className="flex items-start gap-3">
                  <img
                    src={resolveAssetUrl(hero.icon)}
                    alt={hero.name}
                    className="h-16 w-16 shrink-0 rounded-xl border border-slate-700 object-cover"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="truncate text-sm font-bold text-white">{hero.name}</div>
                    <div className="truncate text-[11px] text-amber-300">{hero.title}</div>
                    <div className="mt-1 flex items-center gap-1.5 text-[10px] text-slate-400">
                      {univ && (
                        <img src={resolveAssetUrl(univ.icon)} alt={univ.name} className="h-3.5 w-3.5 rounded-full object-cover" />
                      )}
                      <span className="truncate">{univ?.name ?? 'Unknown'}</span>
                    </div>
                  </div>
                </div>

                <p className="mt-2.5 line-clamp-2 text-[11px] leading-relaxed text-slate-400">
                  {hero.text}
                </p>

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setInspectHero(hero);
                  }}
                  className="mt-3 flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-700 bg-slate-950/70 py-1.5 text-[11px] font-semibold text-slate-300 hover:border-amber-400 hover:text-amber-300"
                >
                  <Info className="h-3.5 w-3.5" />
                  Inspect Kit & Lore
                </button>
              </div>
            );
          })}
        </div>
      </div>

      {/* Launch Button */}
      <div className="flex justify-end">
        {mode !== 'online' ? (
          <button
            onClick={handleStartOffline}
            className="flex items-center gap-2 rounded-2xl bg-gradient-to-r from-amber-500 to-orange-500 px-7 py-3.5 text-sm font-black text-slate-950 shadow-xl transition hover:scale-[1.02]"
          >
            <Play className="h-5 w-5" />
            START BATTLE
          </button>
        ) : (
          <div className="flex items-center gap-3">
            {remoteLocked && (
              <span className="rounded-xl bg-emerald-500/20 px-3 py-2 text-xs font-semibold text-emerald-300">
                {remoteUsername} is Ready!
              </span>
            )}
            <button
              disabled={peerStatus !== 'connected' || localLocked}
              onClick={handleLockOnlineSquad}
              className="flex items-center gap-2 rounded-2xl bg-indigo-500 px-7 py-3.5 text-sm font-black text-white shadow-xl transition hover:bg-indigo-400 disabled:opacity-40"
            >
              <Play className="h-5 w-5" />
              {localLocked ? 'Waiting for Friend...' : 'LOCK SQUAD & READY'}
            </button>
          </div>
        )}
      </div>

      {inspectHero && (
        <DetailsModal hero={inspectHero} db={db} onClose={() => setInspectHero(null)} />
      )}
    </div>
  );
}
