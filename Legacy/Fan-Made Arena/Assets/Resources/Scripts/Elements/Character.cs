using UnityEngine;
using System.Collections;
using UnityEngine.UI;
using System.Collections.Generic;
using System.Linq;

public abstract class Character : Source
{
    #region Fields and Properties
    public bool flashing = false, alive = true;
    public Character aim;
    public int displayingElement = 1, displayingReference = 1, age = 0, numExtraCurBars = 0, numExtraMaxBars = 0;
    /// <summary>
    /// [0] Maximum_Life<br/>[1] Current_Life<br/>[2] Minimum_Life<br/>[3] Speed
    /// </summary>
    public int[] status = { 0, 0, 0, 0 };
    /// <summary>
    /// Caused effects multiplier (*) <br/> 
    /// [0] Slashing<br/>[1] Piercing<br/>[2] Shocking<br/>[3] Crushing<br/>[4] Fire<br/>[5] Nature<br/>[6] Frost<br/>[7] Lightning<br/>[8] Shadow<br/>[9] Holy<br/>[10] Arcane<br/>[11] Soul<br/>[12] Organic<br/>[13] Mental<br/>[14] Chemical<br/>[15] Sound
    /// </summary>
    public int[] bonus = { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 };
    /// <summary>
    /// Caused effects multiplier (*) <br/> 
    /// [0] Slashing<br/>[1] Piercing<br/>[2] Shocking<br/>[3] Crushing<br/>[4] Fire<br/>[5] Nature<br/>[6] Frost<br/>[7] Lightning<br/>[8] Shadow<br/>[9] Holy<br/>[10] Arcane<br/>[11] Soul<br/>[12] Organic<br/>[13] Mental<br/>[14] Chemical<br/>[15] Sound
    /// </summary>
    public int[] power = { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 };
    /// <summary>
    /// Taken effects subtractor (-) <br/> 
    /// [0] Slashing<br/>[1] Piercing<br/>[2] Shocking<br/>[3] Crushing<br/>[4] Fire<br/>[5] Nature<br/>[6] Frost<br/>[7] Lightning<br/>[8] Shadow<br/>[9] Holy<br/>[10] Arcane<br/>[11] Soul<br/>[12] Organic<br/>[13] Mental<br/>[14] Chemical<br/>[15] Sound
    /// </summary>
    public int[] resistance = { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 };
    /// <summary>
    /// Taken effects multiplier (*) <br/> 
    /// [0] Slashing<br/>[1] Piercing<br/>[2] Shocking<br/>[3] Crushing<br/>[4] Fire<br/>[5] Nature<br/>[6] Frost<br/>[7] Lightning<br/>[8] Shadow<br/>[9] Holy<br/>[10] Arcane<br/>[11] Soul<br/>[12] Organic<br/>[13] Mental<br/>[14] Chemical<br/>[15] Sound
    /// </summary>
    public int[] vulnerability = { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 };
    /// <summary>
    /// Unable to target actions <br/> 
    /// [0] Disarm - Armed<br/>[1] Exhaustion - Unarmed<br/>[2] Hurling - Melee<br/>[3] Blindness - Ranged<br/>[4] Paralysis - Attack<br/>
    /// [5] Isolation - External<br/>[6] Daze - Own<br/>[7] Root - Movement<br/>[8] Demoralization - Command<br/>[9] KnockDown - Technique<br/>
    /// [10] Silence - Magic<br/>[11] Freeze - Morphing<br/>[12] Pacification - Harmful<br/>[13] Taunt - Harmless<br/>[14] Despair - Ability<br/>
    /// [15] Sleep - Attack or Technique<br/>[16] Madness - Technique or Ability<br/>[17] Stun - Attack or Ability<br/>[18] Sabotage - On Allies<br/>[19] Fear - On Enemies  
    /// </summary>
    public int[] denial = { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 };
    /// <summary>
    /// Unable to be targeted by actions <br/> 
    /// [0] Parry - Armed<br/>[1] Dodge - Unarmed<br/>[2] Retreat - Melee<br/>[3] Wall - Ranged<br/>[4] Block - Attack<br/>
    /// [5] PreInformation - External<br/>[6] Watch - Own<br/>[7] Settlement - Movement<br/>[8] Insurgency - Command<br/>[9] Preparation - Technique<br/>
    /// [10] Ward - Magic<br/>[11] Stability - Morphing<br/>[12] Love - Harmful<br/>[13] Hate - Harmless<br/>[14] Nullification - Ability<br/>
    /// [15] Refuge - Attack or Technique<br/>[16] Banishment - Technique or Ability<br/>[17] Incorporeal - Attack or Ability<br/>[18] Hostility - from Allies<br/>[19] Hiding - from Enemies  
    /// </summary>
    ///
    public int[] protection = { 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0 };

    public List<Character> guardians = new List<Character>();
    public List<Item> items = new List<Item>();
    public List<Buff> buffs = new List<Buff>();
    public List<Barrier> Barriers = new List<Barrier>();
    public List<Element> displayList = new List<Element>();

    public Text lifePoints;
    public Image lifeBar, maximumLifeBar, extraLifeBar, extraMaximumLifeBar, sprite;
    public RectTransform[] WheelElement;
    public Button rollUpButton, rollDownButton;
    public RectTransform buffWheel;

    float alphaChanger = 1f, rotateZChanger = 1.25f, rotateXChanger = 10f;
    bool rotating;

    public int TotalBonus { get { return bonus.Sum(); } }
    public int TotalPower { get { return power.Sum(); } }
    public int TotalResistance { get { return resistance.Sum(); } }
    public int TotalVulnerability { get { return vulnerability.Sum(); } }
    #endregion

