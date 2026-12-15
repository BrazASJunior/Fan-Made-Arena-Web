using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEditor;

[CreateAssetMenu(fileName = "Database")]
public class Database : ScriptableObjectSingleton<Database>
{
    #region Arbitrary Resources
    public static Source LatestRequest = null;

    public Sprite dynamicSprite, emptySprite, succesfulDeathSprite, failedDeathSprite;
    public AudioClip MajorButton, MidButton, MinorButton, Pop, Win, Cancel;

    public List<AudioClip> Musics;
    #endregion

    #region Fixed Resources
    public List<FMHero> Heroes;
    public List<FMUniverse> Universes;
    public List<FMTrait> Traits;
    public List<FMSkill> Skills;
    public List<FMBuff> Buffs;
    public List<FMBarrier> Barriers;
    public List<FMItem> Items;
    public List<FMMinion> Minions;
    public List<FMField> Fields;
    #endregion

    #region Effect
    public Effect MakeEffect(EffectStructure effectBase, Character caster, Character target, EffectCarrier parent)
    {
        if (effectBase is TriggerFx triggerFx)
        {
            return createTriggerEffect(caster, target, parent, (int)triggerFx.Trigger,
                (int)triggerFx.TypeRequest, (int)triggerFx.TypeExtraID,
                (int)triggerFx.ClassRequest, (int)triggerFx.ClassExtraID,
                (int)triggerFx.IDRequest, triggerFx.IDExtraID.ID,
                triggerFx.DefineIntensity, (int)triggerFx.IntensityRequest, triggerFx.IntensityExtraID,
                (int)triggerFx.PriorityRequest, triggerFx.PriorityExtraID,
                (int)triggerFx.CasterRequest, (int)triggerFx.CasterExtraID,
                (int)triggerFx.TargetRequest, (int)triggerFx.TargetExtraID,
                (int)triggerFx.SpecialIDRequest, triggerFx.SpecialIDExtraID,
                (int)triggerFx.ExtraIDRequest, triggerFx.ExtraIDExtraID,
                (int)triggerFx.ChanceRequest, triggerFx.ChanceExtraID, triggerFx.Dispatch);
        }
        else if (effectBase is MetaFx metaFx)
        {
            if (metaFx.ExtraID != null) return createMetaEffect(caster, target, parent, (int)metaFx.Trigger,
            (int)metaFx.MetaType, (int)metaFx.Request, metaFx.ExtraID.ID, (int)metaFx.Condition, metaFx.ComparingToSource ? 1 : 0);
            else return createMetaEffect(caster, target, parent, (int)metaFx.Trigger,
            (int)metaFx.MetaType, (int)metaFx.Request, metaFx.Intensity, (int)metaFx.Condition, metaFx.ComparingToSource ? 1 : 0);
        }
        else if (effectBase is ConditionFx conditionFx)
        {
            return createBasicCondition(caster, target, parent, (int)conditionFx.Trigger, conditionFx.ComparingToSource ? 1 : 0,
                (int)conditionFx.ARequest, conditionFx.BExtraID, (int)conditionFx.Condition, (int)conditionFx.BRequest, conditionFx.BExtraID);
        }
        else
        {
            Effect fx = Instantiate(Resources.Load<Effect>("Prefabs/Effect"));
            if (parent.effects != null) parent.effects.Add(fx);
            fx.transform.SetParent(parent.transform);

            fx.type = effectBase.Type;
            fx.classification = effectBase.Classification;
            fx.trigger = (int)effectBase.Trigger;
            fx.id = effectBase.UnifiedID;
            fx.specialId = effectBase.UnifiedSpecialID;
            fx.extraId = effectBase.UnifiedExtraID;
            fx.intensity = effectBase.Intensity;
            fx.priority = effectBase.Priority;
            fx.chance = effectBase.Accuracy;
            if (!effectBase.AbsolutePriority) fx.priority += parent.priority;
            fx.caster = caster;
            fx.target = target;
            fx.source = parent;
            fx.name = parent.Name + "'s " + fx.type + " effect";
            fx.Name = fx.name;
            return fx;
        }
    }
    public List<Character> ResolveTargets(Game.Target target, Character actCaster, Character fxCaster, Character aim, List<Character> predefined)
    {
        //Resolve Alliances
        bool ally = false;
        if (fxCaster is Hero heroicCaster)
        {
            if (BattleManager.Instance.alliedHeroes.Contains(heroicCaster)) ally = true;
        }
        else if (fxCaster is Minion subCaster)
        {
            if (BattleManager.Instance.alliedMinions.Contains(subCaster)) ally = true;
        }
        //Debug.Log(fxCaster.Name + " is ally =?= " + ally);
        List<Character> suitableTargets = new List<Character>();
        List<Hero> alliedHeroes, enemyHeroes;
        List<Minion> alliedMinions, enemyMinions;
        if (ally)
        {
            alliedHeroes = BattleManager.Instance.alliedHeroes;
            enemyHeroes = BattleManager.Instance.enemyHeroes;
            alliedMinions = BattleManager.Instance.alliedMinions;
            enemyMinions = BattleManager.Instance.enemyMinions;
        }
        else
        {
            alliedHeroes = BattleManager.Instance.enemyHeroes;
            enemyHeroes = BattleManager.Instance.alliedHeroes;
            alliedMinions = BattleManager.Instance.enemyMinions;
            enemyMinions = BattleManager.Instance.alliedMinions;
        }

        //Resolve Groups
        switch (target)
        {
            case Game.Target.Predefined:
                suitableTargets.AddRange(predefined);
                break;
            case Game.Target.Caster:
                suitableTargets.Add(actCaster);
                break;
            case Game.Target.Self:
                suitableTargets.Add(fxCaster);
                break;
            case Game.Target.Aim:
                suitableTargets.Add(aim);
                break;
            case Game.Target.All:
            case Game.Target.Random:
                suitableTargets.AddRange(alliedHeroes);
                suitableTargets.AddRange(enemyHeroes);
                suitableTargets.AddRange(alliedMinions);
                suitableTargets.AddRange(enemyMinions);
                break;
            case Game.Target.AllAllies:
            case Game.Target.RandomAlly:
                suitableTargets.AddRange(alliedHeroes);
                suitableTargets.AddRange(alliedMinions);
                break;
            case Game.Target.AllFoes:
            case Game.Target.RandomFoe:
                suitableTargets.AddRange(enemyHeroes);
                suitableTargets.AddRange(enemyMinions);
                break;
            case Game.Target.AllMinions:
            case Game.Target.RandomMinion:
                suitableTargets.AddRange(alliedMinions);
                suitableTargets.AddRange(enemyMinions);
                break;
            case Game.Target.AllAlliedMinions:
            case Game.Target.RandomAlliedMinion:
                suitableTargets.AddRange(alliedMinions);
                break;
            case Game.Target.AllEnemyMinions:
            case Game.Target.RandomEnemyMinion:
                suitableTargets.AddRange(enemyMinions);
                break;
            case Game.Target.AllHeroes:
            case Game.Target.RandomHero:
                suitableTargets.AddRange(alliedHeroes);
                suitableTargets.AddRange(enemyHeroes);
                break;
            case Game.Target.AllAlliedHeroes:
            case Game.Target.RandomAlliedHero:
                suitableTargets.AddRange(alliedHeroes);
                break;
            case Game.Target.AllEnemyHeroes:
            case Game.Target.RandomEnemyHero:
                suitableTargets.AddRange(enemyHeroes);
                break;
        }
        //Resolve Randoms
        if (target.ToString().Contains("Random"))
        {
            //BattleManager.Instance.addToLog("RANDOM!\n");
            //Debug.Log("RANDOM!");
            Character selectedByRandom = null;
            if (suitableTargets.Count > 0)
            {
                //suitableTargets.Sort((y, x) => x.Base.ID.CompareTo(y.Base.ID));
                suitableTargets.SyncSort();
                selectedByRandom = suitableTargets[Game.RandomRange(0, suitableTargets.Count - 1)];
            }
            suitableTargets.Clear();
            if (selectedByRandom != null) suitableTargets.Add(selectedByRandom);
        }
        //string s = "";
        //foreach (Character character in suitableTargets) s += character.Name + ", ";
        //BattleManager.Instance.addToLog(s + "\n");
        //Debug.Log(s);
        return suitableTargets;
    }
    #endregion

