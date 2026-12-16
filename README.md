# Rosso Touge F40

1440p–4K Ferrari F40 mountain touge driving simulator built with Three.js, React, and Electron. Features manual 5-speed shifting, PS5 DualSense & keyboard controls, continuous day-to-night lighting, and wide-angle speed optics.

## Download Playable macOS & Windows Builds

Once pushed to GitHub, the **Build Desktop Releases** GitHub Actions workflow automatically builds native installers for both platforms:

- **macOS (Apple Silicon & Intel)**: `.dmg` disk image & `.zip` app bundle (with matching F40 Dock icon)
- **Windows (x64)**: `.exe` Setup Installer & Portable `.exe` (with matching F40 Taskbar icon)

Download builds from the **Releases** tab or from the latest run under the **Actions** tab.

> Note for macOS first launch (unsigned build): If Gatekeeper prompts on first open, right-click **Rosso Touge F40.app** → **Open** (or run `xattr -cr "/Applications/Rosso Touge F40.app"`).

## Controls

- **Drive / Steer**: `W A S D` or Arrow Keys (PS5 DualSense: `R2`/`L2` + Left Stick)
- **Shift Up / Down**: `E` / `Q` or `Shift` / `Ctrl` (Controller: `R1` / `L1`)
- **Camera POV (Chase / Cockpit)**: `C` (Controller: `Triangle`)
- **Handbrake / Reset**: `Space` / `R`
- **Hide / Show HUD**: `H` · **HUD Studio**: `U`

## Local Development & Desktop Packaging

```bash
# Run web version (http://localhost:3000)
npm install
npm run dev

# Build desktop installers locally
npm run build:mac   # Run on macOS for .dmg / .zip
npm run build:win   # Run on Windows for Setup & Portable .exe
```