    public void UpdatePortrait()
    {
        sprite.sprite = Base.Icon;
    }

    #region Frame Updates
    void Start()
    {
        initializeWheel();
    }

    void Update()
    {
        UpdateBars();
        UpdateSprite();
        UpdateWheel();
    }

    void UpdateWheel()
    {
        int boundCorrection = 1;
        if ((int)buffWheel.eulerAngles.z != (360 - 36 * displayingElement) % 360)
        {
            rotating = true;
            if (buffWheel.eulerAngles.z > (360 - 36 * displayingElement) % 360)
            {
                if (buffWheel.eulerAngles.z >= 324 && displayingElement == 0) boundCorrection = -1;
                buffWheel.Rotate(0, 0, -1 * boundCorrection);
                foreach (RectTransform buff in WheelElement)
                {
                    buff.transform.Rotate(0, 0, 1 * boundCorrection);
                }
            }
            else
            {
                if (buffWheel.eulerAngles.z <= 1 && displayingElement == 1) boundCorrection = -1;
                buffWheel.Rotate(0, 0, 1 * boundCorrection);
                foreach (RectTransform buff in WheelElement)
                {
                    buff.transform.Rotate(0, 0, -1 * boundCorrection);
                }
            }
        }
        else
        {
            rotating = false;
        }

    }

    void UpdateSprite()
    {
        if (flashing)
        {
            if (sprite.color.a < 0.65f || sprite.color.a >= 1.0f)
            {
                alphaChanger *= -1;
            }
            sprite.color = new Color(255, 255, 255, sprite.color.a + alphaChanger * Time.deltaTime);
        }
        else
        {
            sprite.color = new Color(255, 255, 255, 1);
        }

        if (sprite.rectTransform.eulerAngles.z <= 357.5f && sprite.rectTransform.eulerAngles.z >= 2.5f)
        {
            rotateZChanger *= -1;
        }
        sprite.rectTransform.Rotate(0, 0, rotateZChanger * Time.deltaTime);

        if (sprite.rectTransform.eulerAngles.x <= 350.0f && sprite.rectTransform.eulerAngles.x >= 5.0f)
        {
            rotateXChanger *= -1;
        }
        sprite.rectTransform.Rotate(rotateXChanger * Time.deltaTime, 0, 0);
        sprite.rectTransform.sizeDelta = new Vector2(sprite.rectTransform.sizeDelta.x - rotateXChanger * Time.deltaTime / 2, sprite.rectTransform.sizeDelta.y - rotateXChanger * Time.deltaTime / 2);
    }

