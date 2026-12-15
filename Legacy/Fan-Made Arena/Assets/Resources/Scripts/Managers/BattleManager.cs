using System;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;
using UnityEngine.Networking;

public class BattleManager : Manager
{
    #region Fields and Properties
    public static BattleManager Instance;

    public Transform Graveyard, EventQueue, ActionsQueue, Temp;
    public RectTransform infoBox, fightButton, currentEvent, actionRaceArea, actionRaceRect, SolidMask, EchoMask;
    public ResizableArea infoArea, alliedHeroArea, enemyHeroArea, alliedMinionArea, enemyMinionArea, fieldArea, logArea;
    public Image infoImage, currentImage, currentEcho, globalAim, globalCasterLights;
    public Text infoText, infoTittle, currentText, currentSpeedNumber, log;
    
    public Character aimingCharacter = null, currentEventTarget = null, currentEventCaster = null;

    public List<Hero> alliedHeroes, enemyHeroes;
    public List<Minion> alliedMinions, enemyMinions;
    public List<Character> deadCharacters = new List<Character>(), livingCharacters = new List<Character>();
    public List<Field> activeFields;

    public List<Action> orderedActions = new List<Action>();
    public List<Effect> eventQueue = new List<Effect>();

    public List<Element> existingElements = new List<Element>();
    public List<Element> fadingElements = new List<Element>();

    public List<Effect>[] triggerableEffects = new List<Effect>[(int)Game.Trigger.NumOfTriggers];
    public Effect underCreation = null, forCreation = null;
    
    public Source sourceComparator, lastModified = null;
    public int intComparator, turnCounter = 0;

    float eventTime, currentSpeed = 0, currentEventSpeed = 0;
    public float SpeedFactor = 1;


    public bool aimStateChange = false, eventPhase = false, activeHelp = false, periodicCheckig = false, playerReady = false, enemyReady = false;

    public string displayedName, displayedTitle, displayedText;

    #endregion

    #region Frame Updates
    public void SetSpeedFactor(float newSpeedFactor)
    {
        SpeedFactor = newSpeedFactor;
    }
    private void Awake()
    {
        Instance = this;
    }
    new void Start()
    {
        base.Start();
        for (int i = 0; i < triggerableEffects.Length; i++)
        {
            triggerableEffects[i] = new List<Effect>();
        }
        //FMHero[] testingHeros = { FMHero.Testiel, FMHero.Testiel, FMHero.Testiel };
        //FMHero[] testingEnemies = { FMHero.Testiel };
        //initializeBattle(testingHeros, testingEnemies);
        if(Game.Current.User != null)
        {
            Game.SetGroupsByPlayer();
        }
        initializeBattle(Game.Current.PlayerGroup.ToArray(), Game.Current.EnemyGroup.ToArray());
    }

    void Update()
    {
        //Debug.LogWarning(triggerableEffects[5].Count);
        if (Game.Current.Adversary != null) //online
        {
            if (Game.Current.User.IsReady && Game.Current.Adversary.IsReady)
            {
                Game.Current.User.CallTurnStart();
            }
        }
        else if (playerReady && enemyReady) //offline
        {
            playerReady = false;
            enemyReady = false;
            startTurn();
        }
        if (eventTime <= 0)
        {
            eventTime = 0;
            if (eventPhase)
            {
                if (currentEventCaster != null) currentEventCaster.flashing = false;
                if (currentEventTarget != null) currentEventTarget.flashing = false;
                globalAim.gameObject.SetActive(false);
                globalCasterLights.gameObject.SetActive(false);
                if (orderedActions.Count > 0)
                {
                    if (eventQueue.Count > 0)
                    {
                        if (eventQueue[0].priority < orderedActions[0].priority)
                            resolveActions();
                        else
                            resolveEventQueue();
                    }
                    else
                        resolveActions();
                }
                else
                    resolveEventQueue();
            }
        }
        else
        {
            float TimeSpeed = SpeedFactor * Time.deltaTime;
            eventTime -= TimeSpeed;
            EchoMask.sizeDelta += new Vector2(TimeSpeed * 50, TimeSpeed * 50);
            currentEcho.color = new Color(1, 1, 1, currentEcho.color.a - (TimeSpeed / 4));
            foreach (ActionRacer actRac in actionRaceArea.GetComponentsInChildren<ActionRacer>() )
            {
                actRac.sprite.color = new Color(1, 1, 1, (currentSpeed - float.Parse(actRac.speed.text)));
                actRac.speed.color = new Color(1, 1, 1, (currentSpeed - float.Parse(actRac.speed.text)));
            }
            if (currentSpeed - currentEventSpeed > 0)
                currentSpeed -= (TimeSpeed / 6) * (currentSpeed - currentEventSpeed);
            else
                currentSpeed -= (TimeSpeed / 3) * (currentSpeed - currentEventSpeed);

            currentSpeedNumber.text = "" + (int)currentSpeed;
            actionRaceArea.SetParent(this.transform, false);
            actionRaceArea.transform.position = new Vector3(0, 3150 + (((float)currentSpeed / 1000) * -3150));
            actionRaceArea.SetParent(actionRaceRect, false);
        }

        if (aimingCharacter != null)
        {
            if (aimStateChange)
            {
                aimingCharacter.flashing = true;
                aimStateChange = false;
                globalAim.gameObject.SetActive(true);
            }
            globalAim.transform.position = Input.mousePosition;
        }

    }
    #endregion

    #region UI
    public void setAim(Character target)
    {
        if (aimingCharacter != null)
        {
            aimingCharacter.aim = target;
            if (aimingCharacter is Hero)
            {
                Hero aux = (Hero)aimingCharacter;
                aux.controler.UpdateAim();
            }
            else
            {
                Minion aux = (Minion)aimingCharacter;
                aux.controler.UpdateAim();
            }
            cancelAim();
        }
    }
    public void cancelAim()
    {
        if (aimingCharacter != null)
        {
            aimingCharacter.flashing = false;
            aimingCharacter = null;
            globalAim.gameObject.SetActive(false);
        }
    }
    public void setInfo(FMThing info)
    {
        infoTittle.text = info.Name;
        infoText.text = info.Text;
        infoImage.sprite = info.Icon;
    }
    public void toggleInfo()
    {
        if (!eventPhase)
        {
            if( activeHelp )
            {
                infoBox.gameObject.SetActive(true);
                activeHelp = false;
            }
            else
            {
                infoBox.gameObject.SetActive(false);
                activeHelp = true;
            }
        }
    }
    public void eventQueueAdd(Effect effect)
    {
        eventQueue.Add(effect);
        effect.transform.SetParent(EventQueue);
    }
    public void orderedActionsAdd(Action action)
    {
        orderedActions.Add(action);
        action.transform.SetParent(ActionsQueue);
    }
    int codeAimArrayPos(Character aim)
    {
        if (aim is Hero aimedHero)
        {
            if (alliedHeroes.Contains(aimedHero))
            {
                for (int i = 0; i < alliedHeroes.Count; i++)
                {
                    if (alliedHeroes[i].Equals(aim))
                        return i;
                }
            }
            else if (enemyHeroes.Contains(aimedHero))
            {
                for (int i = 0; i < enemyHeroes.Count; i++)
                {
                    if (enemyHeroes[i].Equals(aim))
                        return i;
                }
            }
        }
        else if (aim is Minion aimedMinion)
        {
            if (alliedMinions.Contains(aimedMinion))
            {
                for (int i = 0; i < alliedMinions.Count; i++)
                {
                    if (alliedMinions[i].Equals(aim))
                        return i;
                }
            }
            else if (enemyMinions.Contains(aimedMinion))
            {
                for (int i = 0; i < enemyMinions.Count; i++)
                {
                    if (enemyMinions[i].Equals(aim))
                        return i;
                }
            }
        }
        return -1;
    }
    public void addToLog(string line)
    {
        log.text = log.text + line;
        if (line.Length > 36)
        {
            int addittionalLines = line.Length / 36;
            for (int i = 1; i < addittionalLines; i++)
            {
                logArea.Add();
            }
        }
        else
        {
            logArea.Add();
        }
    }
    #endregion

    #region Clones
    int codeAimGroup(Character aim)
    {
        if (aim is Hero aimedHero)
        {
            if (alliedHeroes.Contains(aimedHero))
                return 0;
            else if (enemyHeroes.Contains(aimedHero))
                return 2;
        }
        else if (aim is Minion aimedMinion)
        {
            if (alliedMinions.Contains(aimedMinion))
                return 1;
            else if (enemyMinions.Contains(aimedMinion))
                return 3;
        }
        return -1;
    }
    #endregion

    #region Battle Flow
    public void defineOrders()
    {
        if (Game.Current.Adversary == null) //SinglePlaying
        {
            //runIA();
            enemyReady = true;
        }
        else
        {
            List<int> orderStream = new List<int>();
            for (int i = 0; i < alliedHeroes.Count; i++)
            {
                Debug.Log("Geting heroes orders + " + alliedHeroes[i]);
                orderStream.Add(0);
                orderStream.Add(i);
                orderStream.Add(codeAimGroup(alliedHeroes[i].aim));// + 2) % 4);
                orderStream.Add(codeAimArrayPos(alliedHeroes[i].aim));
                orderStream.Add((int)alliedHeroes[i].act);
                orderStream.Add(alliedHeroes[i].decision);
            }
            for (int i = 0; i < alliedMinions.Count; i++)
            {
                Debug.Log("Geting minions orders + " + alliedMinions[i]);
                orderStream.Add(1);
                orderStream.Add(i);
                orderStream.Add(codeAimGroup(alliedMinions[i].aim));// + 2) % 4);
                orderStream.Add(codeAimArrayPos(alliedMinions[i].aim));
                orderStream.Add(0);
                orderStream.Add(0);
            }
            Game.Current.User.ShareOrders(orderStream.ToArray());
        }

        fightButton.gameObject.SetActive(false);
        playerReady = true;
    }
    void initializeBattle(FMHero[] playerGroup, FMHero[] enemyGroup)
    {
        int currentHero = 0;
        foreach (FMHero alliedHeroBase in playerGroup)
        {
            Hero alliedHero = Instantiate(Resources.Load<Hero>("Prefabs/Hero"));
            alliedHero.transform.position -= new Vector3(0, alliedHeroArea.itemHeight * currentHero++, 0);
            alliedHero.transform.SetParent(alliedHeroArea.area, false);
            alliedHeroes.Add(alliedHero);
            alliedHero.Original = alliedHeroBase;
            alliedHero.setToTheCore();
            alliedHero.name = alliedHeroBase.Name;
            alliedHeroArea.Add();
            livingCharacters.Add(alliedHero);
            HeroControl controler = Instantiate(Resources.Load<HeroControl>("Prefabs/HeroControlBox"));
            controler.transform.SetParent(alliedHero.transform, false);
            controler.hero = alliedHero;
            alliedHero.controler = controler;
            alliedHero.controler.setHeroAct("Q");
            controler.name = alliedHero.name + "'s Controler";
            alliedHero.controler.UpdateAim();
            controler.gameObject.SetActive(false);
        }
        currentHero = 0;
        foreach (FMHero enemyHeroBase in enemyGroup)
        {
            Hero enemyHero = Instantiate(Resources.Load<Hero>("Prefabs/Hero"));
            enemyHero.transform.Rotate(0, 180, 0);
            enemyHero.transform.position -= new Vector3(0, enemyHeroArea.itemHeight * currentHero++, 0);
            enemyHero.transform.SetParent(enemyHeroArea.area, false);
            enemyHeroes.Add(enemyHero);
            enemyHero.Original = enemyHeroBase;
            enemyHero.setToTheCore();
            enemyHero.name = enemyHeroBase.Name;
            enemyHeroArea.Add();
            livingCharacters.Add(enemyHero);
            enemyHero.lifePoints.transform.Rotate(0, 180, 0);
        }
        livingCharacters.SyncSort();
        runTraits();
    }
    public void runTraits()
    {
        foreach (Character character in livingCharacters)
        {
            if (character is Hero hero)
            {
                List<Action> traitActs = Database.Request.TraitActions(hero.Current.trait, hero, hero);
                foreach (Action trait in traitActs)
                {
                    orderedActionsAdd(trait);
                }
            }
        }
        //foreach (Hero ally in alliedHeroes)
        //{
        //    List<Action> traitActs = Database.Request.TraitActions(ally.Current.trait, ally, ally);
        //    foreach (Action trait in traitActs)
        //    {
        //        orderedActionsAdd(trait);
        //    }
        //}
        //foreach (Hero enemy in enemyHeroes)
        //{
        //    List<Action> traitActs = Database.Request.TraitActions(enemy.Current.trait, enemy, enemy);
        //    foreach (Action trait in traitActs)
        //    {
        //        orderedActionsAdd(trait);
        //    }
        //}

        fightButton.gameObject.SetActive(false);
        infoBox.gameObject.SetActive(false);
        currentEvent.gameObject.SetActive(true);

        currentSpeed = 1000;

        eventPhase = true;
    }
    public void startTurn()
    {
        infoBox.gameObject.SetActive(false);
        currentEvent.gameObject.SetActive(true);
        foreach (Hero existingHero in alliedHeroes)
            existingHero.controler.gameObject.SetActive(false);
        foreach (Minion existingMinion in alliedMinions)
            existingMinion.controler.gameObject.SetActive(false);

        resolveTrigger(null, (int)Game.Trigger.ActionGenerating);
        getOrders();
        currentSpeed = 1000;

        eventPhase = true;
    }

    public void periodicChecking()
    {
        if (!periodicCheckig)
        {
            int periodicNumber = 0;
            foreach (Element existingElement in existingElements)
            {
                foreach (Effect periodicEffect in existingElement.effects)
                {
                    if (periodicEffect.classification == Game.EffectClass.Periodic)
                    {
                        Effect periodicFx = Effect.New("", periodicEffect);
                        periodicFx.priority = 2 + periodicNumber++;
                        periodicFx.intensity *= existingElement.charges;
                        if (existingElement is Field)
                        {
                            foreach(Character existingCharacter in livingCharacters)
                            {
                                periodicFx.target = existingCharacter;
                                eventQueueAdd(Effect.New("", periodicFx));
                            }
                            AnnounceFieldEffect(periodicFx);
                        }
                        else
                        {
                            eventQueueAdd(periodicFx);
                        }
                    }
                }
                if (!existingElement.permanent && existingElement.duration > 0)
                    if (--existingElement.duration <= 0)
                        fadingElements.Add(existingElement);
            }
            periodicCheckig = true;
        }
        else if (fadingElements.Count == 0)
        {
            endTurn();
        }

        foreach (Element fadingElement in fadingElements) fadeElement(fadingElement, 1);

        fadingElements.Clear();
    }

