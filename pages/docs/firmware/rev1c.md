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

## 1. What you need

<ul class="needs">
  <li><span class="need-pic"><img src="../../img/need-sd-reader.svg" alt="A micro SD card going into a USB micro SD reader" width="480" height="320"></span><span>A micro SD card reader, or a micro SD card slot in your computer</span></li>
  <li><span class="need-pic"><img src="../../img/need-computer.svg" alt="A laptop" width="480" height="320"></span><span>A PC or laptop with an available USB port</span></li>
  <li><span class="need-pic"><img src="../../img/need-etcher.svg" alt="A program writing a firmware image onto a micro SD card" width="480" height="320"></span><span><a href="https://etcher.io">balenaEtcher</a> installed on your computer</span></li>
</ul>

## 2. Get the image file

Around December 2026, every owner of a REV 1C was sent an email with a device ID that matches the number on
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

4. Put the SD card back into the Raspberry Pi and start the game to check that all is well.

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
