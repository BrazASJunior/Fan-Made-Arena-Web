using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;
using Photon.Pun;

public class Player : MonoBehaviour
{
    #region Enums and subclasses
    public enum State
    {
        Unknown, Queue, Battle, Idle //Disconnected
    }
    public struct Order// : IPunObservable
    {
        public int CharacterGroup, CharacterPosition, AimedGroup, AimedPosition, Act, Decision;

        public Order(int charGroup, int charPos, int aimGroup, int aimPos, int act, int decision)
        {
            CharacterGroup = charGroup;
            CharacterPosition = charPos;
            AimedGroup = aimGroup;
            AimedPosition = aimPos;
            Act = act;
            Decision = decision;
        }

        //public void OnPhotonSerializeView(PhotonStream stream, PhotonMessageInfo info)
        //{
        //    throw new System.NotImplementedException();
        //}

        public override string ToString()
        {
            return "[" + CharacterGroup + "|" + CharacterPosition + "] -> ["+ AimedGroup + "." + AimedPosition + "]" + (Game.Act)Act + "(?=" + Decision + ")";
        }
    }
    #endregion

    #region Fields and Properties
    public string Username;
    public PhotonView View;
    public List<Order> Orders = new List<Order>();
    public List<int> ChosenHeroes = new List<int>();
    public bool IsReady;
    #endregion

    #region Network Overrides
    private void Start()
    {
        transform.SetParent(ConnectionManager.Instance.transform);
        if (View.IsMine)
        {
            Game.Current.User = this;
            View.RPC("SetUsername", RpcTarget.All, Game.Current.username);
            List<int> chosenHeroList = new List<int>();
            foreach(FMHero chosenHero in Game.Current.PlayerGroup)
            {
                chosenHeroList.Add(chosenHero.ID);
            }
            View.RPC("ChooseHeroes", RpcTarget.All, chosenHeroList.ToArray());
        }
        else
        {
            Game.Current.Adversary = this;
            if (IsReady && Game.Current.User.IsReady) //In case adversary was initialized after its heroes were chosen
            {
                Debug.Log("Initializing as adversary");
                View.RPC("StartBattle", RpcTarget.All, Random.Range(0f, 100f));
            }
        }
    }

    public void ShareOrders(params int[] orders)
    {
        if (View.IsMine)
        {
            View.RPC("ReceiveOrders", RpcTarget.All, View.ViewID, orders);
        }
    }
    public void CallTurnStart()
    {
        if (View.IsMine)
        {
            View.RPC("StartTurn", RpcTarget.All);
            Debug.Log("Starting turn through " + View.ViewID);
            if (this == Game.Current.User) Game.Current.Adversary.View.RPC("MarkAsReady", RpcTarget.All, false);
            else Game.Current.User.View.RPC("MarkAsReady", RpcTarget.All, false);
        }
    }
    #endregion

    [PunRPC]
    public void SetUsername(string value)
    {
        Username = value;
        name = "Player#" + Username;
    }
    [PunRPC]
    public void MarkAsReady(bool value)
    {
        IsReady = value;
        Debug.Log("Marking " + View.ViewID + " ready as " + value);

    }
    [PunRPC]
    public void ChooseHeroes(params int[] selectedGroup)
    {
        ChosenHeroes.Clear();
        if (selectedGroup.Length > 0) ChosenHeroes.AddRange(selectedGroup);
        Debug.Log("Choosing Heroes for " + Username);
        IsReady = true;
        if (Game.Current.Adversary != null) //In case adversary was already initialized/heroes were chosen
        {
            Debug.Log("Initializing as user");
            if (Game.Current.Adversary.IsReady) View.RPC("StartBattle", RpcTarget.All, Random.Range(0f, 100f));
        }
    }
    /// <summary>
    /// ArrayGroup > ArrayPosition > TargetGroup > TargetPosition > Act > Decision
    /// </summary>
    [PunRPC]
    public void ReceiveOrders(int senderID, params int[] orders)
    {
        for (int i = 0; i < orders.Length / 6; i++)
        {
            int shift = i * 6;
            BattleManager.Instance.ForceOrder(senderID, new Order(orders[0 + shift], orders[1 + shift], orders[2 + shift], orders[3 + shift], orders[4 + shift], orders[5 + shift]));
        }
        IsReady = true;
        Debug.Log("Received orders from " + senderID);
    }

    [PunRPC]
    public void ChangeScene(int level)
    {
        PhotonNetwork.LoadLevel(level);
        IsReady = false;
    }
    [PunRPC]
    public void StartBattle(float randomSeed)
    {
        IsReady = false;
        if (Game.Current.RandomSeed != 0)
        {
            Game.Current.RandomSeed += randomSeed;
        }
        else
        {
            Game.Current.RandomSeed = randomSeed;
            PhotonNetwork.LoadLevel(3);
        }
    }
    [PunRPC]
    public void StartTurn()
    {
        BattleManager.Instance.startTurn();
        IsReady = false;
    }
}
