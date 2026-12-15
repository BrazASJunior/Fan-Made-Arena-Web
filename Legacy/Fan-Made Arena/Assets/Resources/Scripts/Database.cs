//            case FMSkill.IllidanQ:
//                return new Main.Info("The Hunt",
//            ",
//With an <color=magenta>own movement technique</color> you launch yourself into the target, this <color=lightblue>[<color=yellow>Hurls</color> and self-<color=yellow>hurls</color>
//. Deals and self-deals <color=orange>10</color> * <color=cyan>Force</color> <color=red>crushing</color> damage, <color=yellow>isolates</color> and <color=yellow>
//taunts</color> for <color=cyan>selected</color> turns]</color>\n
//And with an <color=magenta>armed melee attack</color> you start an assault against the target, which <color=lightblue>[Self-applies <color=lime>'Demon's Bite Assault'</color> 
//for <color=cyan>selected</color> turns, storing the aim]</color>\n\n
//<color=cyan>Force</color> can be <color=cyan>selected</color> between 1 and 4\n\n
//<color=lime>'Demon's Bite Assault'</color> makes you use an additional <color=magenta>armed melee attack</color> that <color=lightblue>[Deals <color=orange>10</color> 
//<color=red>slashing</color> damage]</color> against the stored target each turn
//            case FMSkill.IllidanW:
//                return new Main.Info("Fel Rush",
//            ",
//Ignites a demonic fire with a <color=magenta>harmless magic ability</color> to engulf you while dashing <color=cyan>to/through/away from</color> the target, which 
//<color=lightblue>[Applies and self-applies a <color=lime>'Felfire Trail'</color>]</color>\n\n
//<color=cyan>(1) - To - [Fel Interception]</color>: Uses an <color=magenta>own movement technique</color> that <color=lightblue>[<color=yellow>Redirects</color> to you 
//all abilities aiming the target]</color>\n
//<color=cyan>(2) - Through - [Sweeping Strike]</color>: Uses an <color=magenta>armed melee attack</color> that <color=lightblue>[Deals <color=orange>10</color> 
//<color=red>slashing</color> damage]</color>\n
//<color=cyan>(3) Away from - [Blade Dance]</color>: Uses an <color=magenta>own movement technique</color> that <color=lightblue>[Self-<color=yellow>retreats</color> 
//and self-applies <color=lime>'Blade Dance'</color>]</color>\n\n
//<color=lime>'Felfire Trail'</color> reacts to melee attacks dealing <color=orange>10</color> <color=red>fire+soul</color> damage\n
//<color=lime>'Blade Dance'</color> makes you react to melee attacks with an <color=magenta>armed melee attack</color> that <color=lightblue>[Deals <color=orange>10
//</color> <color=red>slashing</color> damage]</color>
//            case FMSkill.IllidanE:
//                return new Main.Info("Combat Readiness",
//            ",
//Uses an <color=magenta>own movement technique</color> trying to avoid actions done against you, which <color=lightblue>[Self-applies <color=lime>'Evasion'</color> storing 
//the <color=cyan>chosen Act</color> for 2 turns]</color>\n
//And with a <color=magenta>harmful magic ability</color> you consume all magic over your target, which <color=lightblue>[<color=yellow>Silences</color> and applies 
//<color=lime>'Mana Burn'</color>]</color>\n\n
//<color=cyan>(1)</color>: Q\n
//<color=cyan>(2)</color>: W\n
//<color=cyan>(3)</color>: E\n
//<color=cyan>(4)</color>: R\n\n
//<color=lime>'Evasion'</color> protects you from actions done with the stored act\n
//<color=lime>'Mana Burn'</color> deals 10 <color=red>fire+soul</color> damage whenever you are denied by <color=yellow>silence</color>
//            case FMSkill.IllidanR:
//                return new Main.Info("Demonic Power", 
//            ",
//Gathers demonic power with a <color=magenta>harmless magic ability</color> that <color=lightblue>[Permanently self-applies the <color=cyan>selected demonic enhancement</color> and
// a <color=lime>'Demonic Corruption'</color> charge]</color>, or embrace the demonic enhancements using <color=cyan>Metamorphosis</color>, a <color=magenta>harmless morphing 
//ability</color>\n\n 
//<color=cyan>(1) - Glide</color>: All <color=yellow>retreat</color> effects on you lasts twice as longer and <color=yellow>hurling</color> effects on you lasts one turn less\n
//<color=cyan>(2) - Blur</color>: increases your <color=yellow>dodge</color> duration by 1 turn whenever you are protected\n
//<color=cyan>(3) - Immolation</color>: Add <color=orange>10</color> <color=red>fire</color> damage on your melee attacks and reacts to melee attacks dealing <color=orange>10
//</color> <color=red>fire</color> damage, but takes <color=orange>1</color> <color=red>fire</color> damage per turn\n
//<color=cyan>(4) - Spectral Sight</color>: You ignore <color=yellow>hidden</color> effects on your targets\n
//<color=cyan>(5) - Vengeful Retreat</color>: Whenever a <color=yellow>retreat</color> effect protects you, you react dealing <color=orange>10</color> <color=red>slashing</color> 
//damage\n
//<color=cyan>(6) - Chaos Blades</color>: Add <color=orange>50%</color> <color=red>fire+soul</color> damage to your slashing damages\n
//<color=cyan>(7) - Demonic Wards</color>:increases your <color=yellow>warding</color> duration by 2 turn whenever you are denied\n
//<color=cyan>(8) - Demon Spikes</color>: increases your <color=yellow>parrying</color> duration by 2 turn whenever you are denied\n
//<color=cyan>(9) - Demonic Infusion</color>: increases your <color=yellow>insurgent</color> duration by 2 turn whenever you are denied\n
//<color=cyan>(10) - Metamorphosis</color>: Dispells the effect of your <color=lime>'Demonic Corruption'</color>, but you will be <color=yellow>hostile</color> for 1 turn per 
//charge dispelled\n\n
//<color=lime>'Demonic Corruption'</color> decreases your maximum life points by 10 per charge
//            case FMSkill.KratosQ:
//                return new Main.Info("All-or-Nothing Assault",
//            ",
//Uses an <color=magenta>armed ranged attack</color> for each right answer act in a row you've done (including this, but if you miss this, you will suffer the penalty instead):\n\n
//<color=lime>(1)</color> 2x<color=lightblue>[Deals <color=orange>5</color> <color=red>piercing+fire</color> damage]</color> ... No Penalty\n
//<color=lime>(2)</color> <color=lightblue>[Deals <color=orange>20</color> <color=red>organic</color> damage]</color> ... Self-<color=yellow>disarms</color> for 2 turns\n
//<color=lime>(3)</color> <color=lightblue>[Deals <color=orange>40</color> <color=red>shocking</color> damage]</color> ... Self-deals <color=orange>40</color> 
//<color=red>shocking</color> damage\n
//<color=lime>(4)</color> 3x<color=lightblue>[Deals <color=orange>20</color> <color=red>slashing+fire</color> damage]</color> ... Self-deals <color=orange>20</color> 
//<color=red>shocking</color> damage, self-<color=yellow>hurls</color> and self-<color=yellow>disarms</color> for 2 turns\n
//<color=lime>(5)</color> <color=lightblue>[Deals 100% of Maximum Health as crushing damage]</color> ... Self-deals <color=orange>30</color> 
//<color=red>shocking+mental</color> damage, self-<color=yellow>sleeps</color> for 2 turns\n
//This will break your right answer sequence. <color=cyan>Select an answer</color> to the target's act:\n\n
//<color=cyan>(1) Q\n
//(2) W\n
//(3) E\n
//(4) R</color>
//            case FMSkill.KratosW:
//                return new Main.Info("Blades of Chaos Combo",
//            ",
//Going to the front line, you clean up the weaker enemies, using an <color=magenta>armed ranged attack</color> that <color=lightblue>[Deals <color=orange>5</color> 
//<color=red>slashing+fire</color> damage]</color> against each enemy minion, and one time against the target for each right answer act in a row you've done (including this).\n\n 
//<color=cyan>Select an answer</color> to the target's act:\n\n
//<color=cyan>(1) Q\n
//(2) W\n
//(3) E\n
//(4) R</color>
//            case FMSkill.KratosE:
//                return new Main.Info("Overcome",
//            ",
//Challenges the target with an <color=magenta>own command technique</color> that <color=lightblue>[<color=yellow>Taunts</color> and sets the aim to you]</color>
//Tries to resist the incoming harm with an <color=magenta>own command technique</color> that <color=lightblue>[Self-applies <color=lime>'Endurance'</color> storing the 
//<color=cyan>selected answer</color> and self-<color=yellow>exhausts</color>]</color>\n\n 
//<color=cyan>(1) Q\n
//(2) W\n
//(3) E\n
//(4) R</color>\n\n
//<color=lime>'Endurance'</color> increases your Maximum Life points by 1 per damage taken by actions done with the stored act and, at the end of the turn, removes all 
//elements gained by actions done with the stored act
//            case FMSkill.KratosR:
//                return new Main.Info("Godly Possessions",
//            ",
//You get ready to gather <color=lime>Godly Possessions</color> this turn, if any Hero die, you will get the corresponding item. If any Minion die, you will self-apply 
//a charge of <color=lime>'Blades of Chaos Upgrade'</color>\n\n
//<color=lime>'Blades of Chaos Upgrade'</color> gives you 1 Fire and 1 Slashing Power\n\n
//If you get the right answer, you use each of your <color=lime>Godly Possessions</color> on that target. <color=cyan>Select an answer</color> to the target's act:\n\n
//<color=cyan>(1) Q\n
//(2) W\n
//(3) E\n
//(4) R</color>
//            case FMSkill.LandgraabQ:
//                return new Main.Info("Needs Relief",
//            ",
//You use an <color=magenta>own command technique</color> to advice the target to relief itself. If the target is yourself, it will always work, otherwise there is a 
//<color=orange>50</color>% <color=red>(sound)</color> chance to work, this also has a 25% increased chance to work on your <color=lime>Friends</color>. The advice 
//<color=lightblue>[Permanently applies the <color=cyan>selected Need Relief</color>]</color>\n\n
//<color=cyan>(1) - 'Bladder Relief'</color>: Removes a random buffs each turn. This ends if you have no buffs\n
//<color=cyan>(2) - 'Hunger Relief'</color>: Heals 20% of the missing life each turn. This ends if it doesnt heal\n
//<color=cyan>(3) - 'Energy Relief'</color>: <color=yellow>Retreats</color>, <color=yellow>Walls</color>, <color=yellow>Settles</color> and turns <color=yellow>Lovely</color>, 
//but increases the Vulnerability by 5. This ends if you do any action or take any damage\n
//<color=cyan>(4) - 'Fun Relief'</color>: If your action is a harmful ability, an own technique or an attack, it will be replaced by an <color=magenta>own command 
//technique</color> that <color=lightblue>[Self-turns <color=yellow>lovely</color>]</color>. This ends if it doesn't replace any action on the turn\n
//<color=cyan>(5) - 'Social Relief'</color>: Increases all your relationship points by 10 each turn. This ends if you get any denying state\n
//<color=cyan>(6) - 'Hygiene Relief'</color>: Stores and removes a random item each turn. If you have no items, this decreases the duration of all your buffs by 1, 
//gives you all the stored items and ends\n\n
//<color=lime>Friends</color> can't harm each other, when they use harmful abilities or attacks on each other, 
//they lose 10 relationship points instead of acting
//            case FMSkill.LandgraabW:
//                return new Main.Info("Skill Training",
//            ",
//If the target is yourself, you use an <color=magenta>own command technique</color> to train by yourself, which <color=lightblue>[Permanently 
//self-applies the <color=cyan>selected Skill</color> charge]</color>\n\n
//<color=cyan>(1) - 'Charisma'</color>: Increases your sound Power by 2 per charge\n
//<color=cyan>(2) - 'Fitness'</color>: Increases your Speed by 1 and your Maximum Life by 10 per charge\n
//<color=cyan>(3) - 'Cooking'</color>: Add 5 Heal on your healing effects, an additional 5 per charge\n
//<color=cyan>(4) - 'Logic'</color>: Increases your mental power by 2 per charge\n
//<color=cyan>(5) - 'Creativity'</color>: Decreases your Vulnerability by 1 per charge\n\n
//If the target isn't you, you will try to convince the target to train you or to be trained by you. This has a <color=orange>50</color>% <color=red>(sound)</color> chance to 
//work and a 25% increased chance to work on your <color=lime>Friends</color>. If this works, you will use an <color=magenta>external command technique</color> that 
//<color=lightblue>[Permanently self-applies a <color=lime>'Mentored Skill'</color> storing <color=orange>X</color>]</color> for each status the target has that is better than 
//yours. <color=orange>X is always a point of the status that the target has better than yours</color>.\n
//If there is no status on the target that is better than yours, it is the target who will use this external technique for each status you have better than his/her\n\n
//<color=lime>Friends</color> can't harm each other, when they use harmful abilities or attacks on each other, 
//they lose 10 relationship points instead of acting\n
//<color=lime>'Mentored Skill'</color> increases the stored status point on you\n
//            case FMSkill.LandgraabE:
//                return new Main.Info("Social Interaction",
//            ",
//Uses an <color=magenta>own command technique</color> that does the <color=cyan>selected Social Interaction</color>\n\n
//<color=cyan>(1) - Fight</color>: <color=lightblue>[Decreases your <color=lime>'Relationship'</color> storing the target by 20]</color> then uses an <color=magenta>unarmed 
//melee attack</color> that <color=lightblue>[Deals half of all the negative relationship points between the caster and the target as <color=red>crushing</color> damage]</color>\n
//<color=cyan>(2) - Meet</color>: If there is no <color=lime>'Relationship'</color> storing the target, <color=lightblue>[Increases your <color=lime>'Relationship'</color> 
//storing the target by <color=orange>55</color> <color=red>(sound)</color>]</color>\n
//<color=cyan>(3) - Chat</color>: <color=lightblue>[Self-applies <color=lime>'Chatting'</color>]</color>\n
//<color=cyan>(4) - Entertain</color>: <color=lightblue>[<color=yellow>Taunts</color> and applies <color=lime>'Entertainment'</color> storing you]</color>\n
//<color=cyan>(5) - Kiss</color>: If the <color=lime>'Relationship'</color> storing the target is greater than 50, <color=lightblue>[Sets your <color=lime>'Relationship'
//</color> storing the target to 100]</color>, otherwise, <color=lightblue>[Decreases your <color=lime>'Relationship'</color> storing the target by 100]</color>\n
//<color=cyan>(6) - Woohoo!</color>: If the your relationship with the target is 100, <color=lightblue>[Self-applies <color=lime>'Lover'</color> storing the target]</color>\n
//<color=cyan>(7) - Propose</color>: If you have a <color=lime>'Lover'</color> storing the target, <color=lightblue>[Permanently moves to the caster's team]</color>\n\n
//<color=lime>'Relationship'</color> stores a character and the amount of relationship points you have with him. If there are more than 50 points, you and he/she are 
//<color=lime>Friends</color>. <color=lime>Friends</color> can't harm each other, when they use harmful abilities or attacks on each other, 
//they lose 10 relationship points instead of acting\n
//<color=lime>'Chatting'</color> reacts to being aimed, increasing by <color=orange>25</color> <color=red>(sound)</color> your <color=lime>'Relationship'</color> storing the 
//triggering character\n
//<color=lime>'Entertainment'</color> reacts to being denied by <color=yellow>taunts</color>, increasing the stored character's <color=lime>'Relationship'</color> storing you
//by <color=orange>35</color> <color=red>(sound)</color> and removing this buff. At the end of the turn, decreases that by 35\n
//<color=lime>'Lover'</color> denies your <color=lime>'Relationship'</color> storing the same character stored in this to change its relationship points
//            case FMSkill.LandgraabR:
//                return new Main.Info("Money Spending",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Does <color=cyan>selected Money Spending</color>]</color>\n\n
//<color=cyan>(1) - Gifts</color>: Gives a random item for $200\n
//<color=cyan>(2) - Charity</color>: Gives half of your money\n
//<color=cyan>(3) - Party</color>: Gives all the characters the <color=yellow>Lovely</color> state for 2 turns for $50 per guest\n
//<color=cyan>(4) - Furniture</color>: Self-gives a <color=lime>'Furniture'</color> charge for $<color=orange>50</color>. <color=red>This price doubles for each charge you have
//</color>\n
//<color=cyan>(5) - Wholesale Buying</color>: Spend all your money, gives a random item for each $150 spent\n\n
//<color=lime>'Furniture'</color> add, per charge, an additional application on any Need Relief applications
//            case FMSkill.MarioQ:
//                return new Main.Info("Punching Jump",
//            ",
//With your fist upward, you use an <color=magenta>unarmed melee attack</color> that <color=lightblue>[Breaks a Barrier and deals <color=orange>5</color> 
//<color=red>crushing</color> damage]</color>. To empower this punch, you jump with an <color=magenta>own movement technique</color> that <color=lightblue>[Deals 
//<color=orange>15</color> <color=red>crushing</color> damage, <color=yellow>hurls</color> and self-<color=yellow>hurls</color>]</color>\n\n
//While <color=lime>Super Mario</color>, this will break an additional Barrier on each action\n
//While <color=lime>Fire Mario</color>, this will deal an additional <color=orange>10</color> <color=red>fire</color> damage on each action\n
//While <color=lime>Cape Mario</color>, the attack will <color=yellow>daze</color> and the technique will <color=yellow>isolate</color> as well\n
//While <color=lime>Shell Mario</color>, this will grant you a <color=lime><Wearable Shell></color> on each action\n\n
//<color=lime><Wearable Shell></color> gives you 10 Barrier points
//            case FMSkill.MarioW:
//                return new Main.Info("Smashing Landing",
//            ",
//Thinking about where to land, you use an <color=magenta>own command technique</color> that <color=lightblue>[Self-applies <color=lime>'Landing Target'</color> storing the 
//target for 3 turns]</color>\n\n
//<color=lime>'Landing Target'</color> is secret, whenever you leave the <color=yellow>hurled</color> state you deal 25% of your Maximum Life points as 
//<color=red>crushing</color> damage to the stored target. If this kills the stored target, it will <color=yellow>hurl</color> you\n\n
//While <color=lime>Super Mario</color>, this will increase your crushing power by 5\n
//While <color=lime>Fire Mario</color>, if it kills the stored target, he/she will explode, dealing the target's Maximum Life as <color=red>fire</color> damage to all 
//enemy minions\n
//While <color=lime>Cape Mario</color>, this will grant you the <color=yellow>Retreated</color> state\n
//While <color=lime>Shell Mario</color>, this will decrease your Vulnerability by 5
//            case FMSkill.MarioE:
//                return new Main.Info("1-Up Mushroom Giveaway",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Gives a <color=lime><1-Up Mushroom></color>]</color>\n\n
//<color=lime><1-Up Mushroom></color> gives you the chance to have an extra life. When you take a fatal damage, you will consume all <color=lime> 
//<1-Up Mushroom>s</color> you have. If your life was less than 10 times the amount of <color=lime><1-Up Mushroom></color>s consumed before the fatal damage, you will be 
//ressurrected at full life
//            case FMSkill.MarioE1:
//                return new Main.Info("Super Mushroom Giveaway",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Gives a <color=lime><Super Mushroom></color>]</color>\n\n
//<color=lime><Super Mushroom></color> gives you 20 Maximum Life
//            case FMSkill.MarioE2:
//                return new Main.Info("Fire Plant Giveaway",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Gives a <color=lime><Fire Plant></color>]</color>\n\n
//<color=lime><Fire Plant></color> gives you 3 fire Power and 5 fire Resistance
//            case FMSkill.MarioE3:
//                return new Main.Info("Cape Feather Giveaway",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Gives a <color=lime><Cape Feather></color>]</color>\n\n
//<color=lime><Cape Feather></color> gives you 2 Speed
//            case FMSkill.MarioE4:
//                return new Main.Info("Shell Toss",
//            ",
//Throw a koopa shell with an <color=magenta>armed ranged attack</color> that <color=lightblue>[Deals <color=orange>5</color> <color=red>crushing</color> damage and applies "+
//<color=lime><Bouncing Koopa Shell></color>]</color>\n\n
//<color=lime><Bouncing Koopa Shell></color> reacts to any action, bouncing to another character, which deals <color=orange>5</color> <color=red>crushing</color> damage to a 
//random ally and tranfer this item to him/her. If you hold a <Wearable Shell> or another <Bouncing Koopa Shell> while holding this, both will be destroyed
//            case FMSkill.MarioR:
//                return new Main.Info("Power Up",
//            ",
//Uses an <color=magenta>harmless morphing ability</color> to transform you into a more powerful Mario, it <color=lightblue>[Permanently self-applies a <color=cyan>selected 
//Mario</color>]</color>\n\n
//<color=cyan>(1) - 'Super Mario'</color>: Doubles your Maximum Life. Replaces [E] by \"Super Mushroom Giveaway\" and [R] by \"Mega Mario\" This ends 
//if you get <color=lime>'Stasis'</color>\n
//<color=cyan>(2) - 'Fire Mario'</color>: Increases your fire Power by 5. Replaces [E]  by \"Fire Plant Giveaway\" and [R] by \"Fire Seed Throw\" This 
//ends if you get <color=lime>'Stasis'</color>\n
//<color=cyan>(3) - 'Cape Mario'</color>: Increases your Speed by 3. Replaces [E] by \"Cape Feather Giveaway\" and [R] by \"Cape Wind\" This 
//ends if you get <color=lime>'Stasis'</color>\n
//<color=cyan>(4) - 'Shell Mario'</color>: Increases all your Resistances by 20. Replaces [E]  by \"Shell Toss\" and [R] by \"Shell Suit\" This 
//ends if you get <color=lime>'Stasis'</color>\n\n
//<color=lime>'Stasis'</color> makes you ignore all actions you take
//            case FMSkill.MarioR1:
//                return new Main.Info("Mega Mario",
//            ",
//Uses an <color=magenta>harmless morphing ability</color> that <color=lightblue>[Permanently self-applies <color=lime>'Mega Mario'</color>]</color>\n\n
//<color=lime>'Mega Mario'</color> Doubles your Life. This ends if take any damage
//            case FMSkill.MarioR2:
//                return new Main.Info("Fire Seed Throw",
//            ",
//Uses an <color=magenta>armed ranged attack</color> that <color=lightblue>[Deals <color=orange>20</color> <color=red>fire</color> damage. If this 
//doesn't hit anyone, by being denied, countered or anything, this will bounce, randomly redirecting itself]</color>
//            case FMSkill.MarioR3:
//                return new Main.Info("Cape Wind",
//            ",
//Uses an <color=magenta>armed ranged attack</color> that <color=lightblue>[Reflects all ranged attacks and magic abilities and self-applies <color=lime>'Heavy Wind'</color> 
//storing the target]</color>\n\n
//<color=lime>'Heavy Wind'</color> redirects all ranged attacks and magic abilities targeting you to the stored character
//            case FMSkill.MarioR4:
//                return new Main.Info("Shell Suit",
//            ",
//Uses a <color=magenta>harmless morphing ability</color> that <color=lightblue>[Self-gives 3 <color=lime><Wearable Shell></color>s]</color>\n\n
//<color=lime><Wearable Shell></color> gives you 10 Barrier points
//            case FMSkill.NomadQ:
//                return new Main.Info("H.I.V.E.",
//            ",
//Uses an <color=magenta>armed ranged attack</color> to launch a pod which <color=lightblue>[Permanently stablishes the <color=cyan>selected Pod</color>]</color>\n\n
//<color=cyan>(1) - |Safe Spot Pod|</color>: This is secret. <color=lime>Triggers</color> on characters that get a <color=yellow>retreat</color> or a <color=yellow>refuge
//</color>\n
//<color=cyan>(2) - |Surroundings Pod|</color>: This is secret. <color=lime>Triggers</color> on characters that use a movement technique or get <color=yellow>hurled</color>\n
//<color=cyan>(3) - |Hideout Pod|</color>: This is secret. <color=lime>Triggers</color> on characters that get <color=yellow>hidden</color> and removes their <color=yellow>hidden"+
//</color> state and all buffs that <color=yellow>hides</color> them\n
//<color=cyan>(4) - |Ambush Pod|</color>: This is secret. <color=lime>Triggers</color> on characters that act while <color=yellow>taunted</color>\n
//<color=cyan>(5) - |Behind-the-Wall Pod|</color>: This is secret. <color=lime>Triggers</color> on characters that get a <color=yellow>wall</color> or a <color=yellow>refuge
//</color>\n
//<color=cyan>(6) - |Support Line Pod|</color>: This is secret. <color=lime>Triggers</color> on characters that use a harmless abillity and <color=yellow>desperate</color> them 
//for 2 turns\n
//<color=cyan>(7) - |Rebel's Base Pod|</color>: This is secret. <color=lime>Triggers</color> on characters that got <color=yellow>settled</color>, <color=yellow>insurgent
//</color> or <color=yellow>prepared</color>\n
//<color=cyan>(8) - |Arsenal Pod|</color>: This is secret. <color=lime>Triggers</color> on characters that used a armed attack, got <color=yellow>parry</color> or <color=yellow>
//block</color>\n
//<color=cyan>(9) - |Observation Post Pod|</color>: This is secret. <color=lime>Triggers</color> on characters that got <color=yellow>watchful</color>, <color=yellow>preinformed
//</color> 
//or <color=yellow>prepared</color>\n
//<color=cyan>(10) - |Drone Swarm|</color>: This is secret. Doubles the number of nano-drones that will explode per pod trigger. At the end of the turn, if no pod was triggered, 
//this is dispelled\n\n
//When <color=lime>triggered</color>, a nano-drone will explode on the triggering character, causing <color=orange>5</color> <color=red>fire</color> damage
//            case FMSkill.NomadW:
//                return new Main.Info("Fire in The Hole",
//            ",
//Uses an <color=magenta>armed ranged attack</color> to launch a grenade which <color=lightblue>[Stablishes the <color=cyan>selected Grenade</color> for 2 turns]</color>\n\n
//<color=cyan>(1) - |Smokescreen Grenade|</color>: <color=yellow>Blinds</color>\n
//<color=cyan>(2) - |EMP Grenade|</color>: Denies buff applications\n
//<color=cyan>(3) - |Flashbang Grenade|</color>: <color=yellow>Taunts</color>\n
//<color=cyan>(4) - |Concussion Grenade|</color>: <color=yellow>Dazes</color>\n
//<color=cyan>(5) - |Widow's Wine|</color>: <color=yellow>Roots</color>\n
//<color=cyan>(6) - |Fragmentation Grenade|</color>: Stores all characters when stablished. Reacts to any action, removing the triggering character from this storage. Deals 
//<color=orange>150</color> <color=red>fire</color> damage to stored characters when dispelled
//            case FMSkill.NomadE:
//                return new Main.Info("XM-53",
//            ",
//Uses an <color=magenta>armed ranged attack</color> to launch a rocket which <color=lightblue>[Applies the <color=cyan>selected Rocket Aim</color> for 2 turns]</color>\n\n
//<color=cyan>(1) - 'Air Targeted Rocket'</color>: <color=lime>Hits</color> if you use a movement technique and get <color=yellow>hurled</color>\n
//<color=cyan>(2) - 'Direct Targeted Rocket'</color>: <color=lime>Hits</color> if you do not use a movement technique or get a protection state\n
//<color=cyan>(3) - 'Friend Targeted Rocket'</color>: <color=lime>Hits</color> you and your aim if you aim an allied character\n
//<color=cyan>(4) - 'Base Targeted Rocket'</color>: <color=lime>Hits</color> if you get <color=yellow>hidden</color>, a <color=yellow>retreat</color>, <color=yellow>wall
//</color>, <color=yellow>settlement</color> or <color=yellow>refuge</color>\n
//<color=cyan>(5) - 'Random Targeted Rocket'</color>: If you act, there is a 0.1% chance per Maximum Life you have, of <color=lime>hitting</color> you\n\n
//When a rocket <color=lime>hits</color>, it wil explode, dealing <color=orange>75</color> <color=red>fire</color> damage to the hit character and <color=orange>25</color> 
//<color=red>fire</color> damage to everyone that aims he/she\n\n
//            case FMSkill.NomadR:
//                return new Main.Info("KRM-262",
//            ",
//Uses an <color=magenta>armed melee attack</color> to fire a shotgun that <color=lightblue>[Self-applies <color=lime>'Shotgun Shot'</color> storing the target]</color>\n\n
//<color=lime>'Shotgun Shot'</color> reacts to stored character's actions targeting you, dealing <color=orange>15</color> <color=red>piercing</color> damage 8 times if 
//that action is a melee attack, 4 if it is a movement technique or once otherwise
//            case FMSkill.PikachuQ:
//                return new Main.Info("Thundering Moves",
//            ",
//                   "Uses a <color=magenta>harmful magic ability</color> that does the <color=cyan>selected thundering move</color>\n\n
//<color=cyan>(1) - Thunder</color>: <color=lightblue>[Consumes all lightning power boosting buffs. Deals <color=orange>25</color> <color=red>lightning</color> damage per consumed 
//buff. This cannot be redirected]</color>\n
//<color=cyan>(2) - Thunder Shock</color>: <color=lightblue>[Deals and self-deals <color=orange>15</color> <color=red>lightning</color> damage]</color>\n
//<color=cyan>(3) - Thunder Wave</color>: <color=lightblue>[Stablishes a <color=lime>|Thunder Wave|</color>]</color>\n
//<color=cyan>(4) - Thunderbolt</color>: <color=lightblue>[Deals <color=orange>35</color> <color=red>lightning</color> damage]</color>\n\n
//<color=lime>|Thunder Wave|</color> <color=yellow>Paralyzes</color>
//            case FMSkill.PikachuW:
//                return new Main.Info("Electroball",
//            ",
//                   "If your Speed isn't the lowest among all characters, you use a <color=magenta>harmful magic ability</color> that <color=lightblue>[Deals <color=orange>15</color>*(caster's Speed 
//                   "- target's Speed) <color=red>lightning</color> damage, if this would deal less than 15, it deals <color=orange>5</color> <color=red>lightning</color> damage instead]</color>\n\n
//                   "If your Speed is the lowest among all characters, you use an <color=magenta>own movement technique</color> that <color=lightblue>[Deals <color=orange>15</color> <color=red>
//                   "lightning</color> damage and permanently self-applies a <color=lime>'Catastropika'</color> charge]</color> against each character that has more Speed than you, this will repeat 
//                   "until there is no character that has more Speed than you\n\n
//                   "<color=lime>'Catastropika'</color> increases your Speed by 1 per charge. At the end of each turn this loses a charge
//            case FMSkill.PikachuE:
//                return new Main.Info("Volt Tackle",
//            ",
//If your Speed isn't the greatest among all characters, you use an <color=magenta>own movement technique</color> that <color=lightblue>[Permanently self-applies <color=lime>
//'Spark'</color>]</color> and an <color=magenta>unarmed melee attack</color> that <color=lightblue>[Deals <color=orange>10</color> <color=red>lightning</color> damage]</color> 
//on the target and on an additional random enemy for each <color=lime>'Spark'</color> that you have\n\n
//If your Speed is the greatest among all characters, you use an <color=magenta>own movement technique</color> that <color=lightblue>[Self-consumes all <color=lime>'Spark'</color>s
// and deals <color=orange>20</color> <color=red>lightning</color> damage per consumed <color=lime>'Spark'</color>. Self-applies <color=lime>'Stoked Sparksurfer'</color>]</color>\n\n
//<color=lime>'Spark'</color> increases your Speed by 1\n
//<color=lime>'Stoked Sparksurfer'</color> counters any action targeting you, dealing <color=orange>20</color> <color=red>lightning</color> damage\n
//            case FMSkill.PikachuR:
//                return new Main.Info("Gigavolt Havoc",
//            ",
//If you doesn't have <color=lime>'Gigavolt'</color>, you use a <color=magenta>harmless magic ability</color> that <color=lightblue>[Self-applies <color=lime>'Gigavolt'</color> 
//for 2 turns and applies <color=lime>'Electrify'</color> for 2 turns]</color>\n\n
//If you have <color=lime>'Gigavolt'</color>, you use a <color=magenta>harmful magic ability</color> that <color=lightblue>[Self-consumes all lightning power boosting buffs and 
//stablishes a <color=lime>|Discharge|</color> storing the number of consumed buffs]</color>\n\n
//<color=lime>'Gigavolt'</color> adds 50% lightning damage against all character's allies on your lightning damages\n
//<color=lime>'Electrify'</color> converts all damage you deal to lightning damage and increases your lightning power by 1\n
//<color=lime>|Discharge|</color> deals <color=orange>10</color>*stored number <color=red>lightning</color> damage
//            case FMSkill.SubZeroQ:
//                return new Main.Info("Slide",
//            ",
//                   "Uses a different action according to the <color=lime>previous movement</color> and sets the movement to Slide:\n\n
//                   "<color=lime>No action</color>: (Slide) <color=magenta>Own movement technique</color> that <color=lightblue>[Self-gives <color=yellow>dodge</color>]</color>\n
//                   "<color=lime>Slide</color>: (Sweep Kick) <color=magenta>Unarmed melee attack</color> that <color=lightblue>[Deals <color=orange>10</color> + 10% of the target's Maximum 
//                   "Life as <color=red>crushing</color> damage and <color=yellow>Knocks down</color>]</color>\n
//                   "<color=lime>Ice Sleep</color>: (Frozen Slash) <color=magenta>Armed melee attack</color> that <color=lightblue>[Deals <color=orange>35</color> <color=red>slashing</color> 
//                   "damage]</color>\n
//                   "<color=lime>Ice Clone</color>: (Ice Clone Throw) <color=magenta>Armed ranged attack</color> that <color=lightblue>[Consumes a friendly {Ice Clone} to deal 2 times its 
//                   "Life points as <color=red>crushing</color> damage]</color>\n
//                   "<color=lime>Ground Ice</color>: (Ice Skating) <color=magenta>Own movement technique</color> that <color=lightblue>[Self-applies <color=lime>'Ice Skating'</color>]</color>\n\n
//                   "<color=lime>'Ice Skating'</color> counters all melee attack, movement techniques and harmful abilities against you, dealing 10% of the countered character's Maximum Life as 
//                   "<color=red>crushing</color> damage and he/she is <color=yellow>Knocked down</color> for 2 turns
//            case FMSkill.SubZeroW:
//                return new Main.Info("Ice Sleep",
//            ",
//                   "Uses a different action according to the <color=lime>previous movement</color> and sets the movement to Ice Sleep:\n\n
//                   "<color=lime>No action</color>: (Cryokinesis) <color=magenta>Harmless magic ability</color> that <color=lightblue>[Permanently self-applies <color=lime>'Cryokinesis'</color>]
//                   "</color>\n
//                   "<color=lime>Slide</color>: (Frozen Uppercut) <color=magenta>Unarmed melee attack</color> that <color=lightblue>[Deals <color=orange>10</color> <color=red>crushing</color> 
//                   "damage + <color=orange>10</color> <color=red>frost</color> damage and <color=yellow>Hurls</color>]</color>\n
//                   "<color=lime>Ice Sleep</color>: (Ice Sleep) <color=magenta>Harmful magic ability</color> that <color=lightblue>[Deals <color=orange>20</color> <color=red>frost</color> 
//                   "damage and applies <color=lime>'Shallow Sleep'</color>]</color>\n
//                   "<color=lime>Ice Clone</color>: (Freezing Clone) <color=magenta>Harmless magic ability</color> that <color=lightblue>[Applies to all friendly {Ice Clone}s a <color=lime>
//                   "'Freezing Contact'</color>]</color>\n
//                   "<color=lime>Ground Ice</color>: (Deep Freezing) <color=magenta>Harmful magic ability</color> that <color=lightblue>[Gives the target a <color=lime>'Raising Ice'</color> charge for 
//                   "3 turns]</color>\n\n
//                   "<color=lime>'Cryokinesis'</color> increases your frost power by 1\n
//                   "<color=lime>'Shallow Sleep'</color> <color=yellow>freezes</color> you, this ends if you take any damage\n
//                   "<color=lime>'Freezing Contact'</color> <color=yellow>Freezes</color> for 2 turns who hits you\n
//                   "<color=lime>'Raising Ice'</color> <color=yellow>Roots</color> you with 1 charge, +<color=yellow>Paralyzes</color> on 2, <color=yellow>Freezes</color> instead on 3,  
//                   "+<color=yellow>Silences</color> on 4, and Deep-Freezes instead on 5. This consumes any other <color=yellow>freezing</color> effect to self-apply a charge
//            case FMSkill.SubZeroE:
//                return new Main.Info("Ice Clone",
//            ",
//                   "Uses a different action according to the <color=lime>previous movement</color> and sets the movement to Ice Clone:\n\n
//                   "<color=lime>No action</color>: (Ice Substitute) <color=magenta>Harmless magic ability</color> that <color=lightblue>[Spawns an {Ice Clone} with <color=orange>15</color> 
//                   "<color=red>(frost)</color> Life that has no action, but is its creator's <color=yellow>Guardian</color>]</color>\n
//                   "<color=lime>Slide</color>: (Ice Clone) <color=magenta>Harmless magic ability</color> that <color=lightblue>[Spawns an {Ice Clone} with <color=orange>25</color> 
//                   "<color=red>(frost)</color> Life that has no action]</color>\n
//                   "<color=lime>Ice Sleep</color>: (Ice Weapon) <color=magenta>Harmless magic ability</color> that <color=lightblue>[Gives an <color=lime><Ice Weapon></color> storing a random weapon 
//                   "with <color=orange>3</color> <color=red>(frost)</color> charges]</color>\n
//                   "<color=lime>Ice Clone</color>: (Ice Keeping) <color=magenta>Harmless magic ability</color> that <color=lightblue>[Heals all friendly {Ice Clone}s by <color=orange>20</color> 
//                   "<color=red>(frost)</color> Life points]</color>\n
//                   "<color=lime>Ground Ice</color>: (Ice Stalagmite) <color=magenta>Harmless magic ability</color> that <color=lightblue>[Permanently stablishes an <color=lime>|Ice Stalagmite|
//                   "</color> charge]</color>\n\n
//                   "<color=lime><Ice Weapon></color> has the same effect of the stored weapon. At the end of the turn this loses a charge\n
//                   "<color=lime>|Ice Stalagmite|</color> deals <color=orange>25</color> <color=red>piercing</color> damage per charge to simultaneously <color=yellow>Hurled</color> and 
//                   "<color=yellow>Knocked Down</color> characters
//            case FMSkill.SubZeroR:
//                return new Main.Info("Ground Ice",
//            ",
//                   "Uses a different action according to the <color=lime>previous movement</color> and sets the movement to Ground Ice:\n\n
//                   "<color=lime>No action</color>: (Ground Ice) <color=magenta>Harmless magic ability</color> that <color=lightblue>[Randomly redirects all melee attacks, movement techniques and 
//                   "harmful abilities]</color>\n
//                   "<color=lime>Slide</color>: (Bed of Ice) <color=magenta>Harmless magic ability</color> that <color=lightblue>[Stablishes a <color=lime>|Bed of Ice|</color>]</color>\n
//                   "<color=lime>Ice Sleep</color>: (Hungering Cold) <color=magenta>Harmful magic ability</color> that <color=lightblue>[Applies to all <color=yellow>Frozen</color> characters a 
//                   "'Raising Ice' charge for 3 turns]</color>\n
//                   "<color=lime>Ice Clone</color>: (Ice Pathways) <color=magenta>Harmless magic ability</color> that <color=lightblue>[Redirects all melee attacks, movement techniques and harmful 
//                   "abilities aiming the target to an {Ice Clone}]</color>\n
//                   "<color=lime>Ground Ice</color>: (Ice Rink) <color=magenta>Harmless magic ability</color> that <color=lightblue>[Stablishes an <color=lime>|Ice Rink|</color> for 2 turns]
//                   "</color>\n\n
//                   "<color=lime>|Bed of Ice|</color> deals <color=orange>5</color> <color=red>piercing</color> damage at the end of the turn, deals 10 times more damage on <color=yellow>Knocked 
//                   "Down</color> characters\n
//                   "<color=lime>|Ice Rink|</color> randomly redirects melee attacks, movement techniques and harmful abilities
//            case FMSkill.ThreshQ:
//                return new Main.Info("Throw Chain Scythe",
//            ",
//                   "Uses an <color=magenta>armed ranged attack</color> that <color=lightblue>[Deals <color=orange>5</color> <color=red>slashing</color> damage, <color=yellow>stuns</color> and 
//                   "transfers <<Chain Scythe>>]</color>
//            case FMSkill.ThreshQ1:
//                return new Main.Info("Death Sentence",
//            ",
//                   "Forces the <<Chain Scythe>> owner to use an <color=magenta>external movement technique</color> that <color=lightblue>[Self-deals 20 slashing damage, self-applies <color=lime>
//                   "'Death Sentence'</color> and transfers <<Chain Scythe>>]</color> on you\n\n
//                   "<color=lime>'Death Sentence'</color> removes all buffs that grants you protections and removes any protection state on you. This also increases your Vulnerability by 5
//            case FMSkill.ThreshW:
//                return new Main.Info("Throw Soul Lantern",
//            ",
//                   "Uses a <color=magenta>harmless magic ability</color> that <color=lightblue>[Applies <color=lime>'Lit Soul'</color> and transfers <<Soul Lantern>>]</color>\n\n
//                   "<color=lime>'Lit Soul'</color> gives you 5 Barrier points per Soul stored in the <<Soul Lantern>> when applied and grants the <color=yellow>Watchful</color> state
//            case FMSkill.ThreshW1:
//                return new Main.Info("Dark Passage",
//            ",
//                   "Forces the <<Soul Lantern>> owner to use a <color=magenta>harmless magic ability</color> that <color=lightblue>[Self-applies <color=lime>'Soul Cleansing'</color>]</color> and an 
//                   "<color=magenta>external movement technique</color> that <color=lightblue>[Self-<color=yellow>retreats</color>, self-<color=yellow>banishes</color> and transfer <<Soul Lantern>>]
//                   "</color> on you\n\n 
//                   "<color=lime>'Soul Cleansing'</color> removes all buffs that grants you denyings and removes any denying state on you. This also increases your Vulnerability by 5
//            case FMSkill.ThreshE:
//                return new Main.Info("Flay",
//            ",
//If you're holding the <<Chain Scythe>>, uses an <color=magenta>armed melee attack</color> that <color=lightblue>[Applies <color=lime>'Chain Scythe Reaping'</color>. Deals 
//<color=orange>20</color> <color=red>slashing</color> damage to the  <color=cyan>selected target</color>]</color>\n
//If you're holding the <<Soul Lantern>>, uses an <color=magenta>harmful magic ability</color> that <color=lightblue>[Applies <color=lime>'Soul Lantern Reaping'</color>. Deals 
//<color=orange>5</color> <color=red>soul</color> damage per Soul stored in the <<Soul Lantern>> to the <color=cyan>selected target</color>]</color>\n\n
//<color=lime>'Chain Scythe Reaping'</color> reacts to targeting you, dealing <color=orange>20</color> <color=red>slashing</color> and <color=yellow>Hurling</color>\n
//<color=lime>'Soul Lantern Reaping'</color> reacts to targeting you, dealing <color=orange>5</color> <color=red>soul</color> damage per Soul stored in the <<Soul Lantern>> and 
//<color=yellow>Fearing</color>\n\n
//If you're holding both, these actions also <color=yellow>dazes</color> the <color=cyan>selected target</color>
//            case FMSkill.ThreshE1:
//                return new Main.Info("Chain Call",
//            ",
//                   "Uses an <color=magenta>external movement technique</color> that <color=lightblue>[Redirects all actions from the <<Chain Scythe>> holder to the caster and steals <<Chain Scythe>>
//                   " from him/her]</color>\n
//                   "Uses an <color=magenta>harmless magic ability</color> that <color=lightblue>[Redirects all actions from the <<Soul Lantern>> holder to the caster and steals <<Soul Lantern>>
//                   " from him/her]</color>
//            case FMSkill.ThreshR:
//                return new Main.Info("The Box",
//            ",
//Uses a <color=magenta>harmful magic ability</color> that <color=lightblue>[Stablishes a <color=lime>|Soul Box|</color>]</color>\n\n
//<color=lime>|Soul Box|</color> <color=yellow>Isolates</color> and counters movement techniques dealing <color=orange>5</color> <color=red>soul</color> damage per Soul stored in 
//the <<Soul Lantern>> and <color=yellow>exhausting</color> for 2 turns
//            case FMSkill.YugiQ:
//                return new Main.Info("Dark Magician",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Spawns a <color=lime>{Dark Magician}</color> and turns him into the caster's Guardian]</color>\n\n
//<color=lime>{Dark Magician}</color> has 21 Life points and uses a <color=magenta>harmful magic ability</color> that <color=lightblue>[Deals <color=orange>25</color> 
//<color=red>shadow</color> damage]</color>
//            case FMSkill.YugiQ1:
//                return new Main.Info("Summoned Skull",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Spawns a <color=lime>{Summoned Skull}</color>]</color>\n\n
//<color=lime>{Summoned Skull}</color> has 12 Life points and uses an <color=magenta>unarmed melee attack</color> that <color=lightblue>[Deals <color=orange>25</color> 
//<color=red>shadow</color> damage]</color>
//            case FMSkill.YugiQ2:
//                return new Main.Info("Celtic Guardian",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Spawns a <color=lime>{Celtic Guardian}</color>]</color>\n\n
//<color=lime>{Celtic Guardian}</color> has 12 Life points and uses an <color=magenta>armed melee attack</color> that <color=lightblue>[Deals <color=orange>14</color> 
//<color=red>slashing</color> damage]</color>
//            case FMSkill.YugiQ3:
//                return new Main.Info("Curse of Dragon",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Spawns a <color=lime>{Curse of Dragon}</color>]</color>\n\n
//<color=lime>{Curse of Dragon}</color> has 15 Life points and uses an <color=magenta>own movement technique</color> that <color=lightblue>[Deals <color=orange>20</color> 
//<color=red>crushing</color> damage]</color>
//            case FMSkill.YugiQ4:
//                return new Main.Info("Gaia The Fierce Knight",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Spawns a <color=lime>{Gaia The Fierce Knight}</color>]</color>\n\n
//<color=lime>{Gaia The Fierce Knight}</color> has 21 Life points and uses an <color=magenta>own movement technique</color> that <color=lightblue>[Deals <color=orange>23</color> 
//<color=red>piercing</color> damage]</color>
//            case FMSkill.YugiW:
//                return new Main.Info("Exodia The Forbidden One",
//            ",
//If all your acts ([Q];[W];[E];[R]) are \"Exodia The Fobidden One\", uses an <color=magenta>external command technique</color> that <color=lightblue>[Spawns an <color=lime>
//{Exodia The Forbidden One}</color>]</color>\n\n
//<color=lime>{Exodia The Forbidden One}</color> has 100 Life points and uses a <color=magenta>harmful magic ability</color> that <color=lightblue>[Instantly kills all enemies]
//</color>
//            case FMSkill.YugiW1:
//                return new Main.Info("Giant Soldier of Stone",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Spawns a <color=lime>{Giant Soldier of Stone}</color> and turns him into the target's Guardian]
//</color>\n\n
//<color=lime>{Giant Soldier of Stone}</color> has 20 Life points and has no action but counters attacks and movement techniques dealing <color=orange>13</color> 
//<color=red>slashing</color> damage
//            case FMSkill.YugiW2:
//                return new Main.Info("Mystical Elf",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Spawns a <color=lime>{Mystical Elf}</color> and turns her into the target's Guardian]</color>\n\n
//<color=lime>{Mystical Elf}</color> has 20 Life points and has no action but counters abilities and command techniques dealing <color=orange>8</color> <color=red>arcane</color> 
//damage
//            case FMSkill.YugiW3:
//                return new Main.Info("Yami",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Permanently stablishes <color=lime>|Yami|</color>]</color>\n\n
//<color=lime>|Yami|</color> increases arcane and shadow power by 2 and decreases holy power by 2
//            case FMSkill.YugiW4:
//                return new Main.Info("Change of Heart",
//            ",
//If aiming a minion, uses an <color=magenta>external command technique</color> that <color=lightblue>[Redirects all actions to the <color=cyan>selected target</color>]</color>\n
//If aiming a hero, uses an <color=magenta>external command technique</color> that <color=lightblue>[Changes the act of the target to the <color=cyan>selected act</color>
//]</color>\n\n
//<color=cyan>(1)</color> - Q\n
//<color=cyan>(2)</color> - W\n
//<color=cyan>(3)</color> - E\n
//<color=cyan>(4)</color> - R
//            case FMSkill.YugiE:
//                return new Main.Info("Monster Reborn",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Spawns the <color=cyan>selected minion</color> that died this game]</color>
//            case FMSkill.YugiE1:
//                return new Main.Info("Dark Hole",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Stablishes a <color=lime>|Dark Hole|</color>]</color>\n\n
//<color=lime>|Dark Hole|</color> kills all minions at the end of the turn
//            case FMSkill.YugiE2:
//                return new Main.Info("Swords of Revealing Light",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Permanently stablishes a <color=lime>|Swords of Revealing Light|</color> with 3 charges]
//</color>\n\n
//<color=lime>|Swords of Revealing Light|</color> and removes <color=yellow>hidden</color> states, all buffs that <color=yellow>hides</color> and counters 
//<color=magenta>attacks</color> by consuming a charge
//            case FMSkill.YugiE3:
//                return new Main.Info("Dian Keto the Cure Master",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Heals <color=orange>20</color> <color=red>(arcane)</color> Life points]</color>
//            case FMSkill.YugiE4:
//                return new Main.Info("Card Destruction",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Permanently replaces the <color=cyan>selected act</color> with a random skill]</color>\n\n
//<color=cyan>(1)</color> - Q\n
//<color=cyan>(2)</color> - W\n
//<color=cyan>(3)</color> - E\n
//<color=cyan>(4)</color> - R
//            case FMSkill.YugiR:
//                return new Main.Info("Trap Hole",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Permanently applies <color=lime>'Trap Hole'</color>]</color>\n\n
//<color=lime>'Trap Hole'</color> is secret. It is consumed when you spawn a minion, to destroy the spawned minion
//            case FMSkill.YugiR1:
//                return new Main.Info("Reverse Trap",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Permanently applies <color=lime>'Reverse Trap'</color>]</color>\n\n
//<color=lime>'Reverse Trap'</color> is secret. It is consumed when you receive a modifier buff, to invert the effect of the buff
//            case FMSkill.YugiR2:
//                return new Main.Info("Waboku",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Permanently applies <color=lime>'Waboku'</color>]</color>\n\n
//<color=lime>'Waboku'</color> is secret. This decreases all damage taken to 0. At the end of the turn, this ends if it has decreased any damage taken
//            case FMSkill.YugiR3:
//                return new Main.Info("Fissure",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Stablishes a <color=lime>|Fissure|</color>]</color>\n\n
//<color=lime>|Fissure|</color> reacts to any damage projected, storing the amount and its caster. At the end of the turn, it stores all characters with 0 projected damage and 
//instantly kills the character with lowest total projected damage. It will use random selection to break a tie
//            case FMSkill.YugiR4:
//                return new Main.Info("Polymerization",
//            ",
//Uses an <color=magenta>external command technique</color> that <color=lightblue>[Applies <color=lime>'Fusion'</color> storing the <color=cyan>selected minion</color>]</color>\n\n
//<color=lime>'Fusion'</color> gives you all the stored minion's status as additional status. It also makes you do the stored minion's action against your aim at the end of
//each turn
//            case FMSkill.TestielQ:
//                return new Main.Info("Testing Attack",
//            ",
//Uses an <color=magenta>armed melee attack</color> that <color=lightblue>[Deals <color=orange>10</color> <color=red>slashing</color> damage]</color>
//            case FMSkill.TestielW:
//                return new Main.Info("Testing Magic",
//            ",
//Uses a <color=magenta>harmless magic ability</color> that <color=lightblue>[Heals <color=orange>10</color> <color=red>(holy)</color> Life points]</color>
//            case FMSkill.TestielE:
//                return new Main.Info("Testing Protection/Denial",
//            ",
//Uses an <color=magenta>own command technique</color> that <color=lightblue>[<color=yellow>Disarms</color> for 2 turns]</color>
//            case FMSkill.TestielR:
//                return new Main.Info("Testing Resources",
//            ",
//Uses a <color=magenta>harmless morphing ability</color> that <color=lightblue>[Self-gives a <color=lime><Testing Item></color>]</color>\n\n
//<color=lime><Testing Item></color> increases your slashing power by 1
//            default:
//                return new Main.Info("Default",
//The Standard Pattern",
//-.-.-.-.-.-.-.-.-.-.-.-.-.-.-.-.-.-.-.-.-.-
//        }
//    }

