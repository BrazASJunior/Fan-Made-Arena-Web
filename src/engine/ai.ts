import type {
  BattleCharacter,
  BattleState,
  GameDatabase,
  PlayerOrder,
  SkillDef,
} from '../types/game';
import { resolveRuntimeDecisionChoices } from './decisions';

function isHarmfulSkill(skill: SkillDef): boolean {
  for (const act of skill.actions) {
    if (act.actionClass === 'Attack') return true;
    if (act.actionClass === 'Ability' && act.actionType === 'Harmful') return true;
    for (const fx of act.effects) {
      if (fx.type === 'Damage' || fx.type === 'Denial') return true;
      if (fx.operation === 'Steal' || fx.operation === 'Remove') return true;
    }
  }
  return false;
}

function isSupportSkill(skill: SkillDef): boolean {
  for (const act of skill.actions) {
    for (const fx of act.effects) {
      if (fx.type === 'Heal' || fx.type === 'Barrier' || fx.type === 'Protection') {
        return true;
      }
    }
  }
  return false;
}

export function generateAiOrderForCharacter(
  state: BattleState,
  ch: BattleCharacter,
  db: GameDatabase
): PlayerOrder | null {
  if (!ch || !ch.alive) return null;
  const living = state.livingIds.map((id) => state.characters[id]).filter((c) => c && c.alive);
  const myTeam = living.filter((c) => c.team === ch.team);
  const foes = living.filter((c) => c.team !== ch.team);
  const myHeroes = myTeam.filter((c) => c.kind === 'Hero');
  const foeHeroes = foes.filter((c) => c.kind === 'Hero');

  if (foes.length === 0) {
    return {
      characterInstanceId: ch.instanceId,
      aimId: ch.instanceId,
      act: 'Q',
      decision: ch.decision ?? 0,
    };
  }

  const lowestFoe = [...(foeHeroes.length > 0 ? foeHeroes : foes)].sort(
    (a, b) => a.status.Current_Life - b.status.Current_Life
  )[0];
  const lowestAlly = [...(myHeroes.length > 0 ? myHeroes : myTeam)].sort(
    (a, b) =>
      a.status.Current_Life / Math.max(1, a.status.Maximum_Life) -
      b.status.Current_Life / Math.max(1, b.status.Maximum_Life)
  )[0];

  if (ch.kind === 'Minion') {
    return {
      characterInstanceId: ch.instanceId,
      aimId: lowestFoe.instanceId,
      act: 'Q',
      decision: 0,
    };
  }

  const acts: Array<'Q' | 'W' | 'E' | 'R'> = ['Q', 'W', 'E', 'R'];
  const candidates: Array<{ act: 'Q' | 'W' | 'E' | 'R'; skill: SkillDef; score: number }> = [];
  const fallbackCandidates: Array<{ act: 'Q' | 'W' | 'E' | 'R'; skill: SkillDef; score: number }> = [];

  for (const act of acts) {
    const skillId =
      act === 'Q'
        ? ch.heroKit?.qSkillId
        : act === 'W'
        ? ch.heroKit?.wSkillId
        : act === 'E'
        ? ch.heroKit?.eSkillId
        : ch.heroKit?.rSkillId;
    const skill = db.skills.find((s) => s.id === skillId);
    if (!skill || skill.actions.length === 0) continue;

    let score = 10 + ((state.turn + act.charCodeAt(0) + ch.name.length) % 7);
    const avgCast =
      skill.actions.reduce((acc, a) => acc + (typeof a.castTime === 'number' ? a.castTime : 500), 0) /
      Math.max(1, skill.actions.length);
    if (avgCast <= 250) score += 2;
    if (isSupportSkill(skill) && lowestAlly.status.Current_Life < lowestAlly.status.Maximum_Life * 0.75) {
      score += 12;
    }
    if (isHarmfulSkill(skill) && lowestFoe.status.Current_Life <= 30) {
      score += 14;
    }
    fallbackCandidates.push({ act, skill, score });
    if (skill.forbidConsecutiveUse && ch.lastSkillId && ch.lastSkillId === skill.id) {
      continue;
    }
    candidates.push({ act, skill, score });
  }

  const pool = candidates.length > 0 ? candidates : fallbackCandidates;
  pool.sort((a, b) => b.score - a.score);
  const chosen = pool[0];
  const act = chosen?.act ?? 'Q';
  const skill = chosen?.skill;

  let aim: BattleCharacter = lowestFoe;
  if (skill && !isHarmfulSkill(skill)) {
    aim = isSupportSkill(skill) ? lowestAlly : ch;
  }

  let decision = 0;
  if (skill) {
    const resolved = resolveRuntimeDecisionChoices(state, ch, aim, skill, db);
    if (resolved.mode === 'choices' && resolved.options.length > 0) {
      decision = resolved.options[(state.turn + ch.age) % resolved.options.length].value;
    } else if (resolved.mode === 'number') {
      const raw = isSupportSkill(skill) ? resolved.min : resolved.max;
      const clamped = Math.max(resolved.min, Math.min(resolved.max, raw));
      decision = resolved.min + Math.round((clamped - resolved.min) / resolved.step) * resolved.step;
      decision = Math.max(resolved.min, Math.min(resolved.max, decision));
    } else if (resolved.mode === 'stored' && resolved.options.length > 0) {
      decision = resolved.options[(state.turn + ch.age) % resolved.options.length].value;
    }
  }

  return {
    characterInstanceId: ch.instanceId,
    aimId: aim.instanceId,
    act,
    decision,
  };
}

export function generateAiOrders(
  state: BattleState,
  aiTeam: 'enemies' | 'allies',
  db: GameDatabase
): PlayerOrder[] {
  const living = state.livingIds.map((id) => state.characters[id]).filter((c) => c && c.alive);
  const myTeam = living.filter((c) => c.team === aiTeam);
  const foes = living.filter((c) => c.team !== aiTeam);
  if (foes.length === 0) return [];

  const orders: PlayerOrder[] = [];
  for (const ch of myTeam) {
    const ord = generateAiOrderForCharacter(state, ch, db);
    if (ord) orders.push(ord);
  }
  return orders;
}
