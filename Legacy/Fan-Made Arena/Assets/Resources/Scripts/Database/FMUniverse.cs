using System.Collections;
using System.Collections.Generic;
using UnityEngine;

[CreateAssetMenu(fileName = "FanMade/Universe")]
public class FMUniverse : FMThing
{
    public override int ID { get { return Database.Request.Universes.IndexOf(this); } }
}
