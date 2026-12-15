using UnityEngine;
using System.Collections;
using System.Collections.Generic;

public class Hero : Character
{
    public override FMThing Base { get { return Current; } set { if (value is FMHero hero) Current = hero; } }

    public HeroControl controler;
    public FMHero Current;
    public FMHero Original;
    public List<FMSkill> CurrentAlternativeSkills;
    public Game.Act act;
    public int decision;

    public static Hero New()
    {
        return Instantiate(Resources.Load<Hero>("Prefabs/Hero"));
    }

    public void setToTheCore ()
    {
        Current = FMHero.New(Original);
        Base = Original;
        Name = Current.Name;
        Title = Current.Title;
        Text = Current.Text;
        act = Game.Act.Q;
        UpdatePortrait();
        status[(int)Game.Status.Maximum_Life - 1] = 100;
        status[(int)Game.Status.Current_Life - 1] = 100;
        status[(int)Game.Status.Minimum_Life - 1] = 0;
        status[(int)Game.Status.Speed - 1] = 0;
        alive = true;
        aim = this;
    }

    public FMSkill getActingSkill()
    {
        switch( act )
        {
            case Game.Act.Q: return Current.Q;
            case Game.Act.W: return Current.W;
            case Game.Act.E: return Current.E;
            case Game.Act.R: return Current.R;
        }
        return Database.Request.Skills[0];
    }

    public void infoChange()
    {
        BattleManager.Instance.setInfo(Current);
    }

    public override int getID()
    {
        return Current.ID;
    }
}
