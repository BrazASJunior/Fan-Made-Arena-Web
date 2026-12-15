using UnityEngine;
using System.Collections;
using UnityEngine.UI;

public class ResizableArea : MonoBehaviour {

    public bool horizontal, vertical;
    public float initialWidth, initialHeight, itemWidth, itemHeight;
    public int numberOfItems;
    public RectTransform area;
    public Scrollbar horizontalScroll, verticalScroll;
    public BattleManager battleManager;

    bool changingSize = false;

    void Awake()
    {
        battleManager = GameObject.FindObjectOfType<BattleManager>();
    }
    
    void Update () {
        if (changingSize)
        {
            if (horizontal && horizontalScroll != null)
            {
                if (numberOfItems * itemWidth > initialWidth)
                {
                    horizontalScroll.gameObject.SetActive(true);
                }
                else
                {
                    horizontalScroll.gameObject.SetActive(false);
                }
            }
            if (vertical && verticalScroll != null)
            {
                if (numberOfItems * itemHeight > initialHeight)
                {
                    verticalScroll.gameObject.SetActive(true);
                }
                else
                {
                    verticalScroll.gameObject.SetActive(false);
                }
            }
            changingSize = false;
        }
    }

    public void Add(Transform addedElement, float xShift, float yShift)
    {
        Add();
        addedElement.position = new Vector3(xShift, yShift - itemHeight * (numberOfItems - 1), 0);
        Debug.Log("moving " + addedElement + " from " + addedElement.parent, addedElement);
        transform.SetParent(area, false);
        Debug.Log("moving " + addedElement + " to " + area + " =?= " + addedElement.parent, area);
    }

    public void Add()
    {
        if (horizontal)
        {
            if (++numberOfItems * itemWidth > area.rect.width)
            {
                area.sizeDelta += new Vector2(itemWidth,0);
            }
        }

        if (vertical)
        {
            if (++numberOfItems * itemHeight > area.rect.height)
            {
                area.sizeDelta += new Vector2(0, itemHeight);
            }
        }

        if( vertical && horizontal )
        {
            numberOfItems--;
        }
        changingSize = true;
    }

    public void Remove()
    {
        int index = 0;
        if (horizontal)
        {
            if (--numberOfItems * itemWidth >= initialWidth)
            {
                area.sizeDelta -= new Vector2(itemWidth, 0);
            }
        }

        if (vertical)
        {
            if (--numberOfItems * itemHeight >= initialHeight)
            {
                area.sizeDelta -= new Vector2(0, itemHeight);
                foreach (Character character in GetComponentsInChildren<Character>())
                {
                    if (battleManager != null) character.transform.SetParent(battleManager.transform, false);
                    else character.transform.SetParent(GetComponentInParent<Canvas>().transform, false);
                    character.transform.position = new Vector3(itemWidth / 2, -(itemHeight / 2) - (itemHeight * index), 0);
                    character.transform.SetParent(area, false);
                    index++;
                }
            }
        }

        if (vertical && horizontal) numberOfItems++;

        if (numberOfItems < 0) numberOfItems = 0;

        changingSize = true;
    }
}
