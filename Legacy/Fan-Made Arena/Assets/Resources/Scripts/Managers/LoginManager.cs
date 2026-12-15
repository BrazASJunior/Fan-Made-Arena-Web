using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using TMPro;

public class LoginManager : Manager
{
    public TMP_InputField Username;
    public static LoginManager Instance;

    public void SetUsername()
    {
        Game.Current.username = Username.text;
    }
    public void Awake()
    {
        Instance = this;
    }
}