//    public Main.Info getInfo(FMMinion minion)
//    {
//        switch (minion)
//        {
//            case FMMinion.Empty:
//                return new Main.Info("Empty", "The thing in your heart", "...
//            case FMMinion.Testling:
//                return new Main.Info("Testling",
//            Testiel's Minion",
//This minion tested everything minions needed to come to life.
//            default:
//                return new Main.Info("Empty", "The thing in your heart", "...
//        }
//    }
//    public Sprite getSprite(FMBuff buff)
//    {
//        switch (buff)
//        {
//            case FMBuff.TestielSCurse:               return marioR2Sprite;
//            case FMBuff.TestielSBlessing:            return marioR3Sprite;
//            case FMBuff.Chitinous_Plating:           return mutationPlatingSprite;
//            case FMBuff.Growth_Hormone:              return mutationGrowthSprite;
//            case FMBuff.Symbiote:                    return mutationSymbioteSprite;
//            case FMBuff.Metabolic_Boost:             return mutationMetabolicSprite;
//            case FMBuff.Hypothalamus_Bulk_Up:        return mutationHypothaSprite;
//            case FMBuff.Pupillary_Response:          return mutationEyesSprite;
//            case FMBuff.Adaptative_Plating:          return mutationAdaptativeSprite;
//            case FMBuff.Tissue_Assimilation:         return mutationTissueSprite;
//            case FMBuff.Regenerative_Acid:           return mutationAcidSprite;
//            case FMBuff.Muscular_Augments:           return mutationMuscSprite;
//            case FMBuff.Incoming_Evolution:          return incEvolutionSprite;
//            case FMBuff.Biomass:                     return abathurT1Sprite;
//            case FMBuff.Biomass_Absorption:          return abathurTSprite;
//            case FMBuff.Demons_Bite_Assault:         return demonHunter0Sprite;
//            case FMBuff.Felfire_Trail:               return demonHunter1Sprite;
//            case FMBuff.Fel_Interception:            return illidanWSprite;
//            case FMBuff.Blade_Dance:                 return demonHunter3Sprite;
//            case FMBuff.Evasion:                     return illidanESprite;
//            case FMBuff.Mana_Burn:                   return demonHunter5Sprite;
//            case FMBuff.Glide:                       return demoicEmp1Sprite;
//            case FMBuff.Blur:                        return demoicEmp2Sprite;
//            case FMBuff.Immolation:                  return demoicEmp3Sprite;
//            case FMBuff.Spectral_Sight:              return demoicEmp4Sprite;
//            case FMBuff.Vengeful_Retreat:            return demoicEmp5Sprite;
//            case FMBuff.Chaos_Blades:                return demoicEmp6Sprite;
//            case FMBuff.Demonic_Wards:               return demoicEmp7Sprite;
//            case FMBuff.Demon_Spikes:                return demoicEmp8Sprite;
//            case FMBuff.Demonic_Infusion:            return demoicEmp9Sprite;
//            case FMBuff.Demonic_Corruption:          return illidanRSprite;
//            case FMBuff.DNA_Sequence:                return DNASprite;
//            case FMBuff.Exposed_Flesh:               return aberrationExposedSprite;
//            case FMBuff.Unstrechable_Skin:           return aberrationUnstrechSprite;
//            case FMBuff.Atrophied_Legs:              return aberrationAtrophiedSprite;
//            case FMBuff.Pulsating_Acid_Sacs:         return aberrationSacsSprite;
//            case FMBuff.Open_Jaws:                   return aberrationOpenSprite;
//            case FMBuff.Body_Heat_Up:                return bodyHeatUpSprite;
//            case FMBuff.Body_Cooling:                return bodyHeatDownSprite;
//            case FMBuff.Mydriasis:                   return mydriasisSprite;
//            case FMBuff.Myosis:                      return myosisSprite;
//            case FMBuff.Swarm_Zerg_Plating:          return zPhyPlatingSprite;
//            case FMBuff.Hybrid_Zerg_Plating:         return zElePlatingSprite;
//            case FMBuff.Infested_Zerg_Plating:       return zMysPlatingSprite;
//            case FMBuff.Primal_Zerg_Plating:         return zSenPlatingSprite;
//            case FMBuff.Acid_Regeneration:           return mutationAcidSprite;
//            default: return emptySprite;
//        }
//    }