    void UpdateBars()
    {
        //Maximum Bars Fill Amount
        if ((int)(extraMaximumLifeBar.fillAmount * 100) != status[(int)Game.Status.Maximum_Life - 1] - 100 * numExtraMaxBars)
        {
            if (extraMaximumLifeBar.fillAmount * 100 < status[(int)Game.Status.Maximum_Life - 1] - 100 * numExtraMaxBars)
            {
                extraMaximumLifeBar.fillAmount += 0.0025f;

                if (extraMaximumLifeBar.fillAmount >= 1 && 100 * numExtraMaxBars < status[(int)Game.Status.Maximum_Life - 1] - 100)
                {
                    numExtraMaxBars++;
                    extraMaximumLifeBar.fillAmount = 0;
                }
            }
            else
            {
                extraMaximumLifeBar.fillAmount -= 0.0025f;

                if (extraMaximumLifeBar.fillAmount <= 0 && 100 * numExtraMaxBars > status[(int)Game.Status.Maximum_Life - 1] - 100)
                {
                    numExtraMaxBars--;
                    extraMaximumLifeBar.fillAmount = 1;
                }

            }
        }
        if ((int)(maximumLifeBar.fillAmount * 100) != status[(int)Game.Status.Maximum_Life - 1])
        {
            if (maximumLifeBar.fillAmount * 100 < status[(int)Game.Status.Maximum_Life - 1]) maximumLifeBar.fillAmount += 0.0025f;
            else maximumLifeBar.fillAmount -= 0.0025f;
        }
        extraMaximumLifeBar.gameObject.SetActive(numExtraMaxBars > 0);

        //Current Bars Fill Amount
        if ((int)(extraLifeBar.fillAmount * 100) != status[(int)Game.Status.Current_Life - 1] - 100 * numExtraCurBars)
        {
            if (extraLifeBar.fillAmount * 100 < status[(int)Game.Status.Current_Life - 1] - 100 * numExtraCurBars)
            {
                extraLifeBar.fillAmount += 0.0025f;

                if (extraLifeBar.fillAmount >= 1 && 100 * numExtraCurBars < status[(int)Game.Status.Current_Life - 1] - 100)
                {
                    numExtraCurBars++;
                    extraLifeBar.fillAmount = 0;
                }
            }
            else
            {
                extraLifeBar.fillAmount -= 0.0025f;

                if (extraLifeBar.fillAmount <= 0 && 100 * numExtraCurBars > status[(int)Game.Status.Current_Life - 1] - 100)
                {
                    numExtraCurBars--;
                    extraLifeBar.fillAmount = 1;
                }

            }
        }
        if ((int)(lifeBar.fillAmount * 100) != status[(int)Game.Status.Current_Life - 1])
        {
            if (lifeBar.fillAmount * 100 < status[(int)Game.Status.Current_Life - 1]) lifeBar.fillAmount += 0.0025f;
            else lifeBar.fillAmount -= 0.0025f;
        }
        extraLifeBar.gameObject.SetActive(numExtraCurBars > 0);

        //Colors
        if ((extraLifeBar.fillAmount / extraMaximumLifeBar.fillAmount) < 0.5f) extraLifeBar.color = new Color(1.25f - extraLifeBar.fillAmount,
            1.25f * (extraLifeBar.fillAmount / extraMaximumLifeBar.fillAmount), extraLifeBar.fillAmount / extraMaximumLifeBar.fillAmount);
        else extraLifeBar.color = new Color(0.75f - 2.5f * ((extraLifeBar.fillAmount / extraMaximumLifeBar.fillAmount * 100) - 0.5f), 0.75f,
            extraLifeBar.fillAmount / extraMaximumLifeBar.fillAmount);

        if ((lifeBar.fillAmount / maximumLifeBar.fillAmount) < 0.5f) lifeBar.color = new Color(1.25f - lifeBar.fillAmount,
            1.25f * (lifeBar.fillAmount / maximumLifeBar.fillAmount), 0.0f);
        else lifeBar.color = new Color(0.75f - 2.5f * ((lifeBar.fillAmount / maximumLifeBar.fillAmount * 100) - 0.5f), 0.75f,
            2 * (lifeBar.fillAmount / maximumLifeBar.fillAmount) - 1.6f);

        //Text
        lifePoints.text = (int)((lifeBar.fillAmount + (numExtraCurBars > 0 ? extraLifeBar.fillAmount + numExtraCurBars - 1 : 0)) * 100)
            + "/" + (int)((maximumLifeBar.fillAmount + (numExtraMaxBars > 0 ? extraMaximumLifeBar.fillAmount + numExtraMaxBars - 1 : 0)) * 100);

        //if (numCurBars > 1)
        //{
        //    sCurLife = "" + (((numCurBars - 1) * 100) + (int)(extraLifeBar.fillAmount * 100));
        //    lifeBar.fillAmount = 1;

        //    int remainingLife = status[(int)Game.Status.Current_Life - 1] % 100;
        //    if (remainingLife == 0) remainingLife = 100;

        //    if ((int)(extraLifeBar.fillAmount * 100) != remainingLife)
        //    {
        //        if (remainingMaximumLife == 100)
        //        {
        //            if (extraLifeBar.fillAmount < 0.5f) extraLifeBar.color = new Color(1.25f - extraLifeBar.fillAmount, 1.25f * extraLifeBar.fillAmount, extraLifeBar.fillAmount);
        //            else extraLifeBar.color = new Color(0.75f - 2.5f * (extraLifeBar.fillAmount - 0.5f), 0.75f, extraLifeBar.fillAmount);
        //        }
        //        else
        //        {
        //            if ((extraLifeBar.fillAmount / ((float)remainingMaximumLife / 100)) < 0.5f) extraLifeBar.color = new Color(1.25f - extraLifeBar.fillAmount,
        //                1.25f * (extraLifeBar.fillAmount / (((float)remainingMaximumLife) / 100)), extraLifeBar.fillAmount / (((float)remainingMaximumLife) / 100));
        //            else extraLifeBar.color = new Color(0.75f - 2.5f * ((extraLifeBar.fillAmount / remainingMaximumLife * 100) - 0.5f), 0.75f,
        //                extraLifeBar.fillAmount / ((float)remainingMaximumLife / 100));
        //        }
        //        if (extraLifeBar.fillAmount * 100 < remainingLife) extraLifeBar.fillAmount += 0.0025f;
        //        else extraLifeBar.fillAmount -= 0.0025f;
        //    }
        //}
        //else
        //{
        //    sCurLife = "" + (int)(lifeBar.fillAmount * 100);
        //    extraLifeBar.fillAmount = 0;

        //    if ((int)(lifeBar.fillAmount * 100) != status[(int)Game.Status.Current_Life - 1])
        //    {
        //        if (status[(int)Game.Status.Maximum_Life - 1] % 100 == 0)
        //        {
        //            if (lifeBar.fillAmount < 0.5f) lifeBar.color = new Color(1.25f - lifeBar.fillAmount, 1.25f * lifeBar.fillAmount, 0.0f);
        //            else lifeBar.color = new Color(0.75f - 2.5f * (lifeBar.fillAmount - 0.5f), 0.75f, 2 * lifeBar.fillAmount - 1.6f);
        //        }
        //        else
        //        {
        //            if ((lifeBar.fillAmount / (((float)(status[(int)Game.Status.Maximum_Life - 1] % 100)) / 100)) < 0.5f) lifeBar.color = new Color(1.25f - lifeBar.fillAmount,
        //                1.25f * (lifeBar.fillAmount / (((float)(status[(int)Game.Status.Maximum_Life - 1] % 100)) / 100)), 0.0f);
        //            else lifeBar.color = new Color(0.75f - 2.5f * ((lifeBar.fillAmount / ((float)(status[(int)Game.Status.Maximum_Life - 1] % 100)) * 100) - 0.5f), 0.75f,
        //                2 * (lifeBar.fillAmount / (((float)(status[(int)Game.Status.Maximum_Life - 1] % 100)) / 100)) - 1.6f);
        //        }
        //        if (lifeBar.fillAmount * 100 < status[(int)Game.Status.Current_Life - 1])
        //        {
        //            lifeBar.fillAmount += 0.0025f;
        //        }
        //        else lifeBar.fillAmount -= 0.0025f;
        //    }
        //}
        //if (numMaxBars > 1)
        //{
        //    sMaxLife = "" + (((numMaxBars - 1) * 100) + (int)(extraMaximumLifeBar.fillAmount * 100));
        //    maximumLifeBar.fillAmount = 1;

        //    lifeBar.color = new Color(0.125f,0.5f,0.0f);

        //    if ((int)(extraMaximumLifeBar.fillAmount * 100) != remainingMaximumLife)
        //    {
        //        if (extraMaximumLifeBar.fillAmount * 100 < remainingMaximumLife) extraMaximumLifeBar.fillAmount += 0.0025f;
        //        else extraMaximumLifeBar.fillAmount -= 0.0025f;
        //    }
        //}
        //else
        //{
        //    sMaxLife = "" + (int)(maximumLifeBar.fillAmount * 100);
        //    extraMaximumLifeBar.fillAmount = 0;

        //    if ((int)(maximumLifeBar.fillAmount * 100) != status[(int)Game.Status.Maximum_Life - 1])
        //    {
        //        if (maximumLifeBar.fillAmount * 100 < status[(int)Game.Status.Maximum_Life - 1]) maximumLifeBar.fillAmount += 0.0025f;
        //        else maximumLifeBar.fillAmount -= 0.0025f;
        //    }
        //}
        //lifePoints.text = sCurLife + "/" + sMaxLife;
    }

