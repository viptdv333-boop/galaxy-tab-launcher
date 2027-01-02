# Galaxy Tab Launcher

A touch-first Windows desktop shell inspired by Samsung One UI. Designed for tablets, touch monitors and handheld PCs.

## Features

- Touch-friendly home screens, app drawer, folders and favorites
- Double-tap or double-click inside an app to reveal the four navigation buttons
- Automatic discovery of Windows apps, Steam games and portable programs with duplicate shortcuts merged
- Long-press a pinned file to remove the shortcut or move the original file to the Recycle Bin after confirmation
- Gesture navigation, recent windows and window switching
- Quick settings with network, audio, display, power and keyboard controls
- Battery level and charging indicator
- Custom wallpapers, themes, grid sizes and icon sizes
- Windows and Android-style desktop switching

## Screenshots

![Quick settings](docs/images/quick-settings.png)

![Layout settings](docs/images/layout.png)

## Installation

Download the x64 installer for Intel and AMD PCs or the ARM64 installer for Windows on ARM from Releases. Choose the installation language in the setup dialog. The launcher can run alongside Windows or be selected as the shell at sign-in. Changing the shell requires Windows confirmation. Save open work before switching shells.

Use **Ctrl + Alt + F10** to switch between desktops. The notification-area icon also opens the launcher. If Windows hides it, check the notification area's overflow menu.

## Languages

English, Russian, French, German, Simplified Chinese, Italian, Mongolian, Spanish and Turkish. Choose the interface language in Settings → General → Interface language, or follow the supported Windows language. Windows input languages can be managed from the same page.

## Build

On Windows, install Node.js and run:

```powershell
npm ci
npm run package:windows
npm run verify:windows
```

Installers are written to `release/`. Some native helpers in the ARM64 package run under x64 emulation.

## Author

[@viptdv333-boop](https://github.com/viptdv333-boop)
