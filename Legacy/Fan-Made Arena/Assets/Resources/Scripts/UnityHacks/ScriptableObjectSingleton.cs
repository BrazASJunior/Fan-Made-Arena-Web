using System.Collections;
using System.Collections.Generic;
using UnityEngine;

public class ScriptableObjectSingleton<T> : ScriptableObject where T: ScriptableObjectSingleton<T>
{
    private static T _instance;
    public static T Request
    {
        get
        {
            if(_instance == null)
            {
                T[] assets = Resources.LoadAll<T>("");
                if (assets == null || assets.Length < 1)
                {
                    throw new System.Exception("Could not find any instance of the object!");
                }
                else if (assets.Length > 1)
                {
                    Debug.LogWarning("Multiple instances of the scriptable object singleton were found in the resources!");
                }
                _instance = assets[0];
            }
            return _instance;
        }
    }
}
