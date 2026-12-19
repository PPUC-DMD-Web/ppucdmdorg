---
title: REV 1A & REV 1B (Supporter Edition)
template: doc.html
updated: 19 December 2026
description: Update a PPUC/DMD REV 1A or REV 1B. Flash DMDreader onto its Raspberry Pi Pico, then get the files for your device and update its SD card.
---
# REV 1A & REV 1B (Supporter Edition)

<div class="display-box display-box--board"><img src="../../img/rev1ab-board.webp" alt="A PPUC/DMD REV 1A, with its Raspberry Pi Pico between the Raspberry Pi and the ESP32-S3" width="659" height="288"></div>

This is the update guide for the REV 1A and REV 1B PPUC/DMD boards, released in July 2025 and sold by
[Jan's Pinball Mods](../../distributors.md#janspinballmods).

## What you need

<ul class="needs">
  <li><span class="need-pic"><img src="../../img/need-sd-reader.svg" alt="A micro SD card going into a USB micro SD reader" width="480" height="320"></span><span>A micro SD card reader, or a micro SD card slot in your computer</span></li>
  <li><span class="need-pic"><img src="../../img/need-usb-cable.svg" alt="A Micro USB to USB-A cable" width="480" height="320"></span><span>A Micro USB to USB-A cable for the Pico</span></li>
  <li><span class="need-pic"><img src="../../img/need-computer.svg" alt="A laptop" width="480" height="320"></span><span>A PC or laptop with an available USB port</span></li>
</ul>

In this guide:

- [**Get your files**](#get-your-files): the newest firmware image and color file made for your device.
- [**1. Update DMDreader**](#1-update-dmdreader): flash the newest DMDreader onto the Raspberry Pi Pico.
- [**2. Update the software on the SD card**](#2-update-the-software-on-the-sd-card): put the new firmware
  image on the SD card of the Raspberry Pi.

## Get your files

Type the number printed on your Raspberry Pi, the larger green board upside down on the left, to get the newest
firmware image and color file made for your device.

<!-- firmware-find -->

## 1. Update DMDreader

<div class="display-box display-box--anim"><img src="../../img/pico-bootsel.svg" alt="The game is turned off, the Pico is taken off the board, BOOTSEL is held down while the USB cable is plugged into the computer, then the RPI-RP2 drive appears" width="640" height="330"></div>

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

Prefer a video demonstration? [Click here.](https://www.youtube.com/watch?v=os4mv_8jWfU)

## 2. Update the software on the SD card

1. Download the firmware image above.
2. Take the micro SD card out of the Raspberry Pi and put it into your card reader.
3. Update the software on the SD card as shown in [this video](https://drive.google.com/file/d/12rZP5NDtXh-hpvE5iITfu5ZzG9rINzXC/view).
4. Put the SD card back into the Raspberry Pi and start the game to check that all is well.
