using System.Collections;
using System.Collections.Generic;
using UnityEngine;

[CreateAssetMenu(fileName = "FanMade/Buff")]
public class FMBuff : FMElement
{
    public override int ID { get { return Database.Request.Buffs.IndexOf(this); } }
}