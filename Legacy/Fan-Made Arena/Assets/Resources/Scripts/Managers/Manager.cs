using System.Collections;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.SceneManagement;

public class Manager : MonoBehaviour
{
    public AudioSource SoundManager;

    public object UnitySceneManager { get; private set; }

    public void Start()
    {
        Game.Current.Manager = this;  
    }

    public void ChangeScene(string scene)
    {
        SceneManager.LoadScene(scene);
    }
    public void QuitRequest()
    {
        Application.Quit();
    }

    public void Play(string clip)
    {
        switch (clip)
        {
            case "MajorButton": SoundManager.clip = Database.Request.MajorButton; break;
            case "MidButton":   SoundManager.clip = Database.Request.MidButton; break;
            case "MinorButton": SoundManager.clip = Database.Request.MinorButton; break;
            case "Pop":         SoundManager.clip = Database.Request.Pop; break;
            case "Win":         SoundManager.clip = Database.Request.Win; break;
            case "Cancel":      SoundManager.clip = Database.Request.Cancel; break;
            default:            SoundManager.clip = Database.Request.MinorButton; break;
        }
        SoundManager.Play();
    }
}
