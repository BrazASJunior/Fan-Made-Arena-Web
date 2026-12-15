using UnityEngine;
using System.Collections;
using UnityEngine.UI;

public class PickableHero : MonoBehaviour {

    //public Database database;
    public RectTransform Rect;
    public Button PickableButton;
    public FMHero Hero;
    public bool Empty;
    public Image Display;
    public RawImage Lights;


    public void setPickableHero(int x, int y, int size, FMHero h, bool e)
    {
        //foreach (Image img in this.GetComponentsInChildren<Image>())
        //{
        //    if (img.name == "BorderMap") border = img;
        //    else sprite = img;
        //}
        Hero = h;
        Empty = e;
        PickableButton.transform.position = new Vector3(x * size + 2 * size, Screen.height - y * size, 0);
        //PickableButton.image.rectTransform.sizeDelta = new Vector2(size, size);
        //lights.rectTransform.sizeDelta = new Vector2(size, size);
        Rect.sizeDelta = new Vector2(size, size);
        Display.sprite = h.Icon;
        //PickableButton.targetGraphic = border;
        //ColorBlock cb = PickableButton.colors;
        //cb.normalColor = new Color(1.0f, 0.9019f, 0.0f);
        //PickableButton.colors = cb;
        //PickableButton.onClick.AddListener(pick);
    }

    public void Pick()
    {
        if (!Empty && Game.Current.Manager is GroupManager groupManager)
        {
            if (groupManager.HeroHeld != Database.Request.Heroes[0])
            {
                groupManager.Unpick(groupManager.HeroHeld);
            }
            groupManager.HeroHeld = Hero;
            Display.sprite = Database.Request.emptySprite;
            Empty = true;
            Game.Current.Manager.Play("Pop");
        }
    }

    public void Unpick()
    {
        Display.sprite = Hero.Icon;
        Empty = false;
        Game.Current.Manager.Play("Cancel");
    }
}
