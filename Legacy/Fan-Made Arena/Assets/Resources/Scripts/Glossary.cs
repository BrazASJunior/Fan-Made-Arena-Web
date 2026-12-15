using System;
using System.Collections;
using System.Collections.Generic;
using UnityEngine;

public static class Glossary
{
    public static string FormatSourceName(Source source)
    {
        string s = "";
        if (source is Action action)
        {
            s += "<color=lightblue>[" + action.Name + "]</color>";
        }
        else if (source is Effect effect)
        {
            if (effect.source == source || effect.source == null)
                if (source == null) return "null";
                else return "<color=olive>" + source.Name + "</color>";
            else
                return FormatSourceName(effect.source);
        }
        else
        {
            s += "<color=orange>" + source.Base.Name + "</color>";
        }
        return s;
    }
    public static string FormatTarget(Effect effect)
    {
        if (effect.Title.Contains("field") || effect.Title.Contains("announcement")) return "<color=orange>everybody</color>";
        else if (effect.target == effect.caster && effect.type == Game.EffectType.Action) return "<color=orange>itself</color>";
        else return FormatSourceName(effect.target);
    }
    
    public static string DenialVerb(Game.Denial denial, bool infinitive)
    {
        switch (denial)
        {
            case Game.Denial.Disarm:
                if (infinitive) return "to disarm ";
                else return "disarmed ";
            case Game.Denial.Exhaustion:
                if (infinitive) return "to exhaust ";
                else return "exhausted ";
            case Game.Denial.Hurling:
                if (infinitive) return "to hurl ";
                else return "hurled ";
            case Game.Denial.Blindness:
                if (infinitive) return "to blind ";
                else return "blinded ";
            case Game.Denial.Paralysis:
                if (infinitive) return "to paralyze ";
                else return "paralyzed ";
            case Game.Denial.Isolation:
                if (infinitive) return "to isolate ";
                else return "isolated ";
            case Game.Denial.Daze:
                if (infinitive) return "to daze ";
                else return "dazed ";
            case Game.Denial.Root:
                if (infinitive) return "to root ";
                else return "rooted ";
            case Game.Denial.Demoralization:
                if (infinitive) return "to demoralize ";
                else return "demoralized ";
            case Game.Denial.KnockDown:
                if (infinitive) return "to knock down ";
                else return "knocked down ";
            case Game.Denial.Silence:
                if (infinitive) return "to silence ";
                else return "silenced ";
            case Game.Denial.Freeze:
                if (infinitive) return "to freeze ";
                else return "frozen ";
            case Game.Denial.Pacification:
                if (infinitive) return "to pacify ";
                else return "pacified ";
            case Game.Denial.Taunt:
                if (infinitive) return "to taunt ";
                else return "taunted ";
            case Game.Denial.Despair:
                if (infinitive) return "to despair ";
                else return "despaired ";
            case Game.Denial.Sleep:
                if (infinitive) return "to numb ";
                else return "numbed ";
            case Game.Denial.Madness:
                if (infinitive) return "to madden ";
                else return "maddened ";
            case Game.Denial.Stun:
                if (infinitive) return "to stun ";
                else return "stunned ";
            case Game.Denial.Sabotage:
                if (infinitive) return "to sabotage ";
                else return "sabotaged ";
            case Game.Denial.Fear:
                if (infinitive) return "to fear ";
                else return "feared ";
            default: return "";
        }
    }
    public static string ElementMediatedVerb(Game.EffectType type, Game.ElementChanger modifier, bool infinitive)
    {
        switch (type)
        {
            case Game.EffectType.Buff:
                switch (modifier)
                {
                    case Game.ElementChanger.Add:
                        if (infinitive) return "to apply ";
                        else return "applied ";
                    case Game.ElementChanger.Remove:
                        if (infinitive) return "to dispel ";
                        else return "dispelled ";
                    case Game.ElementChanger.Steal:
                        if (infinitive) return "to absorb ";
                        else return "absorbed ";
                    case Game.ElementChanger.GiveAway:
                        if (infinitive) return "to expel ";
                        else return "expelled ";
                    default: return "";
                }
            case Game.EffectType.Barrier:
                switch (modifier)
                {
                    case Game.ElementChanger.Add:
                        if (infinitive) return "to build ";
                        else return "built ";
                    case Game.ElementChanger.Remove:
                        if (infinitive) return "to detach ";
                        else return "detached ";
                    case Game.ElementChanger.Steal:
                        if (infinitive) return "to replace ";
                        else return "replaced ";
                    case Game.ElementChanger.GiveAway:
                        if (infinitive) return "to transfer ";
                        else return "transferred ";
                    default: return "";
                }
            case Game.EffectType.Field:
                switch (modifier)
                {
                    case Game.ElementChanger.Add:
                        if (infinitive) return "to establish ";
                        else return "established ";
                    case Game.ElementChanger.Remove:
                        if (infinitive) return "to destroy ";
                        else return "destroyed ";
                    case Game.ElementChanger.Steal:
                        if (infinitive) return "to claim ";
                        else return "claimed ";
                    case Game.ElementChanger.GiveAway:
                        if (infinitive) return "to pass ";
                        else return "passed ";
                    default: return "";
                }
            case Game.EffectType.Item:
                switch (modifier)
                {
                    case Game.ElementChanger.Add:
                        if (infinitive) return "to create ";
                        else return "created ";
                    case Game.ElementChanger.Remove:
                        if (infinitive) return "to break ";
                        else return "broke ";
                    case Game.ElementChanger.Steal:
                        if (infinitive) return "to steal ";
                        else return "stole ";
                    case Game.ElementChanger.GiveAway:
                        if (infinitive) return "to give ";
                        else return "gave ";
                    default: return "";
                }
            case Game.EffectType.Minion:
                switch (modifier)
                {
                    case Game.ElementChanger.Add:
                        if (infinitive) return "to spawn ";
                        else return "spawned ";
                    case Game.ElementChanger.Remove:
                        if (infinitive) return "to unsummon ";
                        else return "unsummoned ";
                    case Game.ElementChanger.Steal:
                        if (infinitive) return "to enslave ";
                        else return "enslaved ";
                    case Game.ElementChanger.GiveAway:
                        if (infinitive) return "to bounded ";
                        else return "bounded ";
                    case Game.ElementChanger.Replace:
                        if (infinitive) return "to transform ";
                        else return "transformed ";
                    default: return "";
                }
            default:
                return "";
        }
    }
    public static string ElementMediatedText(Effect effect, string databaseName)
    {
        string s = FormatSourceName(effect.source) + " ";
        if (effect.Name.Contains("fading")) s += "fading ";

        if (effect.Title.Contains("fail")) s += "failed " + ElementMediatedVerb(effect.type, (Game.ElementChanger)effect.specialId, true) + "<color=lime>\"" + databaseName;
        else s += ElementMediatedVerb(effect.type, (Game.ElementChanger)effect.specialId, false) + "<color=lime>\"" + Database.LatestRequest.Name;
        s += "\"</color> ";

        if (effect.specialId == (int)Game.ElementChanger.Remove || effect.specialId == (int)Game.ElementChanger.Steal) s += "from ";
        else s += "on ";
        return s + FormatTarget(effect);
    }
    public static string ForceMediatedText(Effect effect)
    {
        string s = FormatSourceName(effect.source) + " ";
        if (effect.Name.Contains("fading")) s += "fading ";

        if (effect.intensity >= 0)
            s += "raised ";
        else
            s += "lowered ";

        return FormatTarget(effect) + "'s <color=magenta>" + (Game.Force)effect.id + "</color> " + effect.type + " by <color=red>" + Math.Abs(effect.intensity) + "</color>";
    }
    public static string EventText(Effect effect)
    {
        string s = "";
        switch (effect.type)
        {
            case Game.EffectType.Action:
                if (effect.source.Base.Name != effect.Name)
                {
                    s += "Through <color=cyan>[" + effect.source.Base.Name + "]</color>, " + FormatSourceName(effect.caster) + " decided to use ";
                }
                else s += FormatSourceName(effect.caster) + " used ";

                s += "<color=lightblue>[" + effect.Name + "]</color> on " + FormatTarget(effect);
                if (effect.Title.Contains("fail")) s += ", but it failed";
                break;
            case Game.EffectType.Damage:
                Source realSource = effect.source;
                while (realSource is Effect sourceFx)
                {
                    realSource = sourceFx.source;
                }
                s += FormatSourceName(realSource) + " ";
                if (effect.Name.Contains("fading")) s += "fading ";
                if (effect.Title.Contains("fail")) s += "failed to deal ";
                else s += "dealt ";
                s += "<color=red>" + Math.Abs(effect.intensity) + "</color> <color=magenta>" + (Game.Force)effect.id;
                if (effect.extraId > 0) s += " + " + (Game.Force)(effect.extraId);
                s += "</color> damage on " + FormatTarget(effect);
                break;
            case Game.EffectType.BarrierDamage:
                s += FormatSourceName(effect.source) + "'s <color=magenta>" + (Game.Force)effect.id + "</color> damage was absorbed by " + FormatSourceName(effect.target) + "'s "
                    + FormatSourceName(effect.target.Barriers[effect.target.Barriers.Count - 1]) + ", reducing the damage taken by <color=red>";
                if (effect.target.Barriers[effect.target.Barriers.Count - 1].charges > effect.intensity) s += effect.intensity;
                else s += effect.target.Barriers[effect.target.Barriers.Count - 1].charges;
                s += "</color>";
                break;
            case Game.EffectType.Heal:
                s += FormatSourceName(effect.source) + " ";
                if (effect.Name.Contains("fading")) s += "fading ";
                if (effect.Title.Contains("fail")) s += "failed to heal ";
                else s += "healed ";

                s += FormatTarget(effect) + " by <color=red>" + effect.intensity + "</color> life point";
                if (effect.intensity != 1) s += "s";
                s += " using <color=magenta>" + (Game.Force)effect.id;
                if (effect.extraId > 0) s += " + " + (Game.Force)(effect.extraId);
                s += "</color> force";
                break;
            case Game.EffectType.Buff:
                s += ElementMediatedText(effect, Database.Request.BuffName(effect.id));
                break;
            case Game.EffectType.Barrier:
                s += ElementMediatedText(effect, Database.Request.BarrierName(effect.id));
                break;
            case Game.EffectType.Field:
                s += ElementMediatedText(effect, Database.Request.FieldName(effect.id));
                break;
            case Game.EffectType.Item:
                s += ElementMediatedText(effect, Database.Request.ItemName(effect.id));
                break;
            case Game.EffectType.Minion:
                s += ElementMediatedText(effect, Database.Request.MinionName(effect.id));
                if (effect.specialId == (int)Game.ElementChanger.Replace)
                {
                    effect.target.name = Database.Request.MinionName(effect.id);
                    ((Minion)effect.target).controler.name = effect.target.name + "'s Controler";
                }
                break;
            case Game.EffectType.Denial:
                s += FormatSourceName(effect.source) + " ";
                if (effect.Name.Contains("fading")) s += "fading ";
                s += "<color=yellow>" + DenialVerb((Game.Denial)effect.id, effect.Title.Contains("fail")) + "</color>" + FormatTarget(effect);

                if (effect.intensity != 1) s += " for " + effect.intensity + " turns";
                else s += " for this turn";
                break;
            case Game.EffectType.Protection:
                s += FormatSourceName(effect.source) + " ";
                if (effect.Name.Contains("fading")) s += "fading ";
                if (effect.Title.Contains("fail")) s += "failed to grant ";
                else s += "granted ";
                s += "<color=yellow>" + (Game.Protection)effect.id + "</color> to " + FormatTarget(effect);
                if (effect.intensity != 1) s += " for " + effect.intensity + " turns";
                else s += " for this turn";
                break;
            case Game.EffectType.Storage:
                switch (effect.id)
                {
                    case 0:
                        if (effect.Title.Contains("fail")) s += "failed to store ";
                        else s += "stored ";
                        break;
                    case 1:
                        if (effect.Title.Contains("fail")) s += "failed to remove the stored ";
                        else s += "removed from its storage ";
                        break;
                }
                break;
            case Game.EffectType.Bonus:
            case Game.EffectType.Power:
            case Game.EffectType.Resistance:
            case Game.EffectType.Vulnerability:
                s += ForceMediatedText(effect);
                break;
            case Game.EffectType.Status:
                s += FormatSourceName(effect.source) + " ";
                if (effect.Name.Contains("fading")) s += "fading ";

                if (effect.intensity >= 0)
                    s += "raised ";
                else
                    s += "lowered ";

                s += FormatTarget(effect) + "'s <color=magenta>" + (Game.Status)effect.id + "</color> by <color=red>" + Math.Abs(effect.intensity) + "</color>";
                break;
            case Game.EffectType.LifeState:
                s += FormatSourceName(effect.source) + " ";
                switch (effect.intensity / 1000000)
                {
                    case 0:
                        if (effect.Title.Contains("fail") ||
                            effect.target.status[(int)Game.Status.Current_Life - 1] > effect.target.status[(int)Game.Status.Minimum_Life - 1])
                            s += "failed to kill ";
                        else s += "killed ";
                        break;
                    case 1:
                        if (effect.Title.Contains("fail")) s += "failed to ressurrect ";
                        else s += "ressurrected ";
                        break;
                }

                if (effect.Title.Contains("field")) s += "everybody";
                else s += FormatSourceName(effect.target);
                break;
            case Game.EffectType.Fading:
                s += FormatSourceName(effect.source) + " faded.";
                break;
        }

        if (effect.Title.Contains("fail")) s += " " + TranslateFailReason(effect.Text);
        else if (effect.Title.Contains("redirect")) s += " (Redirected by " + effect.Text.Replace("Redirect ", "") + ")";
        else if (effect.Text.Contains("Ignore")) s += " (" + effect.Text.Replace("Ignore", "made him/her ignore the target's") + ")";
        else if (effect.Title.Contains("Barriered")) s += "'s " + effect.Text.Replace("Barriered: ", "");
        else s += " " + effect.Text;

        if (effect.Title.Contains("¬")) s += " (x" + effect.Title.Split('¬')[1] + ")";

        return s.Replace("_", " ");
    }

