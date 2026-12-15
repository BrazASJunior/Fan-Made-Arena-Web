using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;
using TMPro;
using System;
using Photon.Pun;

public class ConnectionManager : MonoBehaviourPunCallbacks
{
    public static ConnectionManager Instance;
    public void Awake()
    {
        Instance = this;
        DontDestroyOnLoad(this);
    }
    public void StartClient()
    {
        PhotonNetwork.ConnectUsingSettings();
        Debug.Log("Connecting...");
    }

    public override void OnConnectedToMaster()
    {
        Debug.Log("Connected");
        PhotonNetwork.JoinLobby();
    }

    public override void OnJoinedLobby()
    {
        Debug.Log("Entering Lobby");
        Game.Current.Manager.ChangeScene("SelectionScreen");
    }

    public void JoinRoom(string roomName)
    {
        if (!PhotonNetwork.InRoom)
        {
            if (roomName == "") roomName = "New Room";
            PhotonNetwork.JoinOrCreateRoom(roomName, null, null);
        }
        else
        {
            PhotonNetwork.LeaveRoom();
            Debug.Log("You left the room");
        }
    }

    public override void OnJoinedRoom()
    {
        Debug.Log("You joined a room named " + PhotonNetwork.CurrentRoom.Name + " with " + PhotonNetwork.CurrentRoom.PlayerCount + " players");
        if (PhotonNetwork.CurrentRoom.PlayerCount == 2)
        {
            ////PhotonNetwork.LoadLevel(3);
            GameObject newPlayer = PhotonNetwork.Instantiate("Prefabs/Player", Vector3.zero, Quaternion.identity);
        }
        else if (PhotonNetwork.CurrentRoom.PlayerCount > 2)
        {
            Debug.Log("This room was already full, so you left.");
            PhotonNetwork.LeaveRoom();
        }
    }
    public override void OnPlayerEnteredRoom(Photon.Realtime.Player newPlayer)
    {
        Debug.Log("Another player joined the room, making a total of " + PhotonNetwork.CurrentRoom.PlayerCount + " players");
        //PhotonNetwork.LoadLevel(3);
        GameObject newPlayere = PhotonNetwork.Instantiate("Prefabs/Player", Vector3.zero, Quaternion.identity);
    }

    #region FishNet
    //    #region Fields and Properties
    //    public static ConnectionManager Instance { get; private set; }

    //    public List<Player> Players = new List<Player>();
    //    #endregion

    //    #region Frame Updates
    //    private void Awake()
    //    {
    //        Instance = this;
    //    }
    //    #endregion

    //    #region Server Side
    //    //[Server]
    //    //public void ResetConnectedPlayers()
    //    //{
    //    //    //Limpa a atual lista de players
    //    //    ResizableArea lastConnectedPlayers = FindObjectOfType<ResizableArea>();
    //    //    while (lastConnectedPlayers.numberOfItems > 0)
    //    //    {
    //    //        lastConnectedPlayers.Remove();
    //    //    }

    //    //    while (Players.Count > 0)
    //    //    {
    //    //        Player removingPlayer = Players[0];
    //    //        Players.Remove(removingPlayer);
    //    //        Destroy(removingPlayer.gameObject);
    //    //    }

    //    //    print("Resetting the connected List");
    //    //}

    //    //[ServerRpc]
    //    //public void MatchMake()
    //    //{
    //    //    bool match = false;
    //    //    Player player1 = null, player2 = null;
    //    //    foreach (Player player in Players)
    //    //    {
    //    //        if (player.Status == Player.State.Queue)
    //    //        {
    //    //            if (player1 == null) player1 = player;
    //    //            else if (player2 == null)
    //    //            {
    //    //                player2 = player;
    //    //                match = true;
    //    //                break;
    //    //            }
    //    //        }

    //    //    }
    //    //    if (match)
    //    //    {
    //    //        player1.StartBattleAgainst(player2);
    //    //        player2.StartBattleAgainst(player1);

    //    //        WriteLog("Starting battle between @" + player1.Username + "(#" + player1.ConnectionID + ") and @" + player2.Username + "(#" + player2.ConnectionID + ")");
    //    //    }
    //    //    else
    //    //    {
    //    //        WriteLog("No suitable matches yet. Please wait until a suitable match queue up.");
    //    //    }
    //    //}
    //    #endregion

    //    public void StartServer()
    //    {
    //        WriteLog("[" + DateTime.Now + "] Starting Server.");

    //        InstanceFinder.ServerManager.StartConnection();
    //        InstanceFinder.ServerManager
    //    }
    //    public void StartClient()
    //    {
    //        InstanceFinder.ClientManager.StartConnection();
    //    }

    //    public void GoToCharacterSelection()
    //    {
    //        string usern = LoginManager.Instance.Username.text;
    //        Game.Current.Manager.ChangeScene("SelectionScreen");

