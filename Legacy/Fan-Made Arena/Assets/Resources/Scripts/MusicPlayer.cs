using UnityEngine;
using System.Collections;
using System.Collections.Generic;

public class MusicPlayer : MonoBehaviour
{
    public AudioSource backgroundMusic;
    static MusicPlayer instance = null;

    void Awake()
    {
        if( instance != null )
        {
            Destroy(gameObject);
        }
        else
        {
            instance = this;
            GameObject.DontDestroyOnLoad(gameObject);
        }
        //database = GameObject.FindObjectOfType<Database>();
    }

    void Update()
    {
        if (!backgroundMusic.isPlaying)
        {
            backgroundMusic.clip = Database.Request.Musics[Random.Range(0, Database.Request.Musics.Count)];
            backgroundMusic.Play();
        }	
	}
}
