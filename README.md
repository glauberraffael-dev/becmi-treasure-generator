# becmi-treasure-generator

Random treasure generator for the BECMI (Rules Cyclopedia) system on Foundry VTT.

## Install

Manifest URL:

`https://raw.githubusercontent.com/glauberraffael-dev/becmi-treasure-generator/main/module.json`

Requires the **BECMI** system (`becmi`) 0.1.54 or newer.

## Use

1. Enable the module under **Manage Modules**.
2. Open the **BECMI Generators** group in the scene controls and press **BECMI Treasure Generator**.
3. Pick a treasure type (A-V) and where it is found (**Lair**, **Carried** or **Auto**), press **Generate**, then **Post to Chat**, **Create Treasure Items** or **Give Coins to Selected Token**.

Average party level only affects gem and jewelry values.

### Magic items

Magic items rolled on the treasure tables are real items: the module clones the matching document from the BECMI compendium (weapons, armor, rings, wands, scrolls and miscellaneous items). Spell scrolls are filled with a real spell from the BECMI Spell compendium. When no compendium document exists, the item is created with RC fallback values.

### Coins

**Give Coins to Selected Token** adds the rolled coins to the controlled token's actor, or to your assigned character when no token is selected. The hoard is still posted or created as documents as usual.

### Chat cards

**Post to Chat** stores the whole hoard in the message. The card has buttons to create the treasure documents or to give the coins to the selected actor later.

## Settings

- **Whisper chat cards to the GM** - keep generated treasure private.

## Update

Use **Add-on Modules > Update**, or reinstall from the manifest URL above.

## License

MIT
