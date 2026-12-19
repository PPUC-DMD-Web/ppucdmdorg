---
title: REV 1A & REV 1B (Supporter Edition)
template: doc.html
updated: 19 December 2026
description: Update a PPUC/DMD REV 1A or REV 1B. Flash DMDreader onto its Raspberry Pi Pico, then get the files for your device and update its SD card.
---
# REV 1A & REV 1B (Supporter Edition)

<div class="display-box display-box--board"><img src="../../img/rev1ab-board.webp" alt="A PPUC/DMD REV 1A, with its Raspberry Pi Pico between the Raspberry Pi and the ESP32-S3" width="659" height="288"></div>

This is the update guide for the REV 1A and REV 1B PPUC/DMD boards, released in July 2025 and sold by
[Jan's Pinball Mods](../../distributors.md#janspinballmods). These were the very first PPUC/DMD boards, recognizable
by the ESP32-S3, the Raspberry Pi Zero 2W and the RP2040 Pico all plugged onto pin headers.

## 1. What you need

<ul class="needs needs--2x2">
  <li><span class="need-pic"><img src="../../img/need-sd-reader.svg" alt="A micro SD card going into a USB micro SD reader" width="480" height="320"></span><span>A micro SD card reader, or a micro SD card slot in your computer</span></li>
  <li><span class="need-pic"><img src="../../img/need-usb-cable.svg" alt="A Micro USB to USB-A cable" width="480" height="320"></span><span>A Micro USB to USB-A cable for the Pico</span></li>
  <li><span class="need-pic"><img src="../../img/need-computer.svg" alt="A laptop" width="480" height="320"></span><span>A PC or laptop with an available USB port</span></li>
  <li><span class="need-pic"><img src="../../img/need-etcher.svg" alt="A program writing a firmware image onto a micro SD card" width="480" height="320"></span><span><a href="https://etcher.io">balenaEtcher</a> installed on your computer</span></li>
</ul>

## 2. Get the image file

Around December 2026, every owner of a REV 1A or REV 1B was sent an email with a device ID that matches the number on
their Raspberry Pi Zero 2W. If you didn't receive this email, for example because you bought the machine with the
PPUC/DMD already present, then send a message through the [contact form of Jan's Pinball Mods](https://janspinballmods.com/contact/).

<!-- firmware-find -->

## 3. Update the software on the SD card

<div class="display-box display-box--anim"><img src="../../img/sd-card-update.svg" alt="The game is turned off, the micro SD card goes from the Raspberry Pi into a card reader on the computer, the .img.xz file is written to it with balenaEtcher, and the card goes back into the Raspberry Pi" width="640" height="330"></div>

1. Turn the game off and download the firmware image above.
2. Take the micro SD card out of the Raspberry Pi and put it into your card reader.
3. Update the software on the SD card with balenaEtcher.
4. Put the SD card back into the Raspberry Pi.

## 4. Update DMDreader

<div class="display-box display-box--anim"><img src="../../img/pico-bootsel.svg" alt="The Pico is taken off the board, BOOTSEL is held down while the USB cable is plugged into the computer, then the RPI-RP2 drive appears" width="640" height="330"></div>

### Flash the firmware

<div class="zf">
  <p class="zf-version">Firmware version: <a href="https://github.com/PPUC/dmdreader/releases/tag/v0.6.0" title="See this release on GitHub"><strong>DMDreader 0.6.0</strong></a>, released 9 October 2026, for the Raspberry Pi Pico (RP2040)</p>
  <div class="zf-actions">
    <a class="btn btn--primary" href="../files/dmdreader-rp2040.uf2" download="dmdreader-0.6.0-rp2040.uf2">Download .uf2</a>
  </div>
</div>

1. Press **Download .uf2** above.
2. Drag the downloaded `.uf2` file onto the **RPI-RP2** drive.
3. Wait a few seconds until the drive disappears. DMDreader has now been flashed.
4. Unplug the USB cable and put the Pico back on the PPUC/DMD board. Make sure all pins line up correctly.
   Then start the game to check that all is well.

Prefer a video demonstration? [Click here.](https://www.youtube.com/watch?v=os4mv_8jWfU)
