using UnityEngine;
using System.Collections;
using System.Collections.Generic;

public class Buff : Element
{
    public FMBuff BuffBase;
    public override FMThing Base { get { return BuffBase; } set { if (value is FMBuff buff) BuffBase = buff; } }

    public static Buff New(string name = "New Buff", Buff copy = null)
    {
        Buff newBuff = Instantiate(Resources.Load<Buff>("Prefabs/Buff"));
        newBuff.transform.SetParent(BattleManager.Instance.Temp);
        if (copy != null) newBuff.Copy(copy);
        newBuff.Name += name;
        newBuff.name += name;
        return newBuff;
    }
}