//    public Sprite getSprite(FMBarrier Barrier)
//    {
//        switch (Barrier)
//        {
//            case FMBarrier.TestingWard:               return abathurESprite;
//            case FMBarrier.Ancillary_Carapace:        return mutationCarapaceSprite;
//            case FMBarrier.Symbiotes_Spittle:         return symbSpitSprite;
//            case FMBarrier.Evolution_Chrysallis:      return abathurESprite;
//            case FMBarrier.Corrosive_Acid_Sac:        return aberrationSacsSprite;
//            default: return emptySprite;
//        }
//    }
//    public int getDecisionBounds(FMSkill skill)
//    {
//        switch (skill)
//        {
//            case FMSkill.AbathurQ:
//                return -2;
//            case FMSkill.AbathurW:
//                return 10;
//            case FMSkill.IllidanQ:
//                return 4;
//            case FMSkill.IllidanW:
//                return 3;
//            case FMSkill.IllidanE:
//                return 4;
//            case FMSkill.IllidanR:
//                return 10;
//            default:
//                return 0;
//        }
//    }




//    public Action[] getTraitActions(Hero hero, List<Hero> allies, List<Hero> enemies)
//    {
//        List<Action> actions = new List<Action>();
//        GameObject action = (GameObject)Instantiate(Resources.Load("Prefabs/Action"));
//        Action firstAction = action.GetComponent<Action>();

