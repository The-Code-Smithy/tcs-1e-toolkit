# TCS 1e Toolkit

A Foundry VTT module for running first edition games (OSRIC) on the
[ARS system](https://github.com/adndmike/advanced-roleplay-system). It gives the GM a command
dashboard for dungeon book-keeping and a DM screen of rules tables.

Requires Foundry 14 and **ARS 2026.12.20 or later**. That ARS release rewrote its Party Tracker, and
the toolkit (from 0.2.0) works with the new one only. On an older ARS, use a 0.1.x release of the
toolkit, or update ARS. The [OSRIC Compendium](https://github.com/69bossmustang/osric-compendium)
is recommended: wandering monster and dungeon dressing rolls draw from its roll tables.

## Command dashboard (GM)

Open it from the token controls (rook icon) or with **Shift+C**.

| Panel | What it does |
|---|---|
| Clock | Advance 1 turn (**Shift+T**), 1 hour or 1 day. Moves the world clock. Undo restores the last advance. Next to the turn count is the **campaign day**: click it to pick the campaign's first day from the world calendar (or Today). It counts up with the world clock, "Day 200", and after the first year of the calendar reads "1 year, 1 day". |
| Party | Portraits with move, HP and AC from ARS. Click one to open the sheet. The party is the ARS Party Tracker (an empty tracker is an empty party); drag a character onto the strip to add them, and the X removes them. A character marked **Away** (right-click their portrait: *Mark as Away* / *Mark as Back*, the same mark as in the ARS Party Tracker) stays on the strip, greyed out, but is left out of everything the party does: the dashboard panels, rations, the DM screen and treasure shares. Right-click a portrait: *Add a henchman…*, *Remove from the party*, or for a henchman *Release from service* (stays in the party) and *Dismiss* (leaves). A henchman shows their master's name under their portrait, moves into their master's Actor folder when hired (and back to the folder they came from when dismissed), joins and leaves with them, and is in the ARS tracker while they are (marked as a henchman there, so ARS gives them a half share of XP). Animals and familiars ride on their master's portrait: drop one on a portrait to link it. They move into their master's Actor folder too, and back to where they came from when unlinked. The **Party** tile opens the Party window: pick the Actor folders it lists characters, hirable henchmen and animals from; the party is at the top with henchmen indented under their masters, everyone else from the character folder below. |
| Pack animals and carts | ARS adds up what an NPC carries but works out encumbrance only for characters, so on its own a mule or a cart never slows the party. On an NPC's sheet, the GM's header menu has **Carrying capacity…**: its normal load (carried at full speed) and its maximum load (half speed); more than that and it can't move. It starts at OSRIC's draft horse, 400 lb and 800 lb; set your own for a mule, a pony or a cart. A pack animal dropped on its master's portrait carries for them: its icon there gets an amber ring at half speed and a red one when overloaded, and its tooltip shows the load. A cart, a wagon or a shared animal (the party's donkey) belongs to the whole party: tick that in its capacity, or drop the NPC on the strip clear of the portraits, and it gets a tile of its own with its load bar; the X leaves it behind. **Pulling:** tick "A cart or wagon, pulled by an animal" in its capacity, then right-click an animal on the strip (its icon on a portrait, or its own tile) and choose *Hitch to a cart…*. A cart moves only with an animal hitched to it, at the slowest one's pace, halved when the cart is heavily loaded (the WSG's movement of vehicles); with nothing hitched it shows *Not hitched* and the party's speed drops to 0. An animal in harness carries no rider. **Riding:** right-click a portrait and choose *Ride…* to put them on a horse or in the cart (a downed PC thrown in the back, too); *Dismount* gets them down. A rider counts towards the load with their own weight and everything they carry, and moves at their mount's pace. Their weight is the Weight on their ARS sheet; a blank one counts as 175 lb, so type each character's weight there. **Bulk:** 1e encumbrance is weight and bulk together (DMG, Appendix O), but armour's weight is for armour that's worn. Set *Bulky items it can take* in its capacity, and a carrier holding more suits of armour and bulky shields than that is flagged too bulky, for you to rule on; it isn't stopped. Players can load only what they have Owner permission on: their own horse, or a party carrier you open to them; leave it at Limited and you do the loading. Carriers with the party count in the Movement panel, so the slowest sets the party's speed, and get a row in the Encumbrance panel. To load one, drag an item from a sheet, a loot pile or something dropped on the map onto a portrait, an animal's icon or a cart's tile on the strip; it moves there (asking how many from a stack), keeping whether it is identified and the toolkit's treasure marks. A container that holds things has to be emptied first. Weapons and armour put on a carrier are stowed as Carried rather than Equipped (ARS equips what it drops on the map, and a horse wearing banded mail would be slowed by it); barding is left alone. On a carrier's own sheet, the footer shows its normal and maximum load and its speed in place of ARS's Strength-based "Max 150", so players can see where their animal stands. Taking loot from a pile, ARS asks someone who owns several characters which one gets it; the pack animals and carts with the party that they can load are added to that list, so loot can go straight onto one (with just one character, select the animal's token first and ARS gives it to that). Treasure that lands on a carrier counts as the party's: coins and gems go in the XP Ledger, and looted gear is marked for selling. A magic item pays no one while it rides on an animal or a cart; whoever takes it off and keeps it earns its XP. |
| Gather dropped items | Every item dragged off a sheet onto the map becomes its own ARS Dropped Item pile, so a messy fight can leave a scene covered in them. The GM's **Gather dropped items** button in the token controls (the open hand) sweeps up every dropped pile on the scene being viewed, either into one pile, for the players to sort out with ARS's Take, or straight onto someone with the party: a PC, their horse or a party cart (select that token first and it is picked for you). A backpack comes with everything in it, unidentified items stay unidentified, and the empty piles are removed. Gathered onto someone counts as the party taking them, the same as a Take: coins and items the GM added to a pile go in the XP Ledger, and the party's own things never count again. Gathered into one pile, nothing changes for XP. Loot actors the GM placed (chests, a fallen PC's belongings) are left alone. |
| Familiars | In the Party window, the wand next to an animal makes it its master's familiar: type its full HP. While the familiar is in the faint circle around its master, 120 feet (or yards, on a map in yards), those HP are added to the master's as ARS temporary HP, which damage comes off first; the party strip shows them as "4 +3 / 4". The circle is an ARS aura effect on the master's sheet, like a paladin's Protection from Evil: the GM and the owner see it, and its Aura tab sets the distance and look. It is judged on the active scene, and they count as together unless both have a token there. What is lost to damage stays lost when they part and meet again, and heals 1 a day; the wand also sets what is left by hand. The toolkit puts the bonus back when ARS clears temporary HP at the end of a combat or on a long rest. If the familiar falls, the GM gets a card with the master's permanent loss (double its HP); nothing is taken off the sheet. |
| Rest & Rations | Turns since rest (OSRIC: 1 in 6). Rations count as meals, 3 a day (oldest eaten first). Each meal comes with one full waterskin: skins are kept as a full and an empty stack, drinking moves them to empty and Refill fills them again; a full skin weighs the skin plus its water. A pack (GM: item sheet menu, *Ration pack…*) opens into meals or full waterskins when a character gets it. The OSRIC Compendium's day rations (standard and trail) are packs already, also when they come inside an equipment pack such as the Explorer, or are looted from an NPC who was given one, and food and water are filed under Provisions so the sheet's Daily tiles can show them. Rations keep 7 days (iron rations 90), then may turn tainted (only the GM sees it) and then spoiled. Numbers live in `data/config.json`. |
| Food sickness | Eating tainted or spoiled food: the toolkit rolls in secret (a Constitution check, then how bad) and puts an effect on the sheet with the penalties: Queasy, Sick, Laid up or Gravely ill. It runs out as game days pass (on any character, not just ARS party members) and is then switched off but stays on the sheet; switch it on again and that stage starts over. Laid up turns into Sick, and the gravely ill check Constitution each week. Delete the effect for *Cure Disease*. When a player lowers tainted rations themselves, the GM gets a quiet card with a roll button. A secret Wisdom check may notice food going off. GM menu on a character's rations: *Food condition…* (how many meals are fresh, tainted or spoiled; the oldest go bad first) and *Purify Food & Drink*. Numbers live in `data/config.json`. |
| Wandering Monsters | Checked as turns pass. Dungeon: OSRIC matrix by dungeon level (1 in 6 every 3rd turn). Wilderness: the OSRIC table for the terrain (1 in 12 every 8 hours). Town: OSRIC day or night tables by the clock. Or any world roll table. OSRIC tables roll straight from the compendium; nothing is imported. Cards show monsters as links to their OSRIC actors, plus surprise, distance and direction. |
| Encounter Reaction | d% + the speaker's Cha reaction bonus + a situational modifier. |
| Surprise | d6 per side, with Dexterity and rangers applied to each character. |
| Movement | Party rate per turn (slowest member, pack animal or cart), familiar-area and combat rates. A character's rate is ARS's: turn on ARS's **Automate Encumbrance** setting and ARS slows encumbered characters (OSRIC: light 9", moderate 6", heavy 3", severe 1"), which the party rate follows. A pack animal or cart goes by its own base movement and the load limits the toolkit gives it, not by ARS's Strength-based encumbrance for people. |
| Torches & Lanterns | Light and track torches, lanterns, candles and light spells. They burn down as turns pass and set token light. Torches and oil come out of inventory. |
| Checks | Hear noise (thieves use their ARS skill), force doors (Strength), secret and concealed doors (race), ranger tracking. A search can spend a turn. |
| Encumbrance | Band and weight from ARS, plus a row for each pack animal and cart with the party. |
| XP Ledger | Treasure XP, the 1e way: it only counts once the party gets it back to safety. When ARS marks a monster defeated (with someone in its Party Tracker), the toolkit notes the coins, gems and jewellery it carries, their gp value (1 XP per gp) and who was in the party. Treasure in an ARS loot actor (a chest, a pile) is noted the moment a party member takes it, one find per chest, whether they take one stack, take all or split it with the party; anything that has been on a party member (coins a PC dropped, put back or traded, a fallen PC's belongings) is marked as it arrives and never counted again. Loot the GM places on a map counts when a party member takes it, even in a pile ARS made by dragging it onto the map from a compendium, the sidebar or a monster's sheet: an item in a dropped pile is the party's only if it shows it has been with them (ARS and the toolkit both mark what has been on a PC). Coins a player drops from their sheet arrive with no history, so coins with no history in a dropped pile are taken to be the party's; place loot coins from a compendium. When in doubt, a find is counted: strike a wrong one in the ledger. Gems and jewellery are appraised quietly the first time they land on any actor: a gem takes its base value from its GM note and rolls the OSRIC change in value (steps up or down, doubles, triples, a little less), and jewellery rolls the dice in its note. The value is kept on the item where only the GM sees it, so it travels with the stone; the **Appraisal** entry in the item sheet's header menu shows it and how the rolls went, rolls again, or takes your own value, for when the players sell. The **XP Ledger** is the one place all experience is handed out. At the top it lists the awards waiting in ARS's Party Tracker: the monsters ARS marked defeated (ARS works out their XP) and any award the GM added there; change or delete one in the ARS tracker. Below that it lists these finds: each starts as **Looted**, so untick the bodies the party left behind, fix an amount, click a name to strike someone off a find (the PC in a coma in room one; anyone marked Away in the ARS Party Tracker starts struck off), click **+** to add someone who was there but wasn't in the party when it was noted, or delete a find. **Back to safety** turns looted finds into experience, shared among who was there for each find (henchmen marked in ARS get half a share). Each share goes straight into the character's **Un-Applied** experience box (and Total Earned), ready to apply from their sheet, and the ARS tracker's log notes it. It then grants ARS's waiting awards through ARS itself, which shares them out its own way (henchmen half, away members nothing) and asks you to confirm in its own window; any it can't give yet (nobody here to receive them) stay waiting. Bodies not looted stay in the ledger. ARS's own **Loot XP Awards** setting does a similar job, so leave it off: with both on, treasure earns XP twice, and the toolkit warns the GM when it finds it on. |
| Magic-item XP | A kept magic item is worth its XP value to the character who keeps it; sold, its price is shared like coins (DMG/OSRIC). A magic item that lands on a party member (looted from a pile or a monster, or handed over, but not bought from a merchant) is noted in the **XP Ledger** under **Magic items**, with who holds it. It pays its keeper's **Un-Applied** box once the party is **Back to safety** *and* it is identified, whichever comes last: tick Identified on it the usual ARS way when the players find out, so XP never gives away that a "Ring" is magic. Its XP comes from the item; an OSRIC spell scroll counts 30 XP per spell level on it (10% of its 300 gp a level). Handing it to another PC is still keeping it (whoever holds it is paid), and it can only pay once. **Sold** (the scales) asks the price, which becomes a looted find shared at the next Back to safety, and takes the item out of its keeper's inventory; the ✕ takes something off the list that isn't party treasure. Items that were never noted (already on a sheet before this came in, or given to someone outside the party) can be counted with **Count for XP** in the GM's header menu on the item sheet: say whether the party is already back to safety (it pays now if identified, otherwise when it is) or still in the dungeon (it waits for Back to safety). |
| Looted gear | Ordinary gear is worth no XP kept, but sold before the XP is handed out, the price counts as treasure taken (DMG p. 85). Gear a party member takes from a monster, a chest or an NPC (not bought from a merchant, and not anything the party had before) is listed in the **XP Ledger** under **Looted gear**, with who holds it and its listed price to go by. Selling is done by hand: **Sold** (the scales) asks what the party was paid, which becomes a looted find shared like coins at the next **Back to safety**, and takes what was sold out of the holder's inventory. The mark is on the very item, with how many were looted, so a looted broad sword is told apart from the one the PC already had: if ARS combines them into one stack, the mark moves to the stack and selling takes away only the looted one. The ✕ takes off what the party keeps or won't sell. Whoever holds it can sell it, and it can only be sold once. |
| Unidentified items | ARS hides an unidentified item's name but not its picture. The toolkit shows a plain picture for its kind (ring, potion, scroll) until you mark it identified, then puts its own back. A Long Sword +2 looks like any other long sword. The picture goes by the name the players see, so it never says more than that. It covers loot from anywhere, and items already in the world are set the next time the GM loads it. The GM sees the plain picture too; pick another on the item and it is left alone. The pictures are in `data/plain-icons.json`. |
| Fallen PCs | ARS never lets the others loot a character. **Leave their belongings here**, in the GM's header menu on a character sheet, moves everything the PC carries (gear, containers with what's in them, coins, gems) into an ARS loot pile named for them, with its token where theirs lies, and the party loots it the usual ARS way. Spells, class, skills and ARS's No-Drop items (Brawl, a spell's Produced Flame) stay on the sheet. Magic items go back to unidentified, so the others see only a plain name (a "Ring", a "Vial of Liquid") until they find out by trying it on, using it in a fight or tasting it. Gems keep their GM-only value. Nothing is added to the treasure ledger, since that treasure was counted once already. |
| Random PC | Picks one of the party on the strip (or only the ones you tick). Nobody outside the party is ever picked. |
| Dungeon Dressing | Air, smell, sound and more from the OSRIC tables. |
| Special Notes | Race and class abilities for each character, plus GM notes. |
| Log | Everything that happened, with game times. The arrows fold it away to a thin strip. |

