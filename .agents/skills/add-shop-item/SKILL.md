---
name: add-shop-item
description: >-
  Use this skill when Emily wants to add a new unlockable reward to the Party
  Shop, such as a sparkle trail, speed boots, jump power-up, floating pet buddy,
  or custom cosmetic effect.
---

# Add a Party Shop Item

Follow these steps to add new rewards Emily can unlock with her game currency.

## Steps

1. **Save a Time Machine checkpoint first**:
   ```bash
   node scripts/snapshot.mjs save "Before: add shop item <name>"
   ```

2. **Use built-in item types in `src/shared/GameConfig.json` when possible**:
   Built-in `shop` item types supported out of the box by `src/server/ShopSystem.luau`:
   - `"trail"` — colorful glowing trail (`color`, optional `secondaryColor`)
   - `"speed"` — permanent speed boost (`bonus`: extra walkSpeed)
   - `"jump"` — permanent super jump (`bonus`: extra jumpPower)
   - `"pet"` — cute glowing floating pet buddy that bobs beside the player (`color`, `shape`)

   Example entry:
   ```json
   {
     "id": "pet-cotton-cloud",
     "name": "Cotton Candy Cloud",
     "description": "A fluffy pink glowing cloud friend that follows you everywhere!",
     "type": "pet",
     "price": 35,
     "color": "#FF9CE3",
     "shape": "ball"
   }
   ```

3. **If Emily asks for a brand-new cosmetic type** (e.g., glowing aura, giant head, sparkle hat):
   - Add the new type string to `VALID_SHOP_TYPES` in `scripts/lib/config-validator.mjs`.
   - Implement its equip/unequip effect inside `applyEquippedEffects` in `src/server/ShopSystem.luau`.

4. **Validate**:
   - Run `npm run validate` and `npm test`.
   - Tell Emily how much the new item costs and how to try it out in the in-game Shop button!