//        firstAction.caster = hero;
//        firstAction.target = hero;
//        firstAction.denied = false;
//        firstAction.sprite = emptySprite;
//        int[] clas = { 0, 0, 0 };
//        firstAction.classifications = clas;

//        List<Effect> fxList = new List<Effect>();
//        firstAction.effects = fxList;
//        actions.Add(firstAction);

//        switch(hero.trait)
//        {
//            case FMTrait.AbathurT:
//                firstAction.priority = 5000;
//                firstAction.info = new Main.Info("Biomass Gathering", "", "
//                clas[0] = (int)Main.AbilityType.Harmless;
//                clas[1] = (int)Main.AbilityClass.Morphing;
//                clas[2] = (int)Main.ActionClass.Ability;
//                firstAction.sprite = abathurTSprite;
//                foreach (Hero ally in allies)
//                {

//                    createEffect(Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.Biomass_Absorption,
//                                0, 0, 1,
//                                firstAction.priority,
//                                hero,
//                                ally,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);
//                }
//                break;
//            case FMTrait.IllidanT:
//                firstAction.priority = 4000;
//                firstAction.info = new Main.Info("Warglaives of Azzinoth", "", "
//                clas[0] = (int)Main.TechniqueType.Own;
//                clas[1] = (int)Main.TechniqueClass.Command;
//                clas[2] = (int)Main.ActionClass.Technique;
//                firstAction.sprite = illidanTSprite;

//                createEffect(   Main.EffectType.Item,
//                                Main.EffectClass.Instant,
//                                (int)FMItem.WarglaiveOfAzzinoth,
//                                0, 0, 1,
//                                firstAction.priority,
//                                hero,
//                                hero,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);
//                createEffect(   Main.EffectType.Item,
//                                Main.EffectClass.Instant,
//                                (int)FMItem.WarglaiveOfAzzinoth,
//                                0, 0, 1,
//                                firstAction.priority,
//                                hero,
//                                hero,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);
//                break;
//            default:
//                firstAction.priority = 1000;
//                firstAction.info = new Main.Info("Default Trait", "", "
//                clas[0] = (int)Main.AttackType.Unarmed;
//                clas[1] = (int)Main.AttackClass.Melee;
//                clas[2] = (int)Main.ActionClass.Attack;
//                firstAction.sprite = emptySprite;

