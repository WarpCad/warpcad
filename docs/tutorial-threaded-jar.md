# Tutorial: a jar with a screw lid

You will build a small round jar with a printed thread on its neck, and the lid that screws onto
it. It ends as `jar.stl` and `lid.stl`. [Open the jar and lid in WarpCad](https://app.warpcad.com/#/share/v1/tVhNb-M2EL3vrzB4lgWR1Jd1K9L20HZRFNsWKIIcGImJlbVEl6KcbgP_94VkWx-kSFGOc7OpeRTfcObNjN5ASQoKEvAL4avXXGxXZFWlnL6udnkGHFAy0TwFx09vIM9AAtJvu7zMKF9v0YE8ZmsIHMD2IAF7nhe5yA_UvZg08NPmd-eVVWO9J5wUFUjeQJaTggrKQeIjB2xp_rwVIEG-A1Jatuv3axS6MIgw3qDQi6DnRb6zjgM3gCGEmw2OYIQD7KDg4ag_4rpgB3r5hy4HFpyU1RPjhdv-2hFBgQME4c9UaIhW9Z7yima00hj03A40FaxhMEHAc7wHB3AmiMhZCZJ7r12yZYCvZaD4wcxHMZ9g5znqZbyLnH8TcngZOawj5zlriM10OMsu2wTd2beckszlLOtz4M92jWYrzjIpD6r8_8aiwGFzbMrz05EZ4VXDeUfLZ7H9XIAEeg4oyAvjP54zp1nEoQP2uUhbC3_6YOuMs_3lX2jpYonZyJ_SswnnWWYunImWEYvhnUVXsFDcoOWkWN4os7V04mvoyP7Q05Etb5PK2lds3ssmtmYT63MXxubjPzK26wTBuxy5WaWkdOuyQXX5-1fzt01cSw06KRnlpMwqkNybnPXggJSVVV3Q1nJ-X9NeeqFdVquRplajsK_VvnfrWj3mCq-u1vPl-iPrtcTi6oo94Y0ZUirgg6q29Kar6_aEqxZRNNVutCD_Azn_q_pRcJKKPjW-nFfGKjChIn3Sz7tNyn1lN4sdNITWnDYH7xa6ul-Jbzvqnp5qmSglX3nae72fIYAhYqJF8oMtRgV8a_WJxr61LcqTVM1RrCnCsUziCvGRSNjWYhtnzHBSAR8kPuM3Ie9GFDdLKW5M4oPdwEyrrEVHAUqzQ1mLidmhrMWy2SHdUcJJmdJmOPBcPDs_OKDakj1tO666bOaX1zw7TR9N5g1nEQ2RUeuMbAu47IvRNcgPrx83kBsuuJNxlNlW8Rlv6JmptrdRCAMn27I94xYDJ8X2NpJgeEnwfk7-Ak6-XgN817fvQFBoNYGgBYKG5HbE6LW5KWRib_N-GppSX4KiJX0JUsZ25anSl_yWZ6e-5JXwfUqytgVhLzQV60qcguJAedVeEXIApxXb1acbAyXjBdkBBxSUP9Nm0zMUJOAFPdVVwPmBbJ-Cr-y_Vm9Z-hUkOHbAnrVnUD8TJgD97UF0-j_V4Ukf3kb2EMLYEokV5A-WSF9B3nXI0Zcf2eynSTPpY4oM-nkaNP5kIYN-nQfFCujzPGijgH7vQFJvLhv-ofcuVIy_GIzlGU7G_mONVUOAWGPVIEinPaGGAdUYqhOJjHzWH0-NgdxgLLeiMpZZY9WI-NcWi9QgqTrsuKmR7eppO7lFkGEHDUyqwhIMwdAGp0QEGmiRsRQouF6JJPlWLO80lmoVUaAXNTo6oBKk2Ov0-A08Mt6UZ-iAM6Qp2zQFyT3ul44WUt1t5S_A4QEuWIDzB7hwhBuLdGcUqfw2Wpys2lO7yBBJs3vHenaYeIiBdpjNEINGGFmwe7uZax0Fha96DYYzeEXC--2iRdBhbMB4EXQYHnCjd8wwQpBnsJuQ7x4IzWcbRgNCqkfRTMKogt5vN5Mzqp730Jl7VOW8h47vUVLz3iye0BSshyoCP7mTgpL1vUNh3xY1DBcc2KKGwYNDbfCgYazgyGA3oes9cOiC4_H46Ts) to see them finished.

The steps are written for a computer; on a phone or tablet the same controls sit in
[other places](mobile.md). All numbers are millimetres, Z is up, and **Position** is the middle of
a shape. Press **Enter** after each number. [Threads](threads.md) explains the thread settings.

Start with an empty project (**File ▾ → New**).

## 1. The body

Drag a **Cylinder** in. Set **Diameter** to `42` and **Height** to `24`, then **Position** to `0`,
`0`, `12`. Click an empty spot in the view.

## 2. The threaded neck

1. In the Library, open **Threads** and drag **Threaded rod** in.
2. Set **Size** to **M36**, then **Length** to `10` and **Position** to `0`, `0`, `28`. Click an
   empty spot.
3. In **Objects**, tick the cylinder and the rod and press **∪ Union**.

![A round jar body with a short threaded neck on top, still solid.](./screenshots/tutorial-jar-neck.png)

The neck overlaps the body by 1 mm, so the two join into one piece.

## 3. Hollow it

1. Click an empty spot. Drag another **Cylinder** in. Set **Diameter** to `26`, **Height** to `40`
   and **Position** to `0`, `0`, `23`. Click an empty spot.
2. In **Objects**, tick the jar (**Union 1**) first, then this cylinder, and press **− Subtract**.
3. Press the pencil beside its name, type `Jar` and press **Enter**. Click an empty spot.

![The jar hollowed out, with a threaded neck and a floor 3 mm thick.](./screenshots/tutorial-jar-hollow.png)

## 4. The lid

The lid is built beside the jar, upside down: its top lies on the grid, which is also how it
prints.

1. Drag a **Cylinder** in. Set **Diameter** to `42`, **Height** to `3` and **Position** to `60`,
   `0`, `1.5`. Click an empty spot.
2. Drag **Threaded nut** in from **Threads**. Set these **in this order**:
   - **Shape**: round
   - **Outer Ø**: `42`
   - **Size**: **M36** (before the nut is wide enough, WarpCad refuses this size)
   - **Length**: `10`
   - **Clearance**: `0.3`
   - **Position**: `60`, `0`, `7`
3. Click an empty spot. In **Objects**, tick the lid's disc and the nut and press **∪ Union**.
4. Press the pencil beside its name, type `Lid` and press **Enter**.

## 5. Export the two parts

1. With the lid selected, choose **File ▾ → Export…**, pick **Selection** and **STL**, and press
   **Export**. You get `lid.stl`.
2. Click an empty spot, tick **Jar** in **Objects**, and export it the same way: `jar.stl`.

![The finished jar and, beside it, the lid with its thread facing up.](./screenshots/tutorial-jar-finished.png)

## Printing them

Both print the way they stand, without support. The `0.3` mm **Clearance** is the gap that lets a
printed thread turn. If the lid is stiff on your printer, raise it to `0.4`; if it rattles, try
`0.2`.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