    #region Action
    public List<Action> TraitActions(FMTrait trait, Character caster, Character aim)
    {
        List<Action> traitActions = new List<Action>();
        foreach (ActionStructure actionStructure in trait.Actions)
        {
            traitActions.Add(MakeAction(actionStructure, caster, aim, 0, trait));
        }
        return traitActions;
    }
    public List<Action> SkillActions(FMSkill skill, Character caster, Character aim, int decision)
    {
        List<Action> skillActions = new List<Action>();
        foreach (ActionStructure actionStructure in skill.Actions)
        {
            if (actionStructure.DecisionBound == 0 || actionStructure.DecisionBound == decision) skillActions.Add(MakeAction(actionStructure, caster, aim, decision, skill));
        }
        return skillActions;
    }
    public Action MakeAction(ActionStructure actionBase, Character actionCaster, Character actionTarget, int decision, FMThing source)
    {
        Action action = Instantiate(Resources.Load<Action>("Prefabs/Action"));

        action.Base = source;
        action.caster = actionCaster;
        action.target = actionTarget;
        action.denied = false;
        action.sprite = actionBase.Sprite;

        //if (actionBase.DecisionBound < 0) action.sprite = BattleManager.GetDynamicDecisionSprite(hero);
        //if (actionBase.DecisionBound > 0) action.sprite = actingSkill.Actions.Find(x => x.DecisionBound == decision).Sprite;
        //else action.sprite = actionBase.Sprite;

        int[] clas = { (int)actionBase.UnifiedType, (int)actionBase.UnifiedClass, (int)actionBase.ActionClass };
        action.classifications = clas;

        action.priority = (int)(actionBase.Priority * (actionCaster.status[3] + 10) * Game.RandomFloatRange(0.9f, 1.1f));
        action.Name = actionBase.Name;
        action.name = action.Name + " Action";

        action.effects = new List<Effect>();

        float sharedChance = 0, totalChance = 0;
        foreach (EffectStructure fxBase in actionBase.Effects)
        {
            if (!fxBase.AbsoluteChance) totalChance += fxBase.Chance;
        }
        float dice = Game.RandomFloatRange(0f, totalChance);

        foreach (Character fxCaster in ResolveTargets(actionBase.Caster, actionCaster, actionCaster, actionTarget, null))
        {
            foreach (Character fxTarget in ResolveTargets(actionBase.Target, actionCaster, fxCaster, actionTarget, null))
            {
                foreach (EffectStructure fxBase in actionBase.Effects)
                {
                    if ((fxBase.DecisionBound == decision || fxBase.DecisionBound == 0 || decision == 0 ||  //Does this decision allow this fx?
                        (fxBase.DecisionBound < 0 && decision > -fxBase.DecisionBound)))                  //Decision bound/changed effects
                    {
                        if (fxBase.AbsoluteChance)
                        {
                            if (Game.RandomRange(0, 100) < fxBase.Chance)                                       //Does this dice/luck allow this fx?
                            {                                                                                //Chance bound/changed effects
                                MakeEffect(fxBase, fxCaster, fxTarget, action);
                            }
                        }
                        else
                        {
                            if (dice > sharedChance && dice <= fxBase.Chance + sharedChance)
                            {
                                MakeEffect(fxBase, fxCaster, fxTarget, action);
                            }
                            sharedChance += fxBase.Chance;
                        }
                    }
                }
                sharedChance = 0;
                dice = Game.RandomFloatRange(0f, totalChance);
            }
        }
        LatestRequest = action;
        return action;
    }
    #endregion