//                createEffect(   Main.EffectType.Damage,
//                                Main.EffectClass.Instant,
//                                (int)Main.Force.Slashing,
//                                0, 0, 10,
//                                firstAction.priority,
//                                hero,
//                                hero,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);
//                break;
//        }

//        action.name = firstAction.Name;
//        return actions.ToArray();
//    }

//    public Action[] getHeroActions(FMSkill skill, Character target, Hero caster, int decision)
//    {
//        List<Action> actions = new List<Action>();
//        GameObject action = (GameObject)Instantiate(Resources.Load("Prefabs/Action"));
//        Action firstAction = action.GetComponent<Action>();

//        firstAction.caster = caster;
//        firstAction.target = target;
//        firstAction.denied = false;
//        firstAction.sprite = emptySprite;
//        int[] clas = { 0, 0, 0 };
//        firstAction.classifications = clas;

//        List<Effect> fxList = new List<Effect>();
//        firstAction.effects = fxList;
//        actions.Add(firstAction);

//        switch (skill)
//        {
//            case FMSkill.AbathurQ:
//                firstAction.priority = 1000;
//                //firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;
//                Buff DNASeq = caster.getBuff(FMBuff.DNA_Sequence);
//                if (decision <= 1)
//                {
//                    firstAction.info = new Main.Info("Sequence Extraction", "", "
//                    clas[0] = (int)Main.AttackType.Unarmed;
//                    clas[1] = (int)Main.AttackClass.Melee;
//                    clas[2] = (int)Main.ActionClass.Attack;
//                    firstAction.sprite = abathurQSprite;

//                    if (DNASeq == null)
//                        createEffect(Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.DNA_Sequence,
//                                0, 0, 0,
//                                firstAction.priority + 10,
//                                caster,
//                                caster,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);

//                    createEffect(Main.EffectType.Damage,
//                                Main.EffectClass.Instant,
//                                (int)Main.Force.Piercing,
//                                0, 0, 10,
//                                firstAction.priority,
//                                caster,
//                                target,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);

//                    createEffect(Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.MostRecent,
//                                0, 0, 1000001,
//                                firstAction.priority - 10,
//                                caster,
//                                target,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);
//                }
//                else
//                {
//                    firstAction.info = new Main.Info("Sequence Implementation", "", "
//                    clas[0] = (int)Main.AbilityType.Harmless;
//                    clas[1] = (int)Main.AbilityClass.Morphing;
//                    clas[2] = (int)Main.ActionClass.Ability;
//                    firstAction.sprite = seqImplemSprite;
//                    Element storedDNASeq = (Element)DNASeq.storage[decision - 2];

//                    createEffect(   Main.EffectType.Damage,
//                                    Main.EffectClass.Instant,
//                                    (int)Main.Force.Organic,
//                                    0, 0, 10,
//                                    firstAction.priority,
//                                    caster,
//                                    target,
//                                    firstAction,
//                                    new Main.Info("", "", ""),
//                                    fxList, action.transform);

//                    createEffect(   Main.EffectType.Buff,
//                                    Main.EffectClass.Instant,
//                                    storedDNASeq.getID(),
//                                    0, 0, storedDNASeq.duration,
//                                    firstAction.priority,
//                                    caster,
//                                    target,
//                                    firstAction,
//                                    new Main.Info("", "", ""),
//                                    fxList, action.transform);
//                }
//                break;
//            case FMSkill.AbathurW:
//                firstAction.info = new Main.Info("Mutation Weaving", "", "
//                firstAction.priority = 1000;
//                //firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;
//                clas[0] = (int)Main.AbilityType.Harmless;
//                clas[1] = (int)Main.AbilityClass.Morphing;
//                clas[2] = (int)Main.ActionClass.Ability;
//                firstAction.sprite = abathurWSprite;

//                Buff DNASequ = caster.getBuff(FMBuff.DNA_Sequence);
//                if (DNASequ == null)
//                    createEffect(Main.EffectType.Buff,
//                            Main.EffectClass.Instant,
//                            (int)FMBuff.DNA_Sequence,
//                            0, 0, 0,
//                            firstAction.priority + 10,
//                            caster,
//                            caster,
//                            firstAction,
//                            new Main.Info("", "", ""),
//                            fxList, action.transform);

//                createMetaEffect(caster, target, firstAction,
//                    (int)Main.Meta.announcement, 0, 0, 0, firstAction.priority, null);
//                createMetaEffect(caster, target, firstAction,
//                    (int)Main.Meta.requestSource, (int)Main.Request.metaCasterBuff, (int)FMBuff.DNA_Sequence, 0, 9, null);
//                createMetaEffect(caster, target, firstAction,
//                    (int)Main.Meta.storageAdd, (int)Main.Request.MetaSpecialTarget, 0, 0, 8,
//                    getBuff(createEffect(Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.Chitinous_Plating + decision - 1,
//                                0, 0, 1,
//                                firstAction.priority,
//                                caster,
//                                target,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                null, action.transform)));
//                createMetaEffect(caster, target, firstAction,
//                    (int)Main.Meta.requestInt, (int)Main.Request.metaCasterBuff, (int)FMBuff.DNA_Sequence, 0, 7, null);
//                createMetaEffect(caster, target, firstAction,
//                    (int)Main.Meta.sum, (int)Main.Request.DefinedInt, 1, 0, 6, null);
//                createMetaEffect(caster, target, firstAction,
//                    (int)Main.Meta.setCharges, (int)Main.Request.CalculatedInt, 0, 0, 5, null);

//                createEffect(Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.Between,
//                                (int)FMBuff.Exposed_Flesh, (int)FMBuff.Open_Jaws, 1,
//                                firstAction.priority - 10,
//                                caster,
//                                target,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);
//                break;
//            case FMSkill.AbathurE:
//                firstAction.info = new Main.Info("Evolution Shaping", "", "
//                firstAction.priority = 1000;
//                //firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;
//                clas[0] = (int)Main.AbilityType.Harmless;
//                clas[1] = (int)Main.AbilityClass.Morphing;
//                clas[2] = (int)Main.ActionClass.Ability;
//                firstAction.sprite = abathurESprite;

//                createEffect(   Main.EffectType.Barrier,
//                                Main.EffectClass.Instant,
//                                (int)FMBarrier.Evolution_Chrysallis,
//                                0, 0, 9,
//                                firstAction.priority,
//                                caster,
//                                target,
//                                firstAction,
//                                new Main.Info("Evolution Shaping", "", ""),
//                                fxList, action.transform);
//                break;
//            case FMSkill.AbathurR:
//                firstAction.info = new Main.Info("Experimental Larvae", "", "
//                firstAction.priority = 1000;
//                //firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;
//                clas[0] = (int)Main.AbilityType.Harmless;
//                clas[1] = (int)Main.AbilityClass.Morphing;
//                clas[2] = (int)Main.ActionClass.Ability;
//                firstAction.sprite = abathurRSprite;

//                switch (Random.Range(0, 4))
//                {
//                    case 0:
//                        createEffect(Main.EffectType.Minion,
//                                        Main.EffectClass.Instant,
//                                        (int)FMMinion.Failed_Larva,
//                                        0, 0, 0,
//                                        firstAction.priority,
//                                        caster,
//                                        target,
//                                        firstAction,
//                                        new Main.Info("Failed Experiment Larva", "", ""),
//                                        fxList, action.transform);
//                        break;
//                    case 1: case 2: case 3:
//                        createEffect(   Main.EffectType.Minion,
//                                        Main.EffectClass.Instant,
//                                        (int)FMMinion.Healthy_Larva,
//                                        0, 0, 0,
//                                        firstAction.priority,
//                                        caster,
//                                        target,
//                                        firstAction,
//                                        new Main.Info("Successful Experiment Larva", "", ""),
//                                        fxList, action.transform);
//                        break;
//                }
//                break;
//            case FMSkill.IllidanQ:
//                firstAction.info = new Main.Info("The Hunt", "", "
//                firstAction.priority = 350;
//                //firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;
//                clas[0] = (int)Main.TechniqueType.Own;
//                clas[1] = (int)Main.TechniqueClass.Movement;
//                clas[2] = (int)Main.ActionClass.Technique;
//                firstAction.sprite = illidanQSprite;

//                createEffect(   Main.EffectType.Denial,
//                                Main.EffectClass.Instant,
//                                (int)Main.Denial.Hurling,
//                                0, 0, 1,
//                                firstAction.priority,
//                                caster,
//                                target,
//                                firstAction,
//                                new Main.Info("The Hunt Colision", "", ""),
//                                fxList, action.transform);
//                createEffect(   Main.EffectType.Denial,
//                                Main.EffectClass.Instant,
//                                (int)Main.Denial.Hurling,
//                                0, 0, 1,
//                                firstAction.priority,
//                                caster,
//                                caster,
//                                firstAction,
//                                new Main.Info("The Hunt Colision", "", ""),
//                                fxList, action.transform);
//                createEffect(   Main.EffectType.Damage,
//                                Main.EffectClass.Instant,
//                                (int)Main.Force.Shocking,
//                                0, 0, 10 * decision,
//                                firstAction.priority,
//                                caster,
//                                target,
//                                firstAction,
//                                new Main.Info("The Hunt Colision", "", ""),
//                                fxList, action.transform);
//                createEffect(   Main.EffectType.Damage,
//                                Main.EffectClass.Instant,
//                                (int)Main.Force.Shocking,
//                                0, 0, 10 * decision,
//                                firstAction.priority,
//                                caster,
//                                caster,
//                                firstAction,
//                                new Main.Info("The Hunt Colision", "", ""),
//                                fxList, action.transform);
//                createEffect(   Main.EffectType.Denial,
//                                Main.EffectClass.Instant,
//                                (int)Main.Denial.Isolation,
//                                0, 0, decision,
//                                firstAction.priority,
//                                caster,
//                                target,
//                                firstAction,
//                                new Main.Info("The Hunt", "", ""),
//                                fxList, action.transform);
//                createEffect(   Main.EffectType.Denial,
//                                Main.EffectClass.Instant,
//                                (int)Main.Denial.Taunt,
//                                0, 0, decision,
//                                firstAction.priority,
//                                caster,
//                                target,
//                                firstAction,
//                                new Main.Info("The Hunt", "", ""),
//                                fxList, action.transform);

//                GameObject demonsBiteAssaultInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Action"));
//                Action demonsBiteAssault = demonsBiteAssaultInstance.GetComponent<Action>();
//                demonsBiteAssault.name = "Demon Hunting";

//                demonsBiteAssault.caster = caster;
//                demonsBiteAssault.target = target;
//                demonsBiteAssault.denied = false;
//                demonsBiteAssault.classifications[0] = (int)Main.TechniqueType.Own;
//                demonsBiteAssault.classifications[1] = (int)Main.TechniqueClass.Command;
//                demonsBiteAssault.classifications[2] = (int)Main.ActionClass.Technique;
//                demonsBiteAssault.sprite = demonHunter0Sprite;
//                demonsBiteAssault.info = new Main.Info("Demon Hunting", "", "
//                demonsBiteAssault.priority = 250;
//                //demonsBiteAssault.priority += ((int)((demonsBiteAssault.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;

//                List<Effect> demonsBiteAssaultFxList = new List<Effect>();
//                demonsBiteAssault.effects = demonsBiteAssaultFxList;
//                actions.Add(demonsBiteAssault);

//                createEffect(   Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.Demons_Bite_Assault,
//                                0, 0, decision,
//                                demonsBiteAssault.priority,
//                                caster,
//                                caster,
//                                demonsBiteAssault,
//                                new Main.Info("Demon's Bite Assault", "", ""),
//                                demonsBiteAssaultFxList, action.transform);
//                break;
//            case FMSkill.IllidanW:
//                firstAction.info =      new Main.Info("Fel Rush", "", "
//                firstAction.priority =  2000;
//                //firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;
//                clas[0] =       (int)Main.AbilityType.Harmless;
//                clas[1] =       (int)Main.AbilityClass.Magic;
//                clas[2] =       (int)Main.ActionClass.Ability;
//                firstAction.sprite = illidanWSprite;

//                createEffect(   Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.Felfire_Trail,
//                                0, 0, 1,
//                                firstAction.priority,
//                                caster,
//                                target,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);
//                if(caster != target )
//                {
//                    createEffect(Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.Felfire_Trail,
//                                0, 0, 1,
//                                firstAction.priority,
//                                caster,
//                                caster,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);
//                    if (decision == 1)
//                    {
//                        GameObject felInterceptionInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Action"));
//                        Action felInterception = felInterceptionInstance.GetComponent<Action>();
//                        felInterception.name = "Fel Interception";

//                        felInterception.caster = caster;
//                        felInterception.target = target;
//                        felInterception.denied = false;
//                        felInterception.classifications[0] = (int)Main.TechniqueType.Own;
//                        felInterception.classifications[1] = (int)Main.TechniqueClass.Movement;
//                        felInterception.classifications[2] = (int)Main.ActionClass.Technique;
//                        felInterception.sprite = illidanWSprite;
//                        felInterception.info = new Main.Info("Fel Interception", "", "
//                        felInterception.priority = 2250;
//                        //felInterception.priority += ((int)((felInterception.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;

//                        List<Effect> felInterceptionFxList = new List<Effect>();
//                        felInterception.effects = felInterceptionFxList;
//                        actions.Add(felInterception);

//                        createEffect(Main.EffectType.Buff,
//                                    Main.EffectClass.Instant,
//                                    (int)FMBuff.Fel_Interception,
//                                    0, 0, 1,
//                                    felInterception.priority,
//                                    caster,
//                                    target,
//                                    felInterception,
//                                    new Main.Info("Fel Interception", "", ""),
//                                    felInterceptionFxList, felInterception.transform);
//                    }
//                    else if (decision == 2)
//                    {
//                        GameObject sweepingStrikeInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Action"));
//                        Action sweepingStrike = sweepingStrikeInstance.GetComponent<Action>();
//                        sweepingStrike.name = "Sweeping Strike";

//                        sweepingStrike.caster = caster;
//                        sweepingStrike.target = target;
//                        sweepingStrike.denied = false;
//                        sweepingStrike.classifications[0] = (int)Main.AttackType.Armed ;
//                        sweepingStrike.classifications[1] = (int)Main.AttackClass.Melee;
//                        sweepingStrike.classifications[2] = (int)Main.ActionClass.Attack;
//                        sweepingStrike.sprite = demonHunter2Sprite;
//                        sweepingStrike.info = new Main.Info("Sweeping Strike", "", "
//                        sweepingStrike.priority = 2250;
//                        //sweepingStrike.priority += ((int)((sweepingStrike.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;

//                        List<Effect> sweepingStrikeFxList = new List<Effect>();
//                        sweepingStrike.effects = sweepingStrikeFxList;
//                        actions.Add(sweepingStrike);

//                        createEffect(Main.EffectType.Damage,
//                                    Main.EffectClass.Instant,
//                                    (int)Main.Force.Slashing,
//                                    0, 0, 10,
//                                    sweepingStrike.priority,
//                                    caster,
//                                    target,
//                                    sweepingStrike,
//                                    new Main.Info("Sweeping Strike", "", ""),
//                                    sweepingStrikeFxList, sweepingStrike.transform);
//                    }
//                    else if (decision == 3)
//                    {
//                        GameObject bladeDanceInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Action"));
//                        Action bladeDance = bladeDanceInstance.GetComponent<Action>();
//                        bladeDance.name = "Blade Dance";

