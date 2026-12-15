using System.Collections;
using System.Collections.Generic;
using UnityEngine;

[CreateAssetMenu(fileName = "Field")]
public class FMField : FMElement
{
    public override int ID { get { return Database.Request.Fields.IndexOf(this); } }
}
