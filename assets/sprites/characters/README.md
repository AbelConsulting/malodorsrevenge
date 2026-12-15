# Ninja Skunk Sprite Assets

This directory contains the six selectable Ninja Skunk skins. Ninja 1 uses the
`ninja_` sheets; Ninjas 2–6 use the matching `ninja2_` through `ninja6_` sheets.
All six are available from Settings.

All six heroes have distinct sequel-era upgraded artwork:

- Ninja 1 uses cyan/gold armor and an angular mech silhouette; its idle, walk,
  jump, attack, hurt, death, skunk-shot, and shadow-strike artwork share the
  same upgraded character design.
- Ninja 2 uses crimson plate armor, a red visor and scarf, reinforced gauntlets,
  and an armored black-and-white tail. Its walk, jump, attack, skunk-shot, hurt,
  death, and shadow-strike sheets use new poses generated from its idle artwork
  as the character reference. Each action has four transparent frames and
  retains its existing sheet dimensions. Climb and kick reuse jump and attack.
- Ninja 3 uses a violet hood, energy blades, and armored tail fins.
- Ninja 4 uses emerald leaf armor, utility hardware, and drill gauntlets.
- Ninja 5 uses electric-blue cyber armor, thrusters, and plasma hardware.
- Ninja 6 uses amber champion armor, a sun crest, and gold claw weaponry.

The idle sheets use newly generated sequel designs. Ninjas 1 and 2 also have
newly generated action artwork. Ninjas 3–6 retain existing action poses upgraded
with armor plates, chest cores, tail fins, bracers, and skin-specific equipment.

Climbing uses the selected ninja's jump sheet, and kicking uses its attack
sheet. Ninja 5's run sheet currently matches its idle sheet. Ninja 6 uses its
idle sheet for walking; Ninjas 5 and 6 use their hurt sheets for death until
dedicated artwork is available.

## Ninja Skunk Sprites Needed

### Ninja 1 Animation Sprite Sheets

- `ninja_idle.png` - Idle stance (4 frames)
- `ninja_walk.png` - Running animation (4 frames)
- `ninja_jump.png` - Jump/fall animation (4 frames)
- `ninja_attack.png` - Basic attack combo (4 frames)
- `ninja_shadow_strike.png` - Shadow Strike dash (8 frames with motion blur)
- `ninja_hurt.png` - Taking damage (2 frames)

## Sprite Specifications

- **Size**: 48x48, 64x64, or 128x128 pixels per frame, depending on the sheet
- **Format**: PNG with transparency
- **Color Scheme**: Dark grays, blacks, with purple/blue accents for ninja theme
- **Animation Speed**: 10-15 FPS for most animations, 20 FPS for Shadow Strike
- **Style**: Fast, agile movements with ninja aesthetic

## Visual Design Notes

- Dark gray/black fur for stealth ninja appearance
- Optional ninja headband or mask
- Motion blur effects for Shadow Strike ability
- Swift, fluid movement animations