//                        bladeDance.caster = caster;
//                        bladeDance.target = target;
//                        bladeDance.denied = false;
//                        bladeDance.classifications[0] = (int)Main.TechniqueType.Own;
//                        bladeDance.classifications[1] = (int)Main.TechniqueClass.Movement;
//                        bladeDance.classifications[2] = (int)Main.ActionClass.Technique;
//                        bladeDance.sprite = demonHunter3Sprite;
//                        bladeDance.info = new Main.Info("Blade Dance", "", "
//                        bladeDance.priority = 2250;
//                        //bladeDance.priority += ((int)((bladeDance.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;

//                        List<Effect> bladeDanceFxList = new List<Effect>();
//                        bladeDance.effects = bladeDanceFxList;
//                        actions.Add(bladeDance);

//                        createEffect(Main.EffectType.Buff,
//                                    Main.EffectClass.Instant,
//                                    (int)FMBuff.Blade_Dance,
//                                    0, 0, 1,
//                                    bladeDance.priority,
//                                    caster,
//                                    caster,
//                                    bladeDance,
//                                    new Main.Info("Blade Dance", "", ""),
//                                    bladeDanceFxList, bladeDance.transform);
//                        createEffect(Main.EffectType.Protection,
//                                    Main.EffectClass.Instant,
//                                    (int)Main.Protection.Retreat,
//                                    0, 0, 1,
//                                    bladeDance.priority,
//                                    caster,
//                                    caster,
//                                    bladeDance,
//                                    new Main.Info("Blade Dance", "", ""),
//                                    bladeDanceFxList, bladeDance.transform);
//                    }
//                }
//                break;
//            case FMSkill.IllidanE:
//                firstAction.info = new Main.Info("Combat Readiness", "", "
//                firstAction.priority = 15000;
//                //firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;
//                clas[0] = (int)Main.TechniqueType.Own;
//                clas[1] = (int)Main.TechniqueClass.Movement;
//                clas[2] = (int)Main.ActionClass.Technique;
//                firstAction.sprite = illidanESprite;

//                createEffect(   Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.Evasion,
//                                0, decision-1, 2,
//                                firstAction.priority,
//                                caster,
//                                caster,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);

//                GameObject consumeMagicInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Action"));
//                Action consumeMagic = consumeMagicInstance.GetComponent<Action>();
//                consumeMagic.name = "Consume Magic";

//                consumeMagic.caster = caster;
//                consumeMagic.target = target;
//                consumeMagic.denied = false;
//                consumeMagic.classifications[0] = (int)Main.AbilityType.Harmful;
//                consumeMagic.classifications[1] = (int)Main.AbilityClass.Magic;
//                consumeMagic.classifications[2] = (int)Main.ActionClass.Ability;
//                consumeMagic.sprite = demonHunter4Sprite;
//                consumeMagic.info = new Main.Info("Consume Magic", "", "
//                consumeMagic.priority = 1250;
//                //consumeMagic.priority += ((int)((consumeMagic.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;

//                List<Effect> consumeMagicFxList = new List<Effect>();
//                consumeMagic.effects = consumeMagicFxList;
//                actions.Add(consumeMagic);

//                createEffect(   Main.EffectType.Denial,
//                                Main.EffectClass.Instant,
//                                (int)Main.Denial.Silence,
//                                0, 0, 1,
//                                consumeMagic.priority,
//                                caster,
//                                target,
//                                consumeMagic,
//                                new Main.Info("", "", ""),
//                                consumeMagicFxList, consumeMagic.transform);
//                createEffect(   Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.Mana_Burn,
//                                0, 0, 2,
//                                consumeMagic.priority,
//                                caster,
//                                target,
//                                consumeMagic,
//                                new Main.Info("", "", ""),
//                                consumeMagicFxList, consumeMagic.transform);
//                break;
//            case FMSkill.IllidanR:
//                firstAction.info = new Main.Info("Demonic Power", "", "
//                firstAction.priority = 1000;
//                //firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;

//                if ( decision == 10 )
//                {
//                    clas[0] = (int)Main.AbilityType.Harmless;
//                    clas[1] = (int)Main.AbilityClass.Morphing;
//                    clas[2] = (int)Main.ActionClass.Ability;
//                    firstAction.sprite = demoicEmp10Sprite;

//                    createEffect(   Main.EffectType.Protection,
//                                    Main.EffectClass.Instant,
//                                    (int)Main.Protection.Hostility,
//                                    0, 0, caster.numOfChargesFrom(FMBuff.Demonic_Corruption),
//                                    firstAction.priority,
//                                    caster,
//                                    caster,
//                                    firstAction,
//                                    new Main.Info("Metamorphosis", "", ""),
//                                    fxList, action.transform);
//                    createEffect(   Main.EffectType.Buff,
//                                    Main.EffectClass.Instant,
//                                    (int)FMBuff.Demonic_Corruption,
//                                    0, 0, 1000000,
//                                    firstAction.priority,
//                                    caster,
//                                    caster,
//                                    firstAction,
//                                    new Main.Info("Metamorphosis", "", ""),
//                                    fxList, action.transform);
//                }
//                else
//                {
//                    clas[0] = (int)Main.AbilityType.Harmless;
//                    clas[1] = (int)Main.AbilityClass.Magic;
//                    clas[2] = (int)Main.ActionClass.Ability;
//                    firstAction.sprite = illidanRSprite;

//                    createEffect(   Main.EffectType.Buff,
//                                    Main.EffectClass.Instant,
//                                    (int)FMBuff.Demonic_Corruption,
//                                    0, 0, 1,
//                                    firstAction.priority,
//                                    caster,
//                                    caster,
//                                    firstAction,
//                                    new Main.Info("Demonic Corruption", "", ""),
//                                    fxList, action.transform);
//                    createEffect(   Main.EffectType.Buff,
//                                    Main.EffectClass.Instant,
//                                    (int)FMBuff.Glide + decision - 1,
//                                    0, 0, 1,
//                                    firstAction.priority,
//                                    caster,
//                                    caster,
//                                    firstAction,
//                                    new Main.Info("Selected Demonic Power", "", ""),
//                                    fxList, action.transform);
//                }
//                break;
//            //case FMSkill.TestielQ:
//            //    firstAction.info =      new Main.Info("Testing attack", "", "
//            //    firstAction.priority =  1000;
//            //    firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;
//            //    clas[0] =       (int)Main.AttackType.Armed;
//            //    clas[1] =       (int)Main.AttackClass.Melee;
//            //    clas[2] =       (int)Main.ActionClass.Attack;

//            //    createEffect(   Main.EffectType.Damage,
//            //                    Main.EffectClass.Instant,
//            //                    (int)Main.Force.Slashing,
//            //                    0, 0, 10,
//            //                    firstAction.priority,
//            //                    caster,
//            //                    target,
//            //                    firstAction,
//            //                    new Main.Info("", "", ""),
//            //                    fxList, action.transform);


//            //    firstAction.sprite = pikachuESprite;
//            //    break;
//            //case FMSkill.TestielW:
//            //    firstAction.info =      new Main.Info("Testing Magic", "", "
//            //    firstAction.priority =  800;
//            //    firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;
//            //    clas[0] =       (int)Main.AbilityType.Harmful;
//            //    clas[1] =       (int)Main.AbilityClass.Magic;
//            //    clas[2] =       (int)Main.ActionClass.Ability;

//            //    createEffect(   Main.EffectType.Damage,
//            //                    Main.EffectClass.Instant,
//            //                    (int)Main.Force.Holy,
//            //                    0, 0, 10,
//            //                    firstAction.priority,
//            //                    caster,
//            //                    target,
//            //                    firstAction,
//            //                    new Main.Info("'Testiel's Curse'", "", ""),
//            //                    fxList, action.transform);

//            //    createEffect(   Main.EffectType.Denial,
//            //                    Main.EffectClass.Instant,
//            //                    (int)Main.Denial.Disarm,
//            //                    0, 0, 10,
//            //                    firstAction.priority,
//            //                    caster,
//            //                    target,
//            //                    firstAction,
//            //                    new Main.Info("'Testiel's Disarm'", "", ""),
//            //                    fxList, action.transform);

//            //    firstAction.sprite = yugiE2Sprite;
//            //    break;
//            //case FMSkill.TestielE:
//            //    firstAction.info = new Main.Info("Testing new Denials", "", "
//            //    firstAction.priority = 3000;
//            //    firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;
//            //    clas[0] =       (int)Main.TechniqueType.Own;
//            //    clas[1] =       (int)Main.TechniqueClass.Command;
//            //    clas[2] =       (int)Main.ActionClass.Technique;

//            //    createEffect(   Main.EffectType.Protection,
//            //                    Main.EffectClass.Instant,
//            //                    (int)Main.Denial.Sabotage,
//            //                    0, 0, 1,
//            //                    firstAction.priority,
//            //                    caster,
//            //                    target,
//            //                    firstAction,
//            //                    new Main.Info("<Uargreivi óf Azinotchy>", "", ""),
//            //                    fxList, action.transform);
//            //    createEffect(   Main.EffectType.Protection,
//            //                    Main.EffectClass.Instant,
//            //                    (int)Main.Denial.Fear,
//            //                    0, 0, 1,
//            //                    firstAction.priority,
//            //                    caster,
//            //                    target,
//            //                    firstAction,
//            //                    new Main.Info("<Uargreivi óf Azinotchy>", "", ""),
//            //                    fxList, action.transform);

//            //    firstAction.sprite = illidanRSprite;
//            //    break;
//            //case FMSkill.TestielR:
//            //    firstAction.info =      new Main.Info("Testing Fields", "", "
//            //    firstAction.priority =  1200;
//            //    firstAction.priority += ((int)((firstAction.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;
//            //    clas[0] =       (int)Main.TechniqueType.External;
//            //    clas[1] =       (int)Main.TechniqueClass.Command;
//            //    clas[2] =       (int)Main.ActionClass.Technique;

//            //    createEffect(   Main.EffectType.Field,
//            //                    Main.EffectClass.Instant,
//            //                    (int)FMField.TestRoom,
//            //                    0, 0, 10,
//            //                    firstAction.priority,
//            //                    caster,
//            //                    target,
//            //                    firstAction,
//            //                    new Main.Info("|Test Room|", "", ""),
//            //                    fxList, action.transform);

//            //    firstAction.sprite =    kratosESprite;
//            //    break;
//            default:
//                string defaultActionName = getInfo(skill).tittle + "";
//                firstAction.info = new Main.Info(defaultActionName, "", "
//                firstAction.priority = 1000;
//                clas[0] = (int)Main.AttackType.Unarmed;
//                clas[1] = (int)Main.AttackClass.Melee;
//                clas[2] = (int)Main.ActionClass.Attack;

//                createEffect(   Main.EffectType.Damage,
//                                Main.EffectClass.Instant,
//                                (int)Main.Force.Slashing,
//                                0, 0, 10,
//                                firstAction.priority,
//                                caster,
//                                target,
//                                firstAction,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);


//                firstAction.sprite = getSprite(skill);
//                break;
//        }
//        action.name = firstAction.Name;
//        return actions.ToArray();
//    }

//    public Minion getMinion(Effect effect)
//    {
//        if (effect.id == (int)FMMinion.Random)
//        {
//            effect.id = Random.Range((int)FMMinion.Beggining + 1, (int)FMMinion.Ending);
//        }
//        else if (effect.id == (int)FMMinion.Between)
//        {
//            effect.id = Random.Range(effect.specialId, effect.extraId + 1);
//        }

//        GameObject minionInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Minion"));
//        Minion minion = minionInstance.GetComponent<Minion>();

//        minion.ID =         (FMMinion)effect.id;
//        minion.master =     effect.caster;
//        minion.aim =        effect.target;
//        //minion.action =     null;
//        //minion.controler =  null;

//        //minion.status[(int)Main.Status.Minimum_Life] =   0;
//        //minion.status[(int)Main.Status.Speed] =         0;
//        //minion.status[(int)Main.Status.Vulnerability] = 0;

//        GameObject actionInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Action"));
//        Action action = actionInstance.GetComponent<Action>();
//        actionInstance.name = (FMMinion)effect.id + "'s Action";

//        action.caster = minion;
//        action.target = effect.target;
//        action.denied = false;
//        action.sprite = emptySprite;
//        int[] clas = { 0, 0, 0 };
//        action.classifications = clas;

//        List<Effect> fxList = new List<Effect>();
//        action.effects = fxList;

//        minion.action = action;
//        action.transform.SetParent(minion.transform);

//        switch (effect.id)
//        {
//            case (int)FMMinion.Testling:
//                minion.status[(int)Main.Status.Maximum_Life] = 10;

//                action.info = new Main.Info("Testling Tackle", "", "
//                action.priority = 500;
//                clas[0] = (int)Main.AttackType.Armed;
//                clas[1] = (int)Main.AttackClass.Melee;
//                clas[2] = (int)Main.ActionClass.Attack;

//                createEffect(   Main.EffectType.Damage,
//                                Main.EffectClass.Instant,
//                                (int)Main.Force.Slashing,
//                                0, 0, 500,
//                                action.priority,
//                                minion,
//                                action.target,
//                                action,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);

//                action.sprite = threshQSprite;
//                break;

//            case (int)FMMinion.Failed_Larva:
//                minion.status[(int)Main.Status.Maximum_Life] = 5;

//                action.info = new Main.Info("Painful Crawling", "", "
//                action.priority = 200;
//                clas[0] = (int)Main.TechniqueType.Own;
//                clas[1] = (int)Main.TechniqueClass.Movement;
//                clas[2] = (int)Main.ActionClass.Technique;

//                createEffect(   Main.EffectType.Damage,
//                                Main.EffectClass.Instant,
//                                (int)Main.Force.Organic,
//                                0, 0, 2,
//                                action.priority,
//                                minion,
//                                minion,
//                                action,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);

//                createEffect(   Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.Incoming_Evolution,
//                                0, 0, 1,
//                                action.priority - 1,
//                                minion,
//                                minion,
//                                action,
//                                new Main.Info("Incoming Evolution", "", ""),
//                                fxList, action.transform).chance = 25;

//                action.sprite = failedLarvaSprite;
//                break;

//            case (int)FMMinion.Healthy_Larva:
//                minion.status[(int)Main.Status.Maximum_Life] = 5;
//                for(int i = 0; i < (int)Main.Force.End; i++ )
//                    minion.resistance[i] = 10;

//                action.info = new Main.Info("Feeding", "", "
//                action.priority = 200;
//                clas[0] = (int)Main.TechniqueType.Own;
//                clas[1] = (int)Main.TechniqueClass.Command;
//                clas[2] = (int)Main.ActionClass.Technique;

//                createEffect(   Main.EffectType.Status,
//                                Main.EffectClass.Instant,
//                                (int)Main.Status.Maximum_Life,
//                                0, 0, 2,
//                                action.priority,
//                                minion,
//                                minion,
//                                action,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);

//                createEffect(   Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.Incoming_Evolution,
//                                0, 0, 2,
//                                action.priority - 1,
//                                minion,
//                                minion,
//                                action,
//                                new Main.Info("Incoming Evolution", "", ""),
//                                fxList, action.transform).chance = 25;

