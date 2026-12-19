---
title: REV 3 & RetroDMD
template: doc.html
updated: 19 December 2026
description: Update a PPUC/DMD REV 3 or RetroDMD. Get the files for your device, then update its SD card.
---
# REV 3 & RetroDMD

<div class="display-box display-box--board"><img src="../../img/card-rev3.webp" alt="The back of a PPUC/DMD REV 3 and of a RetroDMD" width="1023" height="730"></div>

This is the update guide for the PPUC/DMD REV 3 and all RetroDMD displays, the current generation. Both are full-size boards
with the LED panels screwed directly onto them, the RP2354B built in and a Raspberry Pi Zero 2W plugged into the
40-pin header.

## 1. What you need

<ul class="needs">
  <li><span class="need-pic"><img src="../../img/need-sd-reader.svg" alt="A micro SD card going into a USB micro SD reader" width="480" height="320"></span><span>A micro SD card reader, or a micro SD card slot in your computer</span></li>
  <li><span class="need-pic"><img src="../../img/need-computer.svg" alt="A laptop" width="480" height="320"></span><span>A PC or laptop with an available USB port</span></li>
  <li><span class="need-pic"><img src="../../img/need-etcher.svg" alt="A program writing a firmware image onto a micro SD card" width="480" height="320"></span><span><a href="https://etcher.io">balenaEtcher</a> installed on your computer</span></li>
</ul>

## 2. Obtain device ID and download firmware

<div class="display-box display-box--anim display-box--anim-sm"><img src="../../img/device-id-rev3.svg" alt="The game is turned on. Then, on the back of the display, the second button, VALUE minus, is held down while the first button, MENU left, is pressed. The menu opens and the device ID is now visible" width="400" height="166"></div>

1. Turn the game on. Make sure you can reach the back of the display.
2. Hold down the second button from the left, **VALUE −**.
3. Keep holding it, press the first button, **MENU ←** and let go of both buttons straight away.
4. The menu opens and the display shows your device ID. Type it below and press **Find my files** to get the
   newest firmware image and color file made for your display.

<!-- firmware-find -->

Does the display not show a device ID? Contact the [distributor](../../distributors.md) you bought your display from.

## 3. Flash the firmware to the SD card

<div class="display-box display-box--anim display-box--anim-sm"><img src="../../img/sd-card-update-rev3.svg" alt="The game is turned off, the micro SD card goes from its slot on the board into the computer, the .img.xz file is written to it with balenaEtcher, and the card goes back into its slot" width="640" height="330"></div>

1. Turn the game off and download the firmware image above.
2. Take the micro SD card out of its slot on the board and put it into your card reader. On a REV 3 the slot is
   next to the Raspberry Pi and marked PUSH/RELEASE: press the card in gently and it springs out.
3. Open balenaEtcher and write the image to the SD card:

    1. Press **Flash from file** and choose the `.img.xz` file you downloaded. There is no need to unzip it.
    2. Press **Select target** and choose your micro SD card. Check its name and size: balenaEtcher erases
       everything on the drive you choose.
    3. Press **Flash!** and allow it if your computer asks for permission. Writing and checking the card takes a
       few minutes. If your computer asks to format the disk afterwards, click **Cancel**.

4. Push the SD card back into its slot until it clicks.

## 4. Start the update

<div class="display-box display-box--anim display-box--anim-sm"><img src="../../img/update-start-rev3.svg" alt="The game is turned on. After about 10 seconds the display turns off, about 5 seconds later it reboots into the menu, with the new version at the bottom right. The display is updated" width="400" height="166"></div>

1. Turn the game on. The update starts by itself.
2. After about 10 seconds, the display turns off completely. Leave the game on.
3. About 5 seconds later, the display reboots into the menu. At the bottom right you see the
   version it has updated to.
4. Change the settings to your liking, or exit the menu straight away. Turning the game off and on again also
   restarts the display. That's it: your PPUC/DMD is updated.

## Something not right?

<details class="faq" markdown>
<summary>The look-up doesn't find my device ID</summary>

Check that you typed all 16 characters. A device ID only has the digits 0 to 9 and the letters A to F, so there is no letter O: type a zero. Wait 25 seconds between look-ups. Still nothing? Ask the [distributor](../../distributors.md) you bought your display from.

</details>

<details class="faq" markdown>
<summary>balenaEtcher doesn't show my SD card</summary>

Push the card all the way into the card reader, then try another USB port. The slot built into some laptops doesn't work with balenaEtcher: a USB card reader usually does.

</details>

<details class="faq" markdown>
<summary>My computer wants to format the card, or says it can't read it</summary>

Click **Cancel** on Windows, or **Ignore** on a Mac. This is normal after writing the image: part of the card is in a format your computer can't read, while the Raspberry Pi can. Never format the card, as that erases the update.

</details>

<details class="faq" markdown>
<summary>balenaEtcher says the flash or the validation failed</summary>

Flash the card again, if you can with another USB port or card reader. If it keeps failing, the card may be worn out: write the image to a new micro SD card of the same size or larger.

</details>

<details class="faq" markdown>
<summary>The display stays dark for more than a minute</summary>

Turn the game off and check that the micro SD card is all the way in its slot, then turn it on again. Still dark? Write the image to the card once more. If that doesn't help, ask the [distributor](../../distributors.md) you bought your display from.

</details>
