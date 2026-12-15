using UnityEngine;
using UnityEngine.Networking;
using System.Collections;
using System.Collections.Generic;
using System;
using UnityEngine.SceneManagement;

public static class Game
{
    #region Enums
    public enum ActionClass     { Attack, Technique, Ability };
    public enum UnifiedType     { ArmedOwnHarmful, UnarmedExternalHarmless };
    public enum UnifiedClass    { MeleeMovementMagic, RangedCommandMorphing };
    public enum AttackType      { Armed,    Unarmed };
    public enum AttackClass     { Melee,    Ranged };
    public enum TechniqueType   { Own,      External };
    public enum TechniqueClass  { Movement, Command };
    public enum AbilityType     { Harmful,  Harmless };
    public enum AbilityClass    { Magic,    Morphing };
    public enum EffectType      { Action, Damage, BarrierDamage, Heal, Buff, Barrier, Field, Item, Minion, Guardian, Denial, Protection,
                                    Power, Resistance, Status, Vulnerability, Bonus,
                                    Fading, Storage, LifeState, Meta };
    public enum EffectClass     { Instant, Periodic, Modifier, Triggering };

    public enum Status          { None, Maximum_Life, Current_Life, Minimum_Life, Speed };
    public enum Denial          { None, Disarm,         Exhaustion, Hurling,    Blindness,      Paralysis,
                                        Isolation,      Daze,       Root,       Demoralization, KnockDown,
                                        Silence,        Freeze,   Pacification, Taunt,          Despair,
                                        Sleep,          Madness,    Stun,       Sabotage,       Fear    };
    public enum Protection      { None, Parry,          Dodge,      Retreat,    Wall,           Block,
                                        PreInformation, Watch,      Settlement, Insurgency,     Preparation,
                                        Ward,           Stability,  Love,       Hate,           Nullification,
                                        Refuge,         Banishment, Incorporeal,Hostility,      Hiding  };
    public enum Force           { None, Slashing, Piercing, Shocking, Crushing, Fire, Nature, Frost, Lightning, Shadow, Holy, Arcane, Soul, Organic, Mental, Chemical, Sound,
        End, Physical, Elemental, Mystical, Sensory, All };
    public enum Act { Q, W, E, R };
    public enum ElementChanger { None, Add, Remove, Steal, GiveAway, Replace, Swap, Convert, Invert, Reverse}

    //public enum Hero { Empty, Abathur, Illidan, Kratos, Landgraab, Mario, Nomad, Pikachu, SubZero,  Thresh, Yugi, Testiel };
    //public enum Universe { Empty, Starcraft, World_Of_Warcraft, God_Of_War, The_Sims, Super_Mario_World, Pokemon, Mortal_Kombat, Call_Of_Duty, League_Of_Legends, YuGiOh };
    //public enum Trait { Empty, AbathurT, IllidanT, KratosT, LandgraabT, MarioT, NomadT, PikachuT, SubZeroT, ThreshT, YugiT };
    //public enum Skill { Empty,  AbathurQ,       AbathurW,       AbathurE,       AbathurR,
    //                            IllidanQ,       IllidanW,       IllidanE,       IllidanR,
    //                            KratosQ,        KratosW,        KratosE,        KratosR,
    //                            LandgraabQ,     LandgraabW,     LandgraabE,     LandgraabR,
    //                            MarioQ,         MarioW,         MarioE,         MarioR,
    //                            NomadQ,         NomadW,         NomadE,         NomadR,
    //                            PikachuQ,       PikachuW,       PikachuE,       PikachuR,
    //                            SubZeroQ,       SubZeroW,       SubZeroE,       SubZeroR,
    //                            ThreshQ,        ThreshW,        ThreshE,        ThreshR,
    //                            YugiQ,          YugiW,          YugiE,          YugiR,

    //                            TestielQ,       TestielW,       TestielE,       TestielR,

