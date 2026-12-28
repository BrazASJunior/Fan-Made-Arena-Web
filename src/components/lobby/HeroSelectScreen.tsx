import { useEffect, useRef, useState } from 'react';
import {
  ArrowLeftRight,
  Check,
  Copy,
  Cpu,
  Globe2,
  Info,
  Minus,
  Package,
  Play,
  Plus,
  Shuffle,
  Sparkles,
  Trash2,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useDatabase } from '../../context/DatabaseContext';
import { exportHeroBundle, mergeBundleIntoDatabase } from '../../db/bundle';
import { describeElement } from '../../engine/describe';
import {
  ITEM_SLOT_TYPE_META,
  allocateAiItems,
  canEquipItem,
  getEquippedSlotUsage,
  getHeroMaxItemSlots,
  getItemSlotCost,
  isItemEquippable,
  pruneHeroEquipment,
  transferOrSwapItem,
} from '../../engine/items';
import {
  TALENT_RARITY_META,
  allocateAiTalents,
  compileMatchDatabaseWithTalents,
  describeTalent,
  evaluateTalentAvailability,
  evaluateTalentBalanceDelta,
  getAllocationsPointCost,
  formatTalentMaxRank,
  getEffectiveRarityAtRank,
  getEligibleTalentsForHero,
  getTalentInitialCost,
  getTalentMaxRank,
  isTalentUniversal,
  pruneInvalidTalentAllocations,
} from '../../engine/talents';
import { generateRoomCode, PeerSession, type PeerConnectionStatus } from '../../net/peerMultiplayer';
import type {
  AdventureEncounterTier,
  GameDatabase,
  HeroDef,
  HeroTalentAllocation,
  PersistentHeroModifiers,
} from '../../types/game';
import { resolveAssetUrl } from '../../utils/assets';
import { playSfx } from '../../utils/sound';
import { DetailsModal } from '../common/DetailsModal';
import { SearchableSelect } from '../common/SearchableSelect';

export type PlayMode = 'ai' | 'hotseat' | 'online';

export interface MatchLaunchConfig {
  mode: PlayMode;
  seed: number;
  allyHeroIds: string[];
  enemyHeroIds: string[];
  allyItems?: string[][];
  enemyItems?: string[][];
  allyPersistentMods?: Array<PersistentHeroModifiers | undefined>;
  enemyPersistentMods?: Array<PersistentHeroModifiers | undefined>;
  matchDb: GameDatabase;
  adventureMeta?: {
    wave: number;
    tier: AdventureEncounterTier;
    title: string;
  };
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