    void UpdateWheelBounds(bool up)
    {
        int displayCount = displayList.Count, upperBound, lowerBound;

        upperBound = (displayingElement + 2) % 10;
        lowerBound = (displayingElement - 2) % 10;
        if (lowerBound < 0) lowerBound = 10 + lowerBound;
        
        if (displayCount > 3)
        {
            WheelElement[upperBound].gameObject.SetActive(true);
            WheelElement[lowerBound].gameObject.SetActive(true);

            int upperReference, lowerReference;

            upperReference = (displayingReference + 2) % displayCount;
            lowerReference = (displayingReference - 2) % displayCount;
            if (lowerReference < 0) lowerReference = displayCount + lowerReference;

            Element displayUpperBound = WheelElement[upperBound].GetComponentInChildren<Element>();
            Element displayLowerBound = WheelElement[lowerBound].GetComponentInChildren<Element>();

            if (up)
            {
                if (displayUpperBound != null)
                {
                    elementSetParent(displayUpperBound, buffWheel.parent);
                }
                elementSetParent(displayList[upperReference], WheelElement[upperBound]);
            }
            else
            {
                if (displayLowerBound != null)
                {
                    elementSetParent(displayLowerBound, buffWheel.parent);
                }
                elementSetParent(displayList[lowerReference], WheelElement[lowerBound]);
            }
        }
        else
        {
            WheelElement[upperBound].gameObject.SetActive(false);
            WheelElement[lowerBound].gameObject.SetActive(false);
        }
    }

    public void UpdateDisplayList()
    {
        displayList.Clear();
        foreach (Buff displayBuff in buffs)             displayList.Add(displayBuff);
        foreach (Barrier displayBarrier in Barriers)       displayList.Add(displayBarrier);
        foreach (Item displayItem in items)             displayList.Add(displayItem);
        //foreach (Character displayGuard in guardians)   displayList.Add(displayGuard);

        foreach (Element element in displayList)
        {
            elementSetParent(element, buffWheel.parent);
            element.UpdateSprite();
            element.UpdateNumber();
        }

        if ( displayList.Count > 3 )
        {
            rollDownButton.gameObject.SetActive(true);
            rollUpButton.gameObject.SetActive(true);
        }
        else
        {
            rollDownButton.gameObject.SetActive(false);
            rollUpButton.gameObject.SetActive(false);
        }
    }
    #endregion

    #region UI
    public void elementSetParent(Element element, Transform parent)
    {
        element.transform.SetParent(BattleManager.Instance.transform);
        element.transform.position = new Vector3(0, 0, 0);
        element.transform.SetParent(parent, false);
        element.transform.localScale = new Vector3(1, 1, 1);
        if (parent == buffWheel.parent) element.gameObject.SetActive(false);
        else                            element.gameObject.SetActive(true);
    }

    public void initializeWheel()
    {
        UpdateDisplayList();
        int displayCount = displayList.Count;
        for (int index = 0; index < 10; index++)
        {
            if (index < displayCount)
            {
                Element displayAux = displayList[index];
                elementSetParent(displayAux, WheelElement[index]);
            }
        }
        displayingElement = 1;
        displayingReference = 1;
    }

    public void rollUp()
    {
        if( !rotating && displayList.Count > 3 )
        {
            UpdateWheelBounds(true);
            displayingElement = ++displayingElement % 10;
            displayingReference = ++displayingReference % displayList.Count;
        }
    }

    public void rollDown()
    {
        if ( !rotating && displayList.Count > 3 )
        {
            UpdateWheelBounds(false);
            if (--displayingElement < 0) displayingElement = 9;
            if (--displayingReference < 0) displayingReference = displayList.Count - 1;
        }
    }

    public void setAim()
    {
        BattleManager.Instance.setAim(this);
    }

    public void cancelAim()
    {
        BattleManager.Instance.cancelAim();
    }
    #endregion

    #region Gets
    public Buff getBuff(FMBuff buff)
    {
        return buffs.Find(x => x.Base == buff);
    }

    public Barrier getBarrier(FMBarrier Barrier)
    {
        return Barriers.Find(x => x.Base == Barrier);
    }

    public Item getItem(FMItem item)
    {
        return items.Find(x => x.Base == item);
    }

    public int numOfChargesFrom(FMBuff buff)
    {
        Buff alreadyInListBuff = buffs.Find(x => x.Base == buff);
        if (alreadyInListBuff != null)
            return alreadyInListBuff.charges;
        else
            return 0;
    }

    public int numOfChargesFrom(FMItem item)
    {
        Item alreadyInListItem = items.Find(x => x.Base == item);
        if (alreadyInListItem != null)
            return alreadyInListItem.charges;
        else
            return 0;
    }

