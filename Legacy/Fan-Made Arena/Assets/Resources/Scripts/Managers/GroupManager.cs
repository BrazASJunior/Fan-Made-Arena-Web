using UnityEngine;
using UnityEngine.UI;
using System.Collections;
using System.Collections.Generic;
using TMPro;
using Photon.Pun;

public class GroupManager : Manager {

    public Canvas Canvas;
    public Text HeroName;
    public FMHero HeroHeld;
    public RectTransform HeroHeldMask;
    public Image HeroHeldSprite;
    public Button ShortenGroup, LenghtenGroup, MultiplayerButton;
    public List<PickableHero> PickableHeroes = new List<PickableHero>();
    public List<GroupSpace> GroupMembers = new List<GroupSpace>();

    public TMP_InputField RoomName;

    int size;

    #region Frame Updates
    void Awake ()
    {
        //database = GameObject.FindObjectOfType<Database>();
    }

    new void Start ()
    {
        base.Start();
        int x = 0, y = 0, hero = 1;
        HeroHeld = Database.Request.Heroes[0];

        size = Screen.width / 11;
        int rows = (Screen.height / size) - 4;
        int cols = (Screen.width / size) - 3;

        while (y < rows && hero < Database.Request.Heroes.Count)
        {
            while (x < cols && hero < Database.Request.Heroes.Count)
            {
                PickableHero pickable = Instantiate(Resources.Load<PickableHero>("Prefabs/PickableButton"));
                pickable.transform.SetParent(Canvas.transform, true);
                pickable.setPickableHero(x++, y, size, Database.Request.Heroes[hero++], false);
                pickable.name = "Pickable " + pickable.Hero.Name;
                PickableHeroes.Add(pickable);
            }
            x = 0;
            y++;
        }

        Game.ResetGroup();
        for (int xPos = -1; xPos < 2; xPos++)
        {
            GroupSpace groupSpace = Instantiate(Resources.Load<GroupSpace>("Prefabs/GroupSpaceButton"));
            groupSpace.transform.SetParent(Canvas.transform, true);
            groupSpace.setGroupSpace(xPos, size*3/2, xPos+1);
            groupSpace.name = "Spot " + groupSpace.Index;
            GroupMembers.Add(groupSpace);
        }
        HeroHeldMask.SetAsLastSibling();

        ShortenGroup.transform.position += new Vector3(0, size * 3 / 2, 0);
        LenghtenGroup.transform.position += new Vector3(0, size * 3 / 2, 0);
        //HeroHeldMask.sizeDelta = new Vector2(size * 4 / 3, size * 4 / 3);

        //if (!PhotonNetwork.IsConnected) MultiplayerButton.enabled = false;
    }	
    void Update ()
    {
        if (Input.GetMouseButtonDown(1) && !HeroHeld.Equals(Database.Request.Heroes[0]))
        {
            foreach (PickableHero pickableHero in PickableHeroes)
            {
                if (pickableHero.Hero.Equals(HeroHeld))
                {
                    pickableHero.Unpick();
                }
            }
            HeroHeld = Database.Request.Heroes[0];
        }

        if (HeroHeld.Equals(Database.Request.Heroes[0]))
        {
            HeroHeldSprite.color = Color.clear;
        }
        else
        {
            HeroName.text = HeroHeld.Name;
            HeroHeldSprite.color = Color.white;
            HeroHeldSprite.sprite = HeroHeld.Icon;
            HeroHeldMask.position = Input.mousePosition;
        }
	}
    #endregion

    public void Unpick(FMHero hero)
    {
        if (!hero.Equals(Database.Request.Heroes[0]))
        {
            PickableHeroes.Find(x => x.Hero == hero).Unpick();
        }
    }
    public void SetPickedHeroes()
    {
        for (int i = 0; i < GroupMembers.Count; i++)
        {
            Game.Current.PlayerGroup[i] = GroupMembers[i].hero;
        }
    }

    #region Button Calls
    public void ChangeGroupSize(string command)
    {
        if (command == "increase")
        {
            if (Game.Current.GroupSize < 5)
            {
                Game.Current.GroupSize++;
                Game.Current.PlayerGroup.Add(Database.Request.Heroes[0]);
                GroupSpace newGroupSpace = Instantiate(Resources.Load<GroupSpace>("Prefabs/GroupSpaceButton"));
                newGroupSpace.transform.SetParent(Canvas.transform, true);
                foreach (GroupSpace groupSpace in GroupMembers)
                {
                    groupSpace.transform.position -= new Vector3(size * 3 / 4, 0, 0);
                }
                newGroupSpace.setGroupSpace(Game.Current.GroupSize - 2, size * 3 / 2, Game.Current.GroupSize - 1);
                newGroupSpace.transform.position -= new Vector3((size * 3 / 4) * (Game.Current.GroupSize - 3), 0, 0);
                newGroupSpace.name = "Spot " + newGroupSpace.Index;
                GroupMembers.Add(newGroupSpace);
                HeroHeldMask.SetAsLastSibling();
                Game.Current.Manager.Play("MidButton");
            }
            else
            {
                Game.Current.Manager.Play("Cancel");
            }
        }
        else if (command == "decrease")
        {
            if (Game.Current.GroupSize > 1)
            {
                GroupSpace deletedSpace = null;
                Game.Current.GroupSize--;
                foreach (GroupSpace groupSpace in GroupMembers)
                {
                    if (groupSpace.Index == Game.Current.GroupSize)
                    {
                        Unpick(groupSpace.hero);
                        deletedSpace = groupSpace;
                    }
                    else
                    {
                        groupSpace.transform.position += new Vector3(size * 3 / 4, 0, 0);
                    }
                }
                Game.Current.PlayerGroup.RemoveAt(Game.Current.GroupSize);
                GroupMembers.RemoveAt(Game.Current.GroupSize);
                Destroy(deletedSpace.gameObject);
                Game.Current.Manager.Play("MidButton");

            }
            else
            {
                Game.Current.Manager.Play("Cancel");
            }
        } else{ print("Unkown change group command"); }
    }
    public void SetupOnePlayerBattle()
    {
        Game.SetRandomEnemies();
    }
    public void SetupTwoPlayerBattle()
    {
        ConnectionManager.Instance.JoinRoom(RoomName.text);
    }
    public void CallDetails()
    {
        DetailsWindow detailsWindow = Instantiate(Resources.Load<DetailsWindow>("Prefabs/DetailsWindow"));
        detailsWindow.setCore(HeroHeld);
        Unpick(HeroHeld);
        HeroHeld = Database.Request.Heroes[0];
        detailsWindow.GetComponent<Canvas>().transform.SetAsLastSibling();
        detailsWindow.infoSprite.rectTransform.anchorMin = Vector2.zero;
        detailsWindow.infoSprite.rectTransform.anchorMax = Vector2.one;
        detailsWindow.infoSprite.rectTransform.offsetMin = Vector2.one * -200;
        detailsWindow.infoSprite.rectTransform.offsetMax = Vector2.one * 200;
    }
    #endregion
}
