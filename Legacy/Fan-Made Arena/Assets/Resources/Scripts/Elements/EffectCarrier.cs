using System.Collections;
using System.Collections.Generic;
using UnityEngine;

public abstract class EffectCarrier : Source
{
    public int priority;
    public List<Effect> effects = new List<Effect>();
}
