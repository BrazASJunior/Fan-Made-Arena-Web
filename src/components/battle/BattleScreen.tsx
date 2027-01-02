import { useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Clock,
  Crosshair,
  FastForward,
  Flame,
  Info,
  Pause,
  Play,
  RotateCcw,
  ScrollText,
  Shield,
  SkipForward,
  Swords,
  Trophy,
  Volume2,
  VolumeX,
} from 'lucide-react';
import {
  advanceAtbUntilNextHumanTurn,
  ATB_THRESHOLD,
  createBattleState,
  extractAllyPersistentUpdates,
  formatPersistentDeltaSummary,
  previewAtbTimeline,
  submitActionOrder,
} from '../../engine/battleEngine';
import { clampDecisionForSkill, resolveRuntimeDecisionChoices } from '../../engine/decisions';
import { describeSkillOrTrait } from '../../engine/describe';
import { ALL_DENIALS, ALL_PROTECTIONS, SKILL_SLOT_META } from '../../engine/taxonomy';
import type {
  ActiveElementInstance,
  AdventurePersistentUpdate,
  BattleCharacter,
  BattleSnapshot,
  BattleState,
  BattleStep,
  EntityRef,
  PlayerOrder,
  TeamSide,
} from '../../types/game';
import { isSfxMuted, playSfx, setSfxMuted } from '../../utils/sound';
import { AssetImg } from '../common/AssetImg';
import { DetailsModal } from '../common/DetailsModal';
import { ModalDialog } from '../common/ModalDialog';
import { BattleStatsModal } from './BattleStatsModal';
import { CharacterBattleInfoModal } from './CharacterBattleInfoModal';
import type { MatchLaunchConfig } from '../lobby/HeroSelectScreen';

interface BattleScreenProps {
  config: MatchLaunchConfig;
  onExit: () => void;
  onAdventureResult?: (result: {
    outcome: 'victory' | 'defeat';
    turns: number;
    persistentUpdates?: AdventurePersistentUpdate[];
  }) => void;
}

const SPEED_MS: Record<string, number> = {
  '1x': 900,
  '2x': 450,
  '4x': 180,
  Instant: 0,
};

const BATTLE_SPEED_STORAGE_KEY = 'fma_battle_speed_v1';
const BATTLE_SHOW_LOG_STORAGE_KEY = 'fma_battle_show_log_v1';

function loadSavedBattleSpeed(): keyof typeof SPEED_MS {
  try {
    const saved = localStorage.getItem(BATTLE_SPEED_STORAGE_KEY);
    if (saved && saved in SPEED_MS) return saved as keyof typeof SPEED_MS;
  } catch {
    // Ignore storage errors
  }
  return '2x';
}

function loadSavedShowLog(): boolean {
  try {
    const saved = localStorage.getItem(BATTLE_SHOW_LOG_STORAGE_KEY);
    if (saved === 'false') return false;
    if (saved === 'true') return true;
  } catch {
    // Ignore storage errors
  }
  return true;
}