    #region Element
    public void SetElement(Element element, FMElement Base, Effect effect)
    {
        element.name = Base.name;
        element.Name = Base.name;

        element.Base = Base;
        element.priority = effect.priority;
        element.holder = effect.target;
        element.source = Effect.New("", effect);
        element.source.transform.SetParent(element.transform);
        //Debug.Log("I created the source " + element.source);

        element.effects = new List<Effect>();
        element.storage = new List<Source>();

        element.sprite.sprite = Base.Icon;
        element.transform.SetParent(effect.transform);

        element.charges = effect.intensity;
        element.duration = (effect.extraId == 0 ? Base.Duration : Base.Duration + effect.extraId);
        element.stackable = Base.Stackable;
        element.permanent = Base.Permanent;
        element.unique = Base.Unique;

        foreach (EffectStructure fxBase in Base.Effects)
        {
            Effect elementEffect = MakeEffect(fxBase, effect.caster, effect.target, element);
            if (fxBase.Caster == Game.Target.Self) elementEffect.caster = effect.target;
        }
        LatestRequest = element;
    }
    #endregion

    #region Buff
    public string BuffName(int ID)
    {
        if (ID < (int)Game.DynamicID.Amount) return "Buff";// ((Game.DynamicID)ID).ToString();
        else return Buffs[ID - (int)Game.DynamicID.Amount].Name;
    }
    public int ResolveDynamicBuffID(Effect effect)
    {
        int ID = effect.id;
        Character source = null;
        Game.DynamicID dynID = (Game.DynamicID)ID;
        if (dynID.ToString().Contains("Target"))
        {
            source = effect.target;
            if (effect.target.buffs.Count < 1) return 0;
        }
        else if (dynID.ToString().Contains("Caster"))
        {
            source = effect.caster;
            if (effect.target.buffs.Count < 1) return 0;
        }
        switch (dynID)
        {
            case Game.DynamicID.RandomOnDatabase:
                int lowerBound = 0;// effect.specialId;
                if (lowerBound == 0) lowerBound = (int)Game.DynamicID.Amount + 1;
                int upperBound = 0;//effect.extraId;
                if (upperBound == 0) upperBound = Buffs.Count + (int)Game.DynamicID.Amount - 1;
                if (upperBound < lowerBound) return lowerBound;
                else return Game.RandomRange(lowerBound, upperBound);
            case Game.DynamicID.RandomOnTarget:
            case Game.DynamicID.RandomOnCaster:
                return Game.RandomRange(0, source.buffs.Count - 1);
            case Game.DynamicID.NewestOnTarget:
            case Game.DynamicID.NewestOnCaster:
                return source.buffs[source.buffs.Count - 1].BuffBase.ID;
            case Game.DynamicID.OldestOnTarget:
            case Game.DynamicID.OldestOnCaster:
                return source.buffs[0].BuffBase.ID;
            case Game.DynamicID.StrongestOnTarget:
            case Game.DynamicID.StrongestOnCaster:
                Buff strongestBuff = source.buffs[0];
                foreach (Buff buffInSource in source.buffs)
                {
                    if (buffInSource.charges > strongestBuff.charges) strongestBuff = buffInSource;
                }
                return strongestBuff.BuffBase.ID;
            case Game.DynamicID.WeakestOnTarget:
            case Game.DynamicID.WeakestOnCaster:
                Buff weakestBuff = source.buffs[0];
                foreach (Buff buffInSource in source.buffs)
                {
                    if (buffInSource.charges < weakestBuff.charges) weakestBuff = buffInSource;
                }
                return weakestBuff.BuffBase.ID;
            case Game.DynamicID.LongestOnTarget:
            case Game.DynamicID.LongestOnCaster:
                Buff longestBuff = source.buffs[0];
                foreach (Buff buffInSource in source.buffs)
                {
                    if (buffInSource.duration > longestBuff.duration) longestBuff = buffInSource;
                }
                return longestBuff.BuffBase.ID;
            case Game.DynamicID.ShortestOnTarget:
            case Game.DynamicID.ShortestOnCaster:
                Buff shortestBuff = source.buffs[0];
                foreach (Buff buffInSource in source.buffs)
                {
                    if (buffInSource.duration < shortestBuff.duration) shortestBuff = buffInSource;
                }
                return shortestBuff.BuffBase.ID;
            case Game.DynamicID.StoredInTarget:
            case Game.DynamicID.StoredInCaster:
                return source.buffs.Find(x => x.BuffBase.ID == effect.specialId).storage[effect.extraId].getID();
            default:
                return 0;
        }
    }
    public Buff MakeBuff(Effect effect)
    {
        int ID = effect.id;

        //Debug.Log("I received " + ID);
        if (ID < (int)Game.DynamicID.Amount) ID = ResolveDynamicBuffID(effect);
        //Debug.Log("And calculated " + ID);
        FMBuff Base = Buffs[ID - (int)Game.DynamicID.Amount];
        Buff buff = Instantiate(Resources.Load<Buff>("Prefabs/Buff"));
        SetElement(buff, Base, effect);

        return buff;
    }
    #endregion

