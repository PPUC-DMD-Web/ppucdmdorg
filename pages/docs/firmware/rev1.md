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

## 3. Flash the firmware to the SD card

<div class="display-box display-box--anim"><img src="../../img/sd-card-update.svg" alt="The game is turned off, the micro SD card goes from the Raspberry Pi into a card reader on the computer, the .img.xz file is written to it with balenaEtcher, and the card goes back into the Raspberry Pi" width="640" height="330"></div>

1. Turn the game off and download the firmware image above.
2. Take the micro SD card out of the Raspberry Pi and put it into your card reader.
3. Open balenaEtcher and write the image to the SD card:

    1. Press **Flash from file** and choose the `.img.xz` file you downloaded. There is no need to unzip it.
    2. Press **Select target** and choose your micro SD card. Check its name and size: balenaEtcher erases
       everything on the drive you choose.
    3. Press **Flash!** and allow it if your computer asks for permission. Writing and checking the card takes a
       few minutes. If your computer asks to format the disk afterwards, click **Cancel**.

4. Put the SD card back into the Raspberry Pi.

## 4. Update DMDreader

<div class="display-box display-box--anim"><img src="../../img/pico-bootsel.svg" alt="The Pico is taken off the board, BOOTSEL is held down while the USB cable is plugged into the computer, then the RPI-RP2 drive appears" width="640" height="330"></div>

1. Take the Pico off the PPUC/DMD board. The game is still off from the step before.
2. Hold down the **BOOTSEL** button on the Pico.
3. Keep holding it and plug the USB cable into the Pico and your computer.
4. Let go of **BOOTSEL**. A drive called **RPI-RP2** appears on your computer.
5. Now flash the firmware below.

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

## Something not right?

<details class="faq" markdown>
<summary>The look-up doesn't find my device ID</summary>

Check that you typed all 16 characters. A device ID only has the digits 0 to 9 and the letters A to F, so there is no letter O: type a zero. Wait 25 seconds between look-ups. Still nothing? Send a message through the [contact form of Jan's Pinball Mods](https://janspinballmods.com/contact/).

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
<summary>The display stays dark after the update</summary>

Turn the game off and check that the micro SD card is all the way in the Raspberry Pi, then turn it on again. Still dark? Write the image to the card once more. If that doesn't help, send a message through the [contact form of Jan's Pinball Mods](https://janspinballmods.com/contact/).

</details>

<details class="faq" markdown>
<summary>The RPI-RP2 drive doesn't appear</summary>

Unplug the USB cable, hold down BOOTSEL, plug the cable in and only then let go. Still no drive? Many micro USB cables can only charge: try another cable, and another USB port.

</details>

<details class="faq" markdown>
<summary>Nothing works after putting the Pico back</summary>

Turn the game off and check that every pin of the Pico sits in the header, none left over at either end, and that it's the same way round as before.

</details>
