using UnityEngine;
using System.Collections;

public class Minion : Character
{
    public FMMinion MinionBase;
    public override FMThing Base { get { return MinionBase; } set { if (value is FMMinion minion) MinionBase = minion; } }

    public Character master;
    public Action action;
    public MinionControl controler;

    public void setToTheCore()
    {
        Name = MinionBase.Name;
        Title = MinionBase.Title;
        Text = MinionBase.Text;
        UpdatePortrait();
        status[0] = MinionBase.status[0];
        status[1] = MinionBase.status[1];
        status[2] = MinionBase.status[2];
        status[3] = MinionBase.status[3];
        //status[(int)Game.Status.Maximum_Life - 1] = 100;
        //status[(int)Game.Status.Current_Life - 1] = 100;
        //status[(int)Game.Status.Minimum_Life - 1] = 0;
        //status[(int)Game.Status.Speed - 1] = 0;
        alive = true;
        aim = this;
    }

    public void infoChange()
    {
        BattleManager.Instance.setInfo(MinionBase);
    }
}
