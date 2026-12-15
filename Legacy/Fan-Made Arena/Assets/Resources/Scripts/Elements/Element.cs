using UnityEngine;
using System.Collections;
using UnityEngine.UI;
using System.Collections.Generic;

public abstract class Element : EffectCarrier
{
    //Database database;

    public Image sprite;
    public Text chargesNumber;

    public int charges = 0, duration = 0;
    public bool stackable, permanent, unique;

    public Character holder;
    public Source source;
    public List<Source> storage;

    void Awake()
    {
        //database = GameObject.FindObjectOfType<Database>();
    }

    public void UpdateSprite()
    {
        sprite.sprite = Base.Icon;
    }

    public void UpdateNumber()
    {
        chargesNumber.text = "" + charges;
    }

    public void UpdateInfoPopUp()
    {
        if (Game.Current.Manager is BattleManager battleManager)
        {
            battleManager.setInfo(Base);
        }
    }

    public static Element New(string name, Element copy)
    {
        if (copy is Buff cBuff) return Buff.New(name, cBuff);
        if (copy is Barrier cBarrier) return Barrier.New(name, cBarrier);
        if (copy is Item cItem) return Item.New(name, cItem);
        if (copy is Field cField) return Field.New(name, cField);
        else return null;
    }
    public void Copy(Element copy)
    {
        name = copy.name;
        Name = copy.Name;
        Base = copy.Base;

        holder = copy.holder;
        source = copy.source;

        charges = copy.charges;
        duration = copy.duration;
        stackable = copy.stackable;
        permanent = copy.permanent;
        unique = copy.unique;

        foreach (Effect effect in copy.effects)
        {
            Effect cloneEffect = Effect.New("", effect);
            cloneEffect.transform.SetParent(transform);
            effects.Add(cloneEffect);
        }
        foreach (Source source in copy.storage)
        {
            Source clonedSource = null;
            if (source is Element elementSource)    clonedSource = New("", elementSource);
            else if (source is Effect effectSource) clonedSource = Effect.New("", effectSource);
            else if (source is Action actionSource) clonedSource = Action.New("", actionSource);

            if (clonedSource != null)
            {
                clonedSource.transform.SetParent(transform);
                storage.Add(clonedSource);
            }
            else storage.Add(source);
        }
        sprite.sprite = copy.sprite.sprite;
    }
}
