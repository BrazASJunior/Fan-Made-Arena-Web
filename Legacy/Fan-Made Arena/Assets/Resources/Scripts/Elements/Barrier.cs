using UnityEngine;
using System.Collections;

public class Barrier : Element
{
    public FMBarrier BarrierBase;
    public override FMThing Base { get { return BarrierBase; } set { if (value is FMBarrier Barrier) BarrierBase = Barrier; } }

    public static Barrier New(string name = "New Barrier", Barrier copy = null)
    {
        Barrier newBarrier = Instantiate(Resources.Load<Barrier>("Prefabs/Barrier"));
        newBarrier.transform.SetParent(BattleManager.Instance.Temp);
        if (copy != null) newBarrier.Copy(copy);
        newBarrier.Name += name;
        newBarrier.name += name;
        return newBarrier;
    }
}
