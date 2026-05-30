---
name: Obsidian Guard
colors:
  surface: "#0b1326"
  surface-dim: "#0b1326"
  surface-bright: "#31394d"
  surface-container-lowest: "#060e20"
  surface-container-low: "#131b2e"
  surface-container: "#171f33"
  surface-container-high: "#222a3d"
  surface-container-highest: "#2d3449"
  on-surface: "#dae2fd"
  on-surface-variant: "#bbcabf"
  inverse-surface: "#dae2fd"
  inverse-on-surface: "#283044"
  outline: "#86948a"
  outline-variant: "#3c4a42"
  surface-tint: "#4edea3"
  primary: "#4edea3"
  on-primary: "#003824"
  primary-container: "#10b981"
  on-primary-container: "#00422b"
  inverse-primary: "#006c49"
  secondary: "#ffb3ad"
  on-secondary: "#68000a"
  secondary-container: "#a40217"
  on-secondary-container: "#ffaea8"
  tertiary: "#adc6ff"
  on-tertiary: "#002e6a"
  tertiary-container: "#71a1ff"
  on-tertiary-container: "#00367a"
  error: "#ffb4ab"
  on-error: "#690005"
  error-container: "#93000a"
  on-error-container: "#ffdad6"
  primary-fixed: "#6ffbbe"
  primary-fixed-dim: "#4edea3"
  on-primary-fixed: "#002113"
  on-primary-fixed-variant: "#005236"
  secondary-fixed: "#ffdad7"
  secondary-fixed-dim: "#ffb3ad"
  on-secondary-fixed: "#410004"
  on-secondary-fixed-variant: "#930013"
  tertiary-fixed: "#d8e2ff"
  tertiary-fixed-dim: "#adc6ff"
  on-tertiary-fixed: "#001a42"
  on-tertiary-fixed-variant: "#004395"
  background: "#0b1326"
  on-background: "#dae2fd"
  surface-variant: "#2d3449"
typography:
  display-lg:
    fontFamily: Space Grotesk
    fontSize: 48px
    fontWeight: "700"
    lineHeight: 56px
    letterSpacing: -0.02em
  headline-md:
    fontFamily: Space Grotesk
    fontSize: 32px
    fontWeight: "600"
    lineHeight: 40px
  headline-sm:
    fontFamily: Space Grotesk
    fontSize: 24px
    fontWeight: "600"
    lineHeight: 32px
  body-lg:
    fontFamily: Inter
    fontSize: 20px
    fontWeight: "500"
    lineHeight: 28px
  body-md:
    fontFamily: Inter
    fontSize: 18px
    fontWeight: "400"
    lineHeight: 26px
  label-caps:
    fontFamily: JetBrains Mono
    fontSize: 14px
    fontWeight: "700"
    lineHeight: 20px
    letterSpacing: 0.1em
rounded:
  sm: 0.25rem
  DEFAULT: 0.5rem
  md: 0.75rem
  lg: 1rem
  xl: 1.5rem
  full: 9999px
spacing:
  base: 8px
  touch-target-min: 64px
  gutter: 16px
  margin-edge: 24px
  stack-sm: 8px
  stack-md: 16px
  stack-lg: 32px
---

## Brand & Style

The design system is centered on the concept of **Fortified Modernism**. It prioritizes a high-security aesthetic that feels impenetrable yet remains effortlessly navigable for the homeowner. The style is a hybrid of **Modern/Corporate** precision and **Tactile** interaction design, specifically optimized for the constraints and physical context of a 7-inch wall-mounted touchscreen.

The emotional goal is to provide a sense of absolute control and safety. By utilizing deep, light-absorbent backgrounds, we minimize glare in dimly lit hallways, while high-chroma status indicators provide instant "glanceable" information from across a room. Every interaction should feel intentional, with physical-inspired feedback that confirms security actions.

## Colors

The palette is engineered for high-stakes readability and low-glare environments.