//                action.sprite = SuccessLarvaSprite;
//                break;

//            case (int)FMMinion.Zerg_Drone:
//                minion.status[(int)Main.Status.Maximum_Life] = 15;

//                action.info = new Main.Info("Biomass Gathering", "", "
//                action.priority = 500;
//                clas[0] = (int)Main.TechniqueType.Own;
//                clas[1] = (int)Main.TechniqueClass.Movement;
//                clas[2] = (int)Main.ActionClass.Technique;

//                createEffect(   Main.EffectType.Buff,
//                                Main.EffectClass.Instant,
//                                (int)FMBuff.Biomass,
//                                0, 0, 2,
//                                action.priority,
//                                minion,
//                                action.target,
//                                action,
//                                new Main.Info("", "", ""),
//                                fxList, action.transform);

//                action.sprite = ZergDroneSprite;
//                break;
//        }
//        action.priority += ((int)((action.priority / 10) * (Random.Range(-0.1f, 0.1f)))) * 10;

//        minion.status[(int)Main.Status.Current_Life] = minion.status[(int)Main.Status.Maximum_Life];
//        minion.UpdatePortrait();
//        minionInstance.name = " (FMMinion)effect.id;
//        return minion;
//    }

//    public Field getField(Effect effect)
//    {
//        if( effect.id == (int)FMField.Random )
//        {
//            effect.id = Random.Range((int)FMField.Beggining + 1, (int)FMField.Ending);
//        }
//        else if (effect.id == (int)FMField.Between)
//        {
//            effect.id = Random.Range(effect.specialId, effect.extraId + 1);
//        }
//        GameObject fieldInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Field"));
//        Field field = fieldInstance.GetComponent<Field>();
//        fieldInstance.name = " (FMField)effect.id;

//        field.ID = (FMField)effect.id;
//        field.holder = effect.target;
//        field.source = effect;

//        List<Effect> effects = new List<Effect>();
//        List<Source> storage = new List<Source>();

//        field.effects = effects;
//        field.storage = storage;

//        field.sprite.sprite = getSprite((FMField)effect.id);
//        field.transform.SetParent(effect.transform);

//        switch (effect.id)
//        {
//            case (int)FMField.TestRoom:
//                field.charges =     1;
//                field.duration =    2;
//                field.stackable =   true;
//                field.permanent =   false;
//                field.unique =      false;

//                createEffect(       Main.EffectType.Status,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Status.Speed,
//                                    0, 0, -2,
//                                    effect.priority,
//                                    effect.caster,
//                                    effect.target,
//                                    field,
//                                    new Main.Info("Testing Room Pressure", "field", ""),
//                                    effects, field.transform);
//                break;
//        }
//        return field;
//    }

//    public Buff getBuff(Effect effect)
//    {
//        if (effect.id == (int)FMBuff.Random)
//        {
//            effect.id = Random.Range((int)FMBuff.Beggining + 1, (int)FMBuff.Ending);
//        }
//        else if (effect.id == (int)FMBuff.Between)
//        {
//            effect.id = Random.Range(effect.specialId, effect.extraId + 1);
//        }
//        GameObject buffInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Buff"));
//        Buff buff = buffInstance.GetComponent<Buff>();
//        buffInstance.name = " (FMBuff)effect.id;

//        buff.ID = (FMBuff)effect.id;
//        buff.holder = effect.target;
//        buff.source = effect;

//        List<Effect> effects = new List<Effect>();
//        List<Source> storage = new List<Source>();

//        buff.effects = effects;
//        buff.storage = storage;

//        buff.sprite.sprite = getSprite((FMBuff)effect.id);
//        buff.transform.SetParent(effect.transform);

//        switch (effect.id)
//        {
//            case (int)FMBuff.DNA_Sequence:
//                buff.charges = effect.intensity;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = true;

//                //createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.ProjectingAction, 0,
//                //    (int)Main.Request.EffectType, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff);
//                //createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.ProjectingAction, 0,
//                //    (int)Main.Request.EffectIntensity, 0, (int)Main.Condition.AgreaterOrEqualB, (int)Main.Request.DefinedInt, 1000000);
//                //createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.ProjectingAction, 0,
//                //    (int)Main.Request.EffectIntensity, 0, (int)Main.Condition.AlessThanB, (int)Main.Request.DefinedInt, 2000000);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Dispelling,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.DNA_Sequence,
//                    true, (int)Main.Request.DefinedInt, 1,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Dispelling,
//                    (int)Main.Meta.requestSource, (int)Main.Request.MetaSource, 0, 0, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Dispelling,
//                    (int)Main.Meta.storageAdd, (int)Main.Request.lastModified, 0, 0, 0);
//                //createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingTargeted,
//                //   (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Chitinous_Plating:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Buff,
//                                    Main.EffectClass.Periodic,
//                                   (int)FMBuff.Swarm_Zerg_Plating,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.caster,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("Chitinous Plating Mutation", "", ""),
//                                    effects, buff.transform);
//                //createEffect(       Main.EffectType.Buff,
//                //                    Main.EffectClass.Periodic,
//                //                    Random.Range((int)FMBuff.Swarm_Zerg_Plating, (int)FMBuff.Primal_Zerg_Plating + 1),
//                //                    0, 0, 1,
//                //                    effect.priority,
//                //                    effect.caster,
//                //                    effect.target,
//                //                    buff,
//                //                    new Main.Info("Chitinous Plating Mutation", "", ""),
//                //                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Growth_Hormone:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Buff,
//                                    Main.EffectClass.Periodic,
//                                    (int)FMBuff.Biomass,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("Growth Hormone Mutation", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Symbiote:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Barrier,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBarrier.Symbiotes_Spittle,
//                    true, (int)Main.Request.targetBuff, (int)FMBuff.Biomass,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                break;
//            case (int)FMBuff.Metabolic_Boost:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Status,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Status.Speed,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.caster,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("Metabolic Boost Mutation", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Hypothalamus_Bulk_Up:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage, 0,
//                    (int)Main.Request.EffectID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Fire);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Body_Cooling,
//                    true, (int)Main.Request.DefinedInt, 1,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage, 0,
//                    (int)Main.Request.EffectID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Frost);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Body_Heat_Up,
//                    true, (int)Main.Request.DefinedInt, 1,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage, 0,
//                    (int)Main.Request.EffectExtraID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Fire+1);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Body_Cooling,
//                    true, (int)Main.Request.DefinedInt, 1,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage, 0,
//                    (int)Main.Request.EffectExtraID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Frost+1);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Body_Heat_Up,
//                    true, (int)Main.Request.DefinedInt, 1,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Pupillary_Response:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage, 0,
//                    (int)Main.Request.EffectID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Holy);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Myosis,
//                    true, (int)Main.Request.DefinedInt, 1,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage, 0,
//                    (int)Main.Request.EffectID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Shadow);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Mydriasis,
//                    true, (int)Main.Request.DefinedInt, 1,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage, 0,
//                    (int)Main.Request.EffectExtraID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Holy + 1);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Myosis,
//                    true, (int)Main.Request.DefinedInt, 1,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage, 0,
//                    (int)Main.Request.EffectExtraID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Shadow + 1);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Mydriasis,
//                    true, (int)Main.Request.DefinedInt, 1,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Adaptative_Plating:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Barrier,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBarrier.Ancillary_Carapace,
//                    true, (int)Main.Request.EffectIntensity, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                break;
//            case (int)FMBuff.Tissue_Assimilation:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.requestInt, (int)Main.Request.EffectIntensity, 0, 0, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.mult, (int)Main.Request.DefinedInt, 10, 0, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.defineIntensity, (int)Main.Request.CalculatedInt, 0, 0, 0);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Heal,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Organic,
//                    false, 0, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                break;
//            case (int)FMBuff.Regenerative_Acid:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage, 0,
//                    (int)Main.Request.EffectID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Chemical);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Acid_Regeneration,
//                    true, (int)Main.Request.EffectIntensity, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage, 0,
//                    (int)Main.Request.EffectExtraID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Chemical + 1);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Acid_Regeneration,
//                    true, (int)Main.Request.EffectIntensity, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Muscular_Augments:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Power,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Physical,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.caster,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Exposed_Flesh:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Vulnerability,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.All,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.caster,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Unstrechable_Skin:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.Statusing, 0,
//                    (int)Main.Request.EffectID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Status.Maximum_Life);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Statusing,
//                    (int)Main.Meta.requestInt, (int)Main.Request.EffectIntensity, 0, 0, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Statusing,
//                    (int)Main.Meta.mult, (int)Main.Request.DefinedInt, 300, 0, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Statusing,
//                    (int)Main.Meta.defineIntensity, (int)Main.Request.CalculatedInt, 0, 0, 0);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Statusing,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Slashing,
//                    false, 0, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Statusing,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Atrophied_Legs:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Status,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Status.Speed,
//                                    0, 0, -1,
//                                    effect.priority,
//                                    effect.caster,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Pulsating_Acid_Sacs:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createEffect(       Main.EffectType.Barrier,
//                                    Main.EffectClass.Periodic,
//                                    (int)FMBarrier.Corrosive_Acid_Sac,
//                                    0, 0, 5,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.TakingBarrierBreaking, 0,
//                    (int)Main.Request.lastModified, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)FMBarrier.Corrosive_Acid_Sac);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingBarrierBreaking,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Chemical,
//                    true, (int)Main.Request.DefinedInt, 10,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingBarrierBreaking,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Chemical,
//                    true, (int)Main.Request.DefinedInt, 10,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.TakingBarrierBreaking,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Open_Jaws:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.Acting, 0,
//                    (int)Main.Request.ActionClass2, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.ActionClass.Attack);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Acting,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Random,
//                    true, (int)Main.Request.DefinedInt, 3000001,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Acting,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Biomass:
//                buff.charges = effect.intensity;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Status,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Status.Maximum_Life,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.caster,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Biomass_Absorption:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createMetaEffect(effect.target, null, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.requestInt, (int)Main.Request.EffectIntensity, 0, 0, 0);

//                createMetaEffect(effect.target, null, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.mult, (int)Main.Request.DefinedInt, 10, 0, 0);

//                createMetaEffect(effect.target, null, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.defineIntensity, (int)Main.Request.CalculatedInt, 0, 0, 0);

//                createTriggerEffect(effect.target, null, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Buff,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)FMBuff.Biomass,
//                    false, 0, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);

//                break;
//            case (int)FMBuff.Body_Heat_Up:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Power,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Fire,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                createEffect(       Main.EffectType.Resistance,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Frost,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Body_Cooling:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Power,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Frost,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                createEffect(       Main.EffectType.Resistance,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Fire,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Myosis:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Buff,
//                                    Main.EffectClass.Instant,
//                                    (int)FMBuff.Mydriasis,
//                                    0, 0, 1000001,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                createEffect(       Main.EffectType.Vulnerability,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Holy,
//                                    0, 0, 9,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                createEffect(       Main.EffectType.Vulnerability,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Shadow,
//                                    0, 0, -9,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Mydriasis:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Buff,
//                                    Main.EffectClass.Instant,
//                                    (int)FMBuff.Myosis,
//                                    0, 0, 1000001,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                createEffect(       Main.EffectType.Vulnerability,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Shadow,
//                                    0, 0, 9,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                createEffect(       Main.EffectType.Vulnerability,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Holy,
//                                    0, 0, -9,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Swarm_Zerg_Plating:
//                buff.charges = effect.intensity;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Resistance,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Physical,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Hybrid_Zerg_Plating:
//                buff.charges = effect.intensity;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Resistance,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Elemental,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Infested_Zerg_Plating:
//                buff.charges = effect.intensity;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Resistance,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Mystical,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Primal_Zerg_Plating:
//                buff.charges = effect.intensity;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Resistance,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Force.Sensory,
//                                    0, 0, 1,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Acid_Regeneration:
//                buff.charges = effect.intensity;
//                buff.duration = 2;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Heal,
//                                    Main.EffectClass.Periodic,
//                                    (int)Main.Force.Chemical,
//                                    0, 0, buff.charges,
//                                    effect.priority,
//                                    effect.target,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Incoming_Evolution:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = false;
//                buff.unique = true;

//                createEffect(       Main.EffectType.Minion,
//                                    Main.EffectClass.Instant,
//                                    (int)FMMinion.Zerg_Drone,
//                                    0, 0, 4000001,
//                                    effect.priority,
//                                    effect.caster,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("Evolution", "", ""),
//                                    effects, buff.transform);
//                break;
//            case (int)FMBuff.Demons_Bite_Assault:
//                buff.charges = 1;
//                buff.duration = effect.intensity;
//                buff.stackable = false;
//                buff.permanent = false;
//                buff.unique = false;
//                if( effect.source is Action )
//                {
//                    Action actionSource = (Action)effect.source;
//                    buff.storage.Add(actionSource.target);
//                }

//                createTriggerEffect(effect.target, null, buff, (int)Main.Trigger.ActionGenerating,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Slashing,
//                    true, (int)Main.Request.DefinedInt, 10,
//                    (int)Main.Request.DefinedInt, 900,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.StoredSource, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);

//                createActionGenEffect(effect.target, null, buff,
//                    (int)Main.AttackType.Armed,
//                    (int)Main.AttackClass.Melee,
//                    (int)Main.ActionClass.Attack,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.StoredSource, 0, true);

//                break;
//            case (int)FMBuff.Felfire_Trail:
//                buff.charges = 1;
//                buff.duration = effect.intensity;
//                buff.stackable = false;
//                buff.permanent = false;
//                buff.unique = true;

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.BeingTargeted, 0,
//                    (int)Main.Request.ActionClass2, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.ActionClass.Attack);
//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.BeingTargeted, 0,
//                    (int)Main.Request.ActionClass1, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.AttackClass.Melee);                
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingTargeted,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Fire,
//                    true, (int)Main.Request.DefinedInt, 10,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Soul + 1,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingTargeted,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Fel_Interception:
//                buff.charges = 1;
//                buff.duration = effect.intensity;
//                buff.stackable = false;
//                buff.permanent = false;
//                buff.unique = false;

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected, 1,
//                    (int)Main.Request.EffectCaster, 0, (int)Main.Condition.AnotEqualB, (int)Main.Request.MetaCaster, 0);
//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected, 0,
//                    (int)Main.Request.ActionClass2, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.ActionClass.Ability);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected,
//                    (int)Main.Meta.setActionRedirect, 0, 0, 0, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected,
//                    (int)Main.Meta.setActionTarget, (int)Main.Request.MetaCaster, 0, 0, 0);
//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected, 1,
//                    (int)Main.Request.ActionTarget, 0, (int)Main.Condition.AequalB, (int)Main.Request.EffectTarget, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected,
//                    (int)Main.Meta.setRedirect, 0, 0, 0, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected,
//                    (int)Main.Meta.setTarget, (int)Main.Request.MetaCaster, 0, 0, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Blade_Dance:
//                buff.charges = 1;
//                buff.duration = effect.intensity;
//                buff.stackable = false;
//                buff.permanent = false;
//                buff.unique = true;

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected, 0,
//                    (int)Main.Request.ActionClass2, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.ActionClass.Attack);
//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected, 0,
//                    (int)Main.Request.ActionClass1, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.AttackClass.Melee);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Slashing,
//                    true, (int)Main.Request.DefinedInt, 10,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Evasion:
//                buff.charges = effect.extraId;
//                buff.duration = effect.intensity;
//                buff.stackable = false;
//                buff.permanent = false;
//                buff.unique = false;

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected, 1,
//                    (int)Main.Request.EffectCaster, 0, (int)Main.Condition.AnotEqualB, (int)Main.Request.MetaCaster, 0);
//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected, 0,
//                    (int)Main.Request.ActionAct, 0, (int)Main.Condition.AequalB, (int)Main.Request.StoredSource, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected,
//                    (int)Main.Meta.setActionFail, 0, 0, 0, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected,
//                    (int)Main.Meta.setFail, 0, 0, 0, 0);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingProjected,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Mana_Burn:
//                buff.charges = 1;
//                buff.duration = effect.intensity;
//                buff.stackable = true;
//                buff.permanent = false;
//                buff.unique = true;