    #region Barrier
    public string BarrierName(int ID)
    {
        if (ID < (int)Game.DynamicID.Amount) return "Barrier";// ((Game.DynamicID)ID).ToString();
        else return Barriers[ID - (int)Game.DynamicID.Amount].Name;
    }
    public int ResolveDynamicBarrierID(Effect effect)
    {
        int ID = effect.id;
        switch (ID)
        {
            case (int)Game.DynamicID.RandomOnTarget:
                int lowerBound = effect.specialId;
                if (lowerBound == 0) lowerBound = (int)Game.DynamicID.Amount;
                int upperBound = effect.extraId;
                if (upperBound == 0) upperBound = Barriers.Count + (int)Game.DynamicID.Amount;
                if (upperBound < lowerBound) ID = lowerBound;
                else ID = Game.RandomRange(lowerBound, upperBound);
                break;
            case (int)Game.DynamicID.NewestOnTarget:
                ID = effect.target.Barriers[effect.target.Barriers.Count - 1].BarrierBase.ID;
                break;
            case (int)Game.DynamicID.OldestOnTarget:
                ID = effect.target.Barriers[0].BarrierBase.ID;
                break;
            case (int)Game.DynamicID.StrongestOnTarget:
                Barrier strongestBarrier = effect.target.Barriers[0];
                foreach (Barrier barrierInTarget in effect.target.Barriers)
                {
                    if (barrierInTarget.charges > strongestBarrier.charges) strongestBarrier = barrierInTarget;
                }
                ID = strongestBarrier.BarrierBase.ID;
                break;
            case (int)Game.DynamicID.WeakestOnTarget:
                Barrier weakestBarrier = effect.target.Barriers[0];
                foreach (Barrier barrierInTarget in effect.target.Barriers)
                {
                    if (barrierInTarget.charges < weakestBarrier.charges) weakestBarrier = barrierInTarget;
                }
                ID = weakestBarrier.BarrierBase.ID;
                break;
            case (int)Game.DynamicID.LongestOnTarget:
                Barrier longestBarrier = effect.target.Barriers[0];
                foreach (Barrier barrierInTarget in effect.target.Barriers)
                {
                    if (barrierInTarget.duration > longestBarrier.duration) longestBarrier = barrierInTarget;
                }
                ID = longestBarrier.BarrierBase.ID;
                break;
            case (int)Game.DynamicID.ShortestOnTarget:
                Barrier shortestBarrier = effect.target.Barriers[0];
                foreach (Barrier barrierInTarget in effect.target.Barriers)
                {
                    if (barrierInTarget.duration < shortestBarrier.duration) shortestBarrier = barrierInTarget;
                }
                ID = shortestBarrier.BarrierBase.ID;
                break;
            case (int)Game.DynamicID.StoredInTarget:
                ID = effect.target.Barriers.Find(x => x.BarrierBase.ID == effect.specialId).storage[effect.extraId].getID();
                break;
        }
        return ID;
    }
    public Barrier MakeBarrier(Effect effect)
    {
        int ID = effect.id;

        if (ID < (int)Game.DynamicID.Amount) ID = ResolveDynamicBarrierID(effect);

        FMBarrier Base = Barriers[ID - (int)Game.DynamicID.Amount];
        Barrier barrier = Instantiate(Resources.Load<Barrier>("Prefabs/Barrier"));
        SetElement(barrier, Base, effect);

        return barrier;
    }
    #endregion

