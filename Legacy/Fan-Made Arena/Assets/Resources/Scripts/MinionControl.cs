using UnityEngine;
using System.Collections;
using UnityEngine.UI;

public class MinionControl : MonoBehaviour {

    BattleManager battleManager;
    public Minion minion;
    public Image aimSprite;

    void Awake()
    {
        battleManager = GameObject.FindObjectOfType<BattleManager>();
    }

    public void UpdateAim()
    {
        aimSprite.sprite = minion.aim.sprite.sprite;
    }

    public void startAiming()
    {
        battleManager.aimStateChange = true;
        battleManager.aimingCharacter = minion;
    }
}