- **Primary (Emerald Green):** Used exclusively for "Secured," "Active," and "Access Granted" states. It represents safety and permission.
- **Secondary (Crimson Red):** Reserved for "Breach," "Alarm," and "Access Denied." This color demands immediate attention.
- **Tertiary (Security Blue):** Used for informational elements, system updates, and non-critical interactive components like settings.
- **Neutral (Midnight & Slate):** The foundation. We use a deep navy base (`#0F172A`) to eliminate the "washed out" look common on smaller LCDs, with Slate layers to create depth.

## Typography

This design system employs a tiered typography strategy to ensure the interface is readable from a distance of 3-5 feet.

- **Space Grotesk** is used for headlines and status readouts. Its geometric, technical character reinforces the high-tech security theme.
- **Inter** is used for all functional body text and descriptions, providing maximum legibility for system logs and instructions.
- **JetBrains Mono** is utilized for technical labels (e.g., timestamps, sensor IDs, and PIN entry digits), evoking a secure, encrypted feel.

**Scale Note:** Standard font sizes are increased by approximately 20% compared to traditional mobile apps to compensate for the hardware's resolution and the user's distance from the wall-mounted unit.

## Layout & Spacing

The layout is built on an **8px grid system**, optimized for a **Fixed Grid** model of 800x480 pixels (the standard 7-inch Raspberry Pi resolution).

### Touch Targets

Because this is a hardware interface, the minimum touch target is **64px**, significantly larger than standard mobile (44-48px). This accounts for the lack of haptic feedback and the "reach-and-tap" ergonomics of a wall-mounted screen.

### Layout Principles

- **Safe Margins:** A 24px margin is maintained around the screen perimeter to ensure tap accuracy and avoid physical bezel interference.
- **Split View:** The layout typically splits into a 60/40 ratio. The larger section displays primary status or camera feeds, while the smaller section provides quick-action controls (Arm/Disarm).

## Elevation & Depth

To create a tactile, "dashboard" feel, this design system uses **Tonal Layers** combined with **Inner Shadows**.

- **Base Layer:** The deepest navy background.
- **Surface Layer:** Slightly lighter slate blocks that house specific control groups (e.g., individual room sensors).
- **Interactive Elements:** Buttons utilize a subtle 1px top-highlight (inner glow) to simulate a physical edge and a soft drop shadow to appear raised above the surface.
- **Active States:** When a button is pressed or a security mode is active, the element should appear "pressed" into the UI using an inner shadow (inset), providing visual confirmation in the absence of physical travel.

## Shapes

The shape language is **Rounded (Level 2)**. This balance avoids the harshness of sharp corners—which can feel dated—while maintaining enough structure to feel "industrial" and secure.

- **Standard Elements:** 8px (0.5rem) corner radius for most cards and containers.
- **Primary Actions:** Large buttons or toggles use 16px (1rem) corner radius for a softer, more inviting touch area.
- **Keypad Buttons:** Perfectly circular buttons or high-radius squares are used for PIN entry to differentiate numeric input from structural UI.

## Components

### Buttons & Keypad

- **Security Buttons:** Large (min 80px height) with high-contrast icons.
- **The Keypad:** 72px circular buttons with `label-caps` typography. High active-state contrast to prevent entry errors.

### Status Chips

- Small, high-visibility badges used in sensor lists. Emerald Green for "Closed/Secure," Amber for "Open," and Crimson for "Tamper."

### Input Fields (PIN)

- Instead of standard text boxes, use a series of underlined "slots" or circular dots that fill in as the user taps, reinforcing the encrypted nature of the interaction.

### Camera Cards

- Video feeds are framed with a 2px stroke. If motion is detected, the stroke pulses in Security Blue. If a person is identified, the stroke turns Emerald Green.

### Control Toggles

- Oversized switches (min 100px width) for arming the system. These require a "Slide to Arm" gesture rather than a simple tap to prevent accidental triggers.
