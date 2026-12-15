using System;
using System.Collections;
using System.Collections.Generic;
using UnityEditor;
using UnityEngine;

[Serializable]
public class ActionStructure
{
    public string Name;
    public Sprite Sprite;
    public int Priority = 0;
    public Game.ActionClass ActionClass;
    public Game.UnifiedClass UnifiedClass;
    public Game.UnifiedType UnifiedType;
    public List<ForceFx> ForceFx;
    public List<ElementFx> ElementFx;
    public List<DenialFx> DenialFx;
    public List<ProtectionFx> ProtectionFx;
    public List<StatusFx> StatusFx;
    public List<MetaFx> MetaFx;
    public List<ConditionFx> ConditionFx;
    public List<TriggerFx> TriggerFx;
    public Game.Target Caster = Game.Target.Self, Target = Game.Target.Self;
    public int DecisionBound = 0;

    public List<EffectStructure> Effects
    {
        get
        {
            List<EffectStructure> effects = new List<EffectStructure>();
            effects.AddRange(ForceFx);
            effects.AddRange(ElementFx);
            effects.AddRange(DenialFx);
            effects.AddRange(ProtectionFx);
            effects.AddRange(StatusFx);
            effects.AddRange(MetaFx);
            effects.AddRange(ConditionFx);
            effects.AddRange(TriggerFx);
            effects.Sort(EffectStructure.CompareOrder);
            return effects;
        }
    }
}

[Serializable]
public abstract class EffectStructure
{
    public Game.EffectType Type;
    public Game.EffectClass Classification;
    public bool AbsolutePriority = false;
    public int Priority = 0;
    public bool AbsoluteChance = true;
    public float Chance = 100;
    public int Accuracy = 100;
    public int Intensity = 0;
    public Game.Trigger Trigger = Game.Trigger.Empty;
    public FMThing SpecialTarget;
    public Game.Target Caster = Game.Target.Caster, Target = Game.Target.Aim;

    public int DecisionBound = 0;
    public int Order;

    public abstract int UnifiedID { get; set; }
    public abstract int UnifiedSpecialID { get; set; }
    public abstract int UnifiedExtraID { get; set; }

    public static int CompareOrder(EffectStructure x, EffectStructure y)
    {
        if (x == null)
        {
            if (y == null)
            {
                // If x is null and y is null, they're
                // equal.
                return 0;
            }
            else
            {
                // If x is null and y is not null, y
                // is greater.
                return -1;
            }
        }
        else
        {
            // If x is not null...
            //
            if (y == null)
            // ...and y is null, x is greater.
            {
                return 1;
            }
            else
            {
                if (x.Order == y.Order) return 0;
                else if (x.Order < y.Order) return -1;
                else return 1;
            }
        }
    }
}

[Serializable] //Damage, BarrierDamage, Heal, Bonus, Power, Resistance, Vulnerability
public class ForceFx : EffectStructure
{
    public Game.Force ID, ExtraID;
    public Game.ElementChanger SpecialID;
    public override int UnifiedID { get { return (int)ID; } set { ID = (Game.Force)value; } }
    public override int UnifiedSpecialID { get { return (int)SpecialID; } set { SpecialID = (Game.ElementChanger)value; } }
    public override int UnifiedExtraID { get { return (int)ExtraID; } set { ExtraID = (Game.Force)value; } }
}

[Serializable] //Buff, Barrier, Field, Item, Minion, Guardian, Storage
public class ElementFx : EffectStructure
{
    public FMThing ID;//, SpecialID, ExtraID;
    public Game.ElementChanger SpecialID;
    public int DurationInTurns;
    public Game.DynamicID dID, dSpecialID, dExtraID;
    public override int UnifiedID { get { if (ID == null) return (int)dID; else return ID.ID + (int)Game.DynamicID.Amount; } set { ID = Database.Request.Buffs[value]; } }
    public override int UnifiedSpecialID { get { if (SpecialID == Game.ElementChanger.None) return (int)dSpecialID; else return (int)SpecialID; } set { SpecialID = (Game.ElementChanger)value; } }
    public override int UnifiedExtraID { get { if (DurationInTurns < 0) return (int)dExtraID; else return DurationInTurns; } set { DurationInTurns = value; } }
}

