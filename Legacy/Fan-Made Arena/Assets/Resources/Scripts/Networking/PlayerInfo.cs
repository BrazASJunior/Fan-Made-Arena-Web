using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

public class PlayerInfo : MonoBehaviour
{
    public Player Player;
    public Text Info;
    public Image Icon;

    public void UpdateStatus(Player.State status)
    {
        Info.text = "Connection @" + Player.View.ViewID + " - Username: " + Player.Username + "\n";
        switch (status)
        {
            case Player.State.Idle:
                Icon.color = Color.green;
                Info.text += "Connected [#00: Idle]";
                break;
            case Player.State.Queue:
                Icon.color = Color.yellow;
                Info.text += "Connected [#01: On queue]";
                Info.text += " (";
                for (int i = 0; i < Player.ChosenHeroes.Count; i++)
                {
                    if (i != 0) Info.text += ", ";
                    Info.text += "#" + Player.ChosenHeroes[i];
                }
                Info.text += ")";
                break;
            case Player.State.Battle:
                Icon.color = Color.red;
                Info.text += "Connected [#02: On battle]";
                Info.text += " (";
                for (int i = 0; i < Player.ChosenHeroes.Count; i++)
                {
                    if (i != 0) Info.text += ", ";
                    Info.text += "#" + Player.ChosenHeroes[i];// + Player.Orders[i].ToString();
                }
                Info.text += ")";
                break;
            default:
                Icon.color = Color.white;
                Info.text += "Unknown [#99: Error]";
                break;
        }
#if UNITY_EDITOR
        Debug.Log(Info.text);
#endif
    }
}
