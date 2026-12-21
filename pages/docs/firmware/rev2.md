---
title: REV 2
template: doc.html
updated: 21 December 2026
description: Update a PPUC/DMD REV 2. Get the files for your device, then update its SD card.
---
# REV 2

<div class="display-box display-box--board"><img src="../../../img/story/10-rev2-installed.webp" alt="A PPUC/DMD REV 2, with the Raspberry Pi on its 40-pin header" width="621" height="466"></div>

This is the update guide for the PPUC/DMD REV 2: the small board with the RP2354B built in and the Raspberry Pi
plugged onto its 40-pin header.

## 1. What you need

<ul class="needs">
  <li><span class="need-pic"><img src="../../img/need-sd-reader.svg" alt="A micro SD card going into a USB micro SD reader" width="480" height="320"></span><span>A micro SD card reader, or a micro SD card slot in your computer</span></li>
  <li><span class="need-pic"><img src="../../img/need-computer.svg" alt="A laptop" width="480" height="320"></span><span>A PC or laptop with an available USB port</span></li>
  <li><span class="need-pic"><img src="../../img/need-etcher.svg" alt="A program writing a firmware image onto a micro SD card" width="480" height="320"></span><span><a href="https://etcher.io">balenaEtcher</a> installed on your computer</span></li>
</ul>

## 2. Get your files

Around December 2026, every owner of a REV 2 was sent an email with a device ID that matches the number on
their Raspberry Pi Zero 2W. If you didn't receive this email, for example because you bought the machine with the
PPUC/DMD already present, then send a message through the [contact form of Jan's Pinball Mods](https://janspinballmods.com/contact/).

<!-- firmware-find -->

## 3. Flash the firmware to the SD card

<div class="display-box display-box--anim"><img src="../../img/sd-card-update-rev2.svg" alt="The game is turned off, the micro SD card goes from the Raspberry Pi into a card reader on the computer, the .img.xz file is written to it with balenaEtcher, and the card goes back into the Raspberry Pi" width="640" height="330"></div>

1. Turn the game off and download the firmware image above.
2. Take the micro SD card out of the Raspberry Pi and put it into your card reader.
3. Open balenaEtcher and write the image to the SD card:

    1. Press **Flash from file** and choose the `.img.xz` file you downloaded. There is no need to unzip it.
    2. Press **Select target** and choose your micro SD card. Check its name and size: balenaEtcher erases
       everything on the drive you choose.
    3. Press **Flash!** and allow it if your computer asks for permission. Writing and checking the card takes a
       few minutes. If your computer asks to format the disk afterwards, click **Cancel**.

4. Put the SD card back into the Raspberry Pi.

## 4. Start the update

<div class="display-box display-box--anim display-box--anim-sm"><img src="../../img/update-start-rev3.svg" alt="The game is turned on. After about 10 seconds the display turns off, about 5 seconds later it reboots into the menu, with the new version at the bottom right. The display is updated" width="400" height="166"></div>

1. Turn the game on. The update starts by itself.
2. After about 10 seconds, the display turns off completely. Leave the game on.
3. About 5 seconds later, the display reboots into the menu. At the bottom right you see the
   version it has updated to.
4. Change the settings to your liking, or exit the menu straight away. Turning the game off and on again is fine
   too: it does the same as exiting the menu. Your PPUC/DMD is now up to date.

## Possible issues

<details class="faq" markdown>
<summary>The look-up doesn't find my device ID</summary>

Check that you typed all 16 characters. A device ID only has the digits 0 to 9 and the letters A to F, so there is no letter O: type a zero. Wait 25 seconds between look-ups. Still nothing? Ask the [distributor](../../distributors.md) you bought your display from.

</details>

<details class="faq" markdown>
<summary>balenaEtcher doesn't show my SD card</summary>

Push the card all the way into the card reader, then try another USB port. The slot built into some laptops doesn't work with balenaEtcher: a USB card reader usually does.

</details>

<details class="faq" markdown>
<summary>balenaEtcher says the flash or the validation failed</summary>

Flash the card again, if you can with another USB port or card reader. If it keeps failing, contact the distributor you bought from.

</details>

<details class="faq" markdown>
<summary>The display remains single color after the update</summary>

Turn the game off and check that the micro SD card is pushed all the way into the Raspberry Pi. If you forgot to put it back after writing the image, insert it now. Then turn the game on again. If that doesn't help, flash the micro SD card one more time. If the display still remains orange, or shows one of the default colors selected in the menu, contact your [distributor](../../distributors.md).

</details>