function LifeBar({ current, max }: { current: number; max: number }) {
  const safeMax = Math.max(1, max);
  const pct = Math.max(0, Math.min(100, (current / safeMax) * 100));
  const extraTiers = Math.max(0, Math.floor((max - 1) / 100));
  const barColor =
    pct > 55 ? 'bg-emerald-500' : pct > 25 ? 'bg-amber-500' : 'bg-rose-500';

  return (
    <div className="space-y-0.5">
      <div className="flex items-center justify-between text-[11px] font-bold">
        <span className="text-slate-200">
          {current} / {max} HP
        </span>
        {extraTiers > 0 && (
          <span className="rounded bg-amber-500/20 px-1.5 text-[10px] text-amber-300">
            Tier {extraTiers + 1}
          </span>
        )}
      </div>
      <div className="h-2.5 w-full overflow-hidden rounded-full bg-slate-800 ring-1 ring-slate-700">
        <div className={`h-full transition-all duration-300 ${barColor}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function AtbAndCastBars({ character }: { character: BattleCharacter }) {
  const momPct = Math.max(0, Math.min(100, (character.status.Momentum / ATB_THRESHOLD) * 100));
  const cast = character.activeCast;
  const castPct = cast ? Math.max(0, Math.min(100, (cast.elapsed / Math.max(1, cast.totalCastTime)) * 100)) : 0;

  return (
    <div className="space-y-1">
      <div className="space-y-0.5">
        <div className="flex items-center justify-between text-[10px]">
          <span className="font-semibold text-cyan-300">
            ATB {Math.round(character.status.Momentum)} / {ATB_THRESHOLD}
          </span>
          <span className="font-mono text-slate-400">SPD {character.status.Speed}</span>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
          <div
            className={`h-full transition-all duration-300 ${
              momPct >= 99.9 ? 'bg-amber-400' : 'bg-cyan-400'
            }`}
            style={{ width: `${momPct}%` }}
          />
        </div>
      </div>

      {cast && (
        <div className="rounded-lg border border-violet-500/40 bg-violet-950/35 px-2 py-1">
          <div className="flex items-center justify-between text-[10px] font-bold text-violet-200">
            <span className="truncate">
              Casting {cast.act}: {cast.skillName}
            </span>
            <span className="font-mono text-violet-300">
              {Math.round(cast.elapsed)} / {cast.totalCastTime}
            </span>
          </div>
          <div className="mt-0.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-900">
            <div
              className="h-full bg-gradient-to-r from-violet-500 to-fuchsia-400 transition-all duration-300"
              style={{ width: `${castPct}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );
}

export function BattleScreen({ config, onExit, onAdventureResult }: BattleScreenProps) {
  const db = config.matchDb;

  // Determine which canonical team belongs to the local player's left side
  const myCanonicalTeam: TeamSide =
    config.mode === 'online' && config.localRole === 'guest' ? 'enemies' : 'allies';
  const foeCanonicalTeam: TeamSide = myCanonicalTeam === 'allies' ? 'enemies' : 'allies';

  const stopOpts = useMemo(
    () => ({
      stopForAlliesOnly: config.mode === 'ai',
      stopForAllHeroes: config.mode === 'hotseat' || config.mode === 'online',
    }),
    [config.mode]
  );

  const initialBattle = useMemo(() => {
    const start = createBattleState(config.allyHeroIds, config.enemyHeroIds, db, config.seed, {
      allyItems: config.allyItems,
      enemyItems: config.enemyItems,
      allyPersistentMods: config.allyPersistentMods,
      enemyPersistentMods: config.enemyPersistentMods,
    });
    const advanced = advanceAtbUntilNextHumanTurn(start.state, db, stopOpts);
    return {
      state: advanced.state,
      steps: [...start.steps, ...advanced.steps],
    };
  }, [config.allyHeroIds, config.enemyHeroIds, config.allyItems, config.enemyItems, db, config.seed, stopOpts]);

  const [battleState, setBattleState] = useState<BattleState>(initialBattle.state);

  // Playback queue
  const [stepQueue, setStepQueue] = useState<BattleStep[]>(initialBattle.steps);
  const [cursor, setCursor] = useState(0);
  const [isPlaying, setIsPlaying] = useState(true);
  const [speed, setSpeed] = useState<keyof typeof SPEED_MS>(() => loadSavedBattleSpeed());
  const [muted, setMuted] = useState(() => isSfxMuted());

  // Planning orders
  const [draftOrders, setDraftOrders] = useState<Record<string, PlayerOrder>>({});
  const [aimingForId, setAimingForId] = useState<string | null>(null);

  // Modals / logs
  const [inspectRef, setInspectRef] = useState<{ hero?: ReturnType<typeof db.heroes.find>; ref?: EntityRef } | null>(null);
  const [inspectCombatantId, setInspectCombatantId] = useState<string | null>(null);
  const [showLog, setShowLog] = useState<boolean>(() => loadSavedShowLog());

  useEffect(() => {
    try {
      localStorage.setItem(BATTLE_SPEED_STORAGE_KEY, String(speed));
    } catch {
      // Ignore storage errors
    }
  }, [speed]);

  useEffect(() => {
    try {
      localStorage.setItem(BATTLE_SHOW_LOG_STORAGE_KEY, String(showLog));
    } catch {
      // Ignore storage errors
    }
  }, [showLog]);
  const [showStats, setShowStats] = useState(false);

  const isAnimating = cursor < stepQueue.length;
  const activeStep: BattleStep | undefined = isAnimating
    ? stepQueue[cursor]
    : stepQueue[stepQueue.length - 1];

  const displayedSnapshot: BattleSnapshot = useMemo(() => {
    if (isAnimating && activeStep) return activeStep.snapshot;
    return {
      turn: battleState.turn,
      winner: battleState.winner,
      world: battleState.world,
      awaitingOrderForId: battleState.awaitingOrderForId ?? null,
      characters: battleState.characters,
      allyIds: battleState.livingIds.filter((id) => battleState.characters[id]?.team === 'allies'),
      enemyIds: battleState.livingIds.filter((id) => battleState.characters[id]?.team === 'enemies'),
      activeFields: battleState.activeFields,
      stats: battleState.stats ?? {},
    };
  }, [isAnimating, activeStep, battleState]);

  const activeAwaitingChar =
    battleState.awaitingOrderForId ? battleState.characters[battleState.awaitingOrderForId] : undefined;
  const waitingForRemotePeer =
    config.mode === 'online' &&
    Boolean(activeAwaitingChar) &&
    activeAwaitingChar?.team !== myCanonicalTeam;

  const timelinePreview = useMemo(() => {
    const previewBase: BattleState = {
      ...battleState,
      turn: displayedSnapshot.turn,
      world: displayedSnapshot.world ?? battleState.world,
      characters: displayedSnapshot.characters,
      livingIds: [...displayedSnapshot.allyIds, ...displayedSnapshot.enemyIds],
      activeFields: displayedSnapshot.activeFields,
    };
    return previewAtbTimeline(previewBase, 7);
  }, [battleState, displayedSnapshot]);

  // Step Playback Timer
  useEffect(() => {
    if (!isPlaying || !isAnimating) return;
    const delay = SPEED_MS[speed];
    if (delay === 0) {
      setCursor(stepQueue.length);
      return;
    }
    const timer = setTimeout(() => {
      const nextStep = stepQueue[cursor];
      if (nextStep?.kind === 'death') playSfx('cancel');
      else if (nextStep?.kind === 'victory') playSfx('win');
      else if (nextStep?.kind === 'action') playSfx('mid');
      setCursor((c) => c + 1);
    }, delay);
    return () => clearTimeout(timer);
  }, [isPlaying, isAnimating, cursor, speed, stepQueue]);

  // Initialize default draft orders whenever turn changes or playback finishes
  useEffect(() => {
    if (isAnimating) return;
    setDraftOrders((prev) => {
      const next: Record<string, PlayerOrder> = {};
      for (const id of battleState.livingIds) {
        const ch = battleState.characters[id];
        if (!ch || !ch.alive) continue;
        const existing = prev[id];
        const validAim =
          existing && battleState.characters[existing.aimId]?.alive
            ? existing.aimId
            : battleState.characters[ch.aimId]?.alive
            ? ch.aimId
            : battleState.livingIds.find((oid) => battleState.characters[oid]?.team !== ch.team) ?? id;

        const rawAct = existing?.act ?? ch.act ?? 'Q';
        next[id] = {
          characterInstanceId: id,
          aimId: validAim,
          act: rawAct,
          decision: existing?.decision ?? ch.decision ?? 1,
        };
      }
      return next;
    });
  }, [battleState, isAnimating]);

  // PeerJS incoming single-Hero ATB order listener
  const battleStateRef = useRef(battleState);
  battleStateRef.current = battleState;

  useEffect(() => {
    if (config.mode !== 'online' || !config.peerSession) return;
    config.peerSession.setCallbacks({
      onMessage: (msg) => {
        if (msg.type === 'HERO_ORDER') {
          const cur = battleStateRef.current;
          if (cur.awaitingOrderForId === msg.order.characterInstanceId) {
            const res = submitActionOrder(cur, msg.order, db, stopOpts);
            setBattleState(res.state);
            setStepQueue(res.steps);
            setCursor(0);
            setIsPlaying(true);
          }
        }
      },
    });
  }, [config.mode, config.peerSession, db, stopOpts]);

  const handleFightClick = () => {
    if (isAnimating || battleState.winner || waitingForRemotePeer) return;
    playSfx('major');
    setAimingForId(null);

    const activeId = battleState.awaitingOrderForId;
    if (!activeId) {
      const adv = advanceAtbUntilNextHumanTurn(battleState, db, stopOpts);
      setBattleState(adv.state);
      setStepQueue(adv.steps);
      setCursor(0);
      setIsPlaying(true);
      return;
    }

    const ch = battleState.characters[activeId];
    if (!ch || !ch.alive) return;
    const ord: PlayerOrder = draftOrders[activeId] ?? {
      characterInstanceId: activeId,
      aimId: ch.aimId,
      act: ch.act,
      decision: ch.decision,
    };

    if (config.mode === 'online') {
      config.peerSession?.send({ type: 'HERO_ORDER', order: ord });
    }

    const res = submitActionOrder(battleState, ord, db, stopOpts);
    setBattleState(res.state);
    setStepQueue(res.steps);
    setCursor(0);
    setIsPlaying(true);
  };

  const handleRematch = () => {
    const newSeed = Date.now() >>> 0;
    const start = createBattleState(config.allyHeroIds, config.enemyHeroIds, db, newSeed, {
      allyItems: config.allyItems,
      enemyItems: config.enemyItems,
      allyPersistentMods: config.allyPersistentMods,
      enemyPersistentMods: config.enemyPersistentMods,
    });
    const advanced = advanceAtbUntilNextHumanTurn(start.state, db, stopOpts);
    setBattleState(advanced.state);
    setStepQueue([...start.steps, ...advanced.steps]);
    setCursor(0);
    setIsPlaying(true);
  };

  const allLivingChars = Object.values(displayedSnapshot.characters).filter((c) => c.alive);
  const leftChars = allLivingChars.filter((c) => c.team === myCanonicalTeam);
  const rightChars = allLivingChars.filter((c) => c.team === foeCanonicalTeam);

  const canControlChar = (c: BattleCharacter) =>
    !isAnimating &&
    !battleState.winner &&
    !waitingForRemotePeer &&
    c.alive &&
    c.instanceId === battleState.awaitingOrderForId &&
    (config.mode === 'hotseat' ? true : c.team === myCanonicalTeam);

  const renderCharacterCard = (c: BattleCharacter) => {
    const ord = draftOrders[c.instanceId];
    const aimChar = ord ? displayedSnapshot.characters[ord.aimId] : displayedSnapshot.characters[c.aimId];
    const isCasterFlashing = isAnimating && activeStep?.casterId === c.instanceId;
    const isTargetFlashing = isAnimating && activeStep?.targetId === c.instanceId;
    const isControlled = canControlChar(c);
    const activeSkillId =
      c.kind === 'Hero' && c.heroKit
        ? ord?.act === 'W'
          ? c.heroKit.wSkillId
          : ord?.act === 'E'
          ? c.heroKit.eSkillId
          : ord?.act === 'R'
          ? c.heroKit.rSkillId
          : c.heroKit.qSkillId
        : undefined;
    const activeSkill = activeSkillId ? db.skills.find((s) => s.id === activeSkillId) : undefined;
    const resolvedDecision =
      isControlled && activeSkill
        ? resolveRuntimeDecisionChoices(battleState, c, aimChar ?? c, activeSkill, db)
        : null;
    const currentDecision = resolvedDecision
      ? clampDecisionForSkill(ord?.decision ?? resolvedDecision.defaultDecision, resolvedDecision)
      : 0;

    const totalBarrier = c.barriers.reduce((acc, b) => acc + b.charges, 0);
    const activeDenials = ALL_DENIALS.filter((d) => c.denial[d] > 0);
    const activeProtections = ALL_PROTECTIONS.filter((p) => c.protection[p] > 0);
    const elements: ActiveElementInstance[] = [...c.buffs, ...c.barriers, ...c.items];

    return (
      <div
        key={c.instanceId}
        onClick={() => {
          if (aimingForId) {
            playSfx('pop');
            setDraftOrders((prev) => ({
              ...prev,
              [aimingForId]: {
                ...(prev[aimingForId] ?? {
                  characterInstanceId: aimingForId,
                  aimId: c.instanceId,
                  act: 'Q',
                  decision: 1,
                }),
                aimId: c.instanceId,
              },
            }));
            setAimingForId(null);
          }
        }}
        className={`relative rounded-2xl border bg-slate-900/90 p-3.5 transition ${
          aimingForId
            ? 'cursor-crosshair border-amber-400/80 ring-2 ring-amber-400/30 hover:bg-slate-800'
            : isControlled
            ? 'border-amber-400/80 ring-2 ring-amber-400/30'
            : isCasterFlashing
            ? 'animate-caster-glow border-amber-400'
            : isTargetFlashing
            ? 'animate-target-glow border-rose-500'
            : 'border-slate-800'
        }`}
      >
        {/* Top Row: Portrait + Name + HP */}
        <div className="flex items-start gap-3">
          <div className="relative shrink-0">
            <AssetImg
              src={c.icon}
              alt={c.name}
              className={`h-16 w-16 rounded-xl border object-cover ${
                c.kind === 'Minion' ? 'border-teal-500/60' : 'border-slate-600'
              }`}
            />
            {c.kind === 'Minion' && (
              <span className="absolute -bottom-1 left-1/2 -translate-x-1/2 rounded bg-teal-600 px-1.5 text-[9px] font-bold text-white">
                MINION
              </span>
            )}
          </div>

          <div className="min-w-0 flex-1 space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center gap-1.5">
                <div className="truncate text-sm font-bold text-white">{c.name}</div>
                {isControlled && (
                  <span className="shrink-0 rounded bg-amber-400 px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wide text-slate-950">
                    READY
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={(e) => {
                  e.stopPropagation();
                  setInspectCombatantId(c.instanceId);
                }}
                className="rounded p-1 text-slate-400 hover:bg-slate-800 hover:text-amber-300"
                title="Inspect Live Status & Modifiers"
              >
                <Info className="h-3.5 w-3.5" />
              </button>
            </div>

            <LifeBar current={c.status.Current_Life} max={c.status.Maximum_Life} />

            <AtbAndCastBars character={c} />

            {totalBarrier > 0 && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-cyan-300">
                <Shield className="h-3.5 w-3.5" />
                <span>Barrier: {totalBarrier}</span>
              </div>
            )}
          </div>
        </div>

        {/* Denials & Protections Pills */}
        {(activeDenials.length > 0 || activeProtections.length > 0) && (
          <div className="mt-2.5 flex flex-wrap gap-1">
            {activeDenials.map((d) => (
              <span key={d} className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-rose-300">
                {d} ({c.denial[d]}t)
              </span>
            ))}
            {activeProtections.map((p) => (
              <span key={p} className="rounded bg-sky-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-sky-300">
                {p} ({c.protection[p]}t)
              </span>
            ))}
          </div>
        )}

        {/* Active Buffs / Barriers / Items Tray */}
        {elements.length > 0 && (
          <div className="mt-2.5 flex flex-wrap gap-1.5">
            {elements.map((el) => {
              const isItem = el.category === 'Item';
              const hasFiniteUses =
                isItem && el.maxUsesPerBattle !== undefined && el.maxUsesPerBattle > 0;
              const isSpent = hasFiniteUses && (el.usesRemaining ?? 0) <= 0;
              const titleText = isItem
                ? `${el.name} (Equipped Item${
                    hasFiniteUses
                      ? isSpent
                        ? ' · Spent for this battle — recharges next fight'
                        : ` · ${el.usesRemaining}/${el.maxUsesPerBattle} uses left`
                      : ' · Passive'
                  })`
                : `${el.name} (${el.charges}x${el.permanent ? ', Permanent' : `, ${el.duration}t`})`;

              return (
                <button
                  key={el.instanceId}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    const col =
                      el.category === 'Buff'
                        ? 'buffs'
                        : el.category === 'Barrier'
                        ? 'barriers'
                        : el.category === 'Item'
                        ? 'items'
                        : 'fields';
                    setInspectRef({ ref: { collection: col, id: el.defId } });
                  }}
                  title={titleText}
                  className={`relative flex items-center gap-1 rounded-lg border px-1.5 py-1 text-[10px] transition hover:border-amber-400 ${
                    isItem
                      ? isSpent
                        ? 'border-slate-700 bg-slate-950/60 text-slate-500 opacity-65'
                        : 'border-purple-500/45 bg-purple-950/40 text-purple-100'
                      : 'border-slate-700 bg-slate-950/80 text-slate-200'
                  }`}
                >
                  <AssetImg src={el.icon} alt={el.name} className="h-4 w-4 rounded object-cover" />
                  <span className={`font-bold ${isItem ? 'text-purple-300' : 'text-amber-300'}`}>
                    {el.charges}
                  </span>
                  {hasFiniteUses && (
                    <span
                      className={`rounded px-1 text-[9px] font-bold ${
                        isSpent
                          ? 'bg-slate-800 text-slate-400'
                          : 'bg-amber-500/20 text-amber-200'
                      }`}
                    >
                      {isSpent ? 'SPENT' : `${el.usesRemaining}/${el.maxUsesPerBattle}`}
                    </span>
                  )}
                  {!isItem && !el.permanent && <span className="text-slate-400">({el.duration}t)</span>}
                </button>
              );
            })}
          </div>
        )}

        {/* Tactical Controls (Only for Active Planning Team) */}
        {isControlled && (
          <div
            className="mt-3 space-y-2 border-t border-slate-800 pt-2.5"
            onClick={(e) => e.stopPropagation()}
          >
            {c.kind === 'Hero' && c.heroKit && (
              <div className="grid grid-cols-4 gap-1.5">
                {(['Q', 'W', 'E', 'R'] as const).map((actKey) => {
                  const skId =
                    actKey === 'Q'
                      ? c.heroKit!.qSkillId
                      : actKey === 'W'
                      ? c.heroKit!.wSkillId
                      : actKey === 'E'
                      ? c.heroKit!.eSkillId
                      : c.heroKit!.rSkillId;
                  const sk = db.skills.find((s) => s.id === skId);
                  const slotMeta = SKILL_SLOT_META[actKey];
                  const selected = (ord?.act ?? 'Q') === actKey;
                  return (
                    <button
                      key={actKey}
                      type="button"
                      title={
                        sk
                          ? `${slotMeta.label} — ${sk.name}: ${describeSkillOrTrait(sk, db)}`
                          : slotMeta.label
                      }
                      onClick={() => {
                        playSfx('minor');
                        const nextDec = sk
                          ? resolveRuntimeDecisionChoices(battleState, c, aimChar ?? c, sk, db)
                              .defaultDecision
                          : 0;
                        setDraftOrders((prev) => ({
                          ...prev,
                          [c.instanceId]: {
                            ...(prev[c.instanceId] ?? {
                              characterInstanceId: c.instanceId,
                              aimId: c.aimId,
                              act: actKey,
                              decision: nextDec,
                            }),
                            act: actKey,
                            decision: nextDec,
                          },
                        }));
                      }}
                      className={`relative flex flex-col items-center rounded-xl border p-1.5 transition ${
                        selected
                          ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                          : 'border-slate-700 bg-slate-950/70 text-slate-400 hover:border-slate-500'
                      }`}
                    >
                      <AssetImg
                        src={sk?.icon}
                        alt={actKey}
                        className="h-7 w-7 rounded object-cover"
                      />
                      <span className="mt-0.5 text-[10px] font-black">{actKey}</span>
                      <span className="text-[8px] font-medium leading-tight opacity-75">
                        {slotMeta.name}
                      </span>
                    </button>
                  );
                })}
              </div>
            )}

            {/* Selected Skill Summary + Decision 2.0 + Aim */}
            <div className="space-y-2 text-[11px]">
              {resolvedDecision && resolvedDecision.mode !== 'none' && (
                <div className="space-y-1.5 rounded-xl border border-indigo-500/35 bg-indigo-950/30 p-2">
                  {resolvedDecision.prompt && (
                    <div className="text-[10px] font-bold uppercase tracking-wider text-indigo-300">
                      {resolvedDecision.prompt}
                    </div>
                  )}

                  {resolvedDecision.mode === 'choices' && (
                    <div className="flex flex-wrap gap-1.5">
                      {resolvedDecision.options.map((opt) => {
                        const isPicked = currentDecision === opt.value;
                        return (
                          <button
                            key={opt.value}
                            type="button"
                            title={opt.description || opt.label}
                            onClick={() => {
                              playSfx('minor');
                              setDraftOrders((prev) => ({
                                ...prev,
                                [c.instanceId]: {
                                  ...(prev[c.instanceId] ?? {
                                    characterInstanceId: c.instanceId,
                                    aimId: c.aimId,
                                    act: ord?.act ?? 'Q',
                                    decision: opt.value,
                                  }),
                                  decision: opt.value,
                                },
                              }));
                            }}
                            className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                              isPicked
                                ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                                : 'border-slate-700 bg-slate-900/90 text-slate-300 hover:border-indigo-400'
                            }`}
                          >
                            {opt.icon && (
                              <AssetImg
                                src={opt.icon}
                                alt={opt.label}
                                className="h-4 w-4 rounded object-cover"
                              />
                            )}
                            <span>
                              #{opt.value} {opt.label}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {resolvedDecision.mode === 'number' && (
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setDraftOrders((prev) => ({
                            ...prev,
                            [c.instanceId]: {
                              ...prev[c.instanceId],
                              decision: Math.max(
                                resolvedDecision.min,
                                currentDecision - resolvedDecision.step
                              ),
                            },
                          }))
                        }
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-bold text-slate-200 hover:border-amber-400"
                      >
                        -
                      </button>
                      <input
                        type="range"
                        min={resolvedDecision.min}
                        max={resolvedDecision.max}
                        step={resolvedDecision.step}
                        value={currentDecision}
                        onChange={(e) =>
                          setDraftOrders((prev) => ({
                            ...prev,
                            [c.instanceId]: {
                              ...prev[c.instanceId],
                              decision: Number(e.target.value),
                            },
                          }))
                        }
                        className="flex-1 accent-indigo-400"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setDraftOrders((prev) => ({
                            ...prev,
                            [c.instanceId]: {
                              ...prev[c.instanceId],
                              decision: Math.min(
                                resolvedDecision.max,
                                currentDecision + resolvedDecision.step
                              ),
                            },
                          }))
                        }
                        className="rounded border border-slate-700 bg-slate-900 px-2 py-0.5 font-bold text-slate-200 hover:border-amber-400"
                      >
                        +
                      </button>
                      <span className="min-w-[46px] text-right font-mono font-bold text-amber-200">
                        {currentDecision}/{resolvedDecision.max}
                      </span>
                    </div>
                  )}

                  {resolvedDecision.mode === 'stored' &&
                    (resolvedDecision.options.length === 0 ? (
                      <div className="text-[11px] italic text-slate-400">
                        No stored elements available yet.
                      </div>
                    ) : (
                      <div className="flex flex-wrap gap-1.5">
                        {resolvedDecision.options.map((opt) => {
                          const isPicked = currentDecision === opt.value;
                          return (
                            <button
                              key={opt.value}
                              type="button"
                              title={opt.description || opt.label}
                              onClick={() => {
                                playSfx('minor');
                                setDraftOrders((prev) => ({
                                  ...prev,
                                  [c.instanceId]: {
                                    ...prev[c.instanceId],
                                    decision: opt.value,
                                  },
                                }));
                              }}
                              className={`flex items-center gap-1.5 rounded-lg border px-2 py-1 text-[11px] font-semibold transition ${
                                isPicked
                                  ? 'border-amber-400 bg-amber-500/25 text-amber-200'
                                  : 'border-slate-700 bg-slate-900/90 text-slate-300 hover:border-indigo-400'
                              }`}
                            >
                              {opt.icon && (
                                <AssetImg
                                  src={opt.icon}
                                  alt={opt.label}
                                  className="h-4 w-4 rounded object-cover"
                                />
                              )}
                              <span>
                                #{opt.value} {opt.label}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    ))}
                </div>
              )}

              <div className="flex justify-end">
                <button
                  type="button"
                  onClick={() => setAimingForId(aimingForId === c.instanceId ? null : c.instanceId)}
                  className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold transition ${
                    aimingForId === c.instanceId
                      ? 'border-amber-400 bg-amber-500 text-slate-950'
                      : 'border-slate-700 bg-slate-950 text-slate-200 hover:border-amber-400'
                  }`}
                >
                  <Crosshair className="h-3.5 w-3.5" />
                  <span>Aim: {aimChar?.name ?? 'Select'}</span>
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="mx-auto max-w-7xl space-y-4 p-4 pb-10">
      {/* Top Battle HUD */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-800 bg-slate-900/90 px-4 py-3">
        <div className="flex flex-wrap items-center gap-3">
          {config.adventureMeta && (
            <span
              className={`rounded-xl border px-3 py-1 text-xs font-black uppercase ${
                config.adventureMeta.tier === 'boss'
                  ? 'border-amber-500/50 bg-amber-500/20 text-amber-200'
                  : config.adventureMeta.tier === 'elite'
                    ? 'border-violet-500/50 bg-violet-500/20 text-violet-200'
                    : 'border-emerald-500/50 bg-emerald-500/15 text-emerald-200'
              }`}
            >
              Wave {config.adventureMeta.wave} · {config.adventureMeta.tier} — {config.adventureMeta.title}
            </span>
          )}
          <span className="rounded-xl bg-amber-500/20 px-3 py-1 text-xs font-black text-amber-300">
            WORLD TURN {displayedSnapshot.turn}
          </span>
          <span className="text-xs font-medium text-slate-300">
            {waitingForRemotePeer
              ? `Waiting for ${config.opponentUsername ?? 'Friend'} (${activeAwaitingChar?.name})...`
              : isAnimating
              ? 'Resolving ATB Timeline...'
              : activeAwaitingChar
              ? `${activeAwaitingChar.name}'s Turn (${
                  activeAwaitingChar.team === 'allies' ? 'Left Squad' : 'Right Squad'
                }) — Pick Skill & Target`
              : 'ATB Idle'}
          </span>
          {aimingForId && (
            <span className="animate-pulse rounded-lg bg-amber-500 px-2.5 py-1 text-xs font-bold text-slate-950">
              Click any character card to set Aim!
            </span>
          )}
        </div>

        {/* Playback & Speed Controls */}
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsPlaying((p) => !p)}
            disabled={!isAnimating}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 disabled:opacity-40"
            title={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
          </button>
          <button
            type="button"
            onClick={() => setCursor((c) => Math.min(stepQueue.length, c + 1))}
            disabled={!isAnimating}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 disabled:opacity-40"
            title="Next Step"
          >
            <SkipForward className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setCursor(stepQueue.length)}
            disabled={!isAnimating}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700 disabled:opacity-40"
            title="Skip to Planning"
          >
            <FastForward className="h-4 w-4" />
          </button>

          <select
            value={speed}
            onChange={(e) => setSpeed(e.target.value as keyof typeof SPEED_MS)}
            className="rounded-lg border border-slate-700 bg-slate-950 px-2 py-1 text-xs text-white"
          >
            <option value="1x">1x Speed</option>
            <option value="2x">2x Speed</option>
            <option value="4x">4x Speed</option>
            <option value="Instant">Instant</option>
          </select>

          <button
            type="button"
            onClick={() => {
              const next = !muted;
              setMuted(next);
              setSfxMuted(next);
            }}
            className="rounded-lg border border-slate-700 bg-slate-800 p-1.5 text-slate-200 hover:bg-slate-700"
            title="Toggle SFX"
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowStats(true)}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
            title="Inspect Battle Statistics"
          >
            <BarChart3 className="h-3.5 w-3.5 text-amber-300" />
            Stats
          </button>

          <button
            type="button"
            onClick={() => setShowLog((s) => !s)}
            className="flex items-center gap-1 rounded-lg border border-slate-700 bg-slate-800 px-2.5 py-1.5 text-xs text-slate-200 hover:bg-slate-700"
          >
            <ScrollText className="h-3.5 w-3.5" />
            Log
          </button>

          <button
            type="button"
            onClick={onExit}
            className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-1.5 text-xs font-semibold text-rose-300 hover:bg-rose-500/20"
          >
            Leave
          </button>
        </div>
      </div>

      {/* World Turn Clock & Upcoming ATB Timeline */}
      <div className="rounded-2xl border border-slate-800 bg-slate-900/75 px-4 py-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-[220px] flex-1 items-center gap-2.5">
            <Clock className="h-4 w-4 shrink-0 text-amber-400" />
            <div className="flex-1">
              <div className="flex items-center justify-between text-[10px] font-bold">
                <span className="text-amber-200">
                  World Turn Clock (Periodic &amp; Expiration Tick)
                </span>
                <span className="font-mono text-slate-300">
                  {Math.round(displayedSnapshot.world.momentum)} / {displayedSnapshot.world.threshold} · SPD{' '}
                  {displayedSnapshot.world.speed}
                </span>
              </div>
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-slate-800">
                <div
                  className="h-full bg-gradient-to-r from-amber-500 to-orange-400 transition-all duration-300"
                  style={{
                    width: `${Math.max(
                      0,
                      Math.min(
                        100,
                        (displayedSnapshot.world.momentum / Math.max(1, displayedSnapshot.world.threshold)) * 100
                      )
                    )}%`,
                  }}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500">
              Next Up:
            </span>
            {timelinePreview.map((item) => (
              <span
                key={item.id}
                className={`flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[10px] font-semibold ${
                  item.kind === 'world'
                    ? 'border-amber-500/40 bg-amber-950/35 text-amber-200'
                    : item.kind === 'cast'
                    ? 'border-violet-500/40 bg-violet-950/35 text-violet-200'
                    : item.team === myCanonicalTeam
                    ? 'border-emerald-500/35 bg-emerald-950/30 text-emerald-200'
                    : 'border-rose-500/35 bg-rose-950/30 text-rose-200'
                }`}
              >
                {item.kind === 'cast' && <span>⚡</span>}
                {item.kind === 'world' && <span>🌐</span>}
                <span className="max-w-[110px] truncate">{item.name}</span>
                <span className="font-mono text-[9px] opacity-75">+{item.eta}s</span>
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* Active Global Fields Banner */}
      {displayedSnapshot.activeFields.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-xl border border-orange-500/30 bg-orange-950/20 px-4 py-2">
          <Flame className="h-4 w-4 text-orange-400" />
          <span className="text-xs font-bold text-orange-300">Active Fields:</span>
          {displayedSnapshot.activeFields.map((fld) => (
            <button
              key={fld.instanceId}
              onClick={() => setInspectRef({ ref: { collection: 'fields', id: fld.defId } })}
              className="flex items-center gap-1.5 rounded-lg border border-orange-500/40 bg-slate-900 px-2.5 py-1 text-xs text-orange-100 hover:border-orange-400"
            >
              <AssetImg src={fld.icon} alt={fld.name} className="h-4 w-4 rounded object-cover" />
              <span>{fld.name}</span>
              <span className="font-bold text-amber-300">×{fld.charges}</span>
              {!fld.permanent && <span className="text-slate-400">({fld.duration}t)</span>}
            </button>
          ))}
        </div>
      )}

      {/* Current Event Spotlight */}
      {activeStep && (
        <div
          className={`flex items-center gap-3 rounded-2xl border px-4 py-3 shadow-lg ${
            activeStep.failed
              ? 'border-rose-500/40 bg-rose-950/25'
              : 'border-amber-500/40 bg-slate-900/95'
          }`}
        >
          <AssetImg
            src={activeStep.icon || 'assets/images/Tittle.png'}
            alt="Event"
            className="h-11 w-11 shrink-0 rounded-xl border border-slate-700 object-cover"
          />
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-300">
              {isAnimating ? `Step ${cursor + 1} / ${stepQueue.length}` : 'Latest Event'} • Priority{' '}
              {activeStep.priority}
            </div>
            <div className="text-sm font-medium text-white">{activeStep.summary}</div>
          </div>

          {!isAnimating && !displayedSnapshot.winner && (
            <button
              type="button"
              disabled={waitingForRemotePeer}
              onClick={handleFightClick}
              className="flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 px-5 py-2.5 text-sm font-black text-slate-950 shadow-lg transition hover:scale-105 disabled:opacity-40"
            >
              <Swords className="h-4 w-4" />
              {waitingForRemotePeer
                ? 'WAITING...'
                : activeAwaitingChar
                ? `CAST · ${activeAwaitingChar.name.split(' ')[0].toUpperCase()}`
                : 'ADVANCE ATB'}
            </button>
          )}
        </div>
      )}

      {/* Main 3-Column Arena */}
      <div className="grid gap-4 lg:grid-cols-12">
        {/* Left Squad (Your Team) */}
        <div className="space-y-3 lg:col-span-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-400">
            {config.localUsername ? `${config.localUsername}'s Squad` : 'Allied Squad'} ({leftChars.length})
          </h3>
          {leftChars.map(renderCharacterCard)}
        </div>

        {/* Center: Battle Log & Action Timeline */}
        <div className="space-y-3 lg:col-span-4">
          {showLog && (
            <div className="flex h-[520px] flex-col rounded-2xl border border-slate-800 bg-slate-900/80">
              <div className="border-b border-slate-800 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-slate-400">
                Combat Log ({battleState.log.length} Events)
              </div>
              <div className="flex-1 space-y-1.5 overflow-y-auto p-3 text-xs">
                {battleState.log.map((entry, i) => (
                  <div
                    key={entry.id}
                    className={`flex items-start gap-2 rounded-lg px-2 py-1.5 ${
                      entry.kind === 'turn_start'
                        ? 'bg-amber-500/10 font-bold text-amber-300'
                        : entry.kind === 'death'
                        ? 'bg-rose-500/15 font-semibold text-rose-300'
                        : entry.failed
                        ? 'text-slate-400'
                        : 'text-slate-200'
                    }`}
                  >
                    <span className="shrink-0 font-mono text-[10px] text-slate-500">
                      T{entry.turn}.{i + 1}
                    </span>
                    <span>{entry.summary}</span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Right Squad (Opponent) */}
        <div className="space-y-3 lg:col-span-4">
          <h3 className="text-xs font-bold uppercase tracking-wider text-rose-400">
            {config.opponentUsername ? `${config.opponentUsername}'s Squad` : 'Enemy Squad'} ({rightChars.length})
          </h3>
          {rightChars.map(renderCharacterCard)}
        </div>
      </div>

      {/* Victory / Defeat Overlay */}
      {!isAnimating && displayedSnapshot.winner && (
        <ModalDialog
          dismissible={false}
          ariaLabelledBy="battle-result-title"
          panelClassName="w-full max-w-md"
        >
          <div className="w-full rounded-2xl border border-amber-500/50 bg-slate-900 p-6 text-center shadow-2xl">
            <Trophy className="mx-auto mb-3 h-12 w-12 text-amber-400" />
            <h2 id="battle-result-title" className="text-2xl font-black text-white">
              {displayedSnapshot.winner === 'draw'
                ? 'DRAW!'
                : displayedSnapshot.winner === myCanonicalTeam
                ? 'VICTORY!'
                : 'DEFEAT!'}
            </h2>
            <p className="mt-2 text-sm text-slate-300">
              Battle finished on Turn {displayedSnapshot.turn}.
            </p>
            {(() => {
              const updates = extractAllyPersistentUpdates(battleState);
              const summaries = updates
                .map((u) => ({
                  heroName:
                    Object.values(battleState.characters).filter(
                      (c) => c.team === 'allies' && c.kind === 'Hero'
                    )[u.slotIndex]?.name ?? `Ally #${u.slotIndex + 1}`,
                  lines: formatPersistentDeltaSummary(u.delta, u.questCounters),
                }))
                .filter((s) => s.lines.length > 0);
              if (summaries.length === 0) return null;
              return (
                <div className="mt-3 rounded-xl border border-emerald-500/35 bg-emerald-950/25 p-3 text-left">
                  <div className="mb-1 text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                    Permanent &amp; Quest Progress
                  </div>
                  <div className="space-y-1 text-xs text-emerald-100">
                    {summaries.map((s, idx) => (
                      <div key={idx}>
                        <strong>{s.heroName}:</strong> {s.lines.join(' · ')}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })()}
            <div className="mt-4 flex justify-center">
              <button
                type="button"
                onClick={() => setShowStats(true)}
                className="flex items-center gap-1.5 rounded-xl border border-cyan-500/40 bg-cyan-950/35 px-4 py-2 text-xs font-bold text-cyan-200 hover:bg-cyan-900/40"
              >
                <BarChart3 className="h-4 w-4" />
                View Battle Statistics
              </button>
            </div>
            <div className="mt-4 flex justify-center gap-3">
              {config.adventureMeta && onAdventureResult ? (
                <button
                  onClick={() => {
                    playSfx(displayedSnapshot.winner === myCanonicalTeam ? 'major' : 'mid');
                    onAdventureResult({
                      outcome:
                        displayedSnapshot.winner === myCanonicalTeam ? 'victory' : 'defeat',
                      turns: displayedSnapshot.turn,
                      persistentUpdates: extractAllyPersistentUpdates(battleState),
                    });
                  }}
                  className={`flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-black shadow-lg ${
                    displayedSnapshot.winner === myCanonicalTeam
                      ? 'bg-emerald-500 text-slate-950 hover:bg-emerald-400'
                      : 'bg-rose-500 text-white hover:bg-rose-400'
                  }`}
                >
                  <Trophy className="h-4 w-4" />
                  {displayedSnapshot.winner === myCanonicalTeam
                    ? `CLAIM REWARD (Wave ${config.adventureMeta.wave} Cleared)`
                    : 'VIEW RUN SUMMARY'}
                </button>
              ) : (
                <>
                  {config.mode !== 'online' && (
                    <button
                      onClick={handleRematch}
                      className="flex items-center gap-1.5 rounded-xl bg-amber-500 px-4 py-2.5 text-xs font-bold text-slate-950 hover:bg-amber-400"
                    >
                      <RotateCcw className="h-4 w-4" />
                      Rematch
                    </button>
                  )}
                  <button
                    onClick={onExit}
                    className="rounded-xl border border-slate-700 bg-slate-800 px-4 py-2.5 text-xs font-bold text-white hover:bg-slate-700"
                  >
                    Back to Lobby
                  </button>
                </>
              )}
            </div>
          </div>
        </ModalDialog>
      )}

      {showStats && (
        <BattleStatsModal
          stats={displayedSnapshot.stats ?? battleState.stats ?? {}}
          myTeam={myCanonicalTeam}
          turn={displayedSnapshot.turn}
          onClose={() => setShowStats(false)}
        />
      )}

      {inspectCombatantId && displayedSnapshot.characters[inspectCombatantId] && (() => {
        const liveChar = displayedSnapshot.characters[inspectCombatantId];
        const liveHeroDef =
          liveChar.kind === 'Hero' ? db.heroes.find((h) => h.id === liveChar.defId) : undefined;
        return (
          <CharacterBattleInfoModal
            character={liveChar}
            snapshot={displayedSnapshot}
            db={db}
            myTeam={myCanonicalTeam}
            onOpenStaticKit={() => {
              setInspectCombatantId(null);
              if (liveHeroDef) {
                setInspectRef({ hero: liveHeroDef });
              } else {
                setInspectRef({ ref: { collection: 'minions', id: liveChar.defId } });
              }
            }}
            onClose={() => setInspectCombatantId(null)}
          />
        );
      })()}

      {inspectRef && (
        <DetailsModal
          hero={inspectRef.hero}
          initialRef={inspectRef.ref}
          db={db}
          onClose={() => setInspectRef(null)}
        />
      )}
    </div>
  );
}