    //                            MarioE1,        MarioE2,        MarioE3,        MarioE4,
    //                            MarioR1,        MarioR2,        MarioR3,        MarioR4,
    //                            ThreshQ1,       ThreshW1,       ThreshE1,
    //                            YugiQ1,         YugiQ2,         YugiQ3,         YugiQ4,         
    //                            YugiW1,         YugiW2,         YugiW3,         YugiW4,  
    //                            YugiE1,         YugiE2,         YugiE3,         YugiE4,     
    //                            YugiR1,         YugiR2,         YugiR3,         YugiR4,
    //                            defaultQ,       defaultW,       defaultE,       defaultR
    //};

    //public enum Minion  { Empty, Predefined, Random, Between, RandomEnemy,RandomAllied,Beggining, Testling, Zerg_Drone, Healthy_Larva, Failed_Larva, Ending };
    //public enum Buff    { Empty, Predefined, Random, Between, MostRecent, LeastRecent, Beggining, TestielSCurse, TestielSBlessing,
    //    Biomass,                Biomass_Absorption,     DNA_Sequence,           Chitinous_Plating,      Growth_Hormone,
    //    Symbiote,               Metabolic_Boost,        Hypothalamus_Bulk_Up,   Pupillary_Response,     Adaptative_Plating,
    //    Tissue_Assimilation,    Regenerative_Acid,      Muscular_Augments,      Exposed_Flesh,          Unstrechable_Skin,
    //    Atrophied_Legs,         Pulsating_Acid_Sacs,    Open_Jaws,              Body_Heat_Up,           Body_Cooling,
    //    Mydriasis,              Myosis,                 Swarm_Zerg_Plating,     Hybrid_Zerg_Plating,    Infested_Zerg_Plating,
    //    Primal_Zerg_Plating,    Acid_Regeneration,      Incoming_Evolution,
    //    Demons_Bite_Assault,    Felfire_Trail,          Fel_Interception,       Blade_Dance,        Evasion,
    //    Mana_Burn,              Glide,                  Blur,                   Immolation,             Spectral_Sight,     Vengeful_Retreat,
    //    Chaos_Blades,           Demonic_Wards,          Demon_Spikes,           Demonic_Infusion,       Demonic_Corruption,
    //    Ending };
    //public enum Barrier  { Empty, Predefined, Random, Between, MostRecent, LeastRecent, Beggining, TestingWard,
    //    Ancillary_Carapace,     Symbiotes_Spittle,      Evolution_Chrysallis,    Corrosive_Acid_Sac,   Ending };
    //public enum Item    { Empty, Predefined, Random, Between, MostRecent, LeastRecent, Beggining, TestBlades, WarglaiveOfAzzinoth, Ending };
    //public enum Field   { Empty, Predefined, Random, Between, MostRecent, LeastRecent, Beggining, TestRoom, Ending };
    public enum Request
    {
        Empty, EffectType, EffectClass, EffectID, EffectIntensity, EffectPriority, EffectSpecialID, EffectExtraID, EffectChance,
        EffectCaster, EffectTarget, EffectSource, EffectSpecialTarget, EffectFailCode, DefinedInt, ActionClass0, ActionClass1, ActionClass2,
        MetaCaster, MetaTarget, MetaSource, MetaSpecialTarget, CalculatedInt, StoredSource, ActionCaster, ActionTarget, ActionAct, lastModified,
        casterBuff, targetBuff, metaCasterBuff, metaTargetBuff,
    };
    public enum Trigger { Empty,
        Acting, ProjectingAction, CounteredByDenial, CounteredByProtection, DealingLifeDamage, DealingBarrierDamage, BreakingBarrier, Healing, Denying, Protecting,
        Applying, Dispelling, Absorbing, Expelling,     //Buff
        Building, Detaching, Replacing, Transferring,   //Barrier
        Creating, Breaking, Stealing, Giving,           //Item
        Stablishing, Destroying, Passing, Claiming,     //Field
        Spawning, Unsummoning,/*Enslaving, Sending,*/ Transforming,    //Minion
        Powering, Resisting, Statusing, Vulnerabiliting, Bonusing,       //PowerUp
        //PoweringDown, ResistingDown, StatusingDown,     //PowerDown
        HeroKilling, MinionKilling,
        BeingTargeted, BeingProjected, SavedByDenial, SavedByProtection, TakingLifeDamage, TakingBarrierDamage, TakingBarrierBreaking, BeingHealed, BeingDenied, BeingProtected,
        GettingApplied, GettingDispelled, GettingAbsorbed, GettingExpelled,
        GettingBuilt, GettingDetached, GettingReplaced, GettingTransferred,
        GettingCreated, GettingBroken, GettingStolen, Receiving,
        BeingPowered, BeingResisted, BeingStatused, BeingVulnerabilited, BeingBonused,
        //BeingPoweredDown, BeingResistedDown, BeingStatusedDown,
        HeroDying, MinionDying, ActionGenerating,
        NumOfTriggers };
    public enum Meta    { Empty, effectDispatcher, actionDispatcher, defineType, defineClass, defineID, defineIntensity, definePriority, defineSpecialID, defineExtraID, defineChance,
                            defineCaster, defineTarget, defineSource, defineSpecialTarget, defineCondition, endCondition, requestInt, requestSource, sum, mult,
                            defineActionClass0, defineActionClass1, defineActionClass2, defineActionTarget, defineActionCaster, setFail, setRedirect, setTarget, setCaster,
                            setActionTarget, setActionCaster, setActionFail, setActionIgnore, setActionRedirect, setIntensity, copyTriggering, storageAdd, storageRemove,
                            announcement, setCharges
    };
    public enum Condition { Empty, AequalB, AgreaterThanB, AlessThanB, AnotEqualB, AgreaterOrEqualB, AlessOrEqualB };
    public enum Target
    {
        Predefined, Self, Aim, Random, RandomAlly, RandomFoe, All, AllAllies, AllFoes,
        RandomHero, RandomAlliedHero, RandomEnemyHero, AllHeroes, AllAlliedHeroes, AllEnemyHeroes,
        RandomMinion, RandomAlliedMinion, RandomEnemyMinion, AllMinions, AllAlliedMinions, AllEnemyMinions,
        Caster, MostRecent, LeastRecent
    }
    public enum DynamicID
    {
        Unknown,    RandomOnTarget, NewestOnTarget, OldestOnTarget, StrongestOnTarget, WeakestOnTarget, LongestOnTarget, ShortestOnTarget, StoredInTarget,
                    RandomOnCaster, NewestOnCaster, OldestOnCaster, StrongestOnCaster, WeakestOnCaster, LongestOnCaster, ShortestOnCaster, StoredInCaster,
                    RandomOnDatabase, Amount
    }
    #endregion

