using UnityEngine;
using System.Collections;
using System.Collections.Generic;
using System;

public class Action : EffectCarrier
{
    //public int priority = 0;
    public int[] classifications = { 0, 0, 0 };
    public Character caster = null, target = null;
    public bool denied = false, run = false;
    public Sprite sprite = null;

    public override FMThing Base { get; set; }
    public override int getID()
    {
        return -1;
    }

    public static Action New(string actionName = "Empty Action", Action copy = null)
    {
        Action newAction = Instantiate(Resources.Load<Action>("Prefabs/Action"));
        newAction.transform.SetParent(BattleManager.Instance.Temp);

        if (copy != null)
        {
            newAction.priority = copy.priority;
            newAction.classifications[0] = copy.classifications[0];
            newAction.classifications[1] = copy.classifications[1];
            newAction.classifications[2] = copy.classifications[2];
            newAction.caster = copy.caster;
            newAction.target = copy.target;
            newAction.name = copy.name;
            newAction.Name = copy.Name;
            newAction.Title = copy.Title;
            newAction.Text = copy.Text;
            newAction.denied = copy.denied;
            newAction.sprite = copy.sprite;
            newAction.run = copy.run;

            List<Effect> fxList = new List<Effect>();
            foreach (Effect fx in copy.effects)
            {
                Effect cloneFx = Effect.New("", fx);
                if (cloneFx.target != cloneFx.caster)
                    cloneFx.target = copy.target;
                if (cloneFx.source == copy)
                    cloneFx.source = newAction;
                fxList.Add(cloneFx);
                cloneFx.transform.SetParent(newAction.transform);
            }
            newAction.effects = fxList;
        }

        //action.caster = null;
        //action.target = null;
        //action.denied = false;
        //action.sprite = null;
        //int[] clas = { 0, 0, 0 };
        //action.classifications = clas;
        newAction.name += actionName;
        newAction.Name += actionName;
        //action.Title = " ";
        //action.Text = "";
        //action.priority = 1000;
        //action.run = false;
        //List<Effect> fxList = new List<Effect>();
        //action.effects = fxList;

        return newAction;
    }
}