    #region Item
    public string ItemName(int ID)
    {
        if (ID < (int)Game.DynamicID.Amount) return "Item";// ((Game.DynamicID)ID).ToString();
        else return Items[ID - (int)Game.DynamicID.Amount].Name;
    }
    public int ResolveDynamicItemID(Effect effect)
    {
        int ID = effect.id;
        switch (ID)
        {
            case (int)Game.DynamicID.RandomOnTarget:
                int lowerBound = effect.specialId;
                if (lowerBound == 0) lowerBound = (int)Game.DynamicID.Amount;
                int upperBound = effect.extraId;
                if (upperBound == 0) upperBound = Items.Count + (int)Game.DynamicID.Amount;
                if (upperBound < lowerBound) ID = lowerBound;
                else ID = Game.RandomRange(lowerBound, upperBound);
                break;
            case (int)Game.DynamicID.NewestOnTarget:
                ID = effect.target.items[effect.target.items.Count - 1].ItemBase.ID;
                break;
            case (int)Game.DynamicID.OldestOnTarget:
                ID = effect.target.items[0].ItemBase.ID;
                break;
            case (int)Game.DynamicID.StrongestOnTarget:
                Item strongestItem = effect.target.items[0];
                foreach (Item itemInTarget in effect.target.items)
                {
                    if (itemInTarget.charges > strongestItem.charges) strongestItem = itemInTarget;
                }
                ID = strongestItem.ItemBase.ID;
                break;
            case (int)Game.DynamicID.WeakestOnTarget:
                Item weakestItem = effect.target.items[0];
                foreach (Item itemInTarget in effect.target.items)
                {
                    if (itemInTarget.charges < weakestItem.charges) weakestItem = itemInTarget;
                }
                ID = weakestItem.ItemBase.ID;
                break;
            case (int)Game.DynamicID.LongestOnTarget:
                Item longestItem = effect.target.items[0];
                foreach (Item itemInTarget in effect.target.items)
                {
                    if (itemInTarget.duration > longestItem.duration) longestItem = itemInTarget;
                }
                ID = longestItem.ItemBase.ID;
                break;
            case (int)Game.DynamicID.ShortestOnTarget:
                Item shortestItem = effect.target.items[0];
                foreach (Item itemInTarget in effect.target.items)
                {
                    if (itemInTarget.duration < shortestItem.duration) shortestItem = itemInTarget;
                }
                ID = shortestItem.ItemBase.ID;
                break;
            case (int)Game.DynamicID.StoredInTarget:
                ID = effect.target.items.Find(x => x.ItemBase.ID == effect.specialId).storage[effect.extraId].getID();
                break;
        }
        return ID;
    }
    public Item MakeItem(Effect effect)
    {
        int ID = effect.id;

        if (ID < (int)Game.DynamicID.Amount) ID = ResolveDynamicItemID(effect);

        FMItem Base = Items[ID - (int)Game.DynamicID.Amount];
        Item item = Instantiate(Resources.Load<Item>("Prefabs/Item"));
        SetElement(item, Base, effect);

        return item;
    }
    #endregion

