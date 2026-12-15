using System.Collections;
using System.Collections.Generic;
using UnityEngine;

[CreateAssetMenu(fileName = "FanMade/Barrier")]
public class FMBarrier : FMElement
{
    public override int ID { get { return Database.Request.Barriers.IndexOf(this); } }
}

