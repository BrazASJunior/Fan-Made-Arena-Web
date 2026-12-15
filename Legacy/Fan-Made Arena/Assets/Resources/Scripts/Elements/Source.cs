using UnityEngine;
using System.Collections;

public abstract class Source : MonoBehaviour
{
    public abstract FMThing Base { get; set; }
    public string Name, Title, Text;

    public virtual int getID()
    {
        return Base.ID;
    }
}