    public void endTurn()
    {
        eventPhase = false;
        periodicCheckig = false;
        globalCasterLights.transform.SetParent(GameObject.FindObjectOfType<Canvas>().transform, false);
        globalAim.transform.SetParent(GameObject.FindObjectOfType<Canvas>().transform, false);

        foreach (ActionRacer actRacer in actionRaceArea.GetComponentsInChildren<ActionRacer>())
            Destroy(actRacer.gameObject);
        foreach (Transform transform in Temp)
            Destroy(transform.gameObject);
        //foreach (Effect tempEffect in Temp.GetComponentsInChildren<Effect>())
        //    Destroy(tempEffect.gameObject);
        //foreach (Action actionTaken in Temp.GetComponentsInChildren<Action>())
        //    Destroy(actionTaken.gameObject);
        //foreach (Action trash in GameObject.FindObjectsOfType<Action>())
        //    if (!orderedActions.Contains(trash) && trash.GetComponentInParent<Minion>() == null)
        //    {
        //        Debug.LogError("I found a trash out of the temp!" + trash + " in " + trash.transform.parent, trash.transform);
        //        Debug.Break();
        //        //Destroy(trash.gameObject);
        //    }

        //List<Character> existingCharacters = new List<Character>();
        //existingCharacters.AddRange(alliedHeroes);
        //existingCharacters.AddRange(enemyHeroes);
        //existingCharacters.AddRange(alliedMinions);
        //existingCharacters.AddRange(enemyMinions);
        foreach (Character existingCharacter in livingCharacters)
        {
            existingCharacter.age++;
            for (int index = 0; index < 18; index++)
            {
                if (existingCharacter.denial[index] > 0) existingCharacter.denial[index]--;
                if (existingCharacter.denial[index] > 0) existingCharacter.denial[index]--;
            }
        }
        foreach (Hero existingHero in alliedHeroes) existingHero.controler.gameObject.SetActive(true);
        foreach (Minion existingMinion in alliedMinions) existingMinion.controler.gameObject.SetActive(true);

        //for (int index = 0; index < 18; index++)
        //{
        //    foreach (Hero existingHero in alliedHeroes)
        //    {
        //        existingHero.controler.gameObject.SetActive(true);
        //        if (existingHero.denial[index] > 0) existingHero.denial[index]--;
        //        if (existingHero.denial[index] > 0) existingHero.denial[index]--;
        //    }
        //    foreach (Hero existingHero in enemyHeroes)
        //    {
        //        if (existingHero.denial[index] > 0) existingHero.denial[index]--;
        //        if (existingHero.denial[index] > 0) existingHero.denial[index]--;
        //    }
        //    foreach (Minion existingMinion in alliedMinions)
        //    {
        //        existingMinion.controler.gameObject.SetActive(true);
        //        if (existingMinion.denial[index] > 0) existingMinion.denial[index]--;
        //        if (existingMinion.denial[index] > 0) existingMinion.denial[index]--;
        //    }
        //    foreach (Minion existingMinion in enemyMinions)
        //    {
        //        if (existingMinion.denial[index] > 0) existingMinion.denial[index]--;
        //        if (existingMinion.denial[index] > 0) existingMinion.denial[index]--;
        //    }
        //}

        foreach (List<Effect> triggeringEffectList in triggerableEffects)
        {
            triggeringEffectList.RemoveAll(item => item == null);
        }

        turnCounter++;

        fightButton.gameObject.SetActive(true);
        currentEvent.gameObject.SetActive(false);
    }
    #endregion

    #region Resolutions
    void resolveActions()
    {
        if (orderedActions.Count > 0)
        {
            orderedActions.Sort((y, x) => x.priority.CompareTo(y.priority));
            foreach (Effect orderedFx in orderedActions[0].effects)
            {
                resolveTrigger(orderedFx, (int)Game.Trigger.ProjectingAction);
                resolveTrigger(orderedFx, (int)Game.Trigger.BeingProjected);
            }
            //resolveActionSettingTrigger(orderedActions[0].effects[0], (int)Game.Trigger.ProjectingAction);
            //resolveActionSettingTrigger(orderedActions[0].effects[0], (int)Game.Trigger.BeingProjected);

            orderedActions[0].caster.projectAction(orderedActions[0]);
            orderedActions.RemoveAt(0);
            resolveEventQueue();
        }
        else
        {
            periodicChecking();
        }
    }

    void resolveEventQueue()
    {
        if (eventQueue.Count > 0)
        {
            eventQueue.Sort((y, x) => x.priority.CompareTo(y.priority));
            startEvent(eventQueue[0]);
        }
        else
        {
            periodicChecking();
        }
    }

    public void resolveDeath(Effect effect)
    {
        GameObject effectInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Effect"));
        Effect fx = effectInstance.GetComponent<Effect>();
        effectInstance.name = effect.target.name + "'s Death";

        fx.type =               Game.EffectType.LifeState;
        fx.classification =     Game.EffectClass.Instant;
        fx.priority =           effect.priority;
        fx.caster =             effect.caster;
        fx.target =             effect.target;
        fx.source =             effect;
        fx.Name =               "";
        fx.Title =              " ";
        fx.Text =               "";
        eventQueueAdd(fx);
    }

    public void resolveActionSettingTrigger(Effect triggeringEffect, int TriggeringEvent)
    {
        if (triggerableEffects[TriggeringEvent].Count > 0)
        {
            ResetFxUnderCreation();

            if (TriggeringEvent == (int)Game.Trigger.ActionGenerating)
            {
                Action action = Action.New();
                underCreation.source = action;
            }

            if (triggeringEffect == null)
            {
                Debug.Log("Trying to resolve an action setting trigger, but the triggering effect is null");
                triggeringEffect = underCreation;        //prevenir erros
            }

            for (int index = 0; index < triggerableEffects[TriggeringEvent].Count; index++)
            {
                Effect currentTriggerableFx = triggerableEffects[TriggeringEvent][index];
                if (currentTriggerableFx != null && triggeringEffect.source is Action sourceAction)
                {
                    if (TriggeringEvent == (int)Game.Trigger.ActionGenerating) resolveMetaEffect(triggeringEffect, currentTriggerableFx, true);
                    else if (((TriggeringEvent < (int)Game.Trigger.BeingTargeted) && //Trigger por caster
                            (sourceAction.caster == currentTriggerableFx.caster)) ||
                            ((TriggeringEvent >= (int)Game.Trigger.BeingTargeted) && //Trigger por target
                            (sourceAction.target == currentTriggerableFx.target)))
                    {
                        resolveMetaEffect(triggeringEffect, currentTriggerableFx, true);
                    }
                }
            }
            if (TriggeringEvent == (int)Game.Trigger.ActionGenerating)
            {
                Destroy(underCreation.source.gameObject);
            }
            //Destroy(underCreation.gameObject);
            Debug.LogError("I should be destroying " + underCreation);
        }
    }

    public void resolveTrigger(Effect triggeringEffect, int TriggeringEvent)
    {
        ResetFxUnderCreation();

        if (triggeringEffect != null)
            Debug.Log("<color=yellow>Checking</color> " + triggeringEffect.caster + " <color=cyan>" + (Game.Trigger)TriggeringEvent + "</color> {" +
                triggeringEffect + "} on/by " + triggeringEffect.target + "... Potential triggers = " + triggerableEffects[TriggeringEvent].Count);
        for (int index = 0; index < triggerableEffects[TriggeringEvent].Count; index++)
        {
            Effect currentTriggerableFx = triggerableEffects[TriggeringEvent][index];
            if (currentTriggerableFx != null)
            {
                //Debug.Log("Triggerable[" + index + "] " + currentTriggerable);
                if (TriggeringEvent == (int)Game.Trigger.ActionGenerating) resolveMetaEffect(triggeringEffect, currentTriggerableFx, false);
                else if ((TriggeringEvent < (int)Game.Trigger.BeingTargeted &&      //Trigger by caster, active
                    triggeringEffect.caster == currentTriggerableFx.caster) || 
                    (TriggeringEvent >= (int)Game.Trigger.BeingTargeted &&          //Trigger by target, passive
                    triggeringEffect.target == currentTriggerableFx.target))
                {
                    if (currentTriggerableFx.type == Game.EffectType.Meta) resolveMetaEffect(triggeringEffect, currentTriggerableFx, false);
                    else
                    {
                        Effect createdEffect = Effect.New("", currentTriggerableFx);
                        createdEffect.classification = Game.EffectClass.Instant;
                        if (createdEffect.source is Element sourceElement) createdEffect.intensity *= sourceElement.charges;
                        eventQueueAdd(createdEffect);
                        underCreation = createdEffect;
                        sourceComparator = createdEffect;
                        intComparator = int.MaxValue;
                    }
                }

                if (TriggeringEvent == (int)Game.Trigger.ActionGenerating)
                {
                    Destroy(underCreation.source.gameObject);
                }
            }
        }
    }

    void ResetFxUnderCreation()
    {
        if (underCreation != null)
        {
            if (underCreation == forCreation)
            {
                underCreation.HardReset();
                underCreation.Name = "@Meta-Created Effect";
                underCreation.name = "@Meta-Created Effect";
            }
            else
            {
                if (forCreation == null) forCreation = Effect.New("@Meta-Created Effect");
                underCreation = forCreation;
            }
        }
        else
        {
            if (forCreation == null) forCreation = Effect.New("@Meta-Created Effect");
            underCreation = forCreation;
        }
        sourceComparator = underCreation;
        intComparator = int.MaxValue;
    }

