using UnityEngine;
using System.Collections;
using UnityEngine.UI;

public class GroupSpace : MonoBehaviour
{
    public RectTransform Rect;
    public int Index;
    public Button PickableButton;
    public FMHero hero;
    public Image sprite;
    public RawImage lights;


    public void setGroupSpace(int x, int size, int i)
    {
        Index = i;
        PickableButton.transform.position = new Vector3(x * size + Screen.width/2, size, 0);
        //PickableButton.image.rectTransform.sizeDelta = new Vector2(size, size);
        Rect.sizeDelta = new Vector2(size, size);
        //lights.rectTransform.sizeDelta = new Vector2(size, size);
        //ColorBlock cb = PickableButton.colors;
        //cb.normalColor = new Color(1.0f,0.9019f,0.0f);
        //PickableButton.colors = cb;
        //PickableButton.onClick.AddListener(putHero);
    }

    void updateSpace()
    {
        if (Game.Current.Manager is GroupManager groupManager)
        {
            for (int i = 0; i < groupManager.GroupMembers.Count; i++)
            {
                groupManager.GroupMembers[i].hero = Game.Current.PlayerGroup[i];
                groupManager.GroupMembers[i].sprite.sprite = groupManager.GroupMembers[i].hero.Icon;
            }
        }
    }

    public void putHero()
    {
        if (Game.Current.Manager is GroupManager groupManager)
        {
            if (!hero.Equals(groupManager.HeroHeld) && !hero.Equals(Database.Request.Heroes[0]))
            {
                groupManager.Unpick(hero);
            }
            Game.changeHero(Index, groupManager.HeroHeld);

            if (groupManager.HeroHeld.Equals(Database.Request.Heroes[0]))
            {
                Game.Current.Manager.Play("Pop");
            }
            else
            {
                Game.Current.Manager.Play("Win");
                groupManager.HeroHeld = Database.Request.Heroes[0];
            }
            updateSpace();
        }
    }
}
