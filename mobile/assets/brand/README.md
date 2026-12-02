# brand/

SVG sources of the app's icons and splash image, all built from the mascot ("Sprout", see
`src/components/ui/mascot.tsx`). The PNGs in `assets/images/` are rendered from these at the sizes
`app.json` expects:

| Source | PNG | Size |
|---|---|---|
| icon.svg | images/icon.png | 1024×1024, opaque (iOS rounds the corners) |
| android-foreground.svg | images/android-icon-foreground.png | 512×512, transparent, mascot inside the 66% safe zone |
| android-background.svg | images/android-icon-background.png | 512×512 |
| android-monochrome.svg | images/android-icon-monochrome.png | 432×432, white on transparent (Android themed icons) |
| splash.svg | images/splash-icon.png | 512×512, transparent |
| favicon.svg | images/favicon.png | 48×48 |
| notification-icon.svg | images/notification-icon.png | 96×96, white on transparent (Android status-bar icon) |

After editing an SVG, re-render its PNG at the same size (any SVG renderer or browser screenshot),
then rebuild the app: icons and splash are native resources.
