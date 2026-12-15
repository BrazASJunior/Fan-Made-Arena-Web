using System.Collections;
using System.Collections.Generic;
using UnityEngine;

public abstract class FMThing : ScriptableObject
{
    public string Name, Title;
    [TextArea(5, 50)] public string Text;
    public Sprite Icon;

    public List<FMThing> Links;

    public abstract int ID {get;}
}