    #region Field
    public string FieldName(int ID)
    {
        if (ID < (int)Game.DynamicID.Amount) return "Field";// ((Game.DynamicID)ID).ToString();
        else return Fields[ID - (int)Game.DynamicID.Amount].Name;
    }
    public int ResolveDynamicFieldID(Effect effect)
    {
        int ID = effect.id;
        switch (ID)
        {
            case (int)Game.DynamicID.RandomOnTarget:
                int lowerBound = effect.specialId;
                if (lowerBound == 0) lowerBound = (int)Game.DynamicID.Amount;
                int upperBound = effect.extraId;
                if (upperBound == 0) upperBound = Fields.Count + (int)Game.DynamicID.Amount;
                if (upperBound < lowerBound) ID = lowerBound;
                else ID = Game.RandomRange(lowerBound, upperBound);
                break;
            case (int)Game.DynamicID.NewestOnTarget:
                ID = BattleManager.Instance.activeFields[BattleManager.Instance.activeFields.Count - 1].FieldBase.ID;
                break;
            case (int)Game.DynamicID.OldestOnTarget:
                ID = BattleManager.Instance.activeFields[0].FieldBase.ID;
                break;
            case (int)Game.DynamicID.StrongestOnTarget:
                Field strongestField = BattleManager.Instance.activeFields[0];
                foreach (Field activeField in BattleManager.Instance.activeFields)
                {
                    if (activeField.charges > strongestField.charges) strongestField = activeField;
                }
                ID = strongestField.FieldBase.ID;
                break;
            case (int)Game.DynamicID.WeakestOnTarget:
                Field weakestField = BattleManager.Instance.activeFields[0];
                foreach (Field activeField in BattleManager.Instance.activeFields)
                {
                    if (activeField.charges < weakestField.charges) weakestField = activeField;
                }
                ID = weakestField.FieldBase.ID;
                break;
            case (int)Game.DynamicID.LongestOnTarget:
                Field longestField = BattleManager.Instance.activeFields[0];
                foreach (Field activeField in BattleManager.Instance.activeFields)
                {
                    if (activeField.duration > longestField.duration) longestField = activeField;
                }
                ID = longestField.FieldBase.ID;
                break;
            case (int)Game.DynamicID.ShortestOnTarget:
                Field shortestField = BattleManager.Instance.activeFields[0];
                foreach (Field activeField in BattleManager.Instance.activeFields)
                {
                    if (activeField.duration < shortestField.duration) shortestField = activeField;
                }
                ID = shortestField.FieldBase.ID;
                break;
            case (int)Game.DynamicID.StoredInTarget:
                ID = BattleManager.Instance.activeFields.Find(x => x.FieldBase.ID == effect.specialId).storage[effect.extraId].getID();
                break;
        }
        return ID;
    }
    public Field MakeField(Effect effect)
    {
        int ID = effect.id;

        if (ID < (int)Game.DynamicID.Amount) ID = ResolveDynamicFieldID(effect);

        FMField Base = Fields[ID - (int)Game.DynamicID.Amount];
        Field field = Instantiate(Resources.Load<Field>("Prefabs/Field"));
        SetElement(field, Base, effect);
        return field;
    }
    #endregion

    #region Minion
    public string MinionName(int ID)
    {
        if (ID < (int)Game.DynamicID.Amount) return "Minion";// ((Game.DynamicID)ID).ToString();
        else return Minions[ID - (int)Game.DynamicID.Amount].Name;
    }
    public int ResolveDynamicMinionID(Effect effect)
    {
        int ID = effect.id;
        switch (ID)
        {
            case (int)Game.DynamicID.RandomOnTarget:
                int lowerBound = effect.specialId;
                if (lowerBound == 0) lowerBound = (int)Game.DynamicID.Amount;
                int upperBound = effect.extraId;
                if (upperBound == 0) upperBound = Minions.Count + (int)Game.DynamicID.Amount;
                if (upperBound < lowerBound) ID = lowerBound;
                else ID = Game.RandomRange(lowerBound, upperBound);
                break;
            case (int)Game.DynamicID.NewestOnTarget:
                Minion newestAlly = BattleManager.Instance.alliedMinions[BattleManager.Instance.alliedMinions.Count - 1];
                Minion newestEnemy = BattleManager.Instance.enemyMinions[BattleManager.Instance.enemyMinions.Count - 1];
                if (newestAlly.age > newestEnemy.age) ID = newestEnemy.MinionBase.ID;
                else ID = newestAlly.MinionBase.ID;
                break;
            case (int)Game.DynamicID.OldestOnTarget:
                Minion oldestAlly = BattleManager.Instance.alliedMinions[0];
                Minion oldestEnemy = BattleManager.Instance.enemyMinions[0];
                if (oldestAlly.age > oldestEnemy.age) ID = oldestAlly.MinionBase.ID;
                else ID = oldestEnemy.MinionBase.ID;
                break;
            case (int)Game.DynamicID.StrongestOnTarget:
                Minion strongestMinion = BattleManager.Instance.alliedMinions[0];
                foreach (Minion activeMinion in BattleManager.Instance.alliedMinions)
                {
                    if (activeMinion.TotalPower > strongestMinion.TotalPower) strongestMinion = activeMinion;
                }
                foreach (Minion activeMinion in BattleManager.Instance.enemyMinions)
                {
                    if (activeMinion.TotalPower > strongestMinion.TotalPower) strongestMinion = activeMinion;
                }
                ID = strongestMinion.MinionBase.ID;
                break;
            case (int)Game.DynamicID.WeakestOnTarget:
                Minion weakestMinion = BattleManager.Instance.alliedMinions[0];
                foreach (Minion activeMinion in BattleManager.Instance.alliedMinions)
                {
                    if (activeMinion.TotalPower > weakestMinion.TotalPower) weakestMinion = activeMinion;
                }
                foreach (Minion activeMinion in BattleManager.Instance.enemyMinions)
                {
                    if (activeMinion.TotalPower > weakestMinion.TotalPower) weakestMinion = activeMinion;
                }
                ID = weakestMinion.MinionBase.ID;
                break;
            //case (int)Game.DynamicID.Longest:
            //    Minion longestMinion = BattleManager.Instance.activeMinions[0];
            //    foreach (Minion activeMinion in BattleManager.Instance.activeMinions)
            //    {
            //        if (activeMinion.duration > longestMinion.duration) longestMinion = activeMinion;
            //    }
            //    ID = longestMinion.MinionBase.ID;
            //    break;
            //case (int)Game.DynamicID.Shortest:
            //    Minion shortestMinion = BattleManager.Instance.activeMinions[0];
            //    foreach (Minion activeMinion in BattleManager.Instance.activeMinions)
            //    {
            //        if (activeMinion.duration < shortestMinion.duration) shortestMinion = activeMinion;
            //    }
            //    ID = shortestMinion.MinionBase.ID;
            //    break;
            //case (int)Game.DynamicID.StoredInSelf:
            //    ID = BattleManager.Instance.activeMinions.Find(x => x.MinionBase.ID == effect.specialId).storage[effect.extraId].getID();
            //    break;
            //case (int)Game.DynamicID.StoredInTarget:
            //    ID = BattleManager.Instance.activeMinions.Find(x => x.MinionBase.ID == effect.specialId).storage[effect.extraId].getID();
            //    break;
        }
        return ID;
    }
    public Minion MakeMinion(Effect effect)
    {
        int ID = effect.id;

        if (ID < (int)Game.DynamicID.Amount) ID = ResolveDynamicMinionID(effect);

        FMMinion Base = Minions[ID - (int)Game.DynamicID.Amount];

        Minion minion;
        if (effect.specialId == 5)
        {
            minion = effect.target as Minion;
        }
        else
        {
            minion = Instantiate(Resources.Load<Minion>("Prefabs/Minion"));
        }

        minion.name = Base.name;
        minion.Base = Base;
        minion.setToTheCore();
        minion.aim = effect.target;
        //minion.action = MakeAction(Base.Action, minion, minion.aim, 0, Base);

        return minion;
    }
    #endregion