Rolls go to the GM only unless the **Roll in secret** setting is off.

## DM screen

The GM opens it from the token controls (book icon) or with **Shift+S**; players don't see it. Tabs:
combat, reactions and morale, surprise, abilities, undead, exploration, gear, thieves, spells. The
filter box searches every table.
The reaction, morale, surprise and turning tabs have roll widgets.

The **Thieves** tab shows the thief skills of everyone in the party who has them (thieves,
assassins, multi-class), read from their ARS sheets with race, Dexterity and level included, plus a
line on each skill at the table (how long it takes, what failure means) and the backstab multipliers.

The **Spells** tab lists the spells of everyone with a token in the scene, by level: saving
throw, area, range, duration, casting time, who has it and how many castings they have left. Click a
spell for its full description. It is read from the actors' sheets and follows the scene you view.

## Rules data

All rules live in `data/` as JSON, so they can be corrected or extended without code changes:

- `data/tables/*.json`: rules tables. Each has `columns`, `rows`, `notes` and a `source`. The DM
  screen displays them and the dashboard's rolls read them, so there is one copy of each rule.
- `data/characters.json`: race and class abilities used by checks and notes.
- `data/config.json`: light sources, wandering defaults, compendium table names.
- `data/screen.json`: which tables appear on which DM screen tab.

