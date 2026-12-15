using System.Collections;
using System.Collections.Generic;
using UnityEngine;

[CreateAssetMenu(fileName = "FanMade/Item")]
public class FMItem : FMElement
{
    public override int ID { get { return Database.Request.Items.IndexOf(this); } }
}
