using System.Collections;
using System.Collections.Generic;
using UnityEngine;

[CreateAssetMenu(fileName = "FanMade/Hero")]
public class FMHero : FMCharacter
{
    public FMUniverse universe;
    public FMTrait trait;
    public FMSkill Q, W, E, R;

    public override int ID { get { return Database.Request.Heroes.IndexOf(this); } }

    public static FMHero New(FMHero copy)
    {
        FMHero newFMHero = ScriptableObject.CreateInstance<FMHero>();
        newFMHero.name = copy.name;
        newFMHero.Name = copy.Name;
        newFMHero.Icon = copy.Icon;
        newFMHero.Links = new List<FMThing>(copy.Links);
        newFMHero.Title = copy.Title;
        newFMHero.Text = copy.Text;
        newFMHero.universe = copy.universe;
        newFMHero.trait = copy.trait;
        newFMHero.Q = copy.Q;
        newFMHero.W = copy.W;
        newFMHero.E = copy.E;
        newFMHero.R = copy.R;
        return newFMHero;
    }
}