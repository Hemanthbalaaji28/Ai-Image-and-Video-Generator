---
name: "ArtFlow Studio"
description: "Premium dark creative workspace for AI image and video generation with intelligent prompt refinement."
---

## Overview

ArtFlow Studio is an all-in-one AI image and video generation workspace built for creators, concept artists, and art directors. The design system balances quiet, distraction-free dark surfaces with deliberate violet and cyan accents so that generated media—never the interface chrome—commands attention.

The visual language is **Minimalist Technical Dark**: deep obsidian grounds (`#0B0D12`), crisp slate-charcoal cards (`#141720`), subtle hairline separation, and smooth, restrained motion. It explicitly avoids excessive neon glows, heavy gradients, glowing borders, and frosted-glass blur effects.

## Colors

The palette anchors on a deep obsidian canvas (`#0B0D12`) and elevated card surfaces (`#141720`), paired with an electric violet primary (`#9275F5`) for primary creation actions and a cool cyan secondary (`#55C7D9`) for AI prompt refinement and secondary highlights.

- **Surface & Containers:** Deep neutral darks (`#0B0D12` to `#252A38`) create clear spatial hierarchy without harsh contrast.
- **Primary (`#9275F5`):** Reserved for primary generation actions, active navigation states, and key interactive controls. Paired with deep dark ink (`#0B0D12`) for crisp readability.
- **Secondary (`#55C7D9`):** Signals AI-refined prompt intelligence, active video/motion cues, and secondary status accents.
- **Semantic Status:** Muted, legible status hues for queued, processing, completed, and failed generation states.

```yaml
colors:
  surface: "#0B0D12"
  on-surface: "#F0F0F8"
  on-surface-variant: "#AAABB2"
  surface-container-low: "#10131A"
  surface-container: "#141720"
  surface-container-high: "#1C202B"
  surface-container-highest: "#252A38"
  primary: "#9275F5"
  on-primary: "#0B0D12"
  primary-container: "#2B1F5C"
  on-primary-container: "#E7DEFF"
  secondary: "#55C7D9"
  on-secondary: "#001F24"
  secondary-container: "#0F3138"
  on-secondary-container: "#9AF0FF"
  outline: "#3B3F4C"
  outline-variant: "#222633"
  error: "#FF897D"
  on-error: "#410002"
  error-container: "#4C1414"
  on-error-container: "#FFDAD6"
  success: "#4ADE80"
  on-success: "#052E16"
  warning: "#FBBF24"
  on-warning: "#451A03"
```

## Typography

All interface copy, headings, and controls use **Inter** for clean geometric legibility at every density, paired with **JetBrains Mono** for character counters, model identifiers, and API usage quotas. Numbers in metrics, counters, and timestamps use `tabular-nums`.

```yaml
typography:
  display-lg:
    fontFamily: "Inter"
    fontSize: 36px
    fontWeight: 600
    lineHeight: 44px
    letterSpacing: -0.75px
  display-lg-mobile:
    fontFamily: "Inter"
    fontSize: 28px
    fontWeight: 600
    lineHeight: 34px
    letterSpacing: -0.5px
  headline-lg:
    fontFamily: "Inter"
    fontSize: 24px
    fontWeight: 600
    lineHeight: 32px
    letterSpacing: -0.4px
  headline-md:
    fontFamily: "Inter"
    fontSize: 18px
    fontWeight: 600
    lineHeight: 26px
    letterSpacing: -0.2px
  title-md:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 600
    lineHeight: 22px
    letterSpacing: -0.1px
  body-lg:
    fontFamily: "Inter"
    fontSize: 15px
    fontWeight: 400
    lineHeight: 24px
    letterSpacing: 0px
  body-md:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 400
    lineHeight: 20px
    letterSpacing: 0px
  body-sm:
    fontFamily: "Inter"
    fontSize: 13px
    fontWeight: 400
    lineHeight: 18px
    letterSpacing: 0px
  label-lg:
    fontFamily: "Inter"
    fontSize: 14px
    fontWeight: 500
    lineHeight: 20px
    letterSpacing: 0px
  label-md:
    fontFamily: "Inter"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0.1px
  mono-sm:
    fontFamily: "JetBrains Mono"
    fontSize: 12px
    fontWeight: 500
    lineHeight: 16px
    letterSpacing: 0px
```

## Layout & Spacing

Desktop uses a persistent compact left navigation rail (`72px` collapsed, `220px` expanded) paired with a centered workspace (`max-width: 1200px` for dashboard and library views, fluid studio split for Create Studio). Mobile collapses the sidebar into a slide-over navigation drawer. All spacing follows a strict `4px` / `8px` grid.

```yaml
spacing:
  gutter-xs: 4px
  gutter-sm: 8px
  gutter-md: 16px
  gutter-lg: 24px
  gutter-xl: 32px
  section: 40px
  page-margin: 24px
```

## Elevation & Depth

Hierarchy relies on tonal surface stepping (`#0B0D12` ground -> `#141720` cards -> `#1C202B` elevated controls) and crisp `1px` low-contrast outlines (`outline-variant: #222633`). Drop shadows, neon glows, and `backdrop-blur` glassmorphism are prohibited so that generated artwork remains the brightest, sharpest element on screen.

## Shapes

Cards, panels, and prompt editors use generous `12px` to `16px` corner radii (`rounded-md` / `rounded-lg`), while buttons, inputs, and chips use `8px` to `12px` (`rounded` / `rounded-md`). Nested elements step their radius down proportionally.

```yaml
rounded:
  sm: 6px
  DEFAULT: 10px
  md: 12px
  lg: 16px
  xl: 20px
  full: 9999px
```

## Motion & Micro-interaction

Animations are smooth, minimal, and functional—limited to `opacity`, `transform`, and subtle color transitions. No decorative loops, pulsing dots, or layout-shifting transitions.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-enter:
    duration: 220ms
    delay: 0ms
    timingFunction: cubic-bezier(0.2, 0, 0, 1)
  surface-exit:
    duration: 150ms
    delay: 0ms
    timingFunction: cubic-bezier(0.4, 0, 1, 1)
```

## Voice & Content Strategy

- **Tone:** Direct, calm, and studio-grade. Never hype-heavy or buzzword-laden.
- **Capitalisation:** Sentence case for headings, buttons, and navigation labels (`Create Image`, `Enhance with AI`, `My Creations`).
- **Action Labels:** Clear verb-first labels (`Generate Image`, `Use refined prompt`, `Reuse prompt`).
- **States:** Empty, queued, processing, saving, and failed states explain exactly what is happening and offer a concrete next action without fake percentages.

## Components

Component implementations live as individual HTML sticker sheet files in
`components/`. Each file contains the canonical, styled HTML components with
`<!-- COMPONENT: name -->` comment markers. Read each file before use.

- **Button** → `@components/button.html` — `button-primary`, `button-icon`, `button-with-icon`
- **Card** → `@components/card.html` — `card-elevated`, `card-action`, `card-interactive`, `card-interactive-2`
- **Input Field** → `@components/input-field.html` — `input-field-text`, `input-field-icon`
- **Tabs** → `@components/tabs.html` — `tabs-horizontal`, `tabs-with-icon`
