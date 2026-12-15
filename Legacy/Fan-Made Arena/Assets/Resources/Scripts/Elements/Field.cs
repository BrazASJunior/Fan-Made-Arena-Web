using UnityEngine;
using System.Collections;

public class Field : Element
{
    public FMField FieldBase;
    public override FMThing Base { get { return FieldBase; } set { if (value is FMField field) FieldBase = field; } }

    public static Field New(string name = "New Field", Field copy = null)
    {
        Field newField = Instantiate(Resources.Load<Field>("Prefabs/Field"));
        newField.transform.SetParent(BattleManager.Instance.Temp);
        if (copy != null) newField.Copy(copy);
        newField.Name += name;
        newField.name += name;
        return newField;
    }
}