  const [talentBudget, setTalentBudget] = useState<number>(3);
  const [gearEnabled, setGearEnabled] = useState<boolean>(true);
  const [p1Talents, setP1Talents] = useState<HeroTalentAllocation[][]>([]);
  const [p2Talents, setP2Talents] = useState<HeroTalentAllocation[][]>([]);
  const [p1Items, setP1Items] = useState<string[][]>(() => {
    try {
      const saved = localStorage.getItem('fma_squad_equipment_v1');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed)) return parsed;
      }
    } catch {
      // Ignore storage errors
    }
    return db.heroes.slice(0, 3).map((h) => [...(h.defaultItemIds ?? [])]);
  });
  const [p2Items, setP2Items] = useState<string[][]>(() =>
    db.heroes.slice(0, 3).map((h) => [...(h.defaultItemIds ?? [])])
  );
  const [editingTalentSlot, setEditingTalentSlot] = useState<number | null>(null);
  const [editingItemSlot, setEditingItemSlot] = useState<number | null>(null);
  const [itemSwapNotice, setItemSwapNotice] = useState<string | null>(null);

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
    talents?: HeroTalentAllocation[][];
    items?: string[][];
    mergedDb: GameDatabase;
    username?: string;
  } | null>(null);
  const [remoteUsername, setRemoteUsername] = useState('Friend');

  useEffect(() => {
    try {
      localStorage.setItem('fma_squad_equipment_v1', JSON.stringify(p1Items));
    } catch {
      // Ignore storage errors
    }
  }, [p1Items]);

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
  const activeSideTalents = activeDraftSide === 'p1' ? p1Talents : p2Talents;
  const setActiveSideTalents = activeDraftSide === 'p1' ? setP1Talents : setP2Talents;
  const activeSideItems = activeDraftSide === 'p1' ? p1Items : p2Items;
  const setActiveSideItems = activeDraftSide === 'p1' ? setP1Items : setP2Items;

  const trimAllocationsToBudget = (
    allocs: HeroTalentAllocation[],
    budget: number
  ): HeroTalentAllocation[] => pruneInvalidTalentAllocations(allocs, budget, db);

  const countSpentPoints = (allocs: HeroTalentAllocation[] = []): number =>
    getAllocationsPointCost(allocs, db);

  const adjustSlotTalentRank = (slotIdx: number, talentId: string, delta: -1 | 1) => {
    playSfx('minor');
    const tal = (db.talents ?? []).find((t) => t.id === talentId);
    if (!tal) return;
    setActiveSideTalents((prev) => {
      const nextAll = [...prev];
      const slotList = trimAllocationsToBudget(nextAll[slotIdx] ?? [], talentBudget);
      const existing = slotList.find((a) => a.talentId === talentId);
      const curRank = existing?.rank ?? 0;

      if (delta > 0) {
        const avail = evaluateTalentAvailability(tal, slotList, talentBudget, db);
        if (!avail.canIncrease) return prev;
        if (existing) {
          nextAll[slotIdx] = slotList.map((a) =>
            a.talentId === talentId ? { ...a, rank: curRank + 1 } : a
          );
        } else {
          nextAll[slotIdx] = [...slotList, { talentId, rank: 1 }];
        }
      } else {
        if (curRank <= 0) return prev;
        const reduced = slotList
          .map((a) => (a.talentId === talentId ? { ...a, rank: curRank - 1 } : a))
          .filter((a) => a.rank > 0);
        nextAll[slotIdx] = pruneInvalidTalentAllocations(reduced, talentBudget, db);
      }
      return nextAll;
    });
  };

  const toggleHeroInSquad = (heroId: string) => {
    playSfx('pop');
    const sizedBefore = ensureSize(activeSquad, groupSize);
    if (sizedBefore.includes(heroId)) return;
    setActiveSquad((prev) => {
      const sized = ensureSize(prev, groupSize);
      const copy = [...sized];
      copy.shift();
      copy.push(heroId);
      return copy;
    });
    setActiveSideTalents((prev) => {
      const sized = Array.from({ length: groupSize }, (_, i) => prev[i] ?? []);
      sized.shift();
      sized.push([]);
      return sized;
    });
    setActiveSideItems((prev) => {
      const hero = db.heroes.find((h) => h.id === heroId);
      const sized = Array.from({ length: groupSize }, (_, i) => prev[i] ?? []);
      sized.shift();
      sized.push([...(hero?.defaultItemIds ?? [])]);
      return sized;
    });
  };

  const assignHeroToSlot = (slotIdx: number, heroId: string) => {
    playSfx('minor');
    setActiveSquad((prev) => {
      const copy = ensureSize(prev, groupSize);
      copy[slotIdx] = heroId;
      return copy;
    });
    setActiveSideTalents((prev) => {
      const copy = [...prev];
      copy[slotIdx] = [];
      return copy;
    });
    setActiveSideItems((prev) => {
      const hero = db.heroes.find((h) => h.id === heroId);
      const copy = [...prev];
      copy[slotIdx] = [...(hero?.defaultItemIds ?? [])];
      return copy;
    });
  };

  const resolveSquadItems = (heroIds: string[], sideItems: string[][]): string[][] => {
    if (!gearEnabled) return heroIds.map(() => []);
    const takenUnique: string[] = [];
    return heroIds.map((hId, idx) => {
      const hero = db.heroes.find((h) => h.id === hId);
      if (!hero) return [];
      const raw = sideItems[idx] ?? hero.defaultItemIds ?? [];
      const pruned = pruneHeroEquipment(hero, raw, db, takenUnique);
      for (const id of pruned) {
        const it = db.items.find((x) => x.id === id);
        if (it?.unique) takenUnique.push(id);
      }
      return pruned;
    });
  };

  const handleStartOffline = () => {
    playSfx('major');
    const seed = Date.now() >>> 0;
    const allyHeroIds = ensureSize(p1Squad, groupSize);
    const allyTalents = allyHeroIds.map((_, idx) =>
      trimAllocationsToBudget(p1Talents[idx] ?? [], talentBudget)
    );
    const allyItems = resolveSquadItems(allyHeroIds, p1Items);

    let enemyHeroIds: string[];
    let enemyTalents: HeroTalentAllocation[][];
    let enemyItems: string[][];
    if (mode === 'ai' && randomEnemies) {
      enemyHeroIds = Array.from({ length: groupSize }, () => {
        const pick = db.heroes[Math.floor(Math.random() * db.heroes.length)];
        return pick.id;
      });
      enemyTalents = enemyHeroIds.map((hId, idx) =>
        allocateAiTalents(hId, talentBudget, db, seed + idx * 17)
      );
      const avgGearCount = gearEnabled
        ? Math.round(allyItems.reduce((s, list) => s + list.length, 0) / Math.max(1, allyItems.length))
        : 0;
      const aiUniqueTaken: string[] = [];
      enemyItems = enemyHeroIds.map((hId, idx) => {
        const picked = allocateAiItems(hId, avgGearCount, db, seed + idx * 31, aiUniqueTaken);
        for (const id of picked) {
          if (db.items.find((x) => x.id === id)?.unique) aiUniqueTaken.push(id);
        }
        return picked;
      });
    } else {
      enemyHeroIds = ensureSize(p2Squad, groupSize);
      enemyTalents = enemyHeroIds.map((_, idx) =>
        trimAllocationsToBudget(p2Talents[idx] ?? [], talentBudget)
      );
      enemyItems = resolveSquadItems(enemyHeroIds, p2Items);
    }

    const compiled = compileMatchDatabaseWithTalents(
      allyHeroIds,
      enemyHeroIds,
      allyTalents,
      enemyTalents,
      db
    );

    onLaunchBattle({
      mode,
      seed,
      allyHeroIds: compiled.allyHeroIds,
      enemyHeroIds: compiled.enemyHeroIds,
      allyItems,
      enemyItems,
      matchDb: compiled.matchDb,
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
          setRemoteLocked({
            heroIds: msg.heroIds,
            talents: msg.talents,
            items: msg.items,
            mergedDb: merged,
            username: remoteUsernameRef.current,
          });
        } else if (msg.type === 'MATCH_START') {
          if (!sessionRef.current) return;
          matchLaunchedRef.current = true;
          const baseDb = remoteMergedDbRef.current ?? structuredClone(db);
          const compiled = compileMatchDatabaseWithTalents(
            msg.hostHeroIds,
            msg.guestHeroIds,
            msg.hostTalents ?? [],
            msg.guestTalents ?? [],
            baseDb
          );
          onLaunchBattle({
            mode: 'online',
            seed: msg.seed,
            allyHeroIds: compiled.allyHeroIds,
            enemyHeroIds: compiled.enemyHeroIds,
            allyItems: msg.hostItems,
            enemyItems: msg.guestItems,
            matchDb: compiled.matchDb,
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
    const hostTalents = hostHeroIds.map((_, idx) =>
      trimAllocationsToBudget(p1Talents[idx] ?? [], talentBudget)
    );
    const hostItems = resolveSquadItems(hostHeroIds, p1Items);
    const guestHeroIds = remoteLocked.heroIds;
    const guestTalents = remoteLocked.talents ?? [];
    const guestItems = remoteLocked.items ?? [];
    const seed = (Date.now() ^ Math.floor(Math.random() * 999999)) >>> 0;
    const hostTalentIds = hostTalents.flatMap((l) => l.map((a) => a.talentId));
    const hostItemIds = hostItems.flatMap((l) => l);
    const myBundle = exportHeroBundle(hostHeroIds, db, hostTalentIds, hostItemIds);
    const combinedDb = mergeBundleIntoDatabase(myBundle, remoteLocked.mergedDb);
    const compiled = compileMatchDatabaseWithTalents(
      hostHeroIds,
      guestHeroIds,
      hostTalents,
      guestTalents,
      combinedDb
    );

    sess.send({
      type: 'MATCH_START',
      seed,
      hostHeroIds,
      guestHeroIds,
      hostTalents,
      guestTalents,
      hostItems,
      guestItems,
    });
    matchLaunchedRef.current = true;
    playSfx('major');
    onLaunchBattle({
      mode: 'online',
      seed,
      allyHeroIds: compiled.allyHeroIds,
      enemyHeroIds: compiled.enemyHeroIds,
      allyItems: hostItems,
      enemyItems: guestItems,
      matchDb: compiled.matchDb,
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
    const myTalents = myHeroes.map((_, idx) =>
      trimAllocationsToBudget(p1Talents[idx] ?? [], talentBudget)
    );
    const myItems = resolveSquadItems(myHeroes, p1Items);
    const talentIds = myTalents.flatMap((l) => l.map((a) => a.talentId));
    const itemIds = myItems.flatMap((l) => l);
    const bundle = exportHeroBundle(myHeroes, db, talentIds, itemIds);
    sess.send({
      type: 'TEAM_SUBMIT',
      heroIds: myHeroes,
      bundle,
      talents: myTalents,
      items: myItems,
    });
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

        <div className="flex flex-wrap items-center gap-4">
          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-400">Talents / Hero:</span>
            <div className="flex rounded-lg border border-slate-700 bg-slate-950 p-0.5 text-[11px]">
              {[0, 1, 3, 5, 8, 10].map((pts) => (
                <button
                  key={pts}
                  type="button"
                  onClick={() => {
                    setTalentBudget(pts);
                    if (pts === 0) setEditingTalentSlot(null);
                  }}
                  className={`rounded-md px-2 py-1 font-bold transition ${
                    talentBudget === pts
                      ? 'bg-violet-500 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {pts}
                </button>
              ))}
            </div>
          </div>

          <div className="flex items-center gap-2">
            <span className="text-xs font-medium text-slate-400">Equipment:</span>
            <button
              type="button"
              onClick={() => {
                setGearEnabled((prev) => !prev);
                if (gearEnabled) setEditingItemSlot(null);
              }}
              className={`rounded-lg border px-2.5 py-1 text-[11px] font-bold transition ${
                gearEnabled
                  ? 'border-purple-500/50 bg-purple-500/20 text-purple-200'
                  : 'border-slate-700 bg-slate-950 text-slate-400 hover:text-white'
              }`}
            >
              {gearEnabled ? 'Gear On' : 'Gear Off'}
            </button>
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
                {talentBudget > 0 && (() => {
                  const slotAllocs = trimAllocationsToBudget(
                    activeSideTalents[idx] ?? [],
                    talentBudget
                  );
                  const spent = countSpentPoints(slotAllocs);
                  const isOpen = editingTalentSlot === idx;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingItemSlot(null);
                        setEditingTalentSlot(isOpen ? null : idx);
                      }}
                      className={`mt-2 flex w-full items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                        isOpen
                          ? 'border-violet-400 bg-violet-500 text-white'
                          : 'border-violet-500/40 bg-violet-500/15 text-violet-200 hover:bg-violet-500/25'
                      }`}
                    >
                      <Sparkles className="h-3 w-3" />
                      Talents {spent}/{talentBudget}
                    </button>
                  );
                })()}
                {gearEnabled && hero && (() => {
                  const slotItems = pruneHeroEquipment(hero, activeSideItems[idx] ?? [], db);
                  const used = getEquippedSlotUsage(slotItems, db);
                  const maxSlots = getHeroMaxItemSlots(hero);
                  const isOpen = editingItemSlot === idx;
                  return (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingTalentSlot(null);
                        setEditingItemSlot(isOpen ? null : idx);
                        setItemSwapNotice(null);
                      }}
                      className={`mt-1.5 flex w-full items-center justify-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                        isOpen
                          ? 'border-purple-400 bg-purple-500 text-white'
                          : 'border-purple-500/40 bg-purple-500/15 text-purple-200 hover:bg-purple-500/25'
                      }`}
                    >
                      <Package className="h-3 w-3" />
                      Items {used}/{maxSlots}
                    </button>
                  );
                })()}
              </div>
            );
          })}
        </div>

        {/* Expanded Slot Hero Equipment & Swap Panel */}
        {gearEnabled && editingItemSlot !== null && (() => {
          const sized = ensureSize(activeSquad, groupSize);
          if (editingItemSlot >= sized.length) return null;
          const slotHeroId = sized[editingItemSlot];
          const slotHero = db.heroes.find((h) => h.id === slotHeroId);
          if (!slotHero) return null;
          const normalizedLoadouts = sized.map((hId, i) => {
            const hDef = db.heroes.find((x) => x.id === hId);
            return hDef ? pruneHeroEquipment(hDef, activeSideItems[i] ?? [], db) : [];
          });
          const slotItems = normalizedLoadouts[editingItemSlot] ?? [];
          const used = getEquippedSlotUsage(slotItems, db);
          const maxSlots = getHeroMaxItemSlots(slotHero);
          const otherSquadItems = normalizedLoadouts
            .filter((_, i) => i !== editingItemSlot)
            .flat();
          const equippablePool = db.items.filter((it) => isItemEquippable(it));

          return (
            <div className="mt-4 space-y-3 rounded-xl border border-purple-500/40 bg-slate-950/85 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <Package className="h-4 w-4 text-purple-400" />
                  <span className="text-xs font-bold text-white">
                    {slotHero.name} (Slot #{editingItemSlot + 1}) — Persistent Gear ({used}/{maxSlots} slots)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingItemSlot(null)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>

              {itemSwapNotice && (
                <div className="rounded-lg border border-amber-500/40 bg-amber-950/25 px-3 py-1.5 text-[11px] font-semibold text-amber-200">
                  {itemSwapNotice}
                </div>
              )}

              {slotItems.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-800 px-3 py-3 text-center text-xs text-slate-500">
                  No gear equipped on {slotHero.name}. Equip an item below or swap from a teammate.
                </p>
              ) : (
                <div className="grid gap-2.5 md:grid-cols-2">
                  {slotItems.map((itemId, itemIdx) => {
                    const it = db.items.find((x) => x.id === itemId);
                    if (!it) return null;
                    const ic = it.itemConfig ?? {};
                    const slotMeta = ITEM_SLOT_TYPE_META[ic.slotType ?? 'Any'];
                    const rarMeta = TALENT_RARITY_META[ic.rarity ?? 'common'];
                    return (
                      <div
                        key={`${itemId}_${itemIdx}`}
                        className="flex flex-col justify-between gap-2 rounded-xl border border-purple-400/50 bg-purple-500/10 p-2.5"
                      >
                        <div className="flex items-start gap-2.5">
                          <img
                            src={resolveAssetUrl(it.icon)}
                            alt={it.name}
                            className="h-10 w-10 shrink-0 rounded-lg border border-slate-700 object-cover"
                          />
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-1">
                              <div className="flex flex-wrap items-center gap-1.5">
                                <span className="text-xs font-bold text-white">{it.name}</span>
                                <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${rarMeta.badgeClass}`}>
                                  {rarMeta.label}
                                </span>
                                <span className={`rounded border px-1.5 py-0.5 text-[9px] font-semibold ${slotMeta.badgeClass}`}>
                                  {slotMeta.label} · {getItemSlotCost(it)}sl
                                </span>
                              </div>
                              <button
                                type="button"
                                onClick={() => {
                                  playSfx('minor');
                                  const next = [...normalizedLoadouts];
                                  next[editingItemSlot] = slotItems.filter((_, i) => i !== itemIdx);
                                  setActiveSideItems(next);
                                  setItemSwapNotice(null);
                                }}
                                className="rounded p-1 text-rose-400 hover:bg-rose-500/15"
                                title="Unequip item"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <p className="text-[11px] leading-snug text-slate-300">
                              {describeElement(it, db)}
                            </p>
                          </div>
                        </div>

                        {sized.length > 1 && (
                          <div className="flex flex-wrap items-center gap-1 border-t border-slate-800/70 pt-1.5">
                            <span className="flex items-center gap-1 text-[10px] text-slate-400">
                              <ArrowLeftRight className="h-3 w-3" /> Give / Swap:
                            </span>
                            {sized.map((otherId, otherIdx) => {
                              if (otherIdx === editingItemSlot) return null;
                              const otherHero = db.heroes.find((h) => h.id === otherId);
                              return (
                                <button
                                  key={`${otherId}_${otherIdx}`}
                                  type="button"
                                  onClick={() => {
                                    const res = transferOrSwapItem(
                                      normalizedLoadouts,
                                      editingItemSlot,
                                      itemIdx,
                                      otherIdx,
                                      sized,
                                      db
                                    );
                                    if (res.error) {
                                      playSfx('cancel');
                                      setItemSwapNotice(res.error);
                                      return;
                                    }
                                    playSfx('mid');
                                    setActiveSideItems(res.nextLoadouts);
                                    setItemSwapNotice(
                                      res.swappedWithName
                                        ? `Swapped ${it.name} with #${otherIdx + 1} ${otherHero?.name ?? ''}'s ${res.swappedWithName}.`
                                        : `Moved ${it.name} to #${otherIdx + 1} ${otherHero?.name ?? ''}.`
                                    );
                                  }}
                                  className="rounded border border-slate-700 bg-slate-900 px-1.5 py-0.5 text-[10px] font-semibold text-slate-200 hover:border-purple-400 hover:text-white"
                                >
                                  #{otherIdx + 1} {otherHero?.name ?? 'Ally'}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}

              {equippablePool.length > 0 && (
                <div className="space-y-2 border-t border-slate-800 pt-2.5">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-purple-300">
                      Equip Item:
                    </span>
                    <SearchableSelect
                      className="min-w-[240px] flex-1"
                      value=""
                      onChange={(itemId) => {
                        const it = db.items.find((x) => x.id === itemId);
                        if (!it) return;
                        const check = canEquipItem(slotHero, slotItems, it, db, otherSquadItems);
                        if (!check.ok) {
                          playSfx('cancel');
                          setItemSwapNotice(check.reason ?? 'Cannot equip item.');
                          return;
                        }
                        playSfx('minor');
                        const next = [...normalizedLoadouts];
                        next[editingItemSlot] = [...slotItems, itemId];
                        setActiveSideItems(next);
                        setItemSwapNotice(null);
                      }}
                      options={equippablePool.map((it) => {
                        const chk = canEquipItem(slotHero, slotItems, it, db, otherSquadItems);
                        const uses = it.itemConfig?.usesPerBattle;
                        return {
                          value: it.id,
                          label: it.name,
                          subtitle: `${ITEM_SLOT_TYPE_META[it.itemConfig?.slotType ?? 'Any'].label} · ${getItemSlotCost(it)}sl · ${uses ? `${uses}x/battle` : 'Passive'}${chk.ok ? '' : ` · (${chk.reason})`}`,
                          keywords: it.text,
                        };
                      })}
                      placeholder="+ Search & equip item into slot..."
                      searchPlaceholder="Search gear items..."
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })()}

        {/* Expanded Slot Talent Loadout Panel */}
        {talentBudget > 0 && editingTalentSlot !== null && (() => {
          const sized = ensureSize(activeSquad, groupSize);
          if (editingTalentSlot >= sized.length) return null;
          const slotHeroId = sized[editingTalentSlot];
          const slotHero = db.heroes.find((h) => h.id === slotHeroId);
          if (!slotHero) return null;
          const eligible = getEligibleTalentsForHero(slotHero.id, db).filter(
            (t) => !t.progressionOnly
          );
          const slotAllocs = trimAllocationsToBudget(
            activeSideTalents[editingTalentSlot] ?? [],
            talentBudget
          );
          const spent = countSpentPoints(slotAllocs);

          return (
            <div className="mt-4 space-y-3 rounded-xl border border-violet-500/40 bg-slate-950/85 p-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-2">
                <div className="flex items-center gap-2">
                  <Sparkles className="h-4 w-4 text-violet-400" />
                  <span className="text-xs font-bold text-white">
                    {slotHero.name} (Slot #{editingTalentSlot + 1}) — Talent Loadout ({spent}/{talentBudget} pts)
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingTalentSlot(null)}
                  className="text-xs text-slate-400 hover:text-white"
                >
                  Close
                </button>
              </div>

              {eligible.length === 0 ? (
                <p className="text-xs text-slate-500">
                  No talents available for {slotHero.name}. Create one in the Character Forge!
                </p>
              ) : (
                <div className="grid gap-2.5 md:grid-cols-2">
                  {eligible.map((tal) => {
                    const rank = slotAllocs.find((a) => a.talentId === tal.id)?.rank ?? 0;
                    const maxR = getTalentMaxRank(tal);
                    const maxRLabel = formatTalentMaxRank(tal);
                    const avail = evaluateTalentAvailability(tal, slotAllocs, talentBudget, db);
                    const effRarity = getEffectiveRarityAtRank(tal.tier, Math.max(1, rank));
                    const rarityMeta = TALENT_RARITY_META[effRarity];
                    const delta = evaluateTalentBalanceDelta(tal, Math.max(1, rank), db, slotHero).score;
                    const locked =
                      avail.blockedBy.length > 0 || avail.lockedByPrereqs.length > 0;
                    const lockTooltip =
                      avail.blockedBy.length > 0
                        ? `Blocked by: ${avail.blockedBy.map((b) => b.talentName).join(', ')}`
                        : avail.lockedByPrereqs.length > 0
                          ? `Requires: ${avail.lockedByPrereqs
                              .map((r) => `${r.talentName} R${r.requiredRank}`)
                              .join(', ')}`
                          : rank >= maxR
                            ? 'Max rank reached'
                            : spent + avail.nextRankCost > talentBudget
                              ? `Needs ${avail.nextRankCost} pt${avail.nextRankCost === 1 ? '' : 's'} (${Math.max(0, talentBudget - spent)} left)`
                              : undefined;
                    const initCost = getTalentInitialCost(tal.tier ?? 'common');
                    const costChip =
                      rank >= maxR
                        ? 'MAX'
                        : tal.isInfinity
                          ? '+1pt / stack'
                          : rank === 0
                            ? `Unlock ${initCost}pt`
                            : 'Next +1pt';
                    const scopeLabel = tal.isInfinity
                      ? '∞'
                      : isTalentUniversal(tal)
                        ? (tal.slotRequirements?.length ?? 0) > 0
                          ? 'Slot'
                          : 'Univ'
                        : (tal.requiredTags?.length ?? 0) > 0
                          ? 'Tag'
                          : 'Hero';

                    return (
                      <div
                        key={tal.id}
                        className={`flex items-start gap-2.5 rounded-xl border p-2.5 transition ${
                          rank > 0
                            ? 'border-violet-400 bg-violet-500/15'
                            : locked
                              ? 'border-slate-800/70 bg-slate-900/40 opacity-65'
                              : 'border-slate-800 bg-slate-900/70'
                        }`}
                      >
                        <img
                          src={resolveAssetUrl(tal.icon)}
                          alt={tal.name}
                          className="h-10 w-10 shrink-0 rounded-lg border border-slate-700 object-cover"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          <div className="flex flex-wrap items-center justify-between gap-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="text-xs font-bold text-white">{tal.name}</span>
                              <span className={`rounded border px-1.5 py-0.5 text-[9px] font-bold uppercase ${rarityMeta.badgeClass}`}>
                                {rarityMeta.label}
                              </span>
                              <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-slate-300">
                                {scopeLabel}
                              </span>
                              <span
                                className={`rounded border px-1.5 py-0.5 text-[9px] font-bold ${
                                  rank >= maxR
                                    ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-300'
                                    : rank === 0 && spent + initCost > talentBudget
                                      ? 'border-rose-500/40 bg-rose-500/15 text-rose-300'
                                      : 'border-violet-500/40 bg-violet-500/15 text-violet-200'
                                }`}
                              >
                                {costChip}
                              </span>
                              <span className="font-mono text-[10px] text-amber-300">
                                {delta >= 0 ? `+${delta}` : delta} bal
                              </span>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                disabled={rank <= 0}
                                onClick={() =>
                                  adjustSlotTalentRank(editingTalentSlot, tal.id, -1)
                                }
                                className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-xs font-bold text-white disabled:opacity-30"
                              >
                                -
                              </button>
                              <span className="min-w-[34px] text-center font-mono text-[11px] font-bold text-violet-200">
                                {rank}/{maxRLabel}
                              </span>
                              <button
                                type="button"
                                disabled={!avail.canIncrease}
                                title={lockTooltip}
                                onClick={() =>
                                  adjustSlotTalentRank(editingTalentSlot, tal.id, 1)
                                }
                                className="rounded border border-slate-700 bg-slate-950 px-1.5 py-0.5 text-xs font-bold text-white disabled:opacity-30"
                              >
                                +
                              </button>
                            </div>
                          </div>
                          {avail.lockedByPrereqs.length > 0 && (
                            <div className="text-[10px] font-semibold text-amber-300">
                              Requires:{' '}
                              {avail.lockedByPrereqs
                                .map((r) => `${r.talentName} R${r.requiredRank}`)
                                .join(', ')}
                            </div>
                          )}
                          {avail.blockedBy.length > 0 && (
                            <div className="text-[10px] font-semibold text-rose-300">
                              Blocked by: {avail.blockedBy.map((b) => b.talentName).join(', ')}
                            </div>
                          )}
                          <p className="text-[11px] leading-snug text-slate-300">
                            {describeTalent(tal, db, Math.max(1, rank))}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })()}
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
