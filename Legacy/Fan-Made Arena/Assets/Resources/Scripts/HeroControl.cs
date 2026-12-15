using UnityEngine;
using System.Collections;
using UnityEngine.UI;

public class HeroControl : MonoBehaviour {

    public Hero hero;
    public Image q, w, e, r, aimSprite, actSprite, decisionSprite;
    public Text actLetter, dicisionNumber;

    int decision, decisionBound;
        
    void Start ()
    {
        UpdateQ();
        UpdateW();
        UpdateE();
        UpdateR();
    }

    void UpdateQ()
    {
        q.sprite = hero.Current.Q.Icon;
    }

    void UpdateW()
    {
        w.sprite = hero.Current.W.Icon;
    }

    void UpdateE()
    {
        e.sprite = hero.Current.E.Icon;
    }

    void UpdateR()
    {
        r.sprite = hero.Current.R.Icon;
    }

    void UpdateAct(string act)
    {
        switch (act)
        {
            case "Q":
                actSprite.sprite = q.sprite;
                break;
            case "W":
                actSprite.sprite = w.sprite;
                break;
            case "E":
                actSprite.sprite = e.sprite;
                break;
            case "R":
                actSprite.sprite = r.sprite;
                break;
        }
        actLetter.text = act;
    }

    void UpdateDecision()
    {
        dicisionNumber.text = "" + decision;
        hero.decision = decision;
        FMSkill actingSkill = hero.getActingSkill();
        if (actingSkill.DecisionBounds < 0) decisionSprite.sprite = BattleManager.GetDynamicDecisionSprite(hero);
        else if (actingSkill.DecisionBounds > 0) decisionSprite.sprite = actingSkill.Actions.Find(x => x.DecisionBound == decision).Sprite;
        else decisionSprite.sprite = actingSkill.Icon;
    }

    public void changeDecision()
    {
        if(decision != 0)
        {
            decision = (decision % decisionBound) + 1;
        }
        UpdateDecision();
    }

    public void startAiming()
    {
        if(Game.Current.Manager is BattleManager battleManager)
        {
            battleManager.aimStateChange = true;
            battleManager.aimingCharacter = hero;
        }
    }

    public void cancelAim()
    {
        if (Game.Current.Manager is BattleManager battleManager)
        {
            battleManager.cancelAim();
        }
    }

    public void UpdateAim()
    {
        aimSprite.sprite = hero.aim.sprite.sprite;
    }

    public void setHeroAct(string act)
    {
        switch (act)
        {
            case "Q":
                hero.act = Game.Act.Q;
                break;
            case "W":
                hero.act = Game.Act.W;
                break;
            case "E":
                hero.act = Game.Act.E;
                break;
            case "R":
                hero.act = Game.Act.R;
                break;
        }
        UpdateAct(act);
        decisionBound = hero.getActingSkill().DecisionBounds;
        if (decisionBound < 0) decisionBound = BattleManager.GetDynamicDecisionBounds(hero);
        if (decisionBound == 0) decision = 0;
        else                    decision = 1;
        UpdateDecision();
    }

    public void infoChangeTo(string act)
    {
        if (Game.Current.Manager is BattleManager battleManager)
        {
            switch (act)
            {
                case "Q":
                    battleManager.setInfo(hero.Current.Q);
                    break;
                case "W":
                    battleManager.setInfo(hero.Current.W);
                    break;
                case "E":
                    battleManager.setInfo(hero.Current.E);
                    break;
                case "R":
                    battleManager.setInfo(hero.Current.R);
                    break;
            }
        }
    }

    public Sprite getSprite(int decision, FMSkill skill)
    {
        if (skill.DecisionBounds < 0) return Database.Request.dynamicSprite;
        else if (skill.DecisionBounds > 0)
        {
            if (skill == Database.Request.Heroes.Find(x => x.Name == "Abathur").W)
            {
                return Database.Request.Buffs[Database.Request.Buffs.FindIndex(x => x.Name == "Chitinous Plating") + decision - 1].Icon;
            }
            else if (skill == Database.Request.Heroes.Find(x => x.Name == "Illidan Stormrage").W)
            {
                switch (decision)
                {
                    case 1:
                        return Database.Request.Heroes.Find(x => x.Name == "Illidan Stormrage").W.Icon;
                        //case 2:
                        //    return demonHunter2Sprite; FIX THIS
                        //case 3:
                        //    return demonHunter3Sprite;
                }
            }
            else if (skill == Database.Request.Heroes.Find(x => x.Name == "Illidan Stormrage").R)
            {
                return Database.Request.Buffs[Database.Request.Buffs.FindIndex(x => x.Name == "Glide") + decision - 1].Icon;
            }
            return skill.Icon;
        }
        else return skill.Icon;
    }
}
