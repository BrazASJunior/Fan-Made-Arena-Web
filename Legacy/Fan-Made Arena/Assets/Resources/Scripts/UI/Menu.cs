using UnityEngine;
using System.Collections;
using UnityEngine.UI;

public class Menu : MonoBehaviour {

    public bool open;
    public RectTransform menu;
    public Button openningButton;
    int[] interpolationValues = { 0, 0, 0 };

    void Update ()
    {
        if (open && ((int)menu.localPosition.y) != 0)
        {
            interpolationValues = Game.springInterpolation(0, interpolationValues[2], (int)menu.localPosition.y, interpolationValues[0], 1, interpolationValues[1]);
            menu.transform.localPosition += new Vector3(0, interpolationValues[0] * Time.deltaTime);
        }
        else if (!open && ((int)menu.localPosition.y) != -800)
        {
            interpolationValues = Game.springInterpolation(-800, interpolationValues[2], (int)menu.localPosition.y, interpolationValues[0], 1, interpolationValues[1]);
            menu.transform.localPosition += new Vector3(0, interpolationValues[0] * Time.deltaTime);
        }
        else
        {
            interpolationValues[0] = 0;
            interpolationValues[1] = 0;
            interpolationValues[2] = (int)menu.localPosition.y;
        }
    }

    public void OpenningButtonPress()
    {
        openningButton.transform.Rotate(0, 0, 180);
        if (open)   Close();
        else        Open();
    }

    public void Open()
    {
        open = true;
    }

    public void Close()
    {
        open = false;
    }
}