Rules are paraphrased from OSRIC (Open Game Content). See [LEGAL.md](LEGAL.md). The source books
can be kept locally to cross-check numbers, but never commit them or copy their text.

## Development

```sh
npm install
npm run check                  # syntax, JSON, language keys, table ranges
npm run extract -- "C:/Users/<you>/AppData/Local/FoundryVTT/Data"
```

`extract` dumps the installed OSRIC Compendium (rules journals and roll tables) to `reference/osric`
as text and JSON for curating new data. `reference/` is gitignored.

To try changes, link the repo into Foundry's modules folder:

```powershell
New-Item -ItemType Junction -Path "$env:LOCALAPPDATA\FoundryVTT\Data\modules\tcs-1e-toolkit" -Target "C:\code\tcs-1e-toolkit"
```

Branches: each piece of work gets a `feature/…` branch off `qa`, and is merged into `qa` once it is
tested. When a batch is ready to ship, `qa` is merged into `main`.

Releases: every push to `main` that changes the module publishes one. The workflow checks, numbers it
(major.minor from `module.json`, then the run number), builds `module.zip` and publishes a GitHub
release. To install or update in Foundry, use this manifest URL:
`https://github.com/The-Code-Smithy/tcs-1e-toolkit/releases/latest/download/module.json`

## Roadmap

- DM screen tabs still to add: weapons, to-hit matrices, saves, item saves, initiative, wounds,
  magic, assassin tables, travel, monsters.
- Overland mode: hour and day cadence, wilderness encounters and distance tables.
- Combat panel tied to the ARS combat tracker.
- Henchman loyalty and morale.

## Known issues

- Undo restores the dashboard and clock, but not inventory used (torches, oil, rations).
- Tested on Foundry 14.371, ARS 2026.12.20 and the OSRIC Compendium, with Calendaria.