    #region Legacy Effect Creation
    public Effect createEffect(Game.EffectType type, Game.EffectClass classification, int id, int specialId, int extraId,
    int intensity, int priority, Character caster, Character target, Source source, string name, List<Effect> fxList, Transform parent)
    {
        GameObject effectInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Effect"));
        Effect fx = effectInstance.GetComponent<Effect>();
        if (fxList != null) fxList.Add(fx);
        fx.transform.SetParent(parent);

        fx.type = type;
        fx.classification = classification;
        fx.id = id;
        fx.specialId = specialId;
        fx.extraId = extraId;
        fx.intensity = intensity;
        fx.priority = priority;
        fx.caster = caster;
        fx.target = target;
        fx.source = source;
        fx.Name = name;

        if (source is Action)
        {
            Action Asource = (Action)source;
            effectInstance.name = Asource.Name + "'s " +  fx.type + " effect";
            }
        else
        {
            if (source.name.Contains(fx.type + " effect")) effectInstance.name = source.name;
            else effectInstance.name = source.name + "'s " + fx.type + " effect";
            }

        return fx;
    }
    public Effect createMetaEffect(Character metaCaster, Character metaTarget, EffectCarrier metaSource,
        int trigger, int metaType, int request, int intensity, int condition, int comparisonType)
    {
        Effect metaEffect = createEffect(Game.EffectType.Meta,
                            Game.EffectClass.Triggering,
                            metaType,
                            request, condition, intensity,
                            comparisonType,
                            metaCaster,
                            metaTarget,
                            metaSource,
                            "",
                            metaSource.effects, metaSource.transform);
        metaEffect.trigger = trigger;
        return metaEffect;
    }
    public Effect createMetaEffect(Character metaCaster, Character metaTarget, EffectCarrier metaSource,
        int metaType, int request, int intensity, int condition, int comparisonType, Element specialTarget)
    {
        Effect metaEffect = createEffect(Game.EffectType.Meta,
                            Game.EffectClass.Instant,
                            metaType,
                            request, condition, intensity,
                            comparisonType,
                            metaCaster,
                            metaTarget,
                            metaSource,
                            "",
                            metaSource.effects, metaSource.transform);
            metaEffect.specialTarget = specialTarget;
        return metaEffect;
    }
    public Effect createActionGenEffect(Character metaCaster, Character metaTarget, EffectCarrier metaSource,
        int actionClass0, int actionClass1, int actionClass2, int casterReq, int casterIntensity,
        int targetReq, int targetIntensity, bool dispatch)
    {
        createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.ActionGenerating,
            (int)Game.Meta.defineActionClass0, (int)Game.Request.DefinedInt, actionClass0, 0, 0);
        createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.ActionGenerating,
            (int)Game.Meta.defineActionClass1, (int)Game.Request.DefinedInt, actionClass1, 0, 0);
        createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.ActionGenerating,
            (int)Game.Meta.defineActionClass2, (int)Game.Request.DefinedInt, actionClass2, 0, 0);
        createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.ActionGenerating,
            (int)Game.Meta.defineActionCaster, casterReq, casterIntensity, 0, 0);
        Effect lastEffect = createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.ActionGenerating,
            (int)Game.Meta.defineActionTarget, targetReq, targetIntensity, 0, 0);
        if (dispatch) lastEffect = createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.ActionGenerating, (int)Game.Meta.actionDispatcher, 0, 0, 0, 0);
        return lastEffect;
    }
    public Effect createBasicCondition(Character metaCaster, Character metaTarget, EffectCarrier metaSource,
        int trigger, int comparisonType, int Areq, int AIntensity, int condition, int Breq, int BIntensity)
    {
        if (comparisonType == 0)
            createMetaEffect(metaCaster, metaTarget, metaSource, trigger,
                (int)Game.Meta.requestInt, Areq, AIntensity, 0, 0);
        else
            createMetaEffect(metaCaster, metaTarget, metaSource, trigger,
                (int)Game.Meta.requestSource, Areq, AIntensity, 0, 0);

        return createMetaEffect(metaCaster, metaTarget, metaSource, trigger,
            (int)Game.Meta.defineCondition, Breq, BIntensity, condition, comparisonType);
    }
    public Effect createTriggerEffect(Character metaCaster, Character metaTarget, EffectCarrier metaSource,
        int trigger, int typeReq, int typeIntensity, int classReq, int classIntensity, int idReq, int idIntensity,
        bool defineIntensity, int intensityReq, int intensityIntensity, int priorityReq, int priorityIntensity,
        int casterReq, int casterIntensity, int targetReq, int targetIntensity, int specialIdReq,
        int specialIdIntensity, int extraIdReq, int extraIdIntensity, int chanceReq, int chanceIntensity, bool dispatch)
    {
        createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.defineType, typeReq, typeIntensity, 0, 0);
        createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.defineClass, classReq, classIntensity, 0, 0);
        createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.defineID, idReq, idIntensity, 0, 0);
        createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.definePriority, priorityReq, priorityIntensity, 0, 0);
        createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.defineCaster, casterReq, casterIntensity, 0, 0);
        createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.defineTarget, targetReq, targetIntensity, 0, 0);
        Effect lastEffect = createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.defineSource, (int)Game.Request.MetaSource, 0, 0, 0);
        if (defineIntensity)
            createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.defineIntensity, intensityReq, intensityIntensity, 0, 0);
        if (specialIdReq != (int)Game.Request.Empty)
            createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.defineSpecialID, specialIdReq, specialIdIntensity, 0, 0);
        if (extraIdReq != (int)Game.Request.Empty)
            createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.defineExtraID, extraIdReq, extraIdIntensity, 0, 0);
        if (chanceReq != (int)Game.Request.Empty)
            createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.defineChance, chanceReq, chanceIntensity, 0, 0);
        if (dispatch)
            lastEffect = createMetaEffect(metaCaster, metaTarget, metaSource, trigger, (int)Game.Meta.effectDispatcher, 0, 0, 0, 0);
        return lastEffect;
    }
    public Effect createIntensityChangerTrigger(Character metaCaster, Character metaTarget, EffectCarrier metaSource,
        int requiredEffectType, bool allIds, int requiredEffectId, bool multOrSum, int valueReq, int valueIntensity)
    {
        createBasicCondition(metaCaster, metaTarget, metaSource, (int)Game.Trigger.BeingProjected, 0,
            (int)Game.Request.EffectType, 0, (int)Game.Condition.AequalB, (int)Game.Request.DefinedInt, requiredEffectType);
        if (!allIds)
            createBasicCondition(metaCaster, metaTarget, metaSource, (int)Game.Trigger.BeingProjected, 0,
                (int)Game.Request.EffectID, 0, (int)Game.Condition.AequalB, (int)Game.Request.DefinedInt, requiredEffectId);

        createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.BeingProjected,
            (int)Game.Meta.requestInt, (int)Game.Request.EffectIntensity, 0, 0, 0);

        if (multOrSum)
        {
            createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.BeingProjected,
                (int)Game.Meta.mult, valueReq, valueIntensity, 0, 0);
            if (valueReq != (int)Game.Request.DefinedInt)
            {
                createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.BeingProjected,
                    (int)Game.Meta.mult, (int)Game.Request.DefinedInt, 1000, 0, 0);
            }

        }
        else
            createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.BeingProjected,
                (int)Game.Meta.sum, valueReq, valueIntensity, 0, 0);

        createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.BeingProjected,
            (int)Game.Meta.setIntensity, (int)Game.Request.CalculatedInt, 0, 0, 0);
        return createMetaEffect(metaCaster, metaTarget, metaSource, (int)Game.Trigger.BeingProjected,
            (int)Game.Meta.endCondition, 0, 0, 0, 0);
    }
    #endregion
}