[Serializable]
public class DenialFx : EffectStructure
{
    public Game.Denial ID, ExtraID;
    public Game.ElementChanger SpecialID;
    public override int UnifiedID { get { return (int)ID; } set { ID = (Game.Denial)value; } }
    public override int UnifiedSpecialID { get { return (int)SpecialID; } set { SpecialID = (Game.ElementChanger)value; } }
    public override int UnifiedExtraID { get { return (int)ExtraID; } set { ExtraID = (Game.Denial)value; } }
}

[Serializable]
public class ProtectionFx : EffectStructure
{
    public Game.Protection ID, ExtraID;
    public Game.ElementChanger SpecialID;
    public override int UnifiedID { get { return (int)ID; } set { ID = (Game.Protection)value; } }
    public override int UnifiedSpecialID { get { return (int)SpecialID; } set { SpecialID = (Game.ElementChanger)value; } }
    public override int UnifiedExtraID { get { return (int)ExtraID; } set { ExtraID = (Game.Protection)value; } }
}

[Serializable]
public class StatusFx : EffectStructure
{
    public Game.Status ID, ExtraID;
    public Game.ElementChanger SpecialID;
    public override int UnifiedID { get { return (int)ID; } set { ID = (Game.Status)value; } }
    public override int UnifiedSpecialID { get { return (int)SpecialID; } set { SpecialID = (Game.ElementChanger)value; } }
    public override int UnifiedExtraID { get { return (int)ExtraID; } set { ExtraID = (Game.Status)value; } }
}

[Serializable]
public class MetaFx : EffectStructure
{
    public Game.Meta MetaType;
    public Game.Request Request;
    public Game.Condition Condition;
    public bool ComparingToSource;

    public FMThing ExtraID;
    public Game.DynamicID dExtraID;
    public override int UnifiedID { get { return (int)MetaType; } set { MetaType = (Game.Meta)value; } }
    public override int UnifiedSpecialID { get { return (int)Request; } set { Request = (Game.Request)value; } }
    public override int UnifiedExtraID { get { if (ExtraID == null) return (int)dExtraID; else return ExtraID.ID + (int)Game.DynamicID.Amount; } set { ExtraID = Database.Request.Buffs[value]; } }
}

[Serializable]
public class ConditionFx : EffectStructure
{
    public bool ComparingToSource;
    public Game.Request ARequest;
    public int AExtraID;
    public Game.Condition Condition;
    public Game.Request BRequest;
    public int BExtraID;

    public FMThing FMAExtraID, FMBExtraID;
    public override int UnifiedID { get { if (FMAExtraID == null) return AExtraID; else return FMAExtraID.ID; } set { AExtraID = value; } }
    public override int UnifiedSpecialID { get { return (int)Condition; } set { Condition = (Game.Condition)value; } }
    public override int UnifiedExtraID { get { if (FMBExtraID == null) return BExtraID; else return FMBExtraID.ID; } set { BExtraID = value; } }
}

[Serializable]
public class TriggerFx : EffectStructure
{
    public Game.Request TypeRequest;
    public Game.EffectType TypeExtraID;
    public Game.Request ClassRequest;
    public Game.EffectClass ClassExtraID;
    public Game.Request IDRequest;
    public FMThing IDExtraID;
    public bool DefineIntensity;
    public Game.Request IntensityRequest;
    public int IntensityExtraID;
    public Game.Request PriorityRequest;
    public int PriorityExtraID;
    public Game.Request CasterRequest;
    public Game.Target CasterExtraID;
    public Game.Request TargetRequest;
    public Game.Target TargetExtraID;
    public Game.Request SpecialIDRequest;
    public int SpecialIDExtraID;
    public Game.Request ExtraIDRequest;
    public int ExtraIDExtraID;
    public Game.Request ChanceRequest;
    public int ChanceExtraID;
    public bool Dispatch;

    public Game.DynamicID dIDExtraID;
    public override int UnifiedID { get { if (IDExtraID == null) return (int)dIDExtraID; else return IDExtraID.ID + (int)Game.DynamicID.Amount; } set { IDExtraID = Database.Request.Buffs[value]; } }
    public override int UnifiedSpecialID { get { return SpecialIDExtraID; } set { SpecialIDExtraID = value; } }
    public override int UnifiedExtraID { get { return ExtraIDExtraID; } set { ExtraIDExtraID = value; } }
}