    public bool isAlliedOf(Character otherCharacter)
    {
        if (this is Minion thisMinion)
        {
            if (otherCharacter is Minion otherMinion)
            {
                if ((BattleManager.Instance.alliedMinions.Contains(thisMinion) && BattleManager.Instance.alliedMinions.Contains(otherMinion)) ||
                    (BattleManager.Instance.enemyMinions.Contains(thisMinion) && BattleManager.Instance.enemyMinions.Contains(otherMinion)))
                {
                    return true;
                }
            }
            else if (otherCharacter is Hero otherHero)
            {
                if ((BattleManager.Instance.alliedMinions.Contains(thisMinion) && BattleManager.Instance.alliedHeroes.Contains(otherHero)) ||
                    (BattleManager.Instance.enemyMinions.Contains(thisMinion) && BattleManager.Instance.enemyHeroes.Contains(otherHero)))
                {
                    return true;
                }
            }
        }
        else if (this is Hero thisHero)
        {
            if (otherCharacter is Minion otherMinion)
            {
                if ((BattleManager.Instance.alliedHeroes.Contains(thisHero) && BattleManager.Instance.alliedMinions.Contains(otherMinion)) ||
                    (BattleManager.Instance.enemyHeroes.Contains(thisHero) && BattleManager.Instance.enemyMinions.Contains(otherMinion)))
                {
                    return true;
                }
            }
            else if (otherCharacter is Hero otherHero)
            {
                if ((BattleManager.Instance.alliedHeroes.Contains(thisHero) && BattleManager.Instance.alliedHeroes.Contains(otherHero)) ||
                    (BattleManager.Instance.enemyHeroes.Contains(thisHero) && BattleManager.Instance.enemyHeroes.Contains(otherHero)))
                {
                    return true;
                }
            }
        }
        return false;
    }
    #endregion

    #region Changers
    public void changeLife(Effect effect)
    {
        //Trigger => about to change life
        status[(int)Game.Status.Current_Life - 1] += effect.intensity;
        //Trigger => after changing life
        if (status[(int)Game.Status.Current_Life - 1] > status[(int)Game.Status.Maximum_Life - 1])
        {
            //Trigger => taking (status[(int)Main.Status.Current_Life] - status[(int)Main.Status.Maximum_Life]) overheal
            status[(int)Game.Status.Current_Life - 1] = status[(int)Game.Status.Maximum_Life - 1];
        }
        if (status[(int)Game.Status.Current_Life - 1] <= status[(int)Game.Status.Minimum_Life - 1])
        {
            //Trigger => taking (modifier - status[(int)Main.Status.Current_Life]) overkill
            status[(int)Game.Status.Current_Life - 1] = status[(int)Game.Status.Minimum_Life - 1];
            BattleManager.Instance.resolveDeath(effect);
            //Trigger => being killed
        }
    }

    public Buff addBuff(Buff buff)
    {
        if (buff.unique)
        {
            Buff preExistingBuff = BattleManager.Instance.FindFirst(buff);
            if (preExistingBuff != null) BattleManager.Instance.fadeElement(preExistingBuff, (buff.source as Effect).priority + 1);
        }

        Buff alreadyInListBuff = buffs.Find(x => x.Base == buff.Base);

        if (alreadyInListBuff != null)
        {
            if (buff.stackable) alreadyInListBuff.charges += buff.charges;
            if (alreadyInListBuff.duration < buff.duration) alreadyInListBuff.duration = buff.duration;
            BattleManager.Instance.lastModified = alreadyInListBuff;
            initializeWheel();
            return alreadyInListBuff;
        }
        buffs.Add(buff);
        BattleManager.Instance.lastModified = buff;
        initializeWheel();
        return buff;
    }

    public Barrier addBarrier(Barrier barrier)
    {
        if (barrier.unique)
        {
            Barrier preExistingBarrier = BattleManager.Instance.FindFirst(barrier);
            if (preExistingBarrier != null) BattleManager.Instance.fadeElement(preExistingBarrier, (barrier.source as Effect).priority + 1);
        }

        Barrier alreadyInListBarrier = Barriers.Find(x => x.Base.ID == barrier.Base.ID);

        if (alreadyInListBarrier != null)
        {
            if (barrier.stackable) alreadyInListBarrier.charges += barrier.charges;
            if (alreadyInListBarrier.duration < barrier.duration) alreadyInListBarrier.duration = barrier.duration;
            BattleManager.Instance.lastModified = alreadyInListBarrier;
            initializeWheel();
            return alreadyInListBarrier;
        }
        Barriers.Add(barrier);
        BattleManager.Instance.lastModified = barrier;
        initializeWheel();
        return barrier;
    }

    public Item addItem(Item item)
    {
        if (item.unique)
        {
            Item preExistingItem = BattleManager.Instance.FindFirst(item);
            if (preExistingItem != null) BattleManager.Instance.fadeElement(preExistingItem, (item.source as Effect).priority + 1);
        }

        Item alreadyInListItem = items.Find(x => x.Base.ID == item.Base.ID);

        if (alreadyInListItem != null)
        {
            if (item.stackable) alreadyInListItem.charges += item.charges;
            if (alreadyInListItem.duration < item.duration) alreadyInListItem.duration = item.duration;
            initializeWheel();
            BattleManager.Instance.lastModified = alreadyInListItem;
            return alreadyInListItem;
        }
        items.Add(item);
        BattleManager.Instance.lastModified = item;
        initializeWheel();
        return item;
    }

    public void removeElement( Element element )
    {
        if (element is Buff)
        {
            Buff aux = (Buff)element;
            buffs.Remove(aux);
        }
        else if (element is Barrier)
        {
            Barrier aux = (Barrier)element;
            Barriers.Remove(aux);
        }
        else if (element is Item)
        {
            Item aux = (Item)element;
            items.Remove(aux);
        }
        BattleManager.Instance.lastModified = element;
        initializeWheel();
    }
    #endregion