//                createBasicCondition(effect.target, effect.target, buff, (int)Main.Trigger.CounteredByDenial, 0,
//                    (int)Main.Request.EffectFailCode, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Denial.Silence);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.CounteredByDenial,
//                    (int)Main.Meta.requestInt, (int)Main.Request.StoredSource, 0, 0, 0);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.CounteredByDenial,
//                    (int)Main.Meta.mult, (int)Main.Request.DefinedInt, 1000, 0, 0);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.CounteredByDenial,
//                    (int)Main.Meta.defineIntensity, (int)Main.Request.CalculatedInt, 0, 0, 0);
//                createTriggerEffect(effect.target, effect.target, buff, (int)Main.Trigger.CounteredByDenial,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Fire,
//                    false, 0, 0,
//                    //true, (int)Main.Request.DefinedInt, 10,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Soul+1,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.CounteredByDenial,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Glide:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createIntensityChangerTrigger(effect.caster, effect.target, buff,
//                    (int)Main.EffectType.Protection, false, (int)Main.Protection.Retreat,
//                    true, (int)Main.Request.DefinedInt, 200);
//                createIntensityChangerTrigger(effect.caster, effect.target, buff,
//                    (int)Main.EffectType.Denial, false, (int)Main.Denial.Hurling,
//                    false, (int)Main.Request.DefinedInt, -1);
//                break;
//            case (int)FMBuff.Blur:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.SavedByProtection,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Protection,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Protection.Dodge,
//                    true, (int)Main.Request.DefinedInt, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.MetaTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.DefinedInt, 1,
//                    (int)Main.Request.Empty, 0, true);
//                break;
//            case (int)FMBuff.Immolation:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createEffect(       Main.EffectType.Damage,
//                                    Main.EffectClass.Periodic,
//                                    (int)Main.Force.Fire,
//                                    0, 0, 1,
//                                    100,
//                                    effect.caster,
//                                    effect.caster,
//                                    buff,
//                                    new Main.Info("Immolation", "", ""),
//                                    effects, buff.transform);

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.Acting, 0,
//                    (int)Main.Request.ActionClass2, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.ActionClass.Attack);
//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.Acting, 0,
//                    (int)Main.Request.ActionClass1, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.AttackClass.Melee);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Acting,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Fire,
//                    true, (int)Main.Request.DefinedInt, 10,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.Acting,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.BeingTargeted, 0,
//                    (int)Main.Request.ActionClass2, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.ActionClass.Attack);
//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.BeingTargeted, 0,
//                    (int)Main.Request.ActionClass1, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.AttackClass.Melee);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingTargeted,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Fire,
//                    true, (int)Main.Request.DefinedInt, 10,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.BeingTargeted,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Spectral_Sight:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.ProjectingAction,
//                    (int)Main.Meta.setActionIgnore, (int)Main.Request.DefinedInt, (int)Main.Protection.Hiding, 0, 0);
//                break;
//            case (int)FMBuff.Vengeful_Retreat:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createBasicCondition(effect.caster, effect.target, buff, (int)Main.Trigger.SavedByProtection, 0,
//                    (int)Main.Request.EffectFailCode, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Protection.Retreat);
//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.SavedByProtection,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Slashing,
//                    true, (int)Main.Request.DefinedInt, 10,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.SavedByProtection,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Chaos_Blades:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createBasicCondition(effect.target, effect.target, buff, (int)Main.Trigger.DealingLifeDamage, 0,
//                    (int)Main.Request.EffectID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Slashing);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.requestInt, (int)Main.Request.EffectIntensity, 0, 0, 0);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.mult, (int)Main.Request.DefinedInt, 50, 0, 0);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.defineIntensity, (int)Main.Request.CalculatedInt, 0, 0, 0);
//                createTriggerEffect(effect.target, null, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Fire,
//                    false, 0, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Soul+1,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);

//                createBasicCondition(effect.target, effect.target, buff, (int)Main.Trigger.DealingLifeDamage, 0,
//                    (int)Main.Request.EffectExtraID, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.Force.Slashing+1);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.requestInt, (int)Main.Request.EffectIntensity, 0, 0, 0);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.mult, (int)Main.Request.DefinedInt, 50, 0, 0);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.defineIntensity, (int)Main.Request.CalculatedInt, 0, 0, 0);
//                createTriggerEffect(effect.target, null, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Damage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Fire,
//                    false, 0, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.EffectTarget, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Soul + 1,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.target, effect.target, buff, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Demonic_Wards:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.CounteredByDenial,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Protection,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Protection.Ward,
//                    true, (int)Main.Request.DefinedInt, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.DefinedInt, 2,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.SavedByProtection,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Demon_Spikes:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.CounteredByDenial,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Protection,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Protection.Parry,
//                    true, (int)Main.Request.DefinedInt, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.DefinedInt, 2,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.SavedByProtection,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Demonic_Infusion:
//                buff.charges = 1;
//                buff.duration = 1;
//                buff.stackable = false;
//                buff.permanent = true;
//                buff.unique = true;

//                createTriggerEffect(effect.caster, effect.target, buff, (int)Main.Trigger.CounteredByDenial,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Protection,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Protection.Insurgency,
//                    true, (int)Main.Request.DefinedInt, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.MetaCaster, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.DefinedInt, 2,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.caster, effect.target, buff, (int)Main.Trigger.SavedByProtection,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            case (int)FMBuff.Demonic_Corruption:
//                buff.charges = effect.intensity;
//                buff.duration = 1;
//                buff.stackable = true;
//                buff.permanent = true;
//                buff.unique = false;

//                createEffect(       Main.EffectType.Status,
//                                    Main.EffectClass.Modifier,
//                                    (int)Main.Status.Maximum_Life,
//                                    0, 0, -10,
//                                    effect.priority,
//                                    effect.caster,
//                                    effect.target,
//                                    buff,
//                                    new Main.Info("Demonic Corruption", "", ""),
//                                    effects, buff.transform);
//                break;
//            //case (int)FMBuff.TestielSBlessing:
//            //    buff.charges = effect.intensity;
//            //    buff.duration = 2;
//            //    buff.stackable = true;
//            //    buff.permanent = false;
//            //    buff.unique = false;

//            //    createEffect(       Main.EffectType.Power,
//            //                        Main.EffectClass.Modifier,
//            //                        (int)Main.Force.Slashing,
//            //                        0, 0, 2,
//            //                        effect.priority,
//            //                        effect.caster,
//            //                        effect.target,
//            //                        buff,
//            //                        new Main.Info("Testiels's Blessing Magic", "", ""),
//            //                        effects, buff.transform);
//            //    break;
//            //case (int)FMBuff.TestielSCurse:
//            //    buff.charges = effect.intensity;
//            //    buff.duration = 2;
//            //    buff.stackable = true;
//            //    buff.permanent = false;
//            //    buff.unique = false;

//            //    createEffect(       Main.EffectType.Power,
//            //                        Main.EffectClass.Modifier,
//            //                        (int)Main.Force.Slashing,
//            //                        0, 0, -2,
//            //                        effect.priority,
//            //                        effect.caster,
//            //                        effect.target,
//            //                        buff,
//            //                        new Main.Info("Testiel's Curse Magic", "", ""),
//            //                        effects, buff.transform);
//            //    break;
//        }
//        return buff;
//    }

//    public Barrier getBarrier(Effect effect)
//    {
//        if (effect.id == (int)FMBarrier.Random)
//        {
//            effect.id = Random.Range((int)FMBarrier.Beggining + 1, (int)FMBarrier.Ending);
//        }
//        else if (effect.id == (int)FMBarrier.Between)
//        {
//            effect.id = Random.Range(effect.specialId, effect.extraId + 1);
//        }
//        GameObject BarrierInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Barrier"));
//        Barrier Barrier = BarrierInstance.GetComponent<Barrier>();
//        BarrierInstance.name = " (FMBarrier)effect.id;

//        Barrier.ID = (FMBarrier)effect.id;
//        Barrier.holder = effect.target;
//        Barrier.source = effect;

//        List<Effect> effects = new List<Effect>();
//        List<Source> storage = new List<Source>();

//        Barrier.effects = effects;
//        Barrier.storage = storage;

//        Barrier.sprite.sprite = getSprite((FMBarrier)effect.id);
//        Barrier.transform.SetParent(effect.transform);

//        switch (effect.id)
//        {
//            case (int)FMBarrier.Ancillary_Carapace:
//                Barrier.charges = effect.intensity;
//                Barrier.duration = 1;
//                Barrier.stackable = true;
//                Barrier.permanent = false;
//                Barrier.unique = false;
//                break;
//            case (int)FMBarrier.Corrosive_Acid_Sac:
//                Barrier.charges = effect.intensity;
//                Barrier.duration = 3;
//                Barrier.stackable = false;
//                Barrier.permanent = false;
//                Barrier.unique = false;
//                break;
//            case (int)FMBarrier.Symbiotes_Spittle:
//                Barrier.charges = effect.intensity;
//                Barrier.duration = 1;
//                Barrier.stackable = true;
//                Barrier.permanent = true;
//                Barrier.unique = false;

//                createEffect(   Main.EffectType.Damage,
//                                Main.EffectClass.Periodic,
//                                (int)Main.Force.Chemical,
//                                0, 0, effect.intensity,
//                                5,
//                                Barrier.holder,
//                                Barrier.holder,
//                                Barrier,
//                                new Main.Info("", "", ""),
//                                effects, Barrier.transform);
//                break;
//            case (int)FMBarrier.Evolution_Chrysallis:
//                Barrier.charges = effect.intensity;
//                Barrier.duration = 1;
//                Barrier.stackable = true;
//                Barrier.permanent = true;
//                Barrier.unique = false;

//                createEffect(   Main.EffectType.Barrier,
//                                Main.EffectClass.Periodic,
//                                (int)FMBarrier.Evolution_Chrysallis,
//                                0, 0, 10,
//                                5,
//                                Barrier.holder,
//                                Barrier.holder,
//                                Barrier,
//                                new Main.Info("", "", ""),
//                                effects, Barrier.transform);

//                //createEffect(   Main.EffectType.Buff,
//                //                Main.EffectClass.Periodic,
//                //                (int)FMBuff.Between,
//                //                (int)FMBuff.Chitinous_Plating, (int)FMBuff.Acid_Regeneration, 1,
//                //                5,
//                //                Barrier.holder,
//                //                Barrier.holder,
//                //                Barrier,
//                //                new Main.Info("", "", ""),
//                //                effects, Barrier.transform);
//                break;
//            //case (int)FMBarrier.TestingWard:
//            //    Barrier.charges = effect.intensity;
//            //    Barrier.duration = 2;
//            //    Barrier.stackable = true;
//            //    Barrier.permanent = false;
//            //    Barrier.unique = false;

//            //    createEffect(       Main.EffectType.Heal,
//            //                        Main.EffectClass.Periodic,
//            //                        (int)Main.Force.Holy,
//            //                        0, 0, 5,
//            //                        5,
//            //                        effect.caster,
//            //                        effect.target,
//            //                        Barrier,
//            //                        new Main.Info("", "", ""),
//            //                        effects, Barrier.transform);
//            //    break;
//        }
//        return Barrier;
//    }

//    public Item getItem(Effect effect)
//    {
//        if (effect.id == (int)FMItem.Random)
//        {
//            effect.id = Random.Range((int)FMItem.Beggining + 1, (int)FMItem.Ending);
//        }
//        else if (effect.id == (int)FMItem.Between)
//        {
//            effect.id = Random.Range(effect.specialId, effect.extraId + 1);
//        }
//        GameObject itemInstance = (GameObject)Instantiate(Resources.Load("Prefabs/Item"));
//        Item item = itemInstance.GetComponent<Item>();
//        itemInstance.name = " (FMItem)effect.id;

//        item.ID = (FMItem)effect.id;
//        item.holder = effect.target;
//        item.source = effect;

//        List<Effect> effects = new List<Effect>();
//        List<Source> storage = new List<Source>();

//        item.effects = effects;
//        item.storage = storage;

//        item.sprite.sprite = getSprite((FMItem)effect.id);
//        item.transform.SetParent(effect.transform);

//        switch (effect.id)
//        {
//            case (int)FMItem.WarglaiveOfAzzinoth:
//                item.charges = 1;
//                item.duration = 1;
//                item.stackable = false;
//                item.permanent = true;
//                item.unique = false;

//                createBasicCondition(effect.target, null, item, (int)Main.Trigger.DealingLifeDamage, 0,
//                    (int)Main.Request.ActionClass2, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.ActionClass.Attack);
//                createBasicCondition(effect.target, null, item, (int)Main.Trigger.DealingLifeDamage, 0,
//                    (int)Main.Request.ActionClass0, 0, (int)Main.Condition.AequalB, (int)Main.Request.DefinedInt, (int)Main.AttackType.Armed);
//                createMetaEffect(effect.target, null, item, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.requestInt, (int)Main.Request.EffectIntensity, 0, 0, 0);
//                createMetaEffect(effect.target, null, item, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.mult, (int)Main.Request.DefinedInt, 25, 0, 0);
//                createMetaEffect(effect.target, null, item, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.defineIntensity, (int)Main.Request.CalculatedInt, 0, 0, 0);
//                createTriggerEffect(effect.target, null, item, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectType.Heal,
//                    (int)Main.Request.DefinedInt, (int)Main.EffectClass.Instant,
//                    (int)Main.Request.DefinedInt, (int)Main.Force.Fire,
//                    false, 0, 0,
//                    (int)Main.Request.EffectPriority, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.EffectCaster, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0,
//                    (int)Main.Request.Empty, 0, true);
//                createMetaEffect(effect.target, null, item, (int)Main.Trigger.DealingLifeDamage,
//                    (int)Main.Meta.endCondition, 0, 0, 0, 0);
//                break;
//            //case (int)FMItem.TestBlades:
//            //    item.charges = effect.intensity % 1000000;
//            //    item.duration = 2;
//            //    item.stackable = true;
//            //    item.permanent = false;
//            //    item.unique = false;

//            //    createEffect(Main.EffectType.Power,
//            //                        Main.EffectClass.Modifier,
//            //                        (int)Main.Force.Slashing,
//            //                        0, 0, 1,
//            //                        effect.priority,
//            //                        effect.caster,
//            //                        effect.target,
//            //                        item,
//            //                        new Main.Info("", "", ""),
//            //                        effects, item.transform);
//            //    break;
//            default:
//                break;
//        }
//        return item;
//    }

//}