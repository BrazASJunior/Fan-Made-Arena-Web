import type {
  ActiveElementInstance,
  BattleCharacter,
  BattleState,
} from '../types/game';

export interface FormulaEvalContext {
  state: BattleState;
  element?: ActiveElementInstance;
  triggerIntensity: number;
  triggerOverheal?: number;
  triggerPriority?: number;
  triggerAccuracy?: number;
  decision?: number;
  rank?: number;
  triggerCaster?: BattleCharacter;
  triggerTarget?: BattleCharacter;
  holder?: BattleCharacter;
}

export type ExprNode =
  | { kind: 'number'; value: number }
  | { kind: 'string'; value: string }
  | { kind: 'ident'; name: string }
  | { kind: 'unary'; op: '-' | '!'; arg: ExprNode }
  | {
      kind: 'binary';
      op: '+' | '-' | '*' | '/' | '%' | '<' | '<=' | '>' | '>=' | '==' | '!=';
      left: ExprNode;
      right: ExprNode;
    }
  | { kind: 'call'; name: string; args: ExprNode[] };

export type ExprParseResult =
  | { ok: true; ast: ExprNode }
  | { ok: false; error: string };

interface Token {
  kind: 'num' | 'str' | 'id' | 'op' | 'lparen' | 'rparen' | 'comma';
  value: string;
  pos: number;
}

const AST_CACHE = new Map<string, ExprParseResult>();

function tokenize(input: string): { ok: true; tokens: Token[] } | { ok: false; error: string } {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i++;
      continue;
    }

    if (ch === '(') {
      tokens.push({ kind: 'lparen', value: '(', pos: i++ });
      continue;
    }
    if (ch === ')') {
      tokens.push({ kind: 'rparen', value: ')', pos: i++ });
      continue;
    }
    if (ch === ',') {
      tokens.push({ kind: 'comma', value: ',', pos: i++ });
      continue;
    }

    // Two-char comparison operators
    const two = input.slice(i, i + 2);
    if (two === '<=' || two === '>=' || two === '==' || two === '!=') {
      tokens.push({ kind: 'op', value: two, pos: i });
      i += 2;
      continue;
    }

    if ('+-*/%<>!'.includes(ch)) {
      tokens.push({ kind: 'op', value: ch, pos: i++ });
      continue;
    }

    // String literals '...' or "..."
    if (ch === "'" || ch === '"') {
      const quote = ch;
      const start = i++;
      let str = '';
      while (i < input.length && input[i] !== quote) {
        if (input[i] === '\\' && i + 1 < input.length) {
          i++;
        }
        str += input[i++];
      }
      if (i >= input.length) {
        return { ok: false, error: `Unterminated string starting at column ${start + 1}` };
      }
      i++; // closing quote
      tokens.push({ kind: 'str', value: str, pos: start });
      continue;
    }

    // Numbers (digits or leading dot)
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(input[i + 1] ?? ''))) {
      const start = i;
      let numStr = '';
      let seenDot = false;
      while (i < input.length && (/[0-9]/.test(input[i]) || (input[i] === '.' && !seenDot))) {
        if (input[i] === '.') seenDot = true;
        numStr += input[i++];
      }
      tokens.push({ kind: 'num', value: numStr, pos: start });
      continue;
    }

    // Identifiers and dot-paths (e.g. caster.missingHp, living.allies, buff_biomass)
    if (/[A-Za-z_]/.test(ch)) {
      const start = i;
      let id = '';
      while (i < input.length && /[A-Za-z0-9_.]/.test(input[i])) {
        id += input[i++];
      }
      tokens.push({ kind: 'id', value: id, pos: start });
      continue;
    }

    return { ok: false, error: `Unexpected character "${ch}" at column ${i + 1}` };
  }

  return { ok: true, tokens };
}