    #region Projections
    public void projectAction(Action action)
    {
        if (!action.denied)
        {
            if (denial[(int)Game.Denial.Sabotage - 1] > 0 && action.caster.isAlliedOf(action.target))
            {
                action.denied = true;
                //Triggers => Being Denied by Sabotage
                BattleManager.Instance.failedAction(action, "Sabotage");
            }
            else if (denial[(int)Game.Denial.Fear - 1] > 0 && !action.caster.isAlliedOf(action.target))
            {
                action.denied = true;
                //Triggers => Being Denied by Fear
                BattleManager.Instance.failedAction(action, "Fear");
            }
            else
            {
                switch (action.classifications[2])
                {
                    case (int)Game.ActionClass.Attack:
                        projectAttack(action);
                        break;
                    case (int)Game.ActionClass.Technique:
                        projectTechnique(action);
                        break;
                    case (int)Game.ActionClass.Ability:
                        projectAbility(action);
                        break;
                }
            }
        }
    }

    public void projectAttack(Action action)
    {
        //Triggers => Trying to project attack
        if (!action.denied)
        {
            if (denial[(int)Game.Denial.Sleep - 1] > 0)
            {
                action.denied = true;
                //Triggers => Being Denied by Sleep
                BattleManager.Instance.failedAction(action, "Sleep" );
            }
            else if (denial[(int)Game.Denial.Stun - 1] > 0)
            {
                action.denied = true;
                //Triggers => Being Denied by Stun
                BattleManager.Instance.failedAction(action, "Stun" );
            }
            else if (denial[(int)Game.Denial.Paralysis - 1] > 0)
            {
                action.denied = true;
                //Triggers => Being Denied by Paralysis
                BattleManager.Instance.failedAction(action, "Paralysis");
            }
            else
            {
                if (action.classifications[0] == (int)Game.AttackType.Armed)
                {
                    if (denial[(int)Game.Denial.Disarm - 1] > 0)
                    {
                        action.denied = true;
                        //Triggers => Being Denied by Disarm
                        BattleManager.Instance.failedAction(action, "Disarm");
                    }
                }
                else    //action.classifications[0] == Unarmed
                {
                    if (denial[(int)Game.Denial.Exhaustion - 1] > 0)
                    {
                        action.denied = true;
                        //Triggers => Being Denied by Exhaustion
                        BattleManager.Instance.failedAction(action, "Exhaustion");
                    }
                }
                if (!action.denied)
                {
                    if (action.classifications[1] == (int)Game.AttackClass.Melee)
                    {
                        if (denial[(int)Game.Denial.Hurling - 1] > 0)
                        {
                            action.denied = true;
                            //Triggers => Being Denied by Hurling
                            BattleManager.Instance.failedAction(action, "Hurling");
                        }
                    }
                    else    //action.classifications[1] == Ranged
                    {
                        if (denial[(int)Game.Denial.Blindness - 1] > 0)
                        {
                            action.denied = true;
                            //Triggers => Being Denied by Blindness
                            BattleManager.Instance.failedAction(action, "Blindness");
                        }
                    }
                }
            }
        }
        if (!action.denied)
        {
            //Triggers => After projecting act
            //Triggers => after projecting attack
            action.target.beTargetedByAction(action);
        }
    }

    public void projectTechnique(Action action)
    {
        //Triggers => Trying to project attack
        if (!action.denied)
        {
            if (denial[(int)Game.Denial.Sleep - 1] > 0)
            {
                action.denied = true;
                //Triggers => Being Denied by Sleep
                BattleManager.Instance.failedAction(action, "Sleep");
            }
            else if (denial[(int)Game.Denial.Madness - 1] > 0)
            {
                action.denied = true;
                //Triggers => Being Denied by Madness
                BattleManager.Instance.failedAction(action, "Madness");
            }
            else if (denial[(int)Game.Denial.KnockDown - 1] > 0)
            {
                action.denied = true;
                //Triggers => Being Denied by KnockDown
                BattleManager.Instance.failedAction(action, "KnockDown");
            }
            else
            {
                if (action.classifications[0] == (int)Game.TechniqueType.Own)
                {
                    if (denial[(int)Game.Denial.Daze - 1] > 0)
                    {
                        action.denied = true;
                        //Triggers => Being Denied by Daze
                        BattleManager.Instance.failedAction(action, "Daze");
                    }
                }
                else    //action.classifications[0] == External
                {
                    if (denial[(int)Game.Denial.Isolation - 1] > 0)
                    {
                        action.denied = true;
                        //Triggers => Being Denied by Isolation
                        BattleManager.Instance.failedAction(action, "Isolation");
                    }
                }
                if (!action.denied)
                {
                    if (action.classifications[1] == (int)Game.TechniqueClass.Movement)
                    {
                        if (denial[(int)Game.Denial.Root - 1] > 0)
                        {
                            action.denied = true;
                            //Triggers => Being Denied by Root
                            BattleManager.Instance.failedAction(action, "because he/she is rooted");
                        }
                    }
                    else    //action.classifications[1] == Command
                    {
                        if (denial[(int)Game.Denial.Demoralization - 1] > 0)
                        {
                            action.denied = true;
                            //Triggers => Being Denied by Demoralization
                            BattleManager.Instance.failedAction(action, "Demoralization");
                        }
                    }
                }
            }
        }
        if (!action.denied)
        {
            //Triggers => After projecting act
            //Triggers => after projecting technique
            action.target.beTargetedByAction(action);
        }
    }