    public static int numHeros = 11;
    public static class Current
    {
        public static float RandomSeed = 0;
        public static int RandomCounter = 0;
        public static string username = "";
        public static Manager Manager = null;
        public static int GroupSize = 3;
        public static Player User = null;
        public static Player Adversary = null;
        public static List<FMHero> PlayerGroup = new List<FMHero>();
        public static List<FMHero> EnemyGroup = new List<FMHero>();
    }
    //public static bool server = false;
    //public static List<PlayerInfo> NetworkedPlayers = new List<PlayerInfo>();

    public static void SyncSort(this List<Character> list)
    {
        //string rs = "Before Sort: ";
        //foreach (Character character in list) rs += character.Name + ", ";
        //BattleManager.Instance.addToLog(rs + "\n");
        //Debug.Log(rs);
        Dictionary<Character,float> priority = new Dictionary<Character, float>();
        List<FMThing> repeated = new List<FMThing>();
        foreach (Character character in list)
        {
            priority[character] = character.Base.ID;
            if (repeated.Contains(character.Base))
            {
                if (Current.User != null)//is online
                {
                    if (BattleManager.Instance.alliedHeroes.Contains(character as Hero) ||
                       BattleManager.Instance.alliedMinions.Contains(character as Minion))
                    {   //is ally
                        if (Current.User.View.ViewID > Current.Adversary.View.ViewID) priority[character] += 0.5f;
                        else priority[character] -= 0.5f;
                    }   //is enemy
                    else if (Current.Adversary.View.ViewID > Current.User.View.ViewID) priority[character] += 0.5f;
                    else priority[character] -= 0.5f;
                }
            }
            else
            {
                repeated.Add(character.Base);
            }
            if (character is Hero) priority[character] += 1000000;
        }
        list.Clear();
        foreach(Character auxChar in priority.Keys)
        {
            int index = 0;
            for(int i = 0; i < list.Count; i++)
            {
                if (priority[list[i]] < priority[auxChar]) break;
                index++;
            }
            list.Insert(index, auxChar);
        }

        //string afs = "After Sort: ";
        //foreach (Character character in list) afs += character.Name + ", ";
        //BattleManager.Instance.addToLog(afs + "\n");
        //Debug.Log(afs);
    }

