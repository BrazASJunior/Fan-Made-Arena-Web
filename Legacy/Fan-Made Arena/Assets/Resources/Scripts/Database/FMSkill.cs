using System.Collections;
using System.Collections.Generic;
using UnityEngine;

[CreateAssetMenu(fileName = "FanMade/Skill")]
public class FMSkill : FMThing
{
    public override int ID { get { return Database.Request.Skills.IndexOf(this); } }

    public int DecisionBounds;
    public List<ActionStructure> Actions;
}

