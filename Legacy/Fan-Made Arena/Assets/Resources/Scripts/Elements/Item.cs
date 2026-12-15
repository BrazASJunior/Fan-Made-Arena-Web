using UnityEngine;
using System.Collections;

public class Item : Element
{
    public FMItem ItemBase;
    public override FMThing Base { get { return ItemBase; } set { if (value is FMItem item) ItemBase = item; } }

    public static Item New(string name = "New Item", Item copy = null)
    {
        Item newItem = Instantiate(Resources.Load<Item>("Prefabs/Item"));
        newItem.transform.SetParent(BattleManager.Instance.Temp);
        if (copy != null) newItem.Copy(copy);
        newItem.Name += name;
        newItem.name += name;
        return newItem;
    }
}