export function parseExpression(input: string): ExprParseResult {
  const key = input.trim();
  if (!key) {
    return { ok: false, error: 'Expression cannot be empty' };
  }
  const cached = AST_CACHE.get(key);
  if (cached) return cached;

  const tokRes = tokenize(key);
  if (!tokRes.ok) {
    return tokRes;
  }

  const tokens = tokRes.tokens;
  let idx = 0;

  const peek = (): Token | undefined => tokens[idx];
  const consume = (): Token | undefined => tokens[idx++];

  const parseComparison = (): ExprNode => {
    let left = parseAdditive();
    while (
      peek()?.kind === 'op' &&
      ['<', '<=', '>', '>=', '==', '!='].includes(peek()!.value)
    ) {
      const op = consume()!.value as '<' | '<=' | '>' | '>=' | '==' | '!=';
      const right = parseAdditive();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  };

  const parseAdditive = (): ExprNode => {
    let left = parseMultiplicative();
    while (peek()?.kind === 'op' && (peek()!.value === '+' || peek()!.value === '-')) {
      const op = consume()!.value as '+' | '-';
      const right = parseMultiplicative();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  };

  const parseMultiplicative = (): ExprNode => {
    let left = parseUnary();
    while (
      peek()?.kind === 'op' &&
      (peek()!.value === '*' || peek()!.value === '/' || peek()!.value === '%')
    ) {
      const op = consume()!.value as '*' | '/' | '%';
      const right = parseUnary();
      left = { kind: 'binary', op, left, right };
    }
    return left;
  };

  const parseUnary = (): ExprNode => {
    if (peek()?.kind === 'op' && (peek()!.value === '-' || peek()!.value === '!')) {
      const op = consume()!.value as '-' | '!';
      return { kind: 'unary', op, arg: parseUnary() };
    }
    if (peek()?.kind === 'op' && peek()!.value === '+') {
      consume();
      return parseUnary();
    }
    return parsePrimary();
  };

  const parsePrimary = (): ExprNode => {
    const tok = peek();
    if (!tok) {
      throw new Error('Unexpected end of expression');
    }

    if (tok.kind === 'num') {
      consume();
      return { kind: 'number', value: Number(tok.value) };
    }

    if (tok.kind === 'str') {
      consume();
      return { kind: 'string', value: tok.value };
    }

    if (tok.kind === 'lparen') {
      consume();
      const expr = parseComparison();
      if (peek()?.kind !== 'rparen') {
        throw new Error(`Expected ")" after sub-expression near column ${tok.pos + 1}`);
      }
      consume();
      return expr;
    }

    if (tok.kind === 'id') {
      consume();
      if (peek()?.kind === 'lparen') {
        consume();
        const args: ExprNode[] = [];
        if (peek()?.kind !== 'rparen') {
          args.push(parseComparison());
          while (peek()?.kind === 'comma') {
            consume();
            args.push(parseComparison());
          }
        }
        if (peek()?.kind !== 'rparen') {
          throw new Error(`Expected ")" closing call to ${tok.value}(...)`);
        }
        consume();
        return { kind: 'call', name: tok.value, args };
      }
      return { kind: 'ident', name: tok.value };
    }

    throw new Error(`Unexpected token "${tok.value}" at column ${tok.pos + 1}`);
  };

  try {
    const ast = parseComparison();
    if (idx < tokens.length) {
      const extra = tokens[idx];
      return { ok: false, error: `Unexpected token "${extra.value}" at column ${extra.pos + 1}` };
    }
    const result: ExprParseResult = { ok: true, ast };
    AST_CACHE.set(key, result);
    return result;
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Invalid expression',
    };
  }
}

function resolveCharacterArg(arg: ExprNode | undefined, ctx: FormulaEvalContext): BattleCharacter | undefined {
  if (!arg || arg.kind !== 'ident') return ctx.triggerTarget ?? ctx.holder;
  const key = arg.name.toLowerCase();
  if (key === 'caster' || key === 'triggercaster') return ctx.triggerCaster;
  if (key === 'target' || key === 'triggertarget') return ctx.triggerTarget;
  if (key === 'holder' || key === 'self') return ctx.holder;
  return undefined;
}

function resolveStringArg(arg: ExprNode | undefined): string {
  if (!arg) return '';
  if (arg.kind === 'string') return arg.value;
  if (arg.kind === 'ident') return arg.name;
  return String(arg.kind === 'number' ? arg.value : '');
}

function resolveScopeCharacters(
  scopeArg: ExprNode | undefined,
  ctx: FormulaEvalContext
): { chars: BattleCharacter[]; scope: string } {
  const scope = resolveStringArg(scopeArg).toLowerCase() || 'all';
  const living = ctx.state.livingIds
    .map((id) => ctx.state.characters[id])
    .filter((c): c is BattleCharacter => Boolean(c && c.alive));
  const refTeam = ctx.holder?.team ?? ctx.triggerCaster?.team ?? 'allies';
  if (scope === 'allies' || scope === 'ally') {
    return { chars: living.filter((c) => c.team === refTeam), scope };
  }
  if (scope === 'foes' || scope === 'enemies' || scope === 'foe' || scope === 'enemy') {
    return { chars: living.filter((c) => c.team !== refTeam), scope };
  }
  return { chars: living, scope: 'all' };
}

function getMatchingElementsOnChar(ch: BattleCharacter, elementId: string): ActiveElementInstance[] {
  return [...ch.buffs, ...ch.barriers, ...ch.items].filter((e) => e.defId === elementId);
}

function collectScopedElements(
  elementId: string,
  scopeArg: ExprNode | undefined,
  ctx: FormulaEvalContext
): ActiveElementInstance[] {
  const { chars, scope } = resolveScopeCharacters(scopeArg, ctx);
  const found: ActiveElementInstance[] = [];
  for (const ch of chars) {
    found.push(...getMatchingElementsOnChar(ch, elementId));
  }
  if (scope === 'all') {
    for (const f of ctx.state.activeFields) {
      if (f.defId === elementId) found.push(f);
    }
  }
  return found;
}

function resolveIdentifier(name: string, ctx: FormulaEvalContext): number {
  const norm = name.toLowerCase();
  const readCharStat = (ch: BattleCharacter | undefined, prop: string): number => {
    if (!ch) return 0;
    switch (prop) {
      case 'hp':
      case 'currentlife':
        return ch.status.Current_Life;
      case 'maxhp':
      case 'maximumlife':
        return ch.status.Maximum_Life;
      case 'missinghp':
        return Math.max(0, ch.status.Maximum_Life - ch.status.Current_Life);
      case 'minhp':
      case 'minimumlife':
        return ch.status.Minimum_Life;
      case 'speed':
        return ch.status.Speed;
      case 'skillstreak':
        return ch.skillStreak ?? 0;
      default:
        return 0;
    }
  };

  if (norm === 'trigger.intensity' || norm === 'triggerintensity') return ctx.triggerIntensity;
  if (norm === 'trigger.overheal' || norm === 'triggeroverheal') return ctx.triggerOverheal ?? 0;
  if (norm === 'trigger.priority') return ctx.triggerPriority ?? 0;
  if (norm === 'trigger.accuracy') return ctx.triggerAccuracy ?? 100;
  if (norm === 'decision' || norm === 'choice') return ctx.decision ?? 0;
  if (norm === 'rank' || norm === 'talent.rank') return ctx.rank ?? 1;
  if (norm === 'element.stacks' || norm === 'element.charges') return ctx.element?.charges ?? 0;
  if (norm === 'element.duration') return ctx.element?.duration ?? 0;
  if (norm === 'stored.count') return ctx.element?.storage.length ?? 0;
  if (norm === 'turn') return ctx.state.turn;

  const parts = norm.split('.');
  if (parts.length === 2) {
    const [scope, prop] = parts;
    if (scope === 'caster') return readCharStat(ctx.triggerCaster, prop);
    if (scope === 'target') return readCharStat(ctx.triggerTarget, prop);
    if (scope === 'holder') return readCharStat(ctx.holder, prop);
    if (scope === 'living') {
      const refTeam = ctx.holder?.team ?? ctx.triggerCaster?.team ?? 'allies';
      const living = ctx.state.livingIds
        .map((id) => ctx.state.characters[id])
        .filter((c) => c && c.alive);
      if (prop === 'all') return living.length;
      if (prop === 'allies') return living.filter((c) => c.team === refTeam).length;
      if (prop === 'foes' || prop === 'enemies') {
        return living.filter((c) => c.team !== refTeam).length;
      }
    }
  }

  return 0;
}

function safeNum(n: number): number {
  return Number.isFinite(n) ? n : 0;
}

function evalNode(node: ExprNode, ctx: FormulaEvalContext): number {
  switch (node.kind) {
    case 'number':
      return safeNum(node.value);
    case 'string':
      return 0;
    case 'ident':
      return safeNum(resolveIdentifier(node.name, ctx));
    case 'unary': {
      const val = evalNode(node.arg, ctx);
      if (node.op === '-') return safeNum(-val);
      return val === 0 ? 1 : 0;
    }
    case 'binary': {
      const l = evalNode(node.left, ctx);
      const r = evalNode(node.right, ctx);
      switch (node.op) {
        case '+':
          return safeNum(l + r);
        case '-':
          return safeNum(l - r);
        case '*':
          return safeNum(l * r);
        case '/':
          return r === 0 ? 0 : safeNum(l / r);
        case '%':
          return r === 0 ? 0 : safeNum(l % r);
        case '<':
          return l < r ? 1 : 0;
        case '<=':
          return l <= r ? 1 : 0;
        case '>':
          return l > r ? 1 : 0;
        case '>=':
          return l >= r ? 1 : 0;
        case '==':
          return l === r ? 1 : 0;
        case '!=':
          return l !== r ? 1 : 0;
      }
    }
    case 'call': {
      const fn = node.name.toLowerCase();
      const args = node.args;
      switch (fn) {
        case 'min':
          return args.length === 0 ? 0 : safeNum(Math.min(...args.map((a) => evalNode(a, ctx))));
        case 'max':
          return args.length === 0 ? 0 : safeNum(Math.max(...args.map((a) => evalNode(a, ctx))));
        case 'floor':
          return args.length === 0 ? 0 : safeNum(Math.floor(evalNode(args[0], ctx)));
        case 'ceil':
          return args.length === 0 ? 0 : safeNum(Math.ceil(evalNode(args[0], ctx)));
        case 'round':
          return args.length === 0 ? 0 : safeNum(Math.round(evalNode(args[0], ctx)));
        case 'abs':
          return args.length === 0 ? 0 : safeNum(Math.abs(evalNode(args[0], ctx)));
        case 'clamp': {
          if (args.length < 3) return args[0] ? evalNode(args[0], ctx) : 0;
          const x = evalNode(args[0], ctx);
          const lo = evalNode(args[1], ctx);
          const hi = evalNode(args[2], ctx);
          return safeNum(Math.max(Math.min(lo, hi), Math.min(Math.max(lo, hi), x)));
        }
        case 'if': {
          if (args.length < 3) return 0;
          const cond = evalNode(args[0], ctx);
          return cond !== 0 ? evalNode(args[1], ctx) : evalNode(args[2], ctx);
        }
        case 'effectivesequence': {
          const base = args[0] ? Math.max(1, Math.floor(evalNode(args[0], ctx))) : 1;
          if (base <= 1) return base;
          const host = ctx.triggerCaster ?? ctx.holder;
          let seq = base;
          if (host) {
            const sources = [...host.buffs, ...host.barriers, ...host.items, ...ctx.state.activeFields];
            for (const el of sources) {
              const pct = el.castModifiers?.sequenceCountMultiplierPct;
              if (pct !== undefined) {
                seq = Math.max(1, Math.floor((seq * pct) / 100));
              }
            }
          }
          return seq;
        }
        case 'stat': {
          const ch = resolveCharacterArg(args[0], ctx);
          const statName = resolveStringArg(args[1]);
          if (!ch || !statName) return 0;
          const rec = ctx.state.stats?.[ch.instanceId];
          if (!rec) return 0;
          const v = (rec as unknown as Record<string, unknown>)[statName];
          return typeof v === 'number' ? safeNum(v) : 0;
        }
        case 'periodicdamage': {
          const ch = resolveCharacterArg(args[0], ctx);
          if (!ch) return 0;
          const forceFilter = args[1] ? resolveStringArg(args[1]).toLowerCase() : '';
          const matchesForce = (pFx: ActiveElementInstance['periodicEffects'][number]): boolean => {
            if (!forceFilter) return true;
            return (
              (pFx.force ?? '').toLowerCase() === forceFilter ||
              (pFx.secondaryForce ?? '').toLowerCase() === forceFilter
            );
          };
          const evalPeriodicDmg = (
            el: ActiveElementInstance,
            pFx: ActiveElementInstance['periodicEffects'][number]
          ): number => {
            if (pFx.type !== 'Damage' || !matchesForce(pFx)) return 0;
            let base = pFx.intensity;
            if (pFx.intensityFormula) {
              if (pFx.intensityFormula.mode === 'flat') {
                base = pFx.intensityFormula.value;
              } else if (pFx.intensityFormula.mode === 'expr') {
                base = evaluateExpressionFloat(pFx.intensityFormula.expression, {
                  ...ctx,
                  element: el,
                  holder: ch,
                });
              }
            }
            return Math.max(0, base) * Math.max(1, el.charges);
          };

          let total = 0;
          for (const el of [...ch.buffs, ...ch.barriers, ...ch.items]) {
            for (const pFx of el.periodicEffects) {
              total += evalPeriodicDmg(el, pFx);
            }
          }
          for (const fld of ctx.state.activeFields) {
            const fldOwner = ctx.state.characters[fld.casterId];
            for (const pFx of fld.periodicEffects) {
              if (pFx.type !== 'Damage') continue;
              const t = pFx.target;
              let applies = false;
              if (t === 'Aim' || t === 'All') {
                applies = true;
              } else if (t === 'AllHeroes') {
                applies = ch.kind === 'Hero';
              } else if (t === 'AllMinions') {
                applies = ch.kind === 'Minion';
              } else if (fldOwner) {
                const sameTeam = ch.team === fldOwner.team;
                if (t === 'AllAllies') applies = sameTeam;
                else if (t === 'AllFoes') applies = !sameTeam;
                else if (t === 'AllAlliedHeroes') applies = sameTeam && ch.kind === 'Hero';
                else if (t === 'AllEnemyHeroes') applies = !sameTeam && ch.kind === 'Hero';
                else if (t === 'AllAlliedMinions') applies = sameTeam && ch.kind === 'Minion';
                else if (t === 'AllEnemyMinions') applies = !sameTeam && ch.kind === 'Minion';
              }
              if (applies) total += evalPeriodicDmg(fld, pFx);
            }
          }
          return safeNum(total);
        }
        case 'buffstacks': {
          const ch = resolveCharacterArg(args[0], ctx);
          const buffId = resolveStringArg(args[1]);
          if (!ch || !buffId) return 0;
          return ch.buffs.find((b) => b.defId === buffId)?.charges ?? 0;
        }
        case 'barriertotal': {
          const ch = resolveCharacterArg(args[0], ctx);
          if (!ch) return 0;
          return ch.barriers.reduce((acc, b) => acc + b.charges, 0);
        }
        case 'elementcount': {
          const ch = resolveCharacterArg(args[0], ctx);
          const cat = resolveStringArg(args[1]).toLowerCase();
          if (!ch) return 0;
          if (cat === 'buff' || cat === 'buffs') return ch.buffs.length;
          if (cat === 'barrier' || cat === 'barriers') return ch.barriers.length;
          if (cat === 'item' || cat === 'items') return ch.items.length;
          return ch.buffs.length + ch.barriers.length + ch.items.length;
        }
        case 'countwithbuff': {
          const id = resolveStringArg(args[0]);
          if (!id) return 0;
          const { chars } = resolveScopeCharacters(args[1], ctx);
          return chars.filter((ch) => ch.buffs.some((b) => b.defId === id)).length;
        }
        case 'countwithbarrier': {
          const id = resolveStringArg(args[0]);
          if (!id) return 0;
          const { chars } = resolveScopeCharacters(args[1], ctx);
          return chars.filter((ch) => ch.barriers.some((b) => b.defId === id)).length;
        }
        case 'countwithitem': {
          const id = resolveStringArg(args[0]);
          if (!id) return 0;
          const { chars } = resolveScopeCharacters(args[1], ctx);
          return chars.filter((ch) => ch.items.some((i) => i.defId === id)).length;
        }
        case 'countminions': {
          const id = resolveStringArg(args[0]);
          const { chars } = resolveScopeCharacters(args[1], ctx);
          return chars.filter(
            (ch) => ch.kind === 'Minion' && (!id || id === '*' || ch.defId === id)
          ).length;
        }
        case 'sumbuffstacks': {
          const id = resolveStringArg(args[0]);
          if (!id) return 0;
          const { chars } = resolveScopeCharacters(args[1], ctx);
          return chars.reduce(
            (acc, ch) => acc + ch.buffs.filter((b) => b.defId === id).reduce((s, b) => s + b.charges, 0),
            0
          );
        }
        case 'sumbarrier': {
          if (args.length === 0) {
            const { chars } = resolveScopeCharacters(undefined, ctx);
            return chars.reduce((acc, ch) => acc + ch.barriers.reduce((s, b) => s + b.charges, 0), 0);
          }
          const first = resolveStringArg(args[0]);
          const firstLower = first.toLowerCase();
          if (
            firstLower === 'all' ||
            firstLower === 'allies' ||
            firstLower === 'ally' ||
            firstLower === 'foes' ||
            firstLower === 'enemies' ||
            firstLower === 'foe' ||
            firstLower === 'enemy'
          ) {
            const { chars } = resolveScopeCharacters(args[0], ctx);
            return chars.reduce((acc, ch) => acc + ch.barriers.reduce((s, b) => s + b.charges, 0), 0);
          }
          const { chars } = resolveScopeCharacters(args[1], ctx);
          return chars.reduce(
            (acc, ch) => acc + ch.barriers.filter((b) => b.defId === first).reduce((s, b) => s + b.charges, 0),
            0
          );
        }
        case 'hasfield': {
          const id = resolveStringArg(args[0]);
          if (!id) return 0;
          return ctx.state.activeFields.some((f) => f.defId === id) ? 1 : 0;
        }
        case 'questcounter': {
          if (args.length >= 2) {
            const ch = resolveCharacterArg(args[0], ctx);
            const key = resolveStringArg(args[1]);
            return safeNum(ch && key ? ch.questCounters?.[key] ?? 0 : 0);
          }
          const key = resolveStringArg(args[0]);
          const ch = ctx.holder ?? ctx.triggerTarget ?? ctx.triggerCaster;
          return safeNum(ch && key ? ch.questCounters?.[key] ?? 0 : 0);
        }
        case 'thisvar': {
          const key = resolveStringArg(args[0]);
          if (!key) return 0;
          return safeNum(ctx.element?.vars?.[key] ?? 0);
        }
        case 'fieldvar': {
          const id = resolveStringArg(args[0]);
          const key = resolveStringArg(args[1]);
          if (!id || !key) return 0;
          return safeNum(
            ctx.state.activeFields
              .filter((f) => f.defId === id)
              .reduce((acc, f) => acc + (f.vars?.[key] ?? 0), 0)
          );
        }
        case 'var': {
          if (args.length >= 3) {
            const ch = resolveCharacterArg(args[0], ctx);
            const elId = resolveStringArg(args[1]);
            const key = resolveStringArg(args[2]);
            if (!ch || !elId || !key) return 0;
            return safeNum(
              getMatchingElementsOnChar(ch, elId).reduce((acc, e) => acc + (e.vars?.[key] ?? 0), 0)
            );
          }
          if (args.length === 2) {
            const elId = resolveStringArg(args[0]);
            const key = resolveStringArg(args[1]);
            if (!elId || !key) return 0;
            const host = ctx.holder ?? ctx.triggerTarget ?? ctx.triggerCaster;
            const onChar = host ? getMatchingElementsOnChar(host, elId) : [];
            if (onChar.length > 0) {
              return safeNum(onChar.reduce((acc, e) => acc + (e.vars?.[key] ?? 0), 0));
            }
            return safeNum(
              ctx.state.activeFields
                .filter((f) => f.defId === elId)
                .reduce((acc, f) => acc + (f.vars?.[key] ?? 0), 0)
            );
          }
          if (args.length === 1) {
            const key = resolveStringArg(args[0]);
            return key ? safeNum(ctx.element?.vars?.[key] ?? 0) : 0;
          }
          return 0;
        }
        case 'sumvar': {
          const elId = resolveStringArg(args[0]);
          const key = resolveStringArg(args[1]);
          if (!elId || !key) return 0;
          const matching = collectScopedElements(elId, args[2], ctx);
          return safeNum(matching.reduce((acc, e) => acc + (e.vars?.[key] ?? 0), 0));
        }
        case 'maxvar': {
          const elId = resolveStringArg(args[0]);
          const key = resolveStringArg(args[1]);
          if (!elId || !key) return 0;
          const matching = collectScopedElements(elId, args[2], ctx);
          if (matching.length === 0) return 0;
          return safeNum(Math.max(...matching.map((e) => e.vars?.[key] ?? 0)));
        }
        case 'countvar': {
          const elId = resolveStringArg(args[0]);
          const key = resolveStringArg(args[1]);
          if (!elId || !key) return 0;
          const matching = collectScopedElements(elId, args[2], ctx);
          return matching.filter((e) => (e.vars?.[key] ?? 0) > 0).length;
        }
        default:
          return 0;
      }
    }
  }
}

export function evaluateExpression(input: string, ctx: FormulaEvalContext): number {
  const parsed = parseExpression(input);
  if (!parsed.ok) return 0;
  return Math.round(evalNode(parsed.ast, ctx));
}

export function evaluateExpressionFloat(input: string, ctx: FormulaEvalContext): number {
  const parsed = parseExpression(input);
  if (!parsed.ok) return 0;
  return evalNode(parsed.ast, ctx);
}

export function validateExpression(input: string): { valid: boolean; error?: string } {
  const res = parseExpression(input);
  return res.ok ? { valid: true } : { valid: false, error: res.error };
}

export const FORMULA_TOKEN_GROUPS: Array<{
  group: string;
  tokens: Array<{ label: string; insert: string; hint: string }>;
}> = [
  {
    group: 'Decision & Trigger',
    tokens: [
      { label: 'decision', insert: 'decision', hint: 'Chosen skill decision number or option index (1..N)' },
      { label: 'rank', insert: 'rank', hint: 'Active Talent rank (baked at compile time, 1..maxRank)' },
      { label: 'trigger.intensity', insert: 'trigger.intensity', hint: 'Trigger event amount (damage/heal/stacks)' },
      { label: 'trigger.overheal', insert: 'trigger.overheal', hint: 'Amount healed past Target Maximum HP on Healing/BeingHealed' },
      { label: 'trigger.priority', insert: 'trigger.priority', hint: 'Triggering action/effect priority' },
      { label: 'trigger.accuracy', insert: 'trigger.accuracy', hint: 'Triggering effect accuracy %' },
    ],
  },
  {
    group: 'Caster & Target',
    tokens: [
      { label: 'caster.hp', insert: 'caster.hp', hint: 'Trigger caster Current HP' },
      { label: 'caster.missingHp', insert: 'caster.missingHp', hint: 'Trigger caster (MaxHP - HP)' },
      { label: 'target.hp', insert: 'target.hp', hint: 'Trigger target Current HP' },
      { label: 'target.missingHp', insert: 'target.missingHp', hint: 'Trigger target (MaxHP - HP)' },
      { label: 'holder.hp', insert: 'holder.hp', hint: 'Element holder Current HP' },
      { label: 'holder.missingHp', insert: 'holder.missingHp', hint: 'Element holder (MaxHP - HP)' },
      { label: 'caster.skillStreak', insert: 'caster.skillStreak', hint: 'Consecutive times the caster used the current skill' },
    ],
  },
  {
    group: 'Element & Arena',
    tokens: [
      { label: 'element.stacks', insert: 'element.stacks', hint: 'This element stack count' },
      { label: 'element.duration', insert: 'element.duration', hint: 'Remaining turns on this element' },
      { label: 'stored.count', insert: 'stored.count', hint: 'Stored references count' },
      { label: 'living.allies', insert: 'living.allies', hint: 'Living allies count' },
      { label: 'living.foes', insert: 'living.foes', hint: 'Living foes count' },
      { label: 'turn', insert: 'turn', hint: 'Current battle turn number' },
    ],
  },
  {
    group: 'Battlefield & Variables',
    tokens: [
      { label: 'countWithBuff(...)', insert: "countWithBuff('', 'all')", hint: 'Count living combatants carrying buff ID (all/allies/foes)' },
      { label: 'countMinions(...)', insert: "countMinions('', 'allies')", hint: 'Count living minions matching defId (or * for any) across all/allies/foes' },
      { label: 'sumBuffStacks(...)', insert: "sumBuffStacks('', 'all')", hint: 'Sum total stacks of buff ID across scope (all/allies/foes)' },
      { label: 'sumVar(...)', insert: "sumVar('', 'dmg', 'all')", hint: 'Sum named variable on element ID across scope (all/allies/foes)' },
      { label: 'maxVar(...)', insert: "maxVar('', 'dmg', 'all')", hint: 'Max named variable on element ID across scope' },
      { label: 'thisVar(...)', insert: "thisVar('dmg')", hint: 'Read named variable on this element' },
      { label: 'var(...)', insert: "var(target, '', 'dmg')", hint: 'Read named variable on target/caster/holder element' },
      { label: 'hasField(...)', insert: "hasField('')", hint: '1 if field ID is active, else 0' },
    ],
  },
  {
    group: 'Functions',
    tokens: [
      { label: 'floor(...)', insert: 'floor()', hint: 'Round down to integer' },
      { label: 'min(a,b)', insert: 'min(, )', hint: 'Smaller of two values' },
      { label: 'max(a,b)', insert: 'max(, )', hint: 'Larger of two values' },
      { label: 'clamp(x,lo,hi)', insert: 'clamp(, 0, 100)', hint: 'Clamp value between bounds' },
      { label: 'if(c,a,b)', insert: 'if( > , , )', hint: 'Conditional branch: if(cond, trueVal, falseVal)' },
      { label: 'buffStacks(...)', insert: "buffStacks(target, '')", hint: 'Stacks of a specific buff on caster/target/holder' },
      { label: 'barrierTotal(...)', insert: 'barrierTotal(target)', hint: 'Total barrier points on character' },
      { label: 'periodicDamage(...)', insert: 'periodicDamage(target)', hint: 'Total periodic damage per turn active on target (optional 2nd arg: force name)' },
      { label: 'effectiveSequence(...)', insert: 'effectiveSequence(10)', hint: 'Sequence count after active cast-sequence modifiers (e.g. Obsessed/Grumpy)' },
      { label: 'stat(...)', insert: "stat(caster, 'damageMitigatedTotal')", hint: 'Read a battle statistic from a combatant' },
    ],
  },
];