    public static string TranslateFailReason(string failCode)
    {
        switch (failCode)
        {
            case "Sleep":
                return "because he/she is asleep";
            case "Stun":
                return "because he/she is stunned";
            case "Paralysis":
                return "because he/she is paralyzed";
            case "Disarm":
                return "because he/she is disarmed";
            case "Exhaustion":
                return "because he/she is exhausted";
            case "Hurling":
                return "because he/she is hurled";
            case "Blindness":
                return "because he/she is blind";
            case "Madness":
                return "because he/she is mad";
            case "KnockDown":
                return "because he/she is knocked down";
            case "Daze":
                return "because he/she is dazed";
            case "Isolation":
                return "because he/she is isolated";
            case "Root":
                return "because he/she is rooted";
            case "Demoralization":
                return "because he/she is demoralyzed";
            case "Despair":
                return "because he/she is desperate";
            case "Pacification":
                return "because he/she is pacified";
            case "Taunt":
                return "because he/she is taunted";
            case "Silence":
                return "because he/she is silenced";
            case "Freeze":
                return "because he/she is frozen";
            case "Sabotage":
                return "because he/she was sabotaged";
            case "Fear":
                return "because he/she is afraid";
            case "Death":
                return "because this target is dead";
            case "Refuge":
                return "because of this target's refuge";
            case "Incorporeal":
                return "because it went straight through its target's incorporeal body";
            case "Block":
                return "because it was blocked";
            case "Parry":
                return "because it was parried";
            case "Dodge":
                return "because it was dodged";
            case "Retreat":
                return "because of this target's retreat";
            case "Wall":
                return "because it hit the wall this target is hiding behind";
            case "Banishment":
                return "because this target is banished";
            case "Preparation":
                return "because this target was prepared";
            case "Watch":
                return "because this target was watching";
            case "PreInformation":
                return "because this target already knew it would happen";
            case "Settlement":
                return "because this target is settled";
            case "Insurgency":
                return "because of this target's insurgency";
            case "Nullification":
                return "because this target is nullified";
            case "Love":
                return "because this target is lovely";
            case "Hate":
                return "because he/she hates this target";
            case "Ward":
                return "because this target is warded";
            case "Stability":
                return "because this target is stable";
            case "Hostility":
                return "because this target is hostile";
            case "Hiding":
                return "because this target is hidden";
            case "OwnBuffAbsorption":
                return "because he/she cannot absorb its own buffs";
            case "NoBuffs":
                return "because this target has no buffs";
            case "NoSpecBuff":
                return "because this target doesn't have the right buff";
            default:
                if (failCode.Contains("Dice")) return "because it scored " + failCode.Replace("Dice ", "");
                if (failCode.Contains("Counter")) return "because it was countered by " + failCode.Replace("Counter ", "");
                return "because of something unkown";
        }
    }
}