    public static void ResetRandom()
    {
        Current.RandomCounter = 0;
    }
    public static float PseudoRandom()
    {
        Current.RandomCounter++;
        float pseudoRandom = (Current.RandomSeed * 7452 + 2375) / Current.RandomCounter;
        //BattleManager.Instance.addToLog(Current.RandomCounter + " => " + pseudoRandom + "\n");
        return pseudoRandom % 100;
    }
    public static int RandomRange(int minInclusive, int maxInclusive)
    {
        int randonInt = (int)((maxInclusive - minInclusive) * PseudoRandom() / 100) + minInclusive;
        //BattleManager.Instance.addToLog(Current.RandomCounter + " => " + randonInt + "\n");
        return randonInt;
    }
    public static float RandomFloatRange(float minInclusive, float maxInclusive)
    {
        return ((maxInclusive - minInclusive) * PseudoRandom() / 100) + minInclusive;
    }
    public static bool RandomBool()
    {
        return PseudoRandom() >= 50;
    }

    public static void changeHero(int position, FMHero newHero)
    {
        if (!newHero.Equals(Database.Request.Heroes[0]))
        {
            int repeatedHero = Current.PlayerGroup.FindIndex(x => x == newHero);
            if (repeatedHero >= 0)
            {
                Current.PlayerGroup[repeatedHero] = Database.Request.Heroes[0];
            }
        }
        Current.PlayerGroup[position] = newHero;
    }

    public static int[] springInterpolation(int target, int origin, int current, int velocity, int acceleration, int exceed)
    {
        int[] values = { 0, 0, 0 };
        
        if ( velocity == 0)
        {
            if (exceed == 0)
            {
                if (target > current) velocity += acceleration;
                else velocity -= acceleration;
            }
            else velocity += acceleration;
        }
        else if ( velocity > 0 )
        {
            if (exceed == 0) velocity += acceleration;
            else velocity -= acceleration;

            if ( target + (0.4f)*(Math.Abs(target - origin)) < current )
            {
                velocity *= -1;
                origin = (int)(target + 0.4f * Math.Abs(target - origin));
                exceed = 1;
            }
        }
        else
        {
            if (exceed == 0) velocity -= acceleration;
            else velocity += acceleration;

            if (target - (0.4f) * (Math.Abs(target - origin)) > current)
            {
                velocity *= -1;
                origin = (int)(target - 0.4f * Math.Abs(target - origin));
                exceed = 1;
            }
        }
        values[0] = velocity;
        values[1] = exceed;
        values[2] = origin;
        return values;
    }

    public static void SetRandomEnemies()
    {
        foreach (FMHero h in Current.PlayerGroup)
        {
            Current.EnemyGroup.Add(Database.Request.Heroes[UnityEngine.Random.Range(1, numHeros)]);
        }
    }

    public static void SetGroupsByPlayer()
    {
        Current.PlayerGroup.Clear();
        Current.EnemyGroup.Clear();
        for (int i = 0; i < Current.User.ChosenHeroes.Count; i++)
        {
            Current.PlayerGroup.Add(Database.Request.Heroes[Current.User.ChosenHeroes[i]]);
            Current.EnemyGroup.Add(Database.Request.Heroes[Current.Adversary.ChosenHeroes[i]]);
        }
    }
    public static void ResetGroup()
    {
        Current.GroupSize = 3;
        Current.PlayerGroup.Clear();
        Current.PlayerGroup.Add(Database.Request.Heroes[0]);
        Current.PlayerGroup.Add(Database.Request.Heroes[0]);
        Current.PlayerGroup.Add(Database.Request.Heroes[0]);
    }
}
