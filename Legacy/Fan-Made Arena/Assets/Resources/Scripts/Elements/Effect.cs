using UnityEngine;
using System.Collections;
using System.Collections.Generic;
using System;

[Serializable]
public class Effect : Source
{
    public Game.EffectType type = 0;
    public Game.EffectClass classification = 0;
    public int id = 0, intensity = 0, priority = 0, specialId = 0, extraId = 0, chance = 100, trigger = 0;
    public Character caster = null, target = null;
    public Source source = null;
    public Element specialTarget = null;

    public override FMThing Base { get; set; }
    public override int getID()
    {
        return -2;
    }

    public bool isDuplicateOf(Effect fx)
    {
        //Debug.LogWarning("Comparing " + this + " to " + fx + ":" + (Base == fx.Base).ToString() + "; " + (Name == fx.Name).ToString() + "; "
        //    + (Title == fx.Title).ToString() + "; " + (Text == fx.Text).ToString() + "; "
        //    + (type == fx.type).ToString() + "; " + (classification == fx.classification).ToString() + "; " + (id == fx.id).ToString() + "; "
        //    + (intensity == fx.intensity).ToString() + "; " + (priority == fx.priority).ToString() + "; " + (specialId == fx.specialId).ToString() + "; "
        //    + (extraId == fx.extraId).ToString() + "; " + (chance == fx.chance).ToString() + "; " + (trigger == fx.trigger).ToString() + "; "
        //    + (caster == fx.caster).ToString() + "; " + (target == fx.target).ToString() + "; " + (source == fx.source).ToString() + "; " + (specialTarget == fx.specialTarget).ToString());
        return Base == fx.Base && Name == fx.Name && Title == fx.Title && Text == fx.Text &&
            type == fx.type && classification == fx.classification && id == fx.id &&
            intensity == fx.intensity && priority == fx.priority && specialId == fx.specialId &&
            extraId == fx.extraId && chance == fx.chance && trigger == fx.trigger &&
            caster == fx.caster && target == fx.target && source == fx.source && specialTarget == fx.specialTarget;
    }

    public void HardReset()
    {
        type = 0;
        classification = 0;
        id = 0; intensity = 0; priority = 0; specialId = 0; extraId = 0; chance = 100; trigger = 0;
        caster = null; target = null;
        source = null;
        specialTarget = null;
        Base = null;
        Name = ""; Title = " "; Text = "";
    }

    public void Copy(Effect copy, string suffix = "")
    {
        type = copy.type;
        classification = copy.classification;
        id = copy.id;
        intensity = copy.intensity;
        priority = copy.priority;
        specialId = copy.specialId;
        extraId = copy.extraId;
        chance = copy.chance;
        caster = copy.caster;
        target = copy.target;
        source = copy.source;
        specialTarget = copy.specialTarget;
        name = copy.name + suffix;
        Name = copy.Name + suffix;
        Title = copy.Title;
        Text = copy.Text;
    }

    public static Effect New(string fxName = "Empty Effect", Effect copy = null, bool invert = false)
    {
        Effect fx = Instantiate(Resources.Load<Effect>("Prefabs/Effect"));
        fx.gameObject.transform.SetParent(BattleManager.Instance.Temp);

        if (copy != null)
        {
            fx.Copy(copy, fxName);
            if (invert) fx.intensity *= -1;
            //if (copy.Title.Equals(""))
            //{
            //    if (copy.source != null)
            //    {
            //        Debug.LogWarning("This is changing the gameObject name because the copied effect had a title and a source, IDK Y.");
            //        if (copy.source.name.Contains(copy.type + " effect")) fx.name = copy.source.name;
            //        else fx.name = copy.source.name + "'s " + copy.type + " effect";
            //    }
            //    else
            //        fx.name = copy.name;
            //}
            //else
            //{
            //    //fx.name = copy.Title;
            //    Debug.LogWarning("This was setting the gameObject name to " + copy.Title + " (title) before, IDK Y.");
            //}

            /*print("Cloning: " + effect + " to " + Fx + "\n" + effect.type + " -> " + Fx.type + "\n" + effect.classification + " -> " + Fx.classification
                + "\nID: " + effect.id + " -> " + Fx.id + "\nIntensity: " + effect.intensity + " -> " + Fx.intensity + "\nPriority: " + effect.priority + " -> " + Fx.priority
                + "\nCaster: " + effect.caster + " -> " + Fx.caster + "\nTarget: " + effect.target + " -> " + Fx.target + "\nSource: " + effect.source + " -> " + Fx.source
                + "\nTittle" + effect.Name + " -> " + Fx.Name + "\nSubTittle" + effect.Title + " -> " + Fx.Title + "\nText" + effect.Text + " -> " + Fx.Text
                + "\nParent: " + effect.transform.parent + " -> " + Fx.transform.parent); */
        }
        else
        {
            fx.name = fxName;
            fx.Name = fxName;
        }

        return fx;
    }
}
