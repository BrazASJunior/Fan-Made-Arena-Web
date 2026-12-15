using UnityEngine;
using System.Collections;
using UnityEngine.UI;
using UnityEngine.Events;
using System.Collections.Generic;
using TMPro;

public class DetailsWindow : MonoBehaviour {

    //public Database database;

    public Image infoSprite;
    public TextMeshProUGUI infoName, infoTittle, infoText;
    public Button heroInfo, universeInfo, traitInfo, qInfo, wInfo, eInfo, rInfo;
    public Transform linkArea;

    //Main.Core core = new Main.Core();
    FMHero Hero = null;

    void Start () {
        setInfoDisplayed(0);
    }

    public void setInfoDisplayed(FMThing thing)
    {
        infoName.text = thing.Name;
        infoTittle.text = thing.Title;
        infoText.text = thing.Text;
        infoSprite.sprite = thing.Icon;
        if (thing.Links.Count > 0) makeAdditionalInfo(thing.Links);
    }
    public void setInfoDisplayed(int i)
    {
        foreach (GameObject temp in GameObject.FindGameObjectsWithTag("Temp"))
        {
            Destroy(temp.gameObject);
        }
        if (i < 100)
        {
            switch (i)
            {
                case 0: setInfoDisplayed(Hero); break;
                case 1: setInfoDisplayed(Hero.universe); break;
                case 2: setInfoDisplayed(Hero.trait); break;
                case 3: setInfoDisplayed(Hero.Q); break;
                case 4: setInfoDisplayed(Hero.W); break;
                case 5: setInfoDisplayed(Hero.E); break;
                case 6: setInfoDisplayed(Hero.R); break;
                default:setInfoDisplayed(Database.Request.Heroes[0]); break;
            }
        }
        else if (i < 200) setInfoDisplayed(Database.Request.Heroes[i - 100]);
        else if (i < 300) setInfoDisplayed(Database.Request.Universes[i - 200]);
        else if (i < 400) setInfoDisplayed(Database.Request.Traits[i - 300]);
        else if (i < 500) setInfoDisplayed(Database.Request.Skills[i - 400]);
        else if (i < 600) setInfoDisplayed(Database.Request.Buffs[i - 500]);
        else if (i < 700) setInfoDisplayed(Database.Request.Barriers[i - 600]);
        else if (i < 800) setInfoDisplayed(Database.Request.Items[i - 700]);
        else if (i < 900) setInfoDisplayed(Database.Request.Minions[i - 800]);
        else if (i < 1000) setInfoDisplayed(Database.Request.Fields[i - 900]);
    }

   void makeAdditionalInfo(List<FMThing> s)
    {
        for (int n = 0; n < s.Count; n++)
        {
            Button additionalInfo = Instantiate(Resources.Load<Button>("Prefabs/InfoButton"), linkArea);
            //additionalInfo.transform.SetParent(this.GetComponent<Canvas>().transform, true);
            additionalInfo.tag = "Temp";

            int typeCode = 0;
            if (s[n] is FMHero) typeCode = 1;
            if (s[n] is FMUniverse) typeCode = 2;
            if (s[n] is FMTrait) typeCode = 3;
            if (s[n] is FMSkill) typeCode = 4;
            if (s[n] is FMBuff) typeCode = 5;
            if (s[n] is FMBarrier) typeCode = 6;
            if (s[n] is FMItem) typeCode = 7;
            if (s[n] is FMMinion) typeCode = 8;
            if (s[n] is FMField) typeCode = 9;
            int calculatedCode = typeCode * 100 + s[n].ID;
            additionalInfo.onClick.AddListener(() => setInfoDisplayed(calculatedCode));
            //switch ( n )
            //{
            //    case 1:
            //        additionalInfo.GetComponent<Button>().onClick.AddListener(() => setInfoDisplayed(b + 1));
            //        break;
            //    case 2:
            //        additionalInfo.GetComponent<Button>().onClick.AddListener(() => setInfoDisplayed(b + 2));
            //        break;
            //    case 3:
            //        additionalInfo.GetComponent<Button>().onClick.AddListener(() => setInfoDisplayed(b + 3));
            //        break;
            //    case 4:
            //        additionalInfo.GetComponent<Button>().onClick.AddListener(() => setInfoDisplayed(b + 4));
            //        break;
            //}

            //infoButtonSize = (int)(Screen.height * 0.1f + 0.5f);
            //Vector2 standarSize = new Vector2(infoButtonSize, infoButtonSize);

            //additionalInfo.GetComponent<RectTransform>().anchoredPosition = new Vector3(3 * Screen.width / 5 - infoButtonSize * s.Count / 2 + infoButtonSize * n, infoButtonSize / 2 - Screen.height / 2, 0);
            //additionalInfo.GetComponent<RectTransform>().sizeDelta = standarSize;
            additionalInfo.GetComponentInChildren<RawImage>().texture = s[n].Icon.texture;
        }
    }

    public void setCore(FMHero hero)
    {
        Hero = hero;
        heroInfo.GetComponentInChildren<RawImage>().texture = Hero.Icon.texture;
        universeInfo.GetComponentInChildren<RawImage>().texture = Hero.universe.Icon.texture;
        traitInfo.GetComponentInChildren<RawImage>().texture = Hero.trait.Icon.texture;
        qInfo.GetComponentInChildren<RawImage>().texture = Hero.Q.Icon.texture;
        wInfo.GetComponentInChildren<RawImage>().texture = Hero.W.Icon.texture;
        eInfo.GetComponentInChildren<RawImage>().texture = Hero.E.Icon.texture;
        rInfo.GetComponentInChildren<RawImage>().texture = Hero.R.Icon.texture;
    }
    
    public void close()
    {
        foreach (Canvas canvas in GameObject.FindObjectsOfType<Canvas>())
        {
            if (canvas.name.Contains("DetailsWindow"))
            {
                GameObject.Destroy(canvas.gameObject);
            }
        }
    }
}
