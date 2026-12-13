# Pixel Arcade Start Screen Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add the "Pixel Arcade" start-screen style and a "Gelora 81" theme preset (SMAN 1 Cirebon), with the live camera inside an arcade cabinet and a PLAY button under it.

**Architecture:** One new view component following the KliwonNightView pattern (theme-driven colors, `cqmin` sizing against `.pb-screen`, `cameraFeed` slot, `SetupGearButton`), registered as style `arcade` and dispatched from the booth start screen and the admin preview.

**Tech Stack:** React 18, TypeScript, Tailwind, CSS keyframes in `index.css`. No test runner in the repo: verification is `typecheck`, `lint` and a rendered screenshot.

**Spec:** `docs/superpowers/specs/2026-12-13-pixel-arcade-start-screen-design.md`

## Global Constraints

- Style id `arcade`, label "Pixel Arcade". Theme preset id `gelora-81`, label "Gelora 81".
- Copy: `bumperCaption1` "ARE YOU READY?", `bumperTapToStart` "PLAY", `bumperBrand` "GELORA 81", `bumperCaption3` "@smansa_crb".
- No "H-1" anywhere. Logo at `public/art/smansa-cirebon.png`.
- All colors from the theme; all sizes in container units so the admin thumbnail scales.

## Review Focus

- Landscape booth screen: cabinet must still fit (screen height bound), title readable.
- No camera (admin preview / camera unplugged): screen shows sample photos, not black.
- Long copy (e.g. a longer brand): title wraps/shrinks instead of overflowing.
- Offline booth: pixel font falls back to monospace without layout breakage.
- Reduced motion: animations off.

---

### Task 1: Register the style and theme preset
**Files:** Modify `packages/types/src/index.ts` (style union + doc comment, `BOOTH_START_SCREEN_PRESETS`, `BOOTH_THEME_PRESETS`), `apps/booth/renderer/src/lib/appearance.ts` (`START_SCREEN_STYLES`).
- [ ] Add `'arcade'` and the presets. - [ ] `pnpm typecheck` passes.

### Task 2: PixelArcadeView
**Files:** Create `apps/booth/renderer/src/components/booth/startScreen/PixelArcadeView.tsx`; modify `apps/booth/renderer/src/index.css` (`pb-px-*` keyframes + reduced-motion block); add `public/art/smansa-cirebon.png` + README row.
**Interfaces:** `PixelArcadeView: React.FC<{ copy: BoothCopywriting; theme: BoothTheme; photos: string[]; cameraFeed?: React.ReactNode; background?: BoothBackground; onAdvance?: () => void; onOpenPin?: () => void }>`
- [ ] Implement. - [ ] Typecheck passes.

### Task 3: Wire it in
**Files:** Modify `apps/booth/renderer/src/screens/ContextBumperScreen.tsx`, `apps/booth/renderer/src/components/admin/StartScreenPreview.tsx`.
- [ ] Dispatch `arcade` with `cameraFeed={<StartCameraFeed fallbackSrc={PHOTOS[0]} />}` in the booth, sample photos in the preview.
- [ ] Typecheck + lint pass; screenshot portrait and landscape renders; commit.