    public void projectAbility(Action action)
    {
        //Triggers => Trying to project attack
        if (!action.denied)
        {
            if (denial[(int)Game.Denial.Madness - 1] > 0)
            {
                action.denied = true;
                //Triggers => Being Denied by Madness
                BattleManager.Instance.failedAction(action, "Madness");
            }
            else if (denial[(int)Game.Denial.Stun - 1] > 0)
            {
                action.denied = true;
                //Triggers => Being Denied by Stun
                BattleManager.Instance.failedAction(action, "Stun");
            }
            else if (denial[(int)Game.Denial.Despair - 1] > 0)
            {
                action.denied = true;
                //Triggers => Being Denied by Despair
                BattleManager.Instance.failedAction(action, "Despair");
            }
            else
            {
                if (action.classifications[0] == (int)Game.AbilityType.Harmful)
                {
                    if (denial[(int)Game.Denial.Pacification - 1] > 0)
                    {
                        action.denied = true;
                        //Triggers => Being Denied by Pacification
                        BattleManager.Instance.failedAction(action, "Pacification");
                    }
                }
                else    //action.classifications[0] == Harmless
                {
                    if (denial[(int)Game.Denial.Taunt - 1] > 0)
                    {
                        action.denied = true;
                        //Triggers => Being Denied by Taunt
                        BattleManager.Instance.failedAction(action, "Taunt");
                    }
                }
                if (!action.denied)
                {
                    if (action.classifications[1] == (int)Game.AbilityClass.Magic)
                    {
                        if (denial[(int)Game.Denial.Silence - 1] > 0)
                        {
                            action.denied = true;
                            //Triggers => Being Denied by Silence
                            BattleManager.Instance.failedAction(action, "Silence");
                        }
                    }
                    else    //action.classifications[1] == Morphing
                    {
                        if (denial[(int)Game.Denial.Freeze - 1] > 0)
                        {
                            action.denied = true;
                            //Triggers => Being Denied by Freeze
                            BattleManager.Instance.failedAction(action, "Freeze");
                        }
                    }
                }
            }
        }
        if (!action.denied)
        {
            //Triggers => After projecting act
            //Triggers => after projecting ability
            action.target.beTargetedByAction(action);
        }
    }
    #endregion

    #region Being Targeted
    public void beTargetedByAction(Action action)
    {
        if (action.target.alive)
        {
            if (protection[(int)Game.Protection.Hostility - 1] > 0 && action.caster.isAlliedOf(action.target) && !action.Text.Contains("Ignore Hostility"))
            {
                action.denied = true;
                //Triggers => Being saved by Hostility
                BattleManager.Instance.failedAction(action, "Hostility");
            }
            else if (protection[(int)Game.Protection.Hiding - 1] > 0 && !action.caster.isAlliedOf(action.target) && !action.Text.Contains("Ignore Hiding"))
            {
                print(action.Text);
                action.denied = true;
                //Triggers => Being saved by Hiding
                BattleManager.Instance.failedAction(action, "Hiding");
            }
            else
            {
                //Triggers => being targeted by action
                switch (action.classifications[2])
                {
                    case (int)Game.ActionClass.Attack:
                        beTargetedByAttack(action);
                        break;
                    case (int)Game.ActionClass.Technique:
                        beTargetedByTechnique(action);
                        break;
                    case (int)Game.ActionClass.Ability:
                        beTargetedByAbility(action);
                        break;
                }
            }
        }
        else
        {
            BattleManager.Instance.failedAction(action, "Death");
        }
    }

    public void beTargetedByAttack(Action action)
    {
        //Triggers => being targeted by attack
        if (!action.denied)
        {
            if (protection[(int)Game.Protection.Refuge - 1] > 0 && !action.Text.Contains("Ignore Refuge"))
            {
                action.denied = true;
                //Triggers => Being Protected by Refuge
                BattleManager.Instance.failedAction(action, "Refuge");
            }
            else if (protection[(int)Game.Protection.Incorporeal - 1] > 0 && !action.Text.Contains("Ignore Incorporeal"))
            {
                action.denied = true;
                //Triggers => Being Protected by Incorporeal
                BattleManager.Instance.failedAction(action, "Incorporeal");
            }
            else if (protection[(int)Game.Protection.Block - 1] > 0 && !action.Text.Contains("Ignore Block"))
            {
                action.denied = true;
                //Triggers => Being Protected by Block
                BattleManager.Instance.failedAction(action, "Block");
            }
            else
            {
                if (action.classifications[0] == (int)Game.AttackType.Armed)
                {
                    if (protection[(int)Game.Protection.Parry - 1] > 0 && !action.Text.Contains("Ignore Parry"))
                    {
                        action.denied = true;
                        //Triggers => Being Protected by Parry
                        BattleManager.Instance.failedAction(action, "Parry");
                    }
                }
                else    //action.classifications[0] == Unarmed
                {
                    if (protection[(int)Game.Protection.Dodge - 1] > 0 && !action.Text.Contains("Ignore Dodge"))
                    {
                        action.denied = true;
                        //Triggers => Being Protected by Dodge
                        BattleManager.Instance.failedAction(action, "Dodge");
                    }
                }
                if (!action.denied)
                {
                    if (action.classifications[1] == (int)Game.AttackClass.Melee)
                    {
                        if (protection[(int)Game.Protection.Retreat - 1] > 0 && !action.Text.Contains("Ignore Retreat"))
                        {
                            action.denied = true;
                            //Triggers => Being Protected by Retreat
                            BattleManager.Instance.failedAction(action, "Retreat");
                        }
                    }
                    else    //action.classifications[1] == Ranged
                    {
                        if (protection[(int)Game.Protection.Wall - 1] > 0 && !action.Text.Contains("Ignore Wall"))
                        {
                            action.denied = true;
                            //Triggers => Being Protected by Wall
                            BattleManager.Instance.failedAction(action, "Wall");
                        }
                    }
                }
            }
        }
        if (!action.denied)
        {
            //Triggers => being hit by action
            //Triggers => being hit by attack
            BattleManager.Instance.successfulAction(action);
        }
    }

