using System.Collections;
using System.Collections.Generic;
using TMPro;
using UnityEngine;

public class MatchManager : Manager
{
    public TextMeshProUGUI Log;
    public Dictionary<Player, PlayerInfo> PlayerBoard = new Dictionary<Player, PlayerInfo>();

    public ResizableArea PlayersArea;

    public static MatchManager Instance;

    public void Awake()
    {
        Instance = this;
    }
    public void StartServer()
    {
        //ConnectionManager.Instance.StartServer();
    }
    public void AcknowledgePlayer(Player newPlayer)
    {
        PlayerInfo newPlayerInfo = Instantiate(Resources.Load<PlayerInfo>("Prefabs/PlayerInfo"));

        newPlayerInfo.Player = newPlayer;
        PlayerBoard[newPlayer] = newPlayerInfo;
        newPlayerInfo.transform.position = new Vector3(0, -PlayersArea.itemHeight * PlayersArea.numberOfItems, 0);
        newPlayerInfo.transform.SetParent(PlayersArea.area, false);
        PlayersArea.Add();
        newPlayerInfo.UpdateStatus(Player.State.Idle);
    }
    public void ForgetPlayer(Player forgettingPlayer)
    {
        PlayerInfo forgettingPlayerInfo = PlayerBoard[forgettingPlayer];

        PlayerBoard.Remove(forgettingPlayer);
        PlayersArea.Remove();
        Destroy(forgettingPlayerInfo.gameObject);
    }

    public void UpdateStatus(Player updatedPlayer, Player.State newState)
    {
        PlayerBoard[updatedPlayer].UpdateStatus(newState);
    }
}
