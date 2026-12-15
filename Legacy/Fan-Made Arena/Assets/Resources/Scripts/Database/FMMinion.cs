using System.Collections;
using System.Collections.Generic;
using UnityEngine;

[CreateAssetMenu(fileName = "FanMade/Minion")]
public class FMMinion : FMCharacter
{
    public ActionStructure Action;
    public override int ID { get { return Database.Request.Minions.IndexOf(this); } }
}
