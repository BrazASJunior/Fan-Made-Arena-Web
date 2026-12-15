using System.Collections;
using System.Collections.Generic;
using UnityEngine;

public abstract class FMElement : FMThing
{
    public int Duration;
    public bool Stackable, Permanent, Unique;

    public List<ForceFx> ForceFx;
    public List<ElementFx> ElementFx;
    public List<DenialFx> DenialFx;
    public List<ProtectionFx> ProtectionFx;
    public List<StatusFx> StatusFx;
    public List<MetaFx> MetaFx;
    public List<ConditionFx> ConditionFx;
    public List<TriggerFx> TriggerFx;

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
