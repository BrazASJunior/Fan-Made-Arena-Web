using System.Collections;
using System.Collections.Generic;
using UnityEngine;

[CreateAssetMenu(fileName = "FanMade/Trait")]
public class FMTrait : FMThing
{
    public override int ID { get { return Database.Request.Traits.IndexOf(this); } }

    public List<ActionStructure> Actions;
}