    //        if(!InstanceFinder.IsOffline)
    //        {
    //            Player CurrentUser = Instantiate(Resources.Load<Player>("Prefabs/Player"), InstanceFinder.NetworkManager.transform);
    //            Game.Current.User = CurrentUser;
    //            CurrentUser.SetUsername(usern);
    //            CurrentUser.Status = Player.State.Idle;
    //            CurrentUser.ConnectionID = InstanceFinder.ClientManager.Connection.ClientId;
    //            ConnectPlayer(CurrentUser.ConnectionID, CurrentUser.Username);

    //            WriteLog("[" + DateTime.Now + "] Starting Client @" + Game.Current.User.name);
    //        }
    //    }

    //    public override void OnStartServer()
    //    {
    //        base.OnStartServer();
    //        WriteLog("[" + DateTime.Now + "] test Starting Client @" + Game.Current.User.name);
    //    }

    //    [ServerRpc]
    //    public void ConnectPlayer(int connectionID, string username)
    //    {
    //        WriteLog("[" + DateTime.Now + "] Starting Client @" + username);
    //        Player newPlayer = Instantiate(Resources.Load<Player>("Prefabs/Player"));
    //        newPlayer.SetUsername(username);
    //        newPlayer.Status = Player.State.Idle;
    //        newPlayer.ConnectionID = connectionID;
    //        MatchManager.Instance.AcknowledgePlayer(newPlayer);
    //    }

    //    public void WriteLog(string text)
    //    {
    //        if (Game.Current.Manager is MatchManager matchManager)
    //        {
    //            matchManager.Log.text = text;
    //        }
    //        #if UNITY_EDITOR
    //        Debug.Log(text, this);
    //        #endif
    //    }

    //    public void SetNetworkAdress()
    //    {
    //        //networkAddress = GameObject.Find("InputIp").GetComponent<InputField>().text;
    //    }

    //    public void SetNetworkPort()
    //    {
    //        //networkPort = int.Parse(GameObject.Find("InputPort").GetComponent<InputField>().text);
    //    }


    //    //public override void OnStartServer()
    //    //{
    //    //    if (log != null) log.ChangeText("[" + Time.timeSinceLevelLoad + "] Server Started.");
    //    //    Debug.Log("[" + Time.timeSinceLevelLoad + "] Server Started.");
    //    //    NetworkServer.RegisterHandler(NetworkMessager.MessageTypes.Command, NetworkMessager.OnBeingCommanded);
    //    //    NetworkServer.RegisterHandler(NetworkMessager.MessageTypes.Orders, NetworkMessager.OnRepassingOrders);
    //    //    NetworkServer.RegisterHandler(NetworkMessager.MessageTypes.UpdConPla, NetworkMessager.OnUpdatingConnectedPlayers);
    //    //    NetworkServer.RegisterHandler(NetworkMessager.MessageTypes.ReqConPlaUpd, NetworkMessager.OnReceivingConnectedPlayersUpdateRequest);
    //    //}

    //    //public override void OnStartClient(NetworkClient client)
    //    //{
    //    //    if (log != null) log.ChangeText("[" + Time.timeSinceLevelLoad + "] Client Start Request.");
    //    //    Debug.Log("[" + Time.timeSinceLevelLoad + "] Client Start Request.");
    //    //    InvokeRepeating("ConnectionLoading", 0f, 1f);
    //    //}

    //    //public override void OnClientConnect(NetworkConnection conn)
    //    //{
    //    //    CancelInvoke();

    //    //    GameObject playerInfo = (GameObject)Instantiate(Resources.Load("Prefabs/PlayerInfo"));
    //    //    PlayerInfo newPlayer = playerInfo.GetComponent<PlayerInfo>();

    //    //    string[] ipInput = networkAddress.Split('.');
    //    //    int[] ipNumbers = { int.Parse(ipInput[0]), int.Parse(ipInput[1]), int.Parse(ipInput[2]), int.Parse(ipInput[3]) };
    //    //    newPlayer.setIp(ipNumbers[0], ipNumbers[1], ipNumbers[2], ipNumbers[3]);
    //    //    newPlayer.setHeroes(Main.Current.PlayerGroup);
    //    //    newPlayer.setStatus("queue");
    //    //    newPlayer.transform.SetParent(this.transform);

    //    //    ClientScene.Ready(conn);
    //    //    ClientScene.AddPlayer(0);

    //    //    if (log != null) log.ChangeText("[" + Time.timeSinceLevelLoad + "] Client is connect to IP: " + ipNumbers[0] + "." + ipNumbers[1] + "." + ipNumbers[2] + "." + ipNumbers[3]);
    //    //    Debug.Log("[" + Time.timeSinceLevelLoad + "] Client is connect to IP: " + ipNumbers[0] + "." + ipNumbers[1] + "." + ipNumbers[2] + "." + ipNumbers[3]);
    //    //}
    #endregion
}
