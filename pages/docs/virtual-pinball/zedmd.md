---
title: Set up a ZeDMD
template: doc.html
description: Turn your PPUC/DMD into a ZeDMD for a virtual pinball cabinet. Flash the ZeDMD firmware for 128x32, 192x64 or 256x64 in your browser or by drag and drop, then set it up in its menu.
scripts:
  - assets/js/zedmd-flasher.js
  - assets/js/dmd-menu.js
---
# Set up a ZeDMD

<div class="display-box"><img src="../../../assets/img/hero/zedmd.webp" alt="A PPUC/DMD showing the ZeDMD logo" width="1600" height="540"></div>

With ZeDMD, your PPUC/DMD becomes the display of a virtual pinball cabinet connected over USB.
[ZeDMD](https://github.com/PPUC/ZeDMD) is free and open-source software.

## Get the firmware

<div class="zf" data-zedmd-flasher data-base="../files/">
  <fieldset class="zf-displays">
    <legend>Your display</legend>
    <label class="zf-option"><input type="radio" name="zf-display" value="RP2350_128x32_PPUCDMD" checked><span class="zf-option-title">128x32</span></label>
    <label class="zf-option"><input type="radio" name="zf-display" value="RP2350_192x64_PPUCDMD"><span class="zf-option-title">192x64</span></label>
    <label class="zf-option"><input type="radio" name="zf-display" value="RP2350_256x64_P2_PPUCDMD"><span class="zf-option-title">256x64</span><span class="zf-option-sub">2 mm pixels</span></label>
    <label class="zf-option"><input type="radio" name="zf-display" value="RP2350_256x64_P1875_PPUCDMD"><span class="zf-option-title">256x64</span><span class="zf-option-sub">1.875 mm pixels</span></label>
  </fieldset>
  <label class="zf-keep"><input type="checkbox" name="zf-keep"><span><strong>Click if ZeDMD is already flashed on this display.</strong> Brightness, RGB order and your other settings stay as they are.</span></label>
  <div class="zf-actions">
    <button type="button" class="btn btn--primary" data-zf="flash" disabled>Flash in the browser</button>
    <a class="btn" data-zf="download" href="#">Download .uf2</a>
  </div>
  <div class="zf-progress" hidden><span></span></div>
  <p class="zf-status" aria-live="polite"></p>
</div>

**Flash in the browser** works in Chrome, Edge and Opera GX. Not using any of those browsers? Click
**Download .uf2** and follow the steps below.

## Flash by drag and drop

1. Disconnect the display. Hold down the **BOOTSEL** button near the USB-C port.
2. While you hold it, connect the display's USB-C port to your computer. Let go of the button.
3. Your computer shows a new drive called **RP2350**. Drag the `.uf2` file onto it.
4. The drive disappears after a few seconds: the firmware is flashed, and the display restarts as a ZeDMD.

## First start

After successfully flashing the firmware, ZeDMD opens its settings menu. Set it up to your liking, then leave the menu by
clicking **EXIT**: only then does ZeDMD start listening for connections.

<figure class="dmd-sim" data-dmd-menu="zedmd" data-version="6.1.4" data-size="128x32"></figure>

- **EXIT:** VALUE + or VALUE − saves the settings and restarts the ZeDMD.
- **RGB ORDER:** change it until the corner marked **RED** is red, **GREEN** green and **BLUE** blue. The first
  press sets it to 0 and restarts the ZeDMD into the menu.
- **BRIGHTNESS:** from 1 to 10.
- **DEBUG:** keep it at 0, unless a ZeDMD developer asks you otherwise.
- **LED TEST:** fills the display with red, green, blue and grey, one per press.
- **MODE: USB** and **USB PACKET SIZE** are fixed.

To open the menu again later, press <kbd>MENU ←</kbd> or <kbd>MENU →</kbd>.
