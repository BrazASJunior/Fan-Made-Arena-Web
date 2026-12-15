using System.Collections;
using System.Collections.Generic;
using UnityEngine;

public abstract class FMCharacter : FMThing
{
    [Tooltip("[0] Maximum_Life [1] Current_Life [2] Minimum_Life [3] Speed")]
    public int[] status = { 100, 100, 0, 0 };
}
