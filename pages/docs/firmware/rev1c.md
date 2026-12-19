---
title: REV 1C (Supporter Edition)
template: doc.html
updated: 19 December 2026
description: Update a PPUC/DMD REV 1C. Get the files for your device, then update its SD card.
---
# REV 1C (Supporter Edition)

<div class="display-box display-box--board"><img src="../../img/card-rev1c.webp" alt="A PPUC/DMD REV 1C" width="1280" height="560"></div>

This is the update guide for the REV 1C PPUC/DMD board, sold by
[Jan's Pinball Mods](../../distributors.md#janspinballmods) from mid September to the end of November 2025. It is
recognizable by the RP2040 built onto the board, with the ESP32-S3 and the Raspberry Pi Zero 2W plugged onto pin
headers.

## What you need

<ul class="needs">
  <li><span class="need-pic"><img src="../../img/need-sd-reader.svg" alt="A micro SD card going into a USB micro SD reader" width="480" height="320"></span><span>A micro SD card reader, or a micro SD card slot in your computer</span></li>
  <li><span class="need-pic"><img src="../../img/need-computer.svg" alt="A laptop" width="480" height="320"></span><span>A PC or laptop with an available USB port</span></li>
  <li><span class="need-pic"><img src="../../img/need-etcher.svg" alt="A program writing a firmware image onto a micro SD card" width="480" height="320"></span><span><a href="https://etcher.io">balenaEtcher</a> installed on your computer</span></li>
</ul>

## Get the image file

Around December 2026, every owner of a REV 1C was sent an email with a device ID that matches the number on
their Raspberry Pi Zero 2W. If you didn't receive this email, for example because you bought the machine with the
PPUC/DMD already present, then send a message through the [contact form of Jan's Pinball Mods](https://janspinballmods.com/contact/).

<!-- firmware-find -->

## Update the software on the SD card

<div class="display-box display-box--anim"><img src="../../img/sd-card-update.svg" alt="The game is turned off, the micro SD card goes from the Raspberry Pi into a card reader on the computer, the .img.xz file is written to it with balenaEtcher, and the card goes back into the Raspberry Pi" width="640" height="330"></div>

1. Turn the game off and download the firmware image above.
2. Take the micro SD card out of the Raspberry Pi and put it into your card reader.
3. Update the software on the SD card with balenaEtcher.
4. Put the SD card back into the Raspberry Pi and start the game to check that all is well.