    public void beTargetedByTechnique(Action action)
    {
        //Triggers => being targeted by technique
        if (!action.denied)
        {
            if (protection[(int)Game.Protection.Refuge - 1] > 0 && !action.Text.Contains("Ignore Refuge"))
            {
                action.denied = true;
                //Triggers => Being Protected by Refuge
                BattleManager.Instance.failedAction(action, "Refuge");
            }
            else if (protection[(int)Game.Protection.Banishment - 1] > 0 && !action.Text.Contains("Ignore Banishment"))
            {
                action.denied = true;
                //Triggers => Being Protected by Banishment
                BattleManager.Instance.failedAction(action, "Banishment");
            }
            else if (protection[(int)Game.Protection.Preparation - 1] > 0 && !action.Text.Contains("Ignore Preparation"))
            {
                action.denied = true;
                //Triggers => Being Protected by Preparation
                BattleManager.Instance.failedAction(action, "Preparation");
            }
            else
            {
                if (action.classifications[0] == (int)Game.TechniqueType.Own)
                {
                    if (protection[(int)Game.Protection.Watch - 1] > 0 && !action.Text.Contains("Ignore Watch"))
                    {
                        action.denied = true;
                        //Triggers => Being Protected by Watch
                        BattleManager.Instance.failedAction(action, "Watch");
                    }
                }
                else    //action.classifications[0] == External
                {
                    if (protection[(int)Game.Protection.PreInformation - 1] > 0 && !action.Text.Contains("Ignore PreInformation"))
                    {
                        action.denied = true;
                        //Triggers => Being Protected by PreInformation
                        BattleManager.Instance.failedAction(action, "PreInformation");
                    }
                }
                if (!action.denied)
                {
                    if (action.classifications[1] == (int)Game.TechniqueClass.Movement)
                    {
                        if (protection[(int)Game.Protection.Settlement - 1] > 0 && !action.Text.Contains("Ignore Settlement"))
                        {
                            action.denied = true;
                            //Triggers => Being Protected by Settlement
                            BattleManager.Instance.failedAction(action, "Settlement");
                        }
                    }
                    else    //action.classifications[1] == Command
                    {
                        if (protection[(int)Game.Protection.Insurgency - 1] > 0 && !action.Text.Contains("Ignore Insurgency"))
                        {
                            action.denied = true;
                            //Triggers => Being Protected by Insurgency
                            BattleManager.Instance.failedAction(action, "Insurgency");
                        }
                    }
                }
            }
        }
        if (!action.denied)
        {
            //Triggers => being hit by action
            //Triggers => being hit by technique
            BattleManager.Instance.successfulAction(action);
        }
    }

    public void beTargetedByAbility(Action action)
    {
        //Triggers => being targeted by ability
        if (!action.denied)
        {
            if (protection[(int)Game.Protection.Banishment - 1] > 0 && !action.Text.Contains("Ignore Banishment"))
            {
                action.denied = true;
                //Triggers => Being Protected by Banishment
                BattleManager.Instance.failedAction(action, "Banishment");
            }
            else if (protection[(int)Game.Protection.Incorporeal - 1] > 0 && !action.Text.Contains("Ignore Incorporeal"))
            {
                action.denied = true;
                //Triggers => Being Protected by Incorporeal
                BattleManager.Instance.failedAction(action, "Incorporeal");
            }
            else if (protection[(int)Game.Protection.Nullification - 1] > 0 && !action.Text.Contains("Ignore Nullification"))
            {
                action.denied = true;
                //Triggers => Being Protected by Nullification
                BattleManager.Instance.failedAction(action, "Nullification");
            }
            else
            {
                if (action.classifications[0] == (int)Game.AbilityType.Harmful)
                {
                    if (protection[(int)Game.Protection.Love - 1] > 0 && !action.Text.Contains("Ignore Love"))
                    {
                        action.denied = true;
                        //Triggers => Being Protected by Love
                        BattleManager.Instance.failedAction(action, "Love");
                    }
                }
                else    //action.classifications[0] == Harmless
                {
                    if (protection[(int)Game.Protection.Hate - 1] > 0 && !action.Text.Contains("Ignore Hate"))
                    {
                        action.denied = true;
                        //Triggers => Being Protected by Hate
                        BattleManager.Instance.failedAction(action, "Hate");
                    }
                }
                if (!action.denied)
                {
                    if (action.classifications[1] == (int)Game.AbilityClass.Magic)
                    {
                        if (protection[(int)Game.Protection.Ward - 1] > 0 && !action.Text.Contains("Ignore Ward"))
                        {
                            action.denied = true;
                            //Triggers => Being Protected by Ward
                            BattleManager.Instance.failedAction(action, "Ward");
                        }
                    }
                    else    //action.classifications[1] == Morphing
                    {
                        if (protection[(int)Game.Protection.Stability - 1] > 0 && !action.Text.Contains("Ignore Stability"))
                        {
                            action.denied = true;
                            //Triggers => Being Protected by Stability
                            BattleManager.Instance.failedAction(action, "Stability");
                        }
                    }
                }
            }
        }
        if (!action.denied)
        {
            //Triggers => being hit by action
            //Triggers => being hit by ability
            BattleManager.Instance.successfulAction(action);
        }
    }
    #endregion

}