    void resolveMetaEffect(Effect triggeringEffect, Effect metaEffect, bool actionSetting)
    {
        if ((sourceComparator != null && intComparator != int.MinValue ) || metaEffect.id == (int)Game.Meta.endCondition)
        {
            if (actionSetting)
            {
                switch (metaEffect.id)
                {
                    case (int)Game.Meta.setActionCaster:
                        if (triggeringEffect.source is Action)
                        {
                            Action triggeringAction = (Action)triggeringEffect.source;
                            triggeringAction.caster = (Character)getSourceRequest(triggeringEffect, metaEffect);
                        }
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.setActionTarget:
                        if (triggeringEffect.source is Action)
                        {
                            Action triggeringAction = (Action)triggeringEffect.source;
                            triggeringAction.target = (Character)getSourceRequest(triggeringEffect, metaEffect);
                        }
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.setActionFail:
                        if (triggeringEffect.source is Action)
                        {
                            Action triggeringAction = (Action)triggeringEffect.source;
                            triggeringAction.Title += "fail";
                            triggeringAction.Text = "Counter " + Glossary.FormatSourceName(metaEffect.source);
                        }
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.setActionIgnore:
                        if (triggeringEffect.source is Action)
                        {
                            Action triggeringAction = (Action)triggeringEffect.source;
                            if(triggeringAction.Text.Contains("Ignore"))
                            {
                                triggeringAction.Text += ", " + Glossary.FormatSourceName(metaEffect.source) + " Ignore " + (Game.Protection)getIntRequest(triggeringEffect, metaEffect);
                            }
                            else
                                triggeringAction.Text = Glossary.FormatSourceName(metaEffect.source) + " Ignore " + (Game.Protection)getIntRequest(triggeringEffect, metaEffect);
                        }
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.setActionRedirect:
                        print("entrou");
                        if (triggeringEffect.source is Action)
                        {
                            Action triggeringAction = (Action)triggeringEffect.source;
                            triggeringAction.Title += "redirect";
                            triggeringAction.Text = "Redirect " + Glossary.FormatSourceName(metaEffect.source);
                        }
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.requestInt:
                        sourceComparator = underCreation;
                        intComparator = getIntRequest(triggeringEffect, metaEffect);
                        break;
                    case (int)Game.Meta.requestSource:
                        sourceComparator = getSourceRequest(triggeringEffect, metaEffect);
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.sum:
                        sourceComparator = underCreation;
                        intComparator += getIntRequest(triggeringEffect, metaEffect);
                        break;
                    case (int)Game.Meta.mult:
                        sourceComparator = underCreation;
                        intComparator = (int)(intComparator * ((float)getIntRequest(triggeringEffect, metaEffect) / 100));
                        break;
                    case (int)Game.Meta.defineCondition:
                        if (metaEffect.priority == 1)
                        {
                            switch (metaEffect.extraId)
                            {
                                case (int)Game.Condition.AequalB:
                                    if (!sourceComparator.Equals(getSourceRequest(triggeringEffect, metaEffect)))
                                    {
                                        sourceComparator = null;
                                    }
                                    break;
                                case (int)Game.Condition.AnotEqualB:
                                    if (sourceComparator.Equals(getSourceRequest(triggeringEffect, metaEffect))) sourceComparator = null;
                                    break;
                            }
                        }
                        else if (metaEffect.priority == 0)
                        {
                            switch (metaEffect.extraId)
                            {
                                case (int)Game.Condition.AequalB:
                                    print(intComparator + " =?= " + getIntRequest(triggeringEffect, metaEffect));
                                    if (intComparator != getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                                case (int)Game.Condition.AnotEqualB:
                                    if (intComparator == getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                                case (int)Game.Condition.AgreaterOrEqualB:
                                    if (intComparator < getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                                case (int)Game.Condition.AgreaterThanB:
                                    if (intComparator <= getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                                case (int)Game.Condition.AlessOrEqualB:
                                    if (intComparator > getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                                case (int)Game.Condition.AlessThanB:
                                    if (intComparator >= getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                            }
                        }
                        break;
                    case (int)Game.Meta.endCondition:
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    default:
                        break;
                }
            }
            else
            {
                switch (metaEffect.id)
                {
                    case (int)Game.Meta.effectDispatcher:
                        underCreation.name = metaEffect.source + "'s triggering " + underCreation.type + " effect";
                        if (underCreation.source is Action)
                        {
                            print("<color=red>generating action effect by trigger</color>: " + underCreation.name);
                            Action metaAction = (Action)underCreation.source;
                            Effect newActionFx = Effect.New("", underCreation);
                            metaAction.effects.Add(newActionFx);
                            newActionFx.transform.SetParent(metaAction.transform);
                        }
                        else
                        {
                            print("<color=red>generating triggered effect</color>: " + underCreation.name);
                            eventQueueAdd(Effect.New("", underCreation));
                        }
                        ResetFxUnderCreation();
                        break;
                    case (int)Game.Meta.actionDispatcher:
                        underCreation.name = metaEffect.source + "'s triggering " + underCreation.type + " effect";
                        if (underCreation.source is Action)
                        {
                            Action metaAction = (Action)underCreation.source;
                            metaAction.name = metaEffect.source.name;
                            metaAction.Name = metaAction.name;
                            orderedActionsAdd(Action.New("", metaAction));
                            metaAction.target = null;
                            metaAction.caster = null;
                            metaAction.sprite = null;
                            metaAction.denied = false;
                            metaAction.classifications[0] = 0;
                            metaAction.classifications[1] = 0;
                            metaAction.classifications[2] = 0;
                            metaAction.effects.Clear();
                        }
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.copyTriggering:
                        underCreation.type = triggeringEffect.type;
                        underCreation.classification = triggeringEffect.classification;
                        underCreation.id = triggeringEffect.id;
                        underCreation.intensity = triggeringEffect.intensity;
                        underCreation.priority = triggeringEffect.priority;
                        underCreation.specialId = triggeringEffect.specialId;
                        underCreation.extraId = triggeringEffect.extraId;
                        underCreation.chance = triggeringEffect.chance;
                        underCreation.caster = triggeringEffect.caster;
                        underCreation.target = triggeringEffect.target;
                        underCreation.source = triggeringEffect.source;
                        underCreation.specialTarget = triggeringEffect.specialTarget;
                        sourceComparator = underCreation;
                        intComparator = (int)underCreation.type;
                        break;
                    case (int)Game.Meta.defineType:
                        underCreation.type = (Game.EffectType)(getIntRequest(triggeringEffect, metaEffect) * (((float)metaEffect.chance) / 100));
                        sourceComparator = underCreation;
                        intComparator = (int)underCreation.type;
                        break;
                    case (int)Game.Meta.defineClass:
                        underCreation.classification = (Game.EffectClass)(getIntRequest(triggeringEffect, metaEffect) * (((float)metaEffect.chance) / 100));
                        sourceComparator = underCreation;
                        intComparator = (int)underCreation.classification;
                        break;
                    case (int)Game.Meta.defineID:
                        underCreation.id = (int)(getIntRequest(triggeringEffect, metaEffect) * (((float)metaEffect.chance) / 100));
                        sourceComparator = underCreation;
                        intComparator = underCreation.id;
                        break;
                    case (int)Game.Meta.defineIntensity:
                        underCreation.intensity = (int)(getIntRequest(triggeringEffect, metaEffect) * (((float)metaEffect.chance) / 100));
                        //Debug.Log("This is the creating effect (" + underCreation + ") and I'm setting its intensity to (" +
                            //underCreation.intensity + ") because of the meta effect " + metaEffect + " and the request " + 
                            //(Game.Request)metaEffect.specialId, underCreation);
                        sourceComparator = underCreation;
                        intComparator = underCreation.intensity;
                        break;
                    case (int)Game.Meta.definePriority:
                        underCreation.priority = (int)(getIntRequest(triggeringEffect, metaEffect) * (((float)metaEffect.chance) / 100));
                        sourceComparator = underCreation;
                        intComparator = underCreation.priority;
                        break;
                    case (int)Game.Meta.defineSpecialID:
                        underCreation.specialId = (int)(getIntRequest(triggeringEffect, metaEffect) * (((float)metaEffect.chance) / 100));
                        sourceComparator = underCreation;
                        intComparator = underCreation.specialId;
                        break;
                    case (int)Game.Meta.defineExtraID:
                        underCreation.extraId = (int)(getIntRequest(triggeringEffect, metaEffect) * (((float)metaEffect.chance) / 100));
                        sourceComparator = underCreation;
                        intComparator = underCreation.extraId;
                        break;
                    case (int)Game.Meta.defineChance:
                        underCreation.chance = (int)(getIntRequest(triggeringEffect, metaEffect) * (((float)metaEffect.chance) / 100));
                        sourceComparator = underCreation;
                        intComparator = underCreation.chance;
                        break;
                    case (int)Game.Meta.defineCaster:
                        underCreation.caster = (Character)getSourceRequest(triggeringEffect, metaEffect);
                        sourceComparator = underCreation.caster;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.defineTarget:
                        underCreation.target = (Character)getSourceRequest(triggeringEffect, metaEffect);
                        sourceComparator = underCreation.target;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.defineSource:
                        if (underCreation.source is Action)
                        {
                            Action metaAction = (Action)underCreation.source;
                            Source Request = getSourceRequest(triggeringEffect, metaEffect);
                            if (Request is Character)
                            {
                                Character RequestedCharacter = (Character)Request;
                                metaAction.sprite = RequestedCharacter.sprite.sprite;
                            }
                            else if (Request is Element)
                            {
                                Element RequestedElement = (Element)Request;
                                metaAction.sprite = RequestedElement.sprite.sprite;
                            }
                        }
                        else
                        {
                            underCreation.source = getSourceRequest(triggeringEffect, metaEffect);
                        }
                        sourceComparator = underCreation.source;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.defineSpecialTarget:
                        underCreation.specialTarget = (Element)getSourceRequest(triggeringEffect, metaEffect);
                        sourceComparator = underCreation.specialTarget;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.requestInt:
                        intComparator = getIntRequest(triggeringEffect, metaEffect);
                        break;
                    case (int)Game.Meta.requestSource:
                        sourceComparator = getSourceRequest(triggeringEffect, metaEffect);
                        break;
                    case (int)Game.Meta.sum:
                        intComparator += getIntRequest(triggeringEffect, metaEffect);
                        break;
                    case (int)Game.Meta.mult:
                        intComparator = (int)(intComparator * ((float)getIntRequest(triggeringEffect, metaEffect) / 100));
                        break;
                    case (int)Game.Meta.defineCondition:
                        if (metaEffect.priority == 1)
                        {
                            switch (metaEffect.extraId)
                            {
                                case (int)Game.Condition.AequalB:
                                    if (!sourceComparator.Equals(getSourceRequest(triggeringEffect, metaEffect)))
                                    {
                                        sourceComparator = null;
                                    }
                                    break;
                                case (int)Game.Condition.AnotEqualB:
                                    if (sourceComparator.Equals(getSourceRequest(triggeringEffect, metaEffect))) sourceComparator = null;
                                    break;
                            }
                        }
                        else if (metaEffect.priority == 0)
                        {
                            switch (metaEffect.extraId)
                            {
                                case (int)Game.Condition.AequalB:
                                    print(intComparator + " =?= " + getIntRequest(triggeringEffect, metaEffect));
                                    if (intComparator != getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                                case (int)Game.Condition.AnotEqualB:
                                    if (intComparator == getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                                case (int)Game.Condition.AgreaterOrEqualB:
                                    if (intComparator < getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                                case (int)Game.Condition.AgreaterThanB:
                                    if (intComparator <= getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                                case (int)Game.Condition.AlessOrEqualB:
                                    if (intComparator > getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                                case (int)Game.Condition.AlessThanB:
                                    if (intComparator >= getIntRequest(triggeringEffect, metaEffect)) intComparator = int.MinValue;
                                    break;
                            }
                        }
                        break;
                    case (int)Game.Meta.endCondition:
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.defineActionClass0:
                        if (underCreation.source is Action)
                        {
                            Action metaAction = (Action)underCreation.source;
                            metaAction.classifications[0] = getIntRequest(triggeringEffect, metaEffect);
                            sourceComparator = underCreation;
                            intComparator = metaAction.classifications[0];
                        }
                        break;
                    case (int)Game.Meta.defineActionClass1:
                        if (underCreation.source is Action)
                        {
                            Action metaAction = (Action)underCreation.source;
                            metaAction.classifications[1] = getIntRequest(triggeringEffect, metaEffect);
                            sourceComparator = underCreation;
                            intComparator = metaAction.classifications[1];
                        }
                        break;
                    case (int)Game.Meta.defineActionClass2:
                        if (underCreation.source is Action)
                        {
                            Action metaAction = (Action)underCreation.source;
                            metaAction.classifications[2] = getIntRequest(triggeringEffect, metaEffect);
                            sourceComparator = underCreation;
                            intComparator = metaAction.classifications[2];
                        }
                        break;
                    case (int)Game.Meta.defineActionCaster:
                        if (underCreation.source is Action)
                        {
                            Action metaAction = (Action)underCreation.source;
                            metaAction.caster = (Character)getSourceRequest(triggeringEffect, metaEffect);
                            sourceComparator = metaAction.caster;
                            intComparator = int.MaxValue;
                        }
                        break;
                    case (int)Game.Meta.defineActionTarget:
                        if (underCreation.source is Action)
                        {
                            Action metaAction = (Action)underCreation.source;
                            metaAction.target = (Character)getSourceRequest(triggeringEffect, metaEffect);
                            sourceComparator = metaAction.target;
                            intComparator = int.MaxValue;
                        }
                        break;
                    case (int)Game.Meta.setFail:
                        triggeringEffect.Title += "fail";
                        triggeringEffect.Text = "Counter " + Glossary.FormatSourceName(metaEffect.source);
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.setRedirect:
                        triggeringEffect.Title += "redirect";
                        triggeringEffect.Text = "Redirect " + Glossary.FormatSourceName(metaEffect.source);
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.setCaster:
                        triggeringEffect.caster = (Character)getSourceRequest(triggeringEffect, metaEffect);
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.setTarget:
                        triggeringEffect.target = (Character)getSourceRequest(triggeringEffect, metaEffect);
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.setIntensity:
                        triggeringEffect.intensity = getIntRequest(triggeringEffect, metaEffect);
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.setCharges:
                        if (sourceComparator is Element sourceElementWithCharges)
                        {
                            sourceElementWithCharges.charges = getIntRequest(triggeringEffect, metaEffect);
                            sourceElementWithCharges.UpdateNumber();
                        }
                        sourceComparator = underCreation;
                        break;
                    case (int)Game.Meta.storageAdd:
                        if (sourceComparator is Element sourceElement)
                        {
                            Source addingSource = getSourceRequest(triggeringEffect, metaEffect);
                            if (addingSource is Element elementSource) addingSource = Element.New("", elementSource);
                            else if (addingSource is Effect effectSource) addingSource = Effect.New("", effectSource);
                            else if (addingSource is Action actionSource) addingSource = Action.New("", actionSource);
                            addingSource.transform.SetParent(sourceElement.transform);
                            sourceElement.storage.Add(addingSource);
                        }
                        intComparator = int.MaxValue;
                        break;
                    case (int)Game.Meta.storageRemove:
                        if (metaEffect.source is Element metaSource)
                        {
                            metaSource.storage.Remove(getSourceRequest(triggeringEffect, metaEffect));
                        }
                        sourceComparator = underCreation;
                        intComparator = int.MaxValue;
                        break;
                    default:
                        break;
                }
            }
        }
        Debug.Log(metaEffect.source + " <color=#FFA500>Triggered</color> by " + triggeringEffect + " -> " + (Game.Meta)metaEffect.id + " " +
            (Game.Request)metaEffect.specialId + " (" + metaEffect.intensity + ")\nComparators: " + intComparator + 
            " : " + sourceComparator + "\nCondition: " + (Game.Condition)metaEffect.extraId, sourceComparator);
    }
    #endregion

    #region Gets
    public static int GetDynamicDecisionBounds(Hero hero)
    {
        if (hero.getActingSkill() == Database.Request.Heroes.Find(x => x.Name == "Abathur").Q)
            return hero.numOfChargesFrom(Database.Request.Buffs.Find(x => x.Name == "DNA Sequence")) + 1;
        else return 0;
    }
    public static Sprite GetDynamicDecisionSprite(Hero hero)
    {
        if (hero.getActingSkill() == Database.Request.Heroes.Find(x => x.Name == "Abathur").Q)
        {
            Buff DNA_Sequence_Buff = hero.getBuff(Database.Request.Buffs.Find(x => x.Name == "DNA Sequence"));
            if (DNA_Sequence_Buff != null)
            {
                if (DNA_Sequence_Buff.storage.Count > hero.decision - 1)
                {
                    Buff DNA_Sequenced_Buff = (Buff)DNA_Sequence_Buff.storage[hero.decision - 2];
                    return DNA_Sequenced_Buff.sprite.sprite;
                }
            }
        }
        return hero.getActingSkill().Icon;
    }
    Action getMinionAction(Minion minion)
    {
        Action minionAction = Database.Request.MakeAction(minion.MinionBase.Action, minion, minion.aim, 0, minion.Base);
        //foreach (Effect fx in minionAction.effects)
        //{
        //    if (fx.target == null) fx.target = minion.action.target;
        //}
        return minionAction;
    }
    public void ForceOrder(int senderID, Player.Order ordMsg)
    {
        //if (ordMsg.CharacterGroup == 5)
        //{
        //    enemyReady = true;
        //    print("Receiving orders: Set enemy to ready");
        //}
        //else
        //{
            Character caster = null;
            Character target = null;

            int casterGroupID = ordMsg.CharacterGroup;
            int targetGroupID = ordMsg.AimedGroup;

            if (Game.Current.User.View.ViewID != senderID)
            {
                casterGroupID = (casterGroupID + 2) % 4;
                targetGroupID = (targetGroupID + 2) % 4;
            }


            if      (casterGroupID == 0) caster = alliedHeroes[ordMsg.CharacterPosition];
            else if (casterGroupID == 1) caster = alliedMinions[ordMsg.CharacterPosition];
            else if (casterGroupID == 2) caster = enemyHeroes[ordMsg.CharacterPosition];
            else if (casterGroupID == 3) caster = enemyMinions[ordMsg.CharacterPosition];

            if      (targetGroupID == 0) target = alliedHeroes[ordMsg.AimedPosition];
            else if (targetGroupID == 1) target = alliedMinions[ordMsg.AimedPosition];
            else if (targetGroupID == 2) target = enemyHeroes[ordMsg.AimedPosition];
            else if (targetGroupID == 3) target = enemyMinions[ordMsg.AimedPosition];

            caster.aim = target;
            if (caster is Hero casterHero)
            {
                casterHero.act = (Game.Act)ordMsg.Act;
                casterHero.decision = ordMsg.Decision;
            }
        //}
    }
    void getOrders()
    {
        foreach (Character character in livingCharacters)
        {
            if (character is Hero hero)
            {
                foreach (Action action in Database.Request.SkillActions(hero.getActingSkill(),
                hero, hero.aim, hero.decision)) orderedActionsAdd(action);
            }
            else if (character is Minion minion)
            {
                orderedActionsAdd(getMinionAction(minion));
            }
        }
        //foreach (Hero existingCharacter in alliedHeroes)
        //    foreach (Action action in Database.Request.SkillActions(existingCharacter.getActingSkill(),
        //        existingCharacter, existingCharacter.aim, existingCharacter.decision)) orderedActionsAdd(action);
        //foreach (Hero existingCharacter in enemyHeroes)
        //    foreach (Action action in Database.Request.SkillActions(existingCharacter.getActingSkill(),
        //        existingCharacter, existingCharacter.aim, existingCharacter.decision)) orderedActionsAdd(action);
        //foreach (Minion existingCharacter in alliedMinions)
        //    orderedActionsAdd(getMinionAction(existingCharacter));
        //foreach (Minion existingCharacter in enemyMinions)
        //    orderedActionsAdd(getMinionAction(existingCharacter));

        resolveActions();
    }
    int getFailCode(string failReason)
    {
        switch(failReason)
        {
            case "Disarm":      return (int)Game.Denial.Disarm;
            case "Exhaustion":  return (int)Game.Denial.Exhaustion;
            case "Hurling":     return (int)Game.Denial.Hurling;
            case "Blindness":   return (int)Game.Denial.Blindness;
            case "Paralysis":   return (int)Game.Denial.Paralysis;
            case "Isolation":   return (int)Game.Denial.Isolation;
            case "Daze":        return (int)Game.Denial.Daze;
            case "Root":        return (int)Game.Denial.Root;
            case "Demoralization": return (int)Game.Denial.Demoralization;
            case "KnockDown":   return (int)Game.Denial.KnockDown;
            case "Silence":     return (int)Game.Denial.Silence;
            case "Freeze":      return (int)Game.Denial.Freeze;
            case "Pacification":return (int)Game.Denial.Pacification;
            case "Taunt":       return (int)Game.Denial.Taunt;
            case "Despair":     return (int)Game.Denial.Despair;
            case "Sleep":      return (int)Game.Denial.Sleep;
            case "Madness":     return (int)Game.Denial.Madness;
            case "Stun":        return (int)Game.Denial.Disarm;

            case "Parry":       return (int)Game.Protection.Parry;
            case "Dodge":       return (int)Game.Protection.Dodge;
            case "Retreat":     return (int)Game.Protection.Retreat;
            case "Wall":        return (int)Game.Protection.Wall;
            case "Block":       return (int)Game.Protection.Block;
            case "PreInformation": return (int)Game.Protection.PreInformation;
            case "Watch":       return (int)Game.Protection.Watch;
            case "Settlement":  return (int)Game.Protection.Settlement;
            case "Insurgency":  return (int)Game.Protection.Insurgency;
            case "Preparation": return (int)Game.Protection.Preparation;
            case "Ward":        return (int)Game.Protection.Ward;
            case "Stability":   return (int)Game.Protection.Stability;
            case "Love":        return (int)Game.Protection.Love;
            case "Hate":        return (int)Game.Protection.Hate;
            case "Nullification": return (int)Game.Protection.Nullification;
            case "Refuge":      return (int)Game.Protection.Refuge;
            case "Banishment":  return (int)Game.Protection.Banishment;
            case "Incorporeal": return (int)Game.Protection.Incorporeal;
        }
        return int.MinValue;
    }

    int getIntRequest(Effect triggeringEffect, Effect metaEffect)
    {
        switch (metaEffect.specialId)
        {
            case (int)Game.Request.EffectCaster:
                return triggeringEffect.caster.getID();
            case (int)Game.Request.lastModified:
                return lastModified.getID();
            case (int)Game.Request.casterBuff:
                return triggeringEffect.caster.numOfChargesFrom(Database.Request.Buffs[metaEffect.intensity]);
            case (int)Game.Request.targetBuff:
                return triggeringEffect.target.numOfChargesFrom(Database.Request.Buffs[metaEffect.intensity]);
            case (int)Game.Request.metaCasterBuff:
                return metaEffect.caster.numOfChargesFrom(Database.Request.Buffs[metaEffect.intensity]);
            case (int)Game.Request.metaTargetBuff:
                return metaEffect.target.numOfChargesFrom(Database.Request.Buffs[metaEffect.intensity]);
            case (int)Game.Request.EffectChance:
                return triggeringEffect.chance;
            case (int)Game.Request.EffectClass:
                return (int)triggeringEffect.classification;
            case (int)Game.Request.EffectExtraID:
                return triggeringEffect.extraId;
            case (int)Game.Request.EffectID:
                return triggeringEffect.id;
            case (int)Game.Request.EffectIntensity:
                return triggeringEffect.intensity;
            case (int)Game.Request.EffectPriority:
                return triggeringEffect.priority;
            case (int)Game.Request.EffectSource:
                return triggeringEffect.source.getID();
            case (int)Game.Request.EffectSpecialID:
                return triggeringEffect.specialId;
            case (int)Game.Request.EffectSpecialTarget:
                return triggeringEffect.specialTarget.getID();
            case (int)Game.Request.EffectTarget:
                return triggeringEffect.target.getID();
            case (int)Game.Request.EffectType:
                return (int)triggeringEffect.type;
            case (int)Game.Request.EffectFailCode:
                return getFailCode(triggeringEffect.Text);
            case (int)Game.Request.DefinedInt:
                if (metaEffect.source is Element srcElement) return metaEffect.intensity * srcElement.charges;
                else return metaEffect.intensity;
            case (int)Game.Request.ActionClass0:
                if (triggeringEffect.source is Action)
                {
                    Action act = (Action)triggeringEffect.source;
                    return act.classifications[0];
                }
                else return int.MinValue;
            case (int)Game.Request.ActionClass1:
                if (triggeringEffect.source is Action)
                {
                    Action act = (Action)triggeringEffect.source;
                    return act.classifications[1];
                }
                else return int.MinValue;
            case (int)Game.Request.ActionClass2:
                if (triggeringEffect.source is Action)
                {
                    Action act = (Action)triggeringEffect.source;
                    return act.classifications[2];
                }
                else return int.MinValue;
            case (int)Game.Request.ActionCaster:
                if (triggeringEffect.source is Action)
                {
                    Action sourceAction = (Action)triggeringEffect.source;
                    return sourceAction.caster.getID();
                }
                else return int.MinValue;
            case (int)Game.Request.ActionTarget:
                if (triggeringEffect.source is Action)
                {
                    Action sourceAction = (Action)triggeringEffect.source;
                    return sourceAction.target.getID();
                }
                else return int.MinValue;
            case (int)Game.Request.ActionAct:
                if (triggeringEffect.source is Action)
                {
                    Action sourceAction = (Action)triggeringEffect.source;
                    if( sourceAction.caster is Hero )
                    {
                        Hero casterHero = (Hero)sourceAction.caster;
                        return (int)casterHero.act;
                    }
                    else return int.MinValue;
                }
                else return int.MinValue;
            case (int)Game.Request.StoredSource:
                if (metaEffect.source is Element)
                {
                    Element sourceElement = (Element)metaEffect.source;
                    return sourceElement.charges;
                }
                else return int.MinValue;
            case (int)Game.Request.CalculatedInt:
                return intComparator;
            default:
                return int.MinValue;
        }
    }

    Source getSourceRequest(Effect triggeringEffect, Effect metaEffect)
    {
        switch (metaEffect.specialId)
        {
            case (int)Game.Request.EffectCaster:
                return triggeringEffect.caster;
            case (int)Game.Request.EffectTarget:
                return triggeringEffect.target;
            case (int)Game.Request.EffectSpecialTarget:
                return triggeringEffect.specialTarget;
            case (int)Game.Request.EffectSource:
                return triggeringEffect.source;
            case (int)Game.Request.MetaCaster:
                return metaEffect.caster;
            case (int)Game.Request.MetaTarget:
                return metaEffect.target;
            case (int)Game.Request.MetaSpecialTarget:
                return metaEffect.specialTarget;
            case (int)Game.Request.MetaSource:
                return metaEffect.source;
            case (int)Game.Request.lastModified:
                return lastModified;
            case (int)Game.Request.StoredSource:
                if (metaEffect.source is Element)
                {
                    Element sourceElement = (Element)metaEffect.source;
                    return sourceElement.storage[metaEffect.intensity];
                }
                else return null;
            case (int)Game.Request.ActionCaster:
                if (triggeringEffect.source is Action)
                {
                    Action sourceAction = (Action)triggeringEffect.source;
                    return sourceAction.caster;
                }
                else return null;
            case (int)Game.Request.ActionTarget:
                if (triggeringEffect.source is Action)
                {
                    Action sourceAction = (Action)triggeringEffect.source;
                    return sourceAction.target;
                }
                else return null;
            case (int)Game.Request.casterBuff:
                return triggeringEffect.caster.getBuff(Database.Request.Buffs[metaEffect.intensity]);
            case (int)Game.Request.targetBuff:
                return triggeringEffect.target.getBuff(Database.Request.Buffs[metaEffect.intensity]);
            case (int)Game.Request.metaCasterBuff:
                return metaEffect.caster.getBuff(Database.Request.Buffs[metaEffect.intensity]);
            case (int)Game.Request.metaTargetBuff:
                return metaEffect.target.getBuff(Database.Request.Buffs[metaEffect.intensity]);
            default:
                return null;
        }
    }
    #endregion

    #region Finds
    public Buff FindFirst(Buff wantedBuff)
    {
        foreach (Character character in livingCharacters)
        {
            Buff inCharacterBuff = character.buffs.Find(x => x.Base == wantedBuff.Base);
            if (inCharacterBuff != null) return inCharacterBuff;
        }
        return null;
    }
    public Barrier FindFirst(Barrier wantedBarrier)
    {
        foreach (Character character in livingCharacters)
        {
            Barrier inCharacterBarrier = character.Barriers.Find(x => x.Base == wantedBarrier.Base);
            if (inCharacterBarrier != null) return inCharacterBarrier;
        }
        return null;
    }
    public Item FindFirst(Item wantedItem)
    {
        foreach (Character character in livingCharacters)
        {
            Item inCharacterItem = character.items.Find(x => x.Base == wantedItem.Base);
            if (inCharacterItem != null) return inCharacterItem;
        }
        return null;
    }
    public Field FindFirst(Field wantedField)
    {
        return activeFields.Find(x => x.Base == wantedField.Base);
    }
    public Minion FindFirst(Minion wantedMinion)
    {
        Minion foundAlliedMinion = FindFirstAllied(wantedMinion);
        if (foundAlliedMinion != null) return foundAlliedMinion;
        return FindFirstEnemy(wantedMinion);
    }
    public Minion FindFirstAllied(Minion wantedMinion)
    {
        return alliedMinions.Find(x => x.Base == wantedMinion.Base);
    }
    public Minion FindFirstEnemy(Minion wantedMinion)
    {
        return enemyMinions.Find(x => x.Base == wantedMinion.Base);
    }
    #endregion

    #region Run
    void startEvent(Effect effect)
    {
        eventTime = 5f;
        currentEventSpeed = effect.priority;
        currentEventTarget = effect.target;
        currentEventCaster = effect.caster;
        if (currentEventTarget != null)
        {
            currentEventTarget.flashing = true;
            globalAim.gameObject.SetActive(true);
            globalAim.transform.SetParent(this.transform, false);
            globalAim.transform.position = new Vector3(0, 0, 0);
            if (currentEventTarget is Hero) globalAim.rectTransform.sizeDelta = new Vector3(250, 250, 0);
            else if (currentEventTarget is Minion) globalAim.rectTransform.sizeDelta = new Vector3(175, 175, 0);
            globalAim.transform.SetParent(currentEventTarget.sprite.transform, false);
        }
        if (currentEventCaster != null)
        {
            currentEventCaster.flashing = true;
            globalCasterLights.gameObject.SetActive(true);
            globalCasterLights.transform.SetParent(this.transform, false);
            globalCasterLights.transform.position = new Vector3(0, 0, 0);
            if (currentEventCaster is Hero) globalCasterLights.rectTransform.sizeDelta = new Vector3(300, 300, 0);
            else if (currentEventCaster is Minion) globalCasterLights.rectTransform.sizeDelta = new Vector3(200, 200, 0);
            globalCasterLights.transform.SetParent(currentEventCaster.sprite.transform, false);
        }
        if (effect.type == Game.EffectType.Action)
        {
            currentImage.sprite = effect.source.Base.Icon;
        }
        else if (effect.type == Game.EffectType.BarrierDamage)
        {
            currentImage.sprite = effect.target.Barriers[effect.target.Barriers.Count - 1].sprite.sprite;
        }
        else if (effect.type == Game.EffectType.LifeState)
        {
            if (effect.target.status[(int)Game.Status.Current_Life] <= effect.target.status[(int)Game.Status.Minimum_Life])
                currentImage.sprite = Database.Request.succesfulDeathSprite;
            else
                currentImage.sprite = Database.Request.failedDeathSprite;
        }
        else if (effect.source is Effect)
        {
            Source realSource = effect.source;
            Debug.Log("Looking for the real source >> " + realSource);
            while (realSource is Effect realSourceFx)
            {
                realSource = realSourceFx.source;
                Debug.Log("Looking for the real source >> " + realSource);
            }
            currentImage.sprite = realSource.Base.Icon;
            //currentImage.sprite = database.getSprite(effect.type);
        }
        else if (effect.source == null)
        {
            currentImage.sprite = Database.Request.emptySprite;
            Debug.LogWarning("Sourceless event starting...");
        }
        else if (effect.source.Base == null)
        {
            currentImage.sprite = Database.Request.emptySprite;
            Debug.LogWarning("Baseless event source: " + effect.source.Name);
        }
        else if (effect.source is Action action)
        {
            currentImage.sprite = action.sprite;
        }
        else
        {
            currentImage.sprite = effect.source.Base.Icon;
        }

        int dice = Game.RandomRange(0, 100);
        if (dice >= effect.chance )
        {
            effect.Title += "fail";
            effect.Text = "Dice " + dice + " (should be less than " + effect.chance + ")";
        }

        currentEcho.sprite = currentImage.sprite;
        EchoMask.sizeDelta = SolidMask.sizeDelta;
        currentEcho.color = new Color(1, 1, 1, 1);

        if (effect.type == Game.EffectType.BarrierDamage /*|| effect.type == Main.EffectType.Damage*/ )
        {
            currentText.text = Glossary.EventText(effect);
            runEffect(effect);
        }
        else
        {
            runEffect(effect);
            currentText.text = Glossary.EventText(effect);
        }
        addToLog("[" + turnCounter + "] " + currentText.text + "\n");

        eventQueue.Remove(effect);
        if (effect != null) Destroy(effect.gameObject);
    }
    public void successfulAction(Action action)
    {
        Effect fx = Instantiate(Resources.Load<Effect>("Prefabs/Effect"));
        fx.name = action.Name;

        fx.type = Game.EffectType.Action;
        fx.classification = Game.EffectClass.Instant;
        fx.priority = action.priority + 9;
        fx.caster = action.caster;
        fx.target = action.target;
        fx.source = action;
        fx.Name = action.Name;
        fx.Title = action.Title;
        fx.Text = action.Text;
        eventQueueAdd(fx);

        foreach (Effect effect in action.effects) eventQueueAdd(effect);

        ActionRacer actionRacer = Instantiate(Resources.Load<ActionRacer>("Prefabs/ActionRacer"));
        actionRacer.name = action.Name + " Racer";

        actionRacer.sprite.sprite = action.Base.Icon;
        actionRacer.speed.text = "" + (fx.priority / 10);
        actionRacer.transform.position -= new Vector3(0, 3150 - (float.Parse(actionRacer.speed.text) / 1000) * 3150);
        actionRacer.transform.SetParent(actionRaceArea, false);

        action.run = true;
        action.transform.SetParent(Temp);
    }

    public void failedAction(Action action, string failReason)
    {
        Effect fx = Instantiate(Resources.Load<Effect>("Prefabs/Effect"));

        fx.name = action.Name;

        fx.type = Game.EffectType.Action;
        fx.classification = Game.EffectClass.Instant;
        fx.priority = action.priority;
        fx.caster = action.caster;
        fx.target = action.target;
        fx.source = action;
        fx.Name = action.Name;
        fx.Title = "fail";
        fx.Text = failReason;
        eventQueueAdd(fx);

        ActionRacer actionRacer = Instantiate(Resources.Load<ActionRacer>("Prefabs/ActionRacer"));
        actionRacer.name = action.Name + " Racer";

        actionRacer.sprite.sprite = action.Base.Icon;
        actionRacer.speed.text = "" + (fx.priority / 10);
        actionRacer.transform.position -= new Vector3(0, 3150 - (float.Parse(actionRacer.speed.text) / 1000) * 3150);
        actionRacer.transform.SetParent(actionRaceArea, false);

        action.run = true;
        action.transform.SetParent(Temp);
    }
    void runEffect(Effect effect, bool checkDuplicates = true)
    {
        Debug.Log("<color=green>Running</color>: " + effect.name + " [" + effect.chance + "%]\n" +
            effect.type + " / #" + effect.id + " / " + effect.intensity + " / >>" + effect.priority +
            " \nName: " + effect.Name + " \nTitle: " + effect.Title + " \nText: " + effect.Text + " \nSource: " + effect.source +
            "\nCaster: " + effect.caster + "\nTarget: " + effect.target);

        int duplicates = 0;
        if (checkDuplicates)
        {
            int differentFxs = 0;
            while (eventQueue.Count > differentFxs)
            {
                //Debug.LogWarning("=?=" + (eventQueue[differentFxs] == effect).ToString()) + "; duplicateOf?" + eventQueue[differentFxs].isDuplicateOf(effect).ToString());
                if (eventQueue[differentFxs] != effect && eventQueue[differentFxs].isDuplicateOf(effect))
                {
                    duplicates++;
                    runEffect(eventQueue[differentFxs], false);
                    eventQueue.RemoveAt(differentFxs);
                }
                else
                    differentFxs++;
            }
        }
        if (duplicates++ > 0) effect.Title += "¬" + duplicates;

        if (effect.Title.Contains("fail"))
        {
            switch (effect.Text)
            {
                case "Disarm":
                case "Exhaustion":
                case "Hurling":
                case "Blindness":
                case "Paralysis":
                case "Isolation":
                case "Daze":
                case "Root":
                case "Demoralization":
                case "KnockDown":
                case "Silence":
                case "Freeze":
                case "Pacification":
                case "Taunt":
                case "Despair":
                case "Sleep":
                case "Madness":
                case "Stun":
                case "Sabotage":
                case "Fear":
                    resolveTrigger(effect, (int)Game.Trigger.CounteredByDenial);
                    resolveTrigger(effect, (int)Game.Trigger.SavedByDenial);
                    break;
                case "Parry":
                case "Dodge":
                case "Retreat":
                case "Wall":
                case "Block":
                case "PreInformation":
                case "Watch":
                case "Settlement":
                case "Insurgency":
                case "Preparation":
                case "Ward":
                case "Stability":
                case "Love":
                case "Hate":
                case "Nullification":
                case "Refuge":
                case "Banishment":
                case "Incorporeal":
                case "Hostility":
                case "Hiding":
                    resolveTrigger(effect, (int)Game.Trigger.CounteredByProtection);
                    resolveTrigger(effect, (int)Game.Trigger.SavedByProtection);
                    break;
            }
        }
        else if (!effect.Title.Contains("announcement"))
        {
            switch (effect.type)
            {
                case Game.EffectType.Action:
                    resolveTrigger(effect, (int)Game.Trigger.Acting);
                    resolveTrigger(effect, (int)Game.Trigger.BeingTargeted);
                    break;
                case Game.EffectType.Damage:
                    damagingEffect(effect);
                    break;
                case Game.EffectType.BarrierDamage:
                    BarrierDamagingEffect(effect);
                    break;
                case Game.EffectType.Heal:
                    healingEffect(effect);
                    break;
                case Game.EffectType.Denial:
                    denyingEffect(effect);
                    break;
                case Game.EffectType.Protection:
                    protectingEffect(effect);
                    break;
                case Game.EffectType.Buff:
                    buffChangingEffect(effect);
                    break;
                case Game.EffectType.Barrier:
                    BarrierChangingEffect(effect);
                    break;
                case Game.EffectType.Item:
                    itemChangingEffect(effect);
                    break;
                case Game.EffectType.Field:
                    fieldChangingEffect(effect);
                    break;
                case Game.EffectType.Minion:
                    minionChangingEffect(effect);
                    break;
                case Game.EffectType.Bonus:
                    bonusingEffect(effect);
                    break;
                case Game.EffectType.Power:
                    poweringEffect(effect);
                    break;
                case Game.EffectType.Resistance:
                    resistingEffect(effect);
                    break;
                case Game.EffectType.Vulnerability:
                    vulnerabilitingEffect(effect);
                    break;
                case Game.EffectType.Status:
                    statusingEffect(effect);
                    break;
                case Game.EffectType.LifeState:
                    lifeStateChangingEffect(effect);
                    break;
                case Game.EffectType.Meta:
                    if(effect.id == (int)Game.Meta.announcement)
                    {
                        ResetFxUnderCreation();

                        int nonMetaEffects = 0;
                        while (eventQueue.Count > nonMetaEffects)
                        {
                            if (eventQueue[nonMetaEffects].type == Game.EffectType.Meta && eventQueue[nonMetaEffects].id != (int)Game.Meta.announcement)
                            {
                                resolveMetaEffect(null, eventQueue[nonMetaEffects], false);
                                Destroy(eventQueue[nonMetaEffects].gameObject);
                                eventQueue.RemoveAt(nonMetaEffects);
                            }
                            else
                                nonMetaEffects++;
                        }
                    }
                    break;
                default:
                    break;
            }
        }
        else if (effect.Title.Contains("announcement field"))
        {
            int nonFieldEffects = 0;
            while (eventQueue.Count > nonFieldEffects)
            {
                if (eventQueue[nonFieldEffects].Name == effect.Name && !eventQueue[nonFieldEffects].Title.Contains("announcement"))
                {
                    runEffect(eventQueue[nonFieldEffects]);
                    eventQueue.RemoveAt(nonFieldEffects);
                }
                else
                    nonFieldEffects++;
            }
        }
    }
    #endregion

    #region Force Mediated Effects
    /// <summary>
    /// Deducts the health of the target based on caster's [ID] and [ExtraID] bonus (+) and power (*) and target's [ID] and [ExtraID] resistance (-) and vulnerability (*),
    /// unless they have shields, then damages the shields first.
    /// </summary>
    void damagingEffect(Effect effect)
    {
        float extraPowering = 0, extraVulnerability = 0;
        int extraBonus = 0, extraResistance = 0;
        if (effect.extraId > 0)
        {
            extraPowering = ((float)effect.caster.power[effect.extraId - 1]) / 10;
            extraBonus = effect.caster.bonus[effect.extraId - 1];
            extraVulnerability = ((float)effect.target.vulnerability[effect.extraId - 1]) / 10;
            extraResistance = effect.target.resistance[effect.extraId - 1];
        }
        int bonus = effect.caster.bonus[effect.id - 1] + extraBonus;
        float powering = 1.0f + (((float)effect.caster.power[effect.id - 1]) / 10) + extraPowering;
        int resistance = effect.target.resistance[effect.id - 1] + extraResistance;
        float vulnerability = 1.0f + (((float)(effect.target.vulnerability[effect.id - 1])) / 10) + extraVulnerability;

        //print("intensity: " + effect.intensity + "\npowering: " + powering + "\nresisting: " + resistance + "\nvulnerabiliting: " + vulnerability);
        //if ( resistance < 0 ) resistance = 0;             //resistência negativa aumenta o dano, descomente para não aumentar

        effect.intensity = (int)((effect.intensity * powering + bonus - resistance) * vulnerability);
        if (effect.intensity <= 0) effect.intensity = 0;
        else if (effect.target.Barriers.Count > 0)
        {
            GameObject effectInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Effect"));
            Effect fx = effectInstance.GetComponent<Effect>();
            effectInstance.name = effect.intensity + " " + (Game.Force)effect.id + " Barrier damage";

            fx.type =           Game.EffectType.BarrierDamage;
            fx.classification = effect.classification;
            fx.id =             effect.id;
            fx.intensity =      effect.intensity;
            fx.priority =       effect.priority + 1;
            fx.caster =         effect.caster;
            fx.target =         effect.target;
            fx.source =         effect;
            fx.Name = "";
            fx.Title = "";
            fx.Text = "";

            if (effect.target.Barriers[0].charges < effect.intensity)
            {
                effect.intensity = effect.target.Barriers[0].charges;
            }
            effect.Title += " Barriered";
            effect.Text = "Barriered: " + Glossary.FormatSourceName(effect.target.Barriers[0]);

            eventQueueAdd(fx);
            resolveEventQueue();
        }
        else
        {
            resolveTrigger(effect, (int)Game.Trigger.DealingLifeDamage);
            resolveTrigger(effect, (int)Game.Trigger.TakingLifeDamage);
            effect.intensity *= -1;
            effect.target.changeLife(effect);
        }
    }
    /// <summary>
    /// Damages the barrier based on [Intensity].
    /// </summary>
    void BarrierDamagingEffect(Effect effect)
    {
        //Trigger => caster projecting damage on Barrier ()
        //Trigger => target about to have a Barrier damaged ()
        if (effect.target.Barriers.Count > 0)
        {
            Barrier Barrier = effect.target.Barriers[effect.target.Barriers.Count - 1];
            if (Barrier.charges > effect.intensity)
            {
                Barrier.charges -= effect.intensity;
                Barrier.UpdateNumber();
                resolveTrigger(effect, (int)Game.Trigger.DealingBarrierDamage);
                resolveTrigger(effect, (int)Game.Trigger.TakingBarrierDamage);
            }
            else
            {
                effect.intensity -= Barrier.charges;
                fadeElement(Barrier, effect.priority + 2);
                effect.type = Game.EffectType.Damage;
                effect.source = Effect.New("", effect);
                if (effect.intensity > 0) eventQueueAdd(Effect.New("", effect));
                lastModified = Barrier;
                resolveTrigger(effect, (int)Game.Trigger.BreakingBarrier);
                resolveTrigger(effect, (int)Game.Trigger.TakingBarrierBreaking);
            }
        }
        else
        {
            print("Barrier damaging effect while there is no Barrier");
        }
    }

    /// <summary>
    /// Regenerates the health of the target based on caster's [ID] and [ExtraID] bonus (+) and power (*) and target's [ID] and [ExtraID] resistance (-) and vulnerability (*)
    /// </summary>
    void healingEffect(Effect effect)
    {
        //Trigger => caster projecting base heal
        //Trigger => target being targeted base healing

        float extraPowering = 0, extraVulnerability = 0;
        int extraBonus = 0, extraResistance = 0;
        if (effect.extraId > 0)
        {
            extraPowering = ((float)effect.caster.power[effect.extraId - 1]) / 10;
            extraBonus = effect.caster.bonus[effect.extraId - 1];
            extraVulnerability = ((float)effect.target.vulnerability[effect.extraId - 1]) / 10;
            extraResistance = effect.target.resistance[effect.extraId - 1];
        }
        int bonus = effect.caster.bonus[effect.id - 1] + extraBonus;
        float powering = 1.0f + (((float)effect.caster.power[effect.id - 1]) / 10) + extraPowering;
        int resistance = effect.target.resistance[effect.id - 1] + extraResistance;
        float vulnerability = 1.0f + (((float)(effect.target.vulnerability[effect.id - 1])) / 10) + extraVulnerability;

        //Trigger => caster projecting heal ()
        //Trigger => target about to be healed ()

        effect.intensity = (int)((effect.intensity * powering + bonus - resistance) * vulnerability);
        if (effect.intensity < 0) effect.intensity = 0;

        resolveTrigger(effect, (int)Game.Trigger.Healing);
        resolveTrigger(effect, (int)Game.Trigger.BeingHealed);

        effect.target.changeLife(effect);

        //Trigger => caster after successful healing ()
        //Trigger => target after being healed ()
    }

    /// <summary>
    /// Based on [SpecialID], do something powered by [Intensity] upon the power [ID]<br/>
    /// (1) Add increases the [ID] power on the target, % of [ExtraID] if used<br/>
    /// (2) Remove subtracts the [ID] power on the target, % of [ExtraID] if used<br/>
    /// (3) Steal transforms the [ID] power on the target into [ExtraID] power on the caster<br/>
    /// (4) Give Away transforms the [ID] power on the caster into [ExtraID] power on the target<br/>
    /// (5) Replace sets the [ID] power on the target, % of [ExtraID] if used<br/>
    /// (6) Swap sets the [ID] power on the target to [ExtraID] power on the caster and vice-versa <br/>
    /// (7) Convert transforms the [ID] power on the target into [ExtraID] power on the target<br/>
    /// (8) Invert multiplies the current amount of [ID] power by -1<br/>
    /// (9) Reverse transforms the [ID] power on the target into [ExtraID] vulnerability<br/>
    /// </summary>
    void poweringEffect(Effect effect)
    {
        //TODO: GENERIC FORCES
        //if (effect.id == (int)Game.Force.All)
        //    for (int i = 0; i < (int)Game.Force.End; i++)
        //        effect.target.power[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Physical)
        //    for (int i = (int)Game.Force.Slashing; i < (int)Game.Force.Fire; i++)
        //        effect.target.power[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Elemental)
        //    for (int i = (int)Game.Force.Fire; i < (int)Game.Force.Shadow; i++)
        //        effect.target.power[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Mystical)
        //    for (int i = (int)Game.Force.Shadow; i < (int)Game.Force.Organic; i++)
        //        effect.target.power[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Sensory)
        //    for (int i = (int)Game.Force.Organic; i < (int)Game.Force.End; i++)
        //        effect.target.power[i - 1] += effect.intensity;
        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                if (effect.extraId == 0) effect.target.power[effect.id - 1] += effect.intensity;
                else effect.target.power[effect.id - 1] += (int)(effect.target.power[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Remove:
                if (effect.extraId == 0) effect.target.power[effect.id - 1] -= effect.intensity;
                else effect.target.power[effect.id - 1] -= (int)(effect.target.power[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Steal:
                int powerToSteal = effect.intensity;
                while (effect.target.power[effect.id - 1] > 0 && powerToSteal > 0)
                {
                    effect.target.power[effect.id - 1]--;
                    effect.caster.power[effect.extraId - 1]++;
                    powerToSteal--;
                }
                break;
            case (int)Game.ElementChanger.GiveAway:
                int powerToGive = effect.intensity;
                while (effect.caster.power[effect.id - 1] > 0 && powerToGive > 0)
                {
                    effect.target.power[effect.extraId - 1]++;
                    effect.caster.power[effect.id - 1]--;
                    powerToGive--;
                }
                break;
            case (int)Game.ElementChanger.Replace:
                if (effect.extraId == 0) effect.target.power[effect.id - 1] = effect.intensity;
                else effect.target.power[effect.id - 1] = (int)(effect.target.power[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Swap:
                int swappedProtection = effect.target.power[effect.id - 1];
                effect.target.power[effect.id - 1] = effect.caster.power[effect.extraId - 1];
                effect.caster.power[effect.extraId - 1] = swappedProtection;
                break;
            case (int)Game.ElementChanger.Convert:
                int powerToConvert = effect.intensity;
                while (effect.caster.power[effect.id - 1] > 0 && powerToConvert > 0)
                {
                    effect.target.power[effect.id - 1]--;
                    effect.target.power[effect.extraId - 1]++;
                    powerToConvert--;
                }
                break;
            case (int)Game.ElementChanger.Invert:
                effect.target.power[effect.id - 1] *= -1;
                break;
            case (int)Game.ElementChanger.Reverse:
                int powerToRevert = effect.intensity;
                while (effect.target.power[effect.id - 1] > 0 && powerToRevert > 0)
                {
                    effect.target.power[effect.id - 1]--;
                    effect.target.vulnerability[effect.extraId - 1]++;
                    powerToRevert--;
                }
                break;
        }

        resolveTrigger(effect, (int)Game.Trigger.Powering);
        resolveTrigger(effect, (int)Game.Trigger.BeingPowered);
    }

    /// <summary>
    /// Based on [SpecialID], do something powered by [Intensity] upon the resistance [ID]<br/>
    /// (1) Add increases the [ID] resistance on the target, % of [ExtraID] if used<br/>
    /// (2) Remove subtracts the [ID] resistance on the target, % of [ExtraID] if used<br/>
    /// (3) Steal transforms the [ID] resistance on the target into [ExtraID] resistance on the caster<br/>
    /// (4) Give Away transforms the [ID] resistance on the caster into [ExtraID] resistance on the target<br/>
    /// (5) Replace sets the [ID] resistance on the target, % of [ExtraID] if used<br/>
    /// (6) Swap sets the [ID] resistance on the target to [ExtraID] resistance on the caster and vice-versa <br/>
    /// (7) Convert transforms the [ID] resistance on the target into [ExtraID] resistance on the target<br/>
    /// (8) Invert multiplies the current amount of [ID] resistance by -1<br/>
    /// (9) Reverse transforms the [ID] resistance on the target into [ExtraID] bonus<br/>
    /// </summary>
    void resistingEffect(Effect effect)
    {
        //TODO: GENERIC FORCES
        //if (effect.id == (int)Game.Force.All)
        //    for (int i = 0; i < (int)Game.Force.End; i++)
        //        effect.target.resistance[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Physical)
        //    for (int i = (int)Game.Force.Slashing; i < (int)Game.Force.Fire; i++)
        //        effect.target.resistance[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Elemental)
        //    for (int i = (int)Game.Force.Fire; i < (int)Game.Force.Shadow; i++)
        //        effect.target.resistance[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Mystical)
        //    for (int i = (int)Game.Force.Shadow; i < (int)Game.Force.Organic; i++)
        //        effect.target.resistance[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Sensory)
        //    for (int i = (int)Game.Force.Organic; i < (int)Game.Force.End; i++)
        //        effect.target.resistance[i - 1] += effect.intensity;
        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                if (effect.extraId == 0) effect.target.resistance[effect.id - 1] += effect.intensity;
                else effect.target.resistance[effect.id - 1] += (int)(effect.target.resistance[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Remove:
                if (effect.extraId == 0) effect.target.resistance[effect.id - 1] -= effect.intensity;
                else effect.target.resistance[effect.id - 1] -= (int)(effect.target.resistance[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Steal:
                int resistanceToSteal = effect.intensity;
                while (effect.target.resistance[effect.id - 1] > 0 && resistanceToSteal > 0)
                {
                    effect.target.resistance[effect.id - 1]--;
                    effect.caster.resistance[effect.extraId - 1]++;
                    resistanceToSteal--;
                }
                break;
            case (int)Game.ElementChanger.GiveAway:
                int resistanceToGive = effect.intensity;
                while (effect.caster.resistance[effect.id - 1] > 0 && resistanceToGive > 0)
                {
                    effect.target.resistance[effect.extraId - 1]++;
                    effect.caster.resistance[effect.id - 1]--;
                    resistanceToGive--;
                }
                break;
            case (int)Game.ElementChanger.Replace:
                if (effect.extraId == 0) effect.target.resistance[effect.id - 1] = effect.intensity;
                else effect.target.resistance[effect.id - 1] = (int)(effect.target.resistance[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Swap:
                int swappedProtection = effect.target.resistance[effect.id - 1];
                effect.target.resistance[effect.id - 1] = effect.caster.resistance[effect.extraId - 1];
                effect.caster.resistance[effect.extraId - 1] = swappedProtection;
                break;
            case (int)Game.ElementChanger.Convert:
                int resistanceToConvert = effect.intensity;
                while (effect.caster.resistance[effect.id - 1] > 0 && resistanceToConvert > 0)
                {
                    effect.target.resistance[effect.id - 1]--;
                    effect.target.resistance[effect.extraId - 1]++;
                    resistanceToConvert--;
                }
                break;
            case (int)Game.ElementChanger.Invert:
                effect.target.resistance[effect.id - 1] *= -1;
                break;
            case (int)Game.ElementChanger.Reverse:
                int resistanceToRevert = effect.intensity;
                while (effect.target.resistance[effect.id - 1] > 0 && resistanceToRevert > 0)
                {
                    effect.target.resistance[effect.id - 1]--;
                    effect.target.bonus[effect.extraId - 1]++;
                    resistanceToRevert--;
                }
                break;
        }

        resolveTrigger(effect, (int)Game.Trigger.Resisting);
        resolveTrigger(effect, (int)Game.Trigger.BeingResisted);
    }

    /// <summary>
    /// Based on [SpecialID], do something powered by [Intensity] upon the vulnerability [ID]<br/>
    /// (1) Add increases the [ID] vulnerability on the target, % of [ExtraID] if used<br/>
    /// (2) Remove subtracts the [ID] vulnerability on the target, % of [ExtraID] if used<br/>
    /// (3) Steal transforms the [ID] vulnerability on the target into [ExtraID] vulnerability on the caster<br/>
    /// (4) Give Away transforms the [ID] vulnerability on the caster into [ExtraID] vulnerability on the target<br/>
    /// (5) Replace sets the [ID] vulnerability on the target, % of [ExtraID] if used<br/>
    /// (6) Swap sets the [ID] vulnerability on the target to [ExtraID] vulnerability on the caster and vice-versa <br/>
    /// (7) Convert transforms the [ID] vulnerability on the target into [ExtraID] vulnerability on the target<br/>
    /// (8) Invert multiplies the current amount of [ID] vulnerability by -1<br/>
    /// (9) Reverse transforms the [ID] vulnerability on the target into [ExtraID] power<br/>
    void vulnerabilitingEffect(Effect effect)
    {
        //TODO: GENERIC FORCES
        //if (effect.id == (int)Game.Force.All)
        //    for (int i = 0; i < (int)Game.Force.End; i++)
        //        effect.target.vulnerability[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Physical)
        //    for (int i = (int)Game.Force.Slashing; i < (int)Game.Force.Fire; i++)
        //        effect.target.vulnerability[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Elemental)
        //    for (int i = (int)Game.Force.Fire; i < (int)Game.Force.Shadow; i++)
        //        effect.target.vulnerability[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Mystical)
        //    for (int i = (int)Game.Force.Shadow; i < (int)Game.Force.Organic; i++)
        //        effect.target.vulnerability[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Sensory)
        //    for (int i = (int)Game.Force.Organic; i < (int)Game.Force.End; i++)
        //        effect.target.vulnerability[i - 1] += effect.intensity;
        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                if (effect.extraId == 0) effect.target.vulnerability[effect.id - 1] += effect.intensity;
                else effect.target.vulnerability[effect.id - 1] += (int)(effect.target.vulnerability[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Remove:
                if (effect.extraId == 0) effect.target.vulnerability[effect.id - 1] -= effect.intensity;
                else effect.target.vulnerability[effect.id - 1] -= (int)(effect.target.vulnerability[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Steal:
                int vulnerabilityToSteal = effect.intensity;
                while (effect.target.vulnerability[effect.id - 1] > 0 && vulnerabilityToSteal > 0)
                {
                    effect.target.vulnerability[effect.id - 1]--;
                    effect.caster.vulnerability[effect.extraId - 1]++;
                    vulnerabilityToSteal--;
                }
                break;
            case (int)Game.ElementChanger.GiveAway:
                int vulnerabilityToGive = effect.intensity;
                while (effect.caster.vulnerability[effect.id - 1] > 0 && vulnerabilityToGive > 0)
                {
                    effect.target.vulnerability[effect.extraId - 1]++;
                    effect.caster.vulnerability[effect.id - 1]--;
                    vulnerabilityToGive--;
                }
                break;
            case (int)Game.ElementChanger.Replace:
                if (effect.extraId == 0) effect.target.vulnerability[effect.id - 1] = effect.intensity;
                else effect.target.vulnerability[effect.id - 1] = (int)(effect.target.vulnerability[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Swap:
                int swappedProtection = effect.target.vulnerability[effect.id - 1];
                effect.target.vulnerability[effect.id - 1] = effect.caster.vulnerability[effect.extraId - 1];
                effect.caster.vulnerability[effect.extraId - 1] = swappedProtection;
                break;
            case (int)Game.ElementChanger.Convert:
                int vulnerabilityToConvert = effect.intensity;
                while (effect.caster.vulnerability[effect.id - 1] > 0 && vulnerabilityToConvert > 0)
                {
                    effect.target.vulnerability[effect.id - 1]--;
                    effect.target.vulnerability[effect.extraId - 1]++;
                    vulnerabilityToConvert--;
                }
                break;
            case (int)Game.ElementChanger.Invert:
                effect.target.vulnerability[effect.id - 1] *= -1;
                break;
            case (int)Game.ElementChanger.Reverse:
                int vulnerabilityToRevert = effect.intensity;
                while (effect.target.vulnerability[effect.id - 1] > 0 && vulnerabilityToRevert > 0)
                {
                    effect.target.vulnerability[effect.id - 1]--;
                    effect.target.power[effect.extraId - 1]++;
                    vulnerabilityToRevert--;
                }
                break;
        }

        resolveTrigger(effect, (int)Game.Trigger.Vulnerabiliting);
        resolveTrigger(effect, (int)Game.Trigger.BeingVulnerabilited);
    }

    /// <summary>
    /// Based on [SpecialID], do something powered by [Intensity] upon the bonus [ID]<br/>
    /// (1) Add increases the [ID] bonus on the target, % of [ExtraID] if used<br/>
    /// (2) Remove subtracts the [ID] bonus on the target, % of [ExtraID] if used<br/>
    /// (3) Steal transforms the [ID] bonus on the target into [ExtraID] bonus on the caster<br/>
    /// (4) Give Away transforms the [ID] bonus on the caster into [ExtraID] bonus on the target<br/>
    /// (5) Replace sets the [ID] bonus on the target, % of [ExtraID] if used<br/>
    /// (6) Swap sets the [ID] bonus on the target to [ExtraID] bonus on the caster and vice-versa <br/>
    /// (7) Convert transforms the [ID] bonus on the target into [ExtraID] bonus on the target<br/>
    /// (8) Invert multiplies the current amount of [ID] bonus by -1<br/>
    /// (9) Reverse transforms the [ID] bonus on the target into [ExtraID] resistance<br/>
    void bonusingEffect(Effect effect)
    {
        //TODO: GENERIC FORCES
        //if (effect.id == (int)Game.Force.All)
        //    for (int i = 0; i < (int)Game.Force.End; i++)
        //        effect.target.bonus[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Physical)
        //    for (int i = (int)Game.Force.Slashing; i < (int)Game.Force.Fire; i++)
        //        effect.target.bonus[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Elemental)
        //    for (int i = (int)Game.Force.Fire; i < (int)Game.Force.Shadow; i++)
        //        effect.target.bonus[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Mystical)
        //    for (int i = (int)Game.Force.Shadow; i < (int)Game.Force.Organic; i++)
        //        effect.target.bonus[i - 1] += effect.intensity;
        //else if (effect.id == (int)Game.Force.Sensory)
        //    for (int i = (int)Game.Force.Organic; i < (int)Game.Force.End; i++)
        //        effect.target.bonus[i - 1] += effect.intensity;
        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                if (effect.extraId == 0) effect.target.bonus[effect.id - 1] += effect.intensity;
                else effect.target.bonus[effect.id - 1] += (int)(effect.target.bonus[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Remove:
                if (effect.extraId == 0) effect.target.bonus[effect.id - 1] -= effect.intensity;
                else effect.target.bonus[effect.id - 1] -= (int)(effect.target.bonus[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Steal:
                int bonusToSteal = effect.intensity;
                while (effect.target.bonus[effect.id - 1] > 0 && bonusToSteal > 0)
                {
                    effect.target.bonus[effect.id - 1]--;
                    effect.caster.bonus[effect.extraId - 1]++;
                    bonusToSteal--;
                }
                break;
            case (int)Game.ElementChanger.GiveAway:
                int bonusToGive = effect.intensity;
                while (effect.caster.bonus[effect.id - 1] > 0 && bonusToGive > 0)
                {
                    effect.target.bonus[effect.extraId - 1]++;
                    effect.caster.bonus[effect.id]--;
                    bonusToGive--;
                }
                break;
            case (int)Game.ElementChanger.Replace:
                if (effect.extraId == 0) effect.target.bonus[effect.id - 1] = effect.intensity;
                else effect.target.bonus[effect.id - 1] = (int)(effect.target.bonus[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Swap:
                int swappedProtection = effect.target.bonus[effect.id - 1];
                effect.target.bonus[effect.id - 1] = effect.caster.bonus[effect.extraId - 1];
                effect.caster.bonus[effect.extraId - 1] = swappedProtection;
                break;
            case (int)Game.ElementChanger.Convert:
                int bonusToConvert = effect.intensity;
                while (effect.caster.bonus[effect.id - 1] > 0 && bonusToConvert > 0)
                {
                    effect.target.bonus[effect.id - 1]--;
                    effect.target.bonus[effect.extraId - 1]++;
                    bonusToConvert--;
                }
                break;
            case (int)Game.ElementChanger.Invert:
                effect.target.bonus[effect.id - 1] *= -1;
                break;
            case (int)Game.ElementChanger.Reverse:
                int bonusToRevert = effect.intensity;
                while (effect.target.bonus[effect.id - 1] > 0 && bonusToRevert > 0)
                {
                    effect.target.bonus[effect.id - 1]--;
                    effect.target.power[effect.extraId - 1]++;
                    bonusToRevert--;
                }
                break;
        }

        resolveTrigger(effect, (int)Game.Trigger.Bonusing);
        resolveTrigger(effect, (int)Game.Trigger.BeingBonused);
    }
    #endregion

    #region Status Mediated Effects
    /// <summary>
    /// Based on [SpecialID], do something powered by [Intensity] (in turns) upon the denial [ID]<br/>
    /// (1) Add increases the [ID] denial on the target, % of [ExtraID] if used<br/>
    /// (2) Remove subtracts the [ID] denial on the target, % of [ExtraID] if used<br/>
    /// (3) Steal transforms the [ID] denial on the target into [ExtraID] denial on the caster<br/>
    /// (4) Give Away transforms the [ID] denial on the caster into [ExtraID] denial on the target<br/>
    /// (5) Replace sets the [ID] denial on the target, % of [ExtraID] if used<br/>
    /// (6) Swap sets the [ID] denial on the target to [ExtraID] denial on the caster and vice-versa <br/>
    /// (7) Convert transforms the [ID] denial on the target into [ExtraID] denial on the target<br/>
    /// (8) Invert multiplies the current amount of [ID] denial by -1<br/>
    /// (9) Reverse transforms the [ID] denial on the target into [ExtraID] protection<br/>
    void denyingEffect(Effect effect)
    {
        resolveTrigger(effect, (int)Game.Trigger.Denying);
        resolveTrigger(effect, (int)Game.Trigger.BeingDenied);

        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                if (effect.extraId == 0) effect.target.denial[effect.id - 1] += effect.intensity;
                else effect.target.denial[effect.id - 1] += (int)(effect.target.denial[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Remove:
                if (effect.extraId == 0) effect.target.denial[effect.id - 1] -= effect.intensity;
                else effect.target.denial[effect.id - 1] -= (int)(effect.target.denial[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Steal:
                int denialToSteal = effect.intensity;
                while (effect.target.denial[effect.id - 1] > 0 && denialToSteal > 0)
                {
                    effect.target.denial[effect.id - 1]--;
                    effect.caster.denial[effect.extraId - 1]++;
                    denialToSteal--;
                }
                break;
            case (int)Game.ElementChanger.GiveAway:
                int denialToGive = effect.intensity;
                while (effect.caster.denial[effect.id - 1] > 0 && denialToGive > 0)
                {
                    effect.target.denial[effect.extraId - 1]++;
                    effect.caster.denial[effect.id - 1]--;
                    denialToGive--;
                }
                break;
            case (int)Game.ElementChanger.Replace:
                if (effect.extraId == 0) effect.target.denial[effect.id - 1] = effect.intensity;
                else effect.target.denial[effect.id - 1] = (int)(effect.target.denial[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Swap:
                int swappedProtection = effect.target.denial[effect.id - 1];
                effect.target.denial[effect.id - 1] = effect.caster.denial[effect.extraId - 1];
                effect.caster.denial[effect.extraId - 1] = swappedProtection;
                break;
            case (int)Game.ElementChanger.Convert:
                int denialToConvert = effect.intensity;
                while (effect.target.denial[effect.id - 1] > 0 && denialToConvert > 0)
                {
                    effect.target.denial[effect.id - 1]--;
                    effect.target.denial[effect.extraId - 1]++;
                    denialToConvert--;
                }
                break;
            case (int)Game.ElementChanger.Invert:
                effect.target.denial[effect.id - 1] *= -1;
                break;
            case (int)Game.ElementChanger.Reverse:
                int denialToRevert = effect.intensity;
                while (effect.target.denial[effect.id - 1] > 0 && denialToRevert > 0)
                {
                    effect.target.denial[effect.id - 1]--;
                    effect.target.denial[effect.extraId - 1]++;
                    denialToRevert--;
                }
                break;
        }

        //Trigger => caster after successful denying ()
        //Trigger => target after being denied ()
    }

    /// <summary>
    /// Based on [SpecialID], do something powered by [Intensity] (in turns) upon the protection [ID]<br/>
    /// (1) Add increases the [ID] protection on the target, % of [ExtraID] if used<br/>
    /// (2) Remove subtracts the [ID] protection on the target, % of [ExtraID] if used<br/>
    /// (3) Steal transforms the [ID] protection on the target into [ExtraID] protection on the caster<br/>
    /// (4) Give Away transforms the [ID] protection on the caster into [ExtraID] protection on the target<br/>
    /// (5) Replace sets the [ID] protection on the target, % of [ExtraID] if used<br/>
    /// (6) Swap sets the [ID] protection on the target to [ExtraID] protection on the caster and vice-versa <br/>
    /// (7) Convert transforms the [ID] protection on the target into [ExtraID] protection on the target<br/>
    /// (8) Invert multiplies the current amount of [ID] protection by -1<br/>
    /// (9) Reverse transforms the [ID] protection on the target into [ExtraID] denial<br/>
    /// </summary>
    void protectingEffect(Effect effect)
    {
        resolveTrigger(effect, (int)Game.Trigger.Protecting);
        resolveTrigger(effect, (int)Game.Trigger.BeingProtected);

        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                if (effect.extraId == 0) effect.target.protection[effect.id - 1] += effect.intensity;
                else effect.target.protection[effect.id - 1] += (int)(effect.target.protection[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Remove:
                if (effect.extraId == 0) effect.target.protection[effect.id - 1] -= effect.intensity;
                else effect.target.protection[effect.id - 1] -= (int)(effect.target.protection[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Steal:
                int protectionToSteal = effect.intensity;
                while (effect.target.protection[effect.id - 1] > 0 && protectionToSteal > 0)
                {
                    effect.target.protection[effect.id - 1]--;
                    effect.caster.protection[effect.extraId - 1]++;
                    protectionToSteal--;
                }
                break;
            case (int)Game.ElementChanger.GiveAway:
                int protectionToGive = effect.intensity;
                while (effect.caster.protection[effect.id - 1] > 0 && protectionToGive > 0)
                {
                    effect.target.protection[effect.extraId - 1]++;
                    effect.caster.protection[effect.id - 1]--;
                    protectionToGive--;
                }
                break;
            case (int)Game.ElementChanger.Replace:
                if (effect.extraId == 0) effect.target.protection[effect.id - 1] = effect.intensity;
                else effect.target.protection[effect.id - 1] = (int)(effect.target.protection[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Swap:
                int swappedProtection = effect.target.protection[effect.id - 1];
                effect.target.protection[effect.id - 1] = effect.caster.protection[effect.extraId - 1];
                effect.caster.protection[effect.extraId - 1] = swappedProtection;
                break;
            case (int)Game.ElementChanger.Convert:
                int protectionToConvert = effect.intensity;
                while (effect.target.protection[effect.id - 1] > 0 && protectionToConvert > 0)
                {
                    effect.target.protection[effect.id - 1]--;
                    effect.target.protection[effect.extraId - 1]++;
                    protectionToConvert--;
                }
                break;
            case (int)Game.ElementChanger.Invert:
                effect.target.protection[effect.id - 1] *= -1;
                break;
            case (int)Game.ElementChanger.Reverse:
                int protectionToRevert = effect.intensity;
                while (effect.target.protection[effect.id - 1] > 0 && protectionToRevert > 0)
                {
                    effect.target.protection[effect.id - 1]--;
                    effect.target.denial[effect.extraId - 1]++;
                    protectionToRevert--;
                }
                break;
        }

        //Trigger => caster after granting denial ()
        //Trigger => target after receiving denial ()
    }

    /// <summary>
    /// Based on [SpecialID], do something powered by [Intensity] upon the status [ID]<br/>
    /// (1) Add increases the [ID] status on the target, % of [ExtraID] if used<br/>
    /// (2) Remove subtracts the [ID] status on the target, % of [ExtraID] if used<br/>
    /// (3) Steal transforms the [ID] status on the target into [ExtraID] status on the caster<br/>
    /// (4) Give Away transforms the [ID] status on the caster into [ExtraID] status on the target<br/>
    /// (5) Replace sets the [ID] status on the target to [Intensity], % of [ExtraID] if used<br/>
    /// (6) Swap sets the [ID] status on the target to [ExtraID] status on the caster and vice-versa <br/>
    /// (7) Convert transforms the [ID] status on the target into [ExtraID] status on the target<br/>
    /// (8) Invert multiplies the current amount of [ID] status by -1<br/>
    /// </summary>
    void statusingEffect(Effect effect)
    {
        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                //Debug.Log("here I am with extraID = " + effect.extraId + "; intensity = " + effect.intensity + "; and effect.extraId =" + effect.extraId);
                if (effect.extraId == 0) effect.target.status[effect.id - 1] += effect.intensity;
                else effect.target.status[effect.id - 1] += (int)(effect.target.status[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Remove:
                if (effect.extraId == 0) effect.target.status[effect.id - 1] -= effect.intensity;
                else effect.target.status[effect.id - 1] -= (int)(effect.target.status[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Steal:
                int statusToSteal = effect.intensity;
                while (effect.target.status[effect.id - 1] > 0 && statusToSteal > 0)
                {
                    effect.target.status[effect.id - 1]--;
                    effect.caster.status[effect.extraId - 1]++;
                    statusToSteal--;
                }
                break;
            case (int)Game.ElementChanger.GiveAway:
                int statusToGive = effect.intensity;
                while (effect.caster.status[effect.id - 1] > 0 && statusToGive > 0)
                {
                    effect.target.status[effect.extraId - 1]++;
                    effect.caster.status[effect.id - 1]--;
                    statusToGive--;
                }
                break;
            case (int)Game.ElementChanger.Replace:
                if (effect.extraId == 0) effect.target.status[effect.id - 1] = effect.intensity;
                else effect.target.status[effect.id - 1] = (int)(effect.target.status[effect.extraId - 1] * (float)effect.intensity / 100);
                break;
            case (int)Game.ElementChanger.Swap:
                int swappedProtection = effect.target.status[effect.id - 1];
                effect.target.status[effect.id - 1] = effect.caster.status[effect.extraId - 1];
                effect.caster.status[effect.extraId - 1] = swappedProtection;
                break;
            case (int)Game.ElementChanger.Convert:
                int statusToConvert = effect.intensity;
                while (effect.target.status[effect.id - 1] > 0 && statusToConvert > 0)
                {
                    effect.target.status[effect.id - 1]--;
                    effect.target.status[effect.extraId - 1]++;
                    statusToConvert--;
                }
                break;
            case (int)Game.ElementChanger.Invert:
                effect.target.status[effect.id - 1] *= -1;
                break;
        }

        resolveTrigger(effect, (int)Game.Trigger.Statusing);
        resolveTrigger(effect, (int)Game.Trigger.BeingStatused);

        if (effect.target.status[(int)Game.Status.Current_Life - 1] > effect.target.status[(int)Game.Status.Maximum_Life - 1])
            effect.target.status[(int)Game.Status.Current_Life - 1] = effect.target.status[(int)Game.Status.Maximum_Life - 1];
        if (effect.target.status[(int)Game.Status.Current_Life - 1] <= effect.target.status[(int)Game.Status.Minimum_Life - 1])
            resolveDeath(effect);
        if (effect.caster.status[(int)Game.Status.Current_Life - 1] > effect.caster.status[(int)Game.Status.Maximum_Life - 1])
            effect.caster.status[(int)Game.Status.Current_Life - 1] = effect.caster.status[(int)Game.Status.Maximum_Life - 1];
        if (effect.caster.status[(int)Game.Status.Current_Life - 1] <= effect.caster.status[(int)Game.Status.Minimum_Life - 1])
        {
            effect.target = effect.caster;
            resolveDeath(effect);
        }
    }
    #endregion

    public void UpdateFieldEffects(Field field, Effect effect)
    {
        foreach (Effect fieldFx in field.effects)
        {
            switch (fieldFx.classification)
            {
                case Game.EffectClass.Instant:      //Consider all charges in the stack
                    fieldFx.intensity *= field.charges;
                    foreach (Character existingCharacter in livingCharacters)
                    {
                        fieldFx.target = existingCharacter;
                        eventQueueAdd(Effect.New("", fieldFx));
                    }
                    AnnounceFieldEffect(fieldFx);
                    break;
                case Game.EffectClass.Modifier:     //Consider only the charges added to the stack by this effect
                    fieldFx.intensity *= effect.intensity;
                    foreach (Character existingCharacter in livingCharacters)
                    {
                        fieldFx.target = existingCharacter;
                        eventQueueAdd(Effect.New("", fieldFx));
                    }
                    AnnounceFieldEffect(fieldFx);
                    break;
                case Game.EffectClass.Triggering:   //Recalculate intensity based on the new amount of charges? and start tracking the trigger if new
                    //float previousCharges = element.charges - effect.intensity;
                    //if (previousCharges > 0) elementFx.intensity = (int)(elementFx.intensity / previousCharges * element.charges);
                    //else elementFx.intensity *= element.charges;
                    if (!triggerableEffects[fieldFx.trigger].Contains(fieldFx)) triggerableEffects[fieldFx.trigger].Add(fieldFx);
                    break;
            }
        }
        if (!existingElements.Contains(field)) existingElements.Add(field);
    }
    public void UpdateElementEffects(Element element, Effect effect)
    {
        foreach (Effect elementFx in element.effects)
        {
            switch (elementFx.classification)
            {
                case Game.EffectClass.Instant:      //Consider all charges in the stack
                    Effect instantEffect = Effect.New("", elementFx);
                    instantEffect.intensity *= element.charges;
                    eventQueueAdd(instantEffect);
                    break;
                case Game.EffectClass.Modifier:     //Consider only the charges added to the stack by this effect
                    Effect modifierEffect = Effect.New("", elementFx);
                    modifierEffect.intensity *= effect.intensity;
                    eventQueueAdd(modifierEffect);
                    break;
                case Game.EffectClass.Triggering:   //Recalculate intensity based on the new amount of charges? and start tracking the trigger if new
                    //float previousCharges = element.charges - effect.intensity;
                    //if (previousCharges > 0) elementFx.intensity = (int)(elementFx.intensity / previousCharges * element.charges);
                    //else elementFx.intensity *= element.charges;
                    if (!triggerableEffects[elementFx.trigger].Contains(elementFx)) triggerableEffects[elementFx.trigger].Add(elementFx);
                    break;
            }
        }
        if (!existingElements.Contains(element)) existingElements.Add(element);
    }
    
    #region Element Mediated Effects
    /// <summary>
    /// Based on [SpecialID], Apply (1), Dispel (2), Absorb (3) or Expel (4) [Intensity] charges of the buff [ID] for [ExtraID] turns 
    /// </summary>
    void buffChangingEffect(Effect effect)
    {
        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                Buff buff = effect.target.addBuff(Database.Request.MakeBuff(effect));
                UpdateElementEffects(buff, effect);
                resolveTrigger(effect, (int)Game.Trigger.Applying);
                resolveTrigger(effect, (int)Game.Trigger.GettingApplied);
                break;
            case (int)Game.ElementChanger.Remove:
                if (effect.target.buffs.Count > 0)
                {
                    Buff dispellingBuff = effect.target.buffs.Find(x => x.Base.ID == effect.id);
                    if (dispellingBuff != null)
                    {
                        fadeElement(dispellingBuff, effect.priority + 2);
                        effect.id = dispellingBuff.Base.ID;
                        lastModified = dispellingBuff;
                        resolveTrigger(effect, (int)Game.Trigger.Dispelling);
                        resolveTrigger(effect, (int)Game.Trigger.GettingDispelled);
                    }
                    else effect.Title += "fail ";
                }
                else effect.Title += "fail ";
                break;
            case (int)Game.ElementChanger.Steal:
                if (effect.target != effect.caster)
                {
                    Buff absorbingBuff = null;
                    if (effect.target.buffs.Count > 0)
                    {
                        absorbingBuff = effect.target.buffs.Find(x => x.Base.ID == effect.id);

                        if (absorbingBuff != null)
                        {
                            Buff buffClone = effect.caster.addBuff(Buff.New("", absorbingBuff));
                            buffClone.holder = effect.caster;
                            foreach (Effect buffFx in buffClone.effects)
                            {
                                if (buffFx.target = absorbingBuff.holder) buffFx.target = buffClone.holder;
                                if (buffFx.classification == Game.EffectClass.Modifier ||
                                    buffFx.classification == Game.EffectClass.Instant)
                                {
                                    eventQueueAdd(Effect.New("", buffFx));
                                }
                                else if (buffFx.classification == Game.EffectClass.Triggering)
                                {
                                    if (!triggerableEffects[buffFx.trigger].Contains(buffFx)) triggerableEffects[buffFx.trigger].Add(buffFx);
                                }
                            }
                            fadeElement(absorbingBuff, effect.priority + 2);
                            effect.id = absorbingBuff.Base.ID;
                            if (!existingElements.Contains(buffClone)) existingElements.Add(buffClone);
                            //else Destroy(buffClone.gameObject);
                            resolveTrigger(effect, (int)Game.Trigger.Absorbing);
                            resolveTrigger(effect, (int)Game.Trigger.GettingAbsorbed);
                        }
                        else
                        {
                            effect.Title += "fail ";
                            effect.Text = "NoSpecBuff";
                        }
                    }
                    else
                    {
                        effect.Title += "fail ";
                        effect.Text = "NoBuffs";
                    }
                }
                else
                {
                    effect.Title += "fail ";
                    effect.Text = "OwnBuffAbsorption";
                }
                break;
            case (int)Game.ElementChanger.GiveAway:
                if (effect.target != effect.caster)
                {
                    Buff expellingBuff = null;
                    if (effect.caster.buffs.Count > 0)
                    {
                        expellingBuff = effect.target.buffs.Find(x => x.Base.ID == effect.id);

                        if (expellingBuff != null)
                        {
                            Buff buffClone = effect.target.addBuff(Buff.New("", expellingBuff));
                            buffClone.holder = effect.target;
                            foreach (Effect buffFx in buffClone.effects)
                            {
                                if (buffFx.target = expellingBuff.holder) buffFx.target = buffClone.holder;
                                if (buffFx.classification == Game.EffectClass.Modifier ||
                                    buffFx.classification == Game.EffectClass.Instant)
                                {
                                    eventQueueAdd(Effect.New("", buffFx));
                                }
                                else if (buffFx.classification == Game.EffectClass.Triggering)
                                {
                                    if (!triggerableEffects[buffFx.trigger].Contains(buffFx)) triggerableEffects[buffFx.trigger].Add(buffFx);
                                }
                            }
                            fadeElement(expellingBuff, effect.priority + 2);
                            effect.id = expellingBuff.Base.ID;
                            if (!existingElements.Contains(buffClone)) existingElements.Add(buffClone);
                            //else Destroy(buffClone.gameObject);
                            resolveTrigger(effect, (int)Game.Trigger.Expelling);
                            resolveTrigger(effect, (int)Game.Trigger.GettingExpelled);
                        }
                        else effect.Title += "fail ";
                    }
                    else effect.Title += "fail ";
                }
                else effect.Title += "fail ";
                break;
        }
    }

    /// <summary>
    /// Based on [SpecialID], Build (1), Detach (2), Replace (3) or Transfer (4) [Intensity] charges of the shield [ID] for [ExtraID] turns 
    /// </summary>
    void BarrierChangingEffect(Effect effect)
    {
        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                Barrier barrier = effect.target.addBarrier(Database.Request.MakeBarrier(effect));
                UpdateElementEffects(barrier, effect);
                resolveTrigger(effect, (int)Game.Trigger.Building);
                resolveTrigger(effect, (int)Game.Trigger.GettingBuilt);
                break;
            case (int)Game.ElementChanger.Remove:
                if (effect.target.Barriers.Count > 0)
                {
                    Barrier detachingBarrier = effect.target.Barriers.Find(x => x.Base.ID == effect.id);
                    if (detachingBarrier != null)
                    {
                        fadeElement(detachingBarrier, effect.priority + 2);
                        effect.id = detachingBarrier.Base.ID;
                        lastModified = detachingBarrier;
                        resolveTrigger(effect, (int)Game.Trigger.Detaching);
                        resolveTrigger(effect, (int)Game.Trigger.GettingDetached);
                    }
                    else effect.Title += "fail ";
                }
                else effect.Title += "fail ";
                break;
            case (int)Game.ElementChanger.Steal:
                if (effect.target != effect.caster)
                {
                    Barrier relocatingBarrier = null;
                    if (effect.target.Barriers.Count > 0)
                    {
                        relocatingBarrier = effect.target.Barriers.Find(x => x.Base.ID == effect.id);
                        if (relocatingBarrier != null)
                        {
                            Barrier BarrierClone = effect.caster.addBarrier(Barrier.New("", relocatingBarrier));
                            BarrierClone.holder = effect.caster;
                            foreach (Effect BarrierFx in BarrierClone.effects)
                            {
                                if (BarrierFx.target = relocatingBarrier.holder) BarrierFx.target = BarrierClone.holder;
                                if (BarrierFx.classification == Game.EffectClass.Modifier ||
                                    BarrierFx.classification == Game.EffectClass.Instant)
                                {
                                    eventQueueAdd(Effect.New("", BarrierFx));
                                }
                                else if (BarrierFx.classification == Game.EffectClass.Triggering)
                                {
                                    if (!triggerableEffects[BarrierFx.trigger].Contains(BarrierFx)) triggerableEffects[BarrierFx.trigger].Add(BarrierFx);
                                }
                            }
                            fadeElement(relocatingBarrier, effect.priority + 2);
                            effect.id = relocatingBarrier.Base.ID;
                            if (!existingElements.Contains(BarrierClone)) existingElements.Add(BarrierClone);
                            //else Destroy(BarrierClone.gameObject);
                            resolveTrigger(effect, (int)Game.Trigger.Replacing);
                            resolveTrigger(effect, (int)Game.Trigger.GettingReplaced);
                        }
                        else effect.Title += "fail ";
                    }
                    else effect.Title += "fail ";
                }
                else effect.Title += "fail ";
                break;
            case (int)Game.ElementChanger.GiveAway:
                if (effect.target != effect.caster)
                {
                    Barrier transferingBarrier = null;
                    if (effect.caster.Barriers.Count > 0)
                    {
                        transferingBarrier = effect.target.Barriers.Find(x => x.Base.ID == effect.id);
                        if (transferingBarrier != null)
                        {
                            Barrier BarrierClone = effect.target.addBarrier(Barrier.New("", transferingBarrier));
                            BarrierClone.holder = effect.target;
                            foreach (Effect BarrierFx in BarrierClone.effects)
                            {
                                if (BarrierFx.target = transferingBarrier.holder) BarrierFx.target = BarrierClone.holder;
                                if (BarrierFx.classification == Game.EffectClass.Modifier ||
                                    BarrierFx.classification == Game.EffectClass.Instant)
                                {
                                    eventQueueAdd(Effect.New("", BarrierFx));
                                }
                                else if (BarrierFx.classification == Game.EffectClass.Triggering)
                                {
                                    if (!triggerableEffects[BarrierFx.trigger].Contains(BarrierFx)) triggerableEffects[BarrierFx.trigger].Add(BarrierFx);
                                }
                            }
                            fadeElement(transferingBarrier, effect.priority + 2);
                            effect.id = transferingBarrier.Base.ID;
                            if (!existingElements.Contains(BarrierClone)) existingElements.Add(BarrierClone);
                            //else Destroy(BarrierClone.gameObject);
                            resolveTrigger(effect, (int)Game.Trigger.Transferring);
                            resolveTrigger(effect, (int)Game.Trigger.GettingTransferred);
                        }
                        else effect.Title += "fail ";
                    }
                    else effect.Title += "fail ";
                }
                else effect.Title += "fail ";
                break;
        }
    }

    /// <summary>
    /// Based on [SpecialID], Create (1), Break (2), Steal (3) or Give Away (4) [Intensity] charges of the item [ID] for [ExtraID] turns 
    /// </summary>
    void itemChangingEffect(Effect effect)
    {
        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                Item item = effect.target.addItem(Database.Request.MakeItem(effect));
                UpdateElementEffects(item, effect);
                resolveTrigger(effect, (int)Game.Trigger.Creating);
                resolveTrigger(effect, (int)Game.Trigger.GettingCreated);
                break;
            case (int)Game.ElementChanger.Remove:
                if (effect.target.items.Count > 0)
                {
                    Item breakingItem = effect.target.items.Find(x => x.Base.ID == effect.id);

                    if (breakingItem != null)
                    {
                        fadeElement(breakingItem, effect.priority + 2);
                        effect.id = breakingItem.Base.ID;
                        lastModified = breakingItem;
                        resolveTrigger(effect, (int)Game.Trigger.Breaking);
                        resolveTrigger(effect, (int)Game.Trigger.GettingBroken);
                    }
                    else effect.Title += "fail ";
                }
                else effect.Title += "fail ";
                break;
            case (int)Game.ElementChanger.Steal:
                if (effect.target != effect.caster)
                {
                    Item absorbingItem = null;
                    if (effect.target.items.Count > 0)
                    {
                        absorbingItem = effect.target.items.Find(x => x.Base.ID == effect.id);
                        if (absorbingItem != null)
                        {
                            Item itemClone = effect.caster.addItem(Item.New("", absorbingItem));
                            itemClone.holder = effect.caster;
                            foreach (Effect itemFx in itemClone.effects)
                            {
                                if (itemFx.target = absorbingItem.holder) itemFx.target = itemClone.holder;
                                if (itemFx.classification == Game.EffectClass.Modifier ||
                                    itemFx.classification == Game.EffectClass.Instant)
                                {
                                    eventQueueAdd(Effect.New("", itemFx));
                                }
                                else if (itemFx.classification == Game.EffectClass.Triggering)
                                {
                                    if (!triggerableEffects[itemFx.trigger].Contains(itemFx)) triggerableEffects[itemFx.trigger].Add(itemFx);
                                }
                            }
                            fadeElement(absorbingItem, effect.priority + 2);
                            effect.id = absorbingItem.Base.ID;
                            if (!existingElements.Contains(itemClone)) existingElements.Add(itemClone);
                            //else Destroy(itemClone.gameObject);
                            resolveTrigger(effect, (int)Game.Trigger.Stealing);
                            resolveTrigger(effect, (int)Game.Trigger.GettingStolen);
                        }
                        else effect.Title += "fail ";
                    }
                    else effect.Title += "fail ";
                }
                else effect.Title += "fail ";
                break;
            case (int)Game.ElementChanger.GiveAway:
                if (effect.target != effect.caster)
                {
                    Item expellingItem = null;
                    if (effect.caster.items.Count > 0)
                    {
                        expellingItem = effect.target.items.Find(x => x.Base.ID == effect.id);
                        if (expellingItem != null)
                        {
                            Item itemClone = effect.target.addItem(Item.New("", expellingItem));
                            itemClone.holder = effect.target;
                            foreach (Effect itemFx in itemClone.effects)
                            {
                                if (itemFx.target = expellingItem.holder) itemFx.target = itemClone.holder;
                                if (itemFx.classification == Game.EffectClass.Modifier ||
                                    itemFx.classification == Game.EffectClass.Instant)
                                {
                                    eventQueueAdd(Effect.New("", itemFx));
                                }
                                else if (itemFx.classification == Game.EffectClass.Triggering)
                                {
                                    if (!triggerableEffects[itemFx.trigger].Contains(itemFx)) triggerableEffects[itemFx.trigger].Add(itemFx);
                                }
                            }
                            fadeElement(expellingItem, effect.priority + 2);
                            effect.id = expellingItem.Base.ID;
                            if (!existingElements.Contains(itemClone)) existingElements.Add(itemClone);
                            //else Destroy(itemClone.gameObject);
                            resolveTrigger(effect, (int)Game.Trigger.Giving);
                            resolveTrigger(effect, (int)Game.Trigger.Receiving);
                        }
                        else effect.Title += "fail ";
                    }
                    else effect.Title += "fail ";
                }
                else effect.Title += "fail ";
                break;
        }
    }

    void AnnounceFieldEffect(Effect effect)
    {
        //string aux = "" + effect.Name;
        effect.Title = "announcement field";
        //effect.Name += " announcement";
        effect.target = null;
        effect.caster = null;
        effect.priority++;
        eventQueueAdd(Effect.New("", effect));
        effect.Title = "field";
        //effect.Name = aux;
        eventQueue.Sort((y, x) => x.priority.CompareTo(y.priority));
    }

    /// <summary>
    /// Based on [SpecialID], Stablish (1), Destroy (2), Claim (3) or Pass (4) [Intensity] charges of the field [ID] for [ExtraID] turns 
    /// </summary>
    void fieldChangingEffect(Effect effect)
    {
        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                //Debug.Log("Starting ADD FIELD effect");
                Field field = Database.Request.MakeField(effect);
                //Debug.Log("Retrieved from database: " + field);
                UpdateFieldEffects(field, effect);
                //existingElements.Add(field);
                //foreach (Effect fieldFx in field.effects)
                //{
                //    fieldFx.intensity *= field.charges;
                //    if (fieldFx.classification == Game.EffectClass.Modifier ||
                //         fieldFx.classification == Game.EffectClass.Instant)
                //    {
                //        foreach (Character existingCharacter in livingCharacters)
                //        {
                //            fieldFx.target = existingCharacter;
                //            eventQueueAdd(Effect.New("", fieldFx));
                //        }
                //        AnnounceFieldEffect(fieldFx);
                //    }
                //    else if (fieldFx.classification == Game.EffectClass.Triggering)
                //    {   //implementar
                //        triggerableEffects[fieldFx.trigger].Add(fieldFx);
                //    }
                //}
                //Debug.Log("Finished effects");

                Field alreadyInListField = activeFields.Find(x => x.Base.ID == field.Base.ID);

                if (field.stackable && alreadyInListField != null)
                {
                    //foreach (Effect fieldFx in alreadyInListField.effects) { fieldFx.intensity /= alreadyInListField.charges; Debug.LogWarning("Recalculating intensity of " + fieldFx + ", from " + fieldFx.intensity); }
                    alreadyInListField.charges += field.charges;
                    alreadyInListField.duration = field.duration;
                    existingElements.Remove(field);
                    //foreach (Effect fieldFx in alreadyInListField.effects) { fieldFx.intensity *= alreadyInListField.charges; Debug.LogWarning("to " + fieldFx.intensity); }
                    Destroy(field.gameObject);
                    alreadyInListField.UpdateNumber();
                }
                else
                {
                    activeFields.Add(field);
                    field.transform.position += new Vector3(50 + 100 * fieldArea.numberOfItems, 0, 0);
                    field.transform.SetParent(fieldArea.area, false);
                    field.UpdateNumber();
                    field.UpdateSprite();
                    fieldArea.Add();
                }
                resolveTrigger(effect, (int)Game.Trigger.Stablishing);
                //Debug.Log("Finished ADD FIELD effect");
                break;
            case (int)Game.ElementChanger.Remove:
                if (activeFields.Count > 0)
                {
                    Field destroyingField = null;
                    foreach (Field existingField in activeFields)
                    {
                        if (existingField.Base.ID == effect.id)
                        {
                            destroyingField = existingField;
                            break;
                        }
                    }

                    if (destroyingField != null)
                    {
                        fadeElement(destroyingField, effect.priority + 2);
                        effect.id = destroyingField.Base.ID;
                        resolveTrigger(effect, (int)Game.Trigger.Destroying);
                    }
                    else effect.Title += "fail ";
                }
                else effect.Title += "fail ";
                break;
            case (int)Game.ElementChanger.Steal:
                if (activeFields.Count > 0)
                {
                    foreach (Field existingField in activeFields)
                    {
                        if (existingField.Base.ID == effect.id)
                        {
                            existingField.holder = effect.caster;
                            resolveTrigger(effect, (int)Game.Trigger.Claiming);
                            break;
                        }
                    }
                }
                else effect.Title += "fail ";
                break;
            case (int)Game.ElementChanger.GiveAway:
                if (activeFields.Count > 0)
                {
                    foreach (Field existingField in activeFields)
                    {
                        if (existingField.Base.ID == effect.id)
                        {
                            existingField.holder = effect.target;
                            resolveTrigger(effect, (int)Game.Trigger.Passing);
                            break;
                        }
                    }
                }
                else effect.Title += "fail ";
                break;
        }
    }

    void resolveMinionSpawn(Minion minion, bool playerAllied, int priority)
    {
        minion.alive = true;
        livingCharacters.Add(minion);
        if (playerAllied)
        {
            alliedMinions.Add(minion);
            minion.transform.position = new Vector3(125, -100 - 200 * alliedMinionArea.numberOfItems);
            minion.gameObject.transform.SetParent(alliedMinionArea.area,false);
            alliedMinionArea.Add();

            MinionControl controler = Instantiate(Resources.Load<MinionControl>("Prefabs/MinionControlBox"));
            controler.transform.position = new Vector3(300, -100, 0);
            controler.transform.SetParent(minion.transform, false);
            controler.minion = minion;
            minion.controler = controler;
            controler.name = minion.Base.Name + "'s Controler";
            minion.controler.UpdateAim();
            minion.controler.gameObject.SetActive(false);
        }
        else
        {
            enemyMinions.Add(minion);
            minion.transform.position = new Vector3(125, -100 - 200 * enemyMinionArea.numberOfItems);
            minion.transform.Rotate(0, 180, 0);
            minion.lifePoints.transform.Rotate(0, 180, 0);
            minion.gameObject.transform.SetParent(enemyMinionArea.area, false);
            enemyMinionArea.Add();
        }
        foreach(Field activeField in activeFields)
        {
            foreach(Effect fieldFx in activeField.effects)
            {
                if(fieldFx.classification == Game.EffectClass.Modifier)
                {
                    fieldFx.target = minion;
                    fieldFx.priority = priority;
                    eventQueueAdd(Effect.New("", fieldFx));
                }
            }
        }
        orderedActionsAdd(getMinionAction(minion));

    }

    /// <summary>
    /// Based on [SpecialID], Spawn (1), Unsummon (2), Steal (3), Give Away (4) or Transform (5) the minion [ID] for [ExtraID] turns 
    /// </summary>
    void minionChangingEffect(Effect effect)
    {
        switch (effect.specialId)
        {
            case (int)Game.ElementChanger.Add:
                Minion minion = Database.Request.MakeMinion(effect);
                minion.master = effect.caster;
                if (effect.caster is Hero heroicCaster)
                {
                    if (alliedHeroes.Contains(heroicCaster))
                        resolveMinionSpawn(minion, true, effect.priority);
                    else
                        resolveMinionSpawn(minion, false, effect.priority);
                }
                else if (effect.caster is Minion lesserCaster)
                {
                    if (alliedMinions.Contains(lesserCaster))
                        resolveMinionSpawn(minion, true, effect.priority);
                    else
                        resolveMinionSpawn(minion, false, effect.priority);
                }
                resolveTrigger(effect, (int)Game.Trigger.Spawning);
                break;
            case (int)Game.ElementChanger.Remove:
                if (effect.target.items.Count > 0)
                {
                    foreach (Item existingItem in effect.target.items)
                    {
                        if (existingItem.Base.ID == effect.id)
                        {
                            //Implementar
                            break;
                        }
                    }
                    resolveTrigger(effect, (int)Game.Trigger.Unsummoning);
                }
                break;
            case (int)Game.ElementChanger.Steal:
                //controlledMinion.master = effect.caster;
                //Trigger => caster projecting minion controling
                //Trigger => target being targeted by a minion controling
                break;
            case (int)Game.ElementChanger.GiveAway:
                //passedMinion.master = effect.target;
                //Trigger => caster projecting Minion pass
                //Trigger => target being targeted by a Minion pass
                break;
            case (int)Game.ElementChanger.Replace:
                //transformingMinion.Base = Database.Minions[effect.id];
                //Trigger => caster projecting Minion transformation
                //Trigger => target being targeted by a Minion transformation
                //Database.Request.MakeMinion(effect);
                resolveTrigger(effect, (int)Game.Trigger.Transforming);
                //Destroy(minionBase.gameObject);
                break;
        }
    }
    #endregion

    #region Ending Effects
    void lifeStateChangingEffect(Effect effect)
    {
        if (effect.target.status[(int)Game.Status.Current_Life - 1] <= effect.target.status[(int)Game.Status.Minimum_Life - 1])
        {
            effect.target.alive = false;
            orderedActions.RemoveAll(x => x.caster == effect.target);
            eventQueue.RemoveAll(x => x.source == effect.target);
            foreach (Element element in existingElements)
            {
                if (element.holder == effect.target)
                {
                    fadingElements.Add(element);
                }
            }
            foreach (Element element in fadingElements)
            {
                fadeElement(element, effect.priority + 1);
            }
            fadingElements.Clear();
            deadCharacters.Add(effect.target);
            effect.target.transform.SetParent(Graveyard);
            /*foreach (List<Effect> triggeringList in triggeringEffects)
                triggeringList.RemoveAll(x => x.caster == effect.target ||
                                            x.target == effect.target ||
                                            x.source == effect.target);*/
            if (effect.target is Hero heroicTarget)
            {
                if (alliedHeroes.Contains(heroicTarget))
                {
                    alliedHeroes.Remove(heroicTarget);
                    alliedHeroArea.Remove();
                }
                else
                {
                    enemyHeroes.Remove(heroicTarget);
                    enemyHeroArea.Remove();
                }
                resolveTrigger(effect, (int)Game.Trigger.HeroKilling);
                resolveTrigger(effect, (int)Game.Trigger.HeroDying);
            }
            else if (effect.target is Minion lesserTarget)
            {
                if (alliedMinions.Contains(lesserTarget))
                {
                    alliedMinions.Remove(lesserTarget);
                    alliedMinionArea.Remove();

                }
                else
                {
                    enemyMinions.Remove(lesserTarget);
                    enemyMinionArea.Remove();
                }
                resolveTrigger(effect, (int)Game.Trigger.MinionKilling);
                resolveTrigger(effect, (int)Game.Trigger.MinionDying);
            }
            livingCharacters.Remove(effect.target);
        }
    }
    public void fadeElement(Element element, int priority)
    {
        Effect fx = Effect.New(element.name + " fading");
        fx.type = Game.EffectType.Fading;
        fx.caster = element.holder;
        fx.target = element.holder;
        fx.priority = priority - 1;
        fx.source = element;
        //fx.Name = "";
        //fx.Title = "";
        //fx.Text = "";
        eventQueueAdd(fx);

        if(element is Field)
        {
            foreach (Effect effect in element.effects)
                if (effect.classification == Game.EffectClass.Modifier)
                {
                    effect.intensity *= element.charges;
                    foreach (Character existingCharacter in livingCharacters)
                    {
                        effect.target = existingCharacter;
                        eventQueueAdd(Effect.New(" fading", effect, true));
                    }
                    effect.priority = priority;
                    effect.intensity = -effect.intensity;
                    effect.Name += " fading";
                    AnnounceFieldEffect(effect);
                }
            activeFields.Remove((Field)element);
            fieldArea.Remove();
        }
        else
        {
            foreach (Effect effect in element.effects)
            {
                if (effect.classification == Game.EffectClass.Modifier)
                {
                    effect.intensity *= element.charges;
                    eventQueueAdd(Effect.New(" fading", effect, true));
                }
            }
        } 
        element.holder.removeElement(element);
        existingElements.Remove(element);
        element.transform.SetParent(Temp);
        //Destroy(element.gameObject);
    }
    #endregion
}
