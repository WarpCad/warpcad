# Tutorial: a bracket driven by variables

You will build an L-shaped wall bracket whose sizes are named numbers. Afterwards you can make it
longer, thicker or take a different screw by typing one value. It ends as `wall-bracket.stl`.
[Open the wall bracket in WarpCad](https://app.warpcad.com/#/share/v1/zVlLj9s2EL7nVyyI3iobfEiypFsR9FQERVG0QbHYA20zXsV6OHp4d7Pwfy8k2yLFoSTK2SC57UrzcfjNzMcZ0a8o46lAEfrIk-RuXfDNXlTIQVleNU_R6d0rircoQkdeLF7Y5xXbLwhyUH44P1tuxac4E8hBB17wtETR63XFRGS76hE5aB9nzQpZna5FgRx05EktUORjB9VZXKEIpSlyUBpnKHKxg1L-jCKC8cnknNo5f4q3Y76ZyTd1L759s2tm5_pRxLvHati3a_LNrrwDs2_Xznf1GG_2mSjLEfcm71fnRt-ene9yU4in2_x6Rr9-328RH83xzpPm-ae8SOuEXzdy9-sdXjY7l06lk029zuPt1c_q6udQxGlcxUexPBs0Ojj7eF-vxR3peS_jrwJF96_olyMvZLmfnO7JuQaVBzI7pwcHbURWiQJF9wvqL4m3YiykPl4RjFeuswi8pUd8QsKQrciKecyh-GGQwSLNj-L6X3DlUxU8K5u4LNu_El41gap4sROVMQplfRBFKbaiNL6W5I9iU-XN3g1bxw5-cFCRV7yK8wxF97h9ZLf38La9A_5jTICxgRd2YAK-gRbBb8ArnMMrHOKFnQUJ5jAhxFIfdFQfSvGPSORyeH6zPsqMHzoCXc_YFXl9WDbvhmN-oSsKnm1LFN1P5fVhNCmkf2jw59bmuXFRxCK7pgDFWRlvxQI5aCuSin9IUaQ0Ap7Eu6xbkvXptC9VPgbuN7MBawEuLwN77iHd8QyY-N28ZbgY2PNXEP-8rsYSsM7zpFuy64fNU8GzZZ01i3Ri-Kf5t-0WVrK-nA2Srxa5Rgp5VtapsImGA-BS1i9JnG2FnON8g7AvNoq0L0-09reNeSpafUrtNo345Fw13M40s0XsqecQ2HCf7cr2UDUR74vWZGFqd_SGdjfBwrpdW0RjghQEvFHrm_Bk3dUtQjWL4mB3x86CevNIUTxLLvSHy4XiXjAouTELLfHRsLcWhjiz4NvlorOgN7OA0ZggBQHfRy66J_ZGFOlcivQt5eLOkgubKxf_zeXiLqq66CYH6sEstPTHU-BOxtztTyTZLmkbO3bCszZuIOWgQ3zMq3Yk2TYDWS9P4VSi-kXg31p9hvhNRAICDNW3CJaBS30fr1hIgzCkvukQmUny1tHBFKwpkgBglNhqNXmKTHEMZinO_fGKC_oFYBgTLBQ3ORTQ4GdTXNCrCWZ9OWARv4lIQMB3U5xG8ubpwxCsKZIAYFRcyOYqTv0MZFT_DCzrdVXwTSW19vflSf9j0PAxqXzsWozSNvODzQE4nTLt2xPs_Cfb7UCiFoVoEtI96OarsnpJxPL8dihDDExR4C24ku79mNKWzxMvDhu-bc_m_LPYVIvycrAdRVG25UYdVIgyT-rLlUSWFylPmqtyUexEs_oF2lw279KX5y_Hw2NNv7gxr5vwJPlmjyKfOeiQn0td_ckmQvRfTOj5__ZWXvlJpfeSEOKazBgw801mLjALTGYeMPvNZOYDs_edmX5BrVv-N2SpXQDruJ0VLgS42ApHMADuB4CEANO0M9Vu5nTDujPU78N0yyfzkjCPL52hdg5ohpRgSQherABrOmKt31gAcGANBommSslNH2QA_H4QTEGKKfl9xFr_zgTgP6zBoBAo-WANBrVByZ_DYFAglPw1Yq3P-gD8cQyszdAA_J812FBDfBhsKJrNiLU-XgFwPAbWxhYA3luDDTUkTw6tfwHLfMAStlEdSq9SPjmorHh6MPShV7TOi2a6Ig66WDdTl9ig6N5Xnp30HtUBKQQSPARkCpAZgHQI6CpA17DVQY-eAvQMwEGPvgL0e0ag08kgrqAHisfAevOTYSXWsFCFUWtY0_okjo3giFoo1BB-uuqh9WYosUHPDvRCaRgOL6iWAusHV--E0k6LpqEPSltDRTN3Ag86o1zOmwVVa4D5s6BqHbDVKJSquWcBJOziCTzoklKe47E29EgJpbOgasW4bBzaO0AMJeyOx9rQMeVyE7GG_VJCg1lQta7ccByqFpKHIWFvItawe8rlJmINe6eEjgvJ0Dkl1BvUOlOLyPNH7AxdU57yKq3T6fTufw) to see it finished.

The steps are written for a computer; on a phone or tablet the same controls sit in
[other places](mobile.md). All numbers are millimetres, Z is up, and **Position** is the middle of
a shape. Press **Enter** after each number. [Variables](variables.md) explains them in full.

Start with an empty project (**File ▾ → New**).

## 1. Make the variables

1. In the Inspector find **Variables** and press **+**. Give the variable the **Name** `length`
   and the **Value** `60`, then press **Add variable**.
2. Add the rest the same way:

| Name | Value | Min | Max |
|---|---|---|---|
| `length` | `60` | `40` | `100` |
| `width` | `30` | `24` | `60` |
| `height` | `40` | `30` | `80` |
| `thickness` | `4` | `3` | `8` |
| `screw` | `4` | `3` | `5` |

3. Press **+** once more, name it `hole`, set **Kind** to **Formula**, type `screw + 0.5` and
   press **Create**.
4. Type the **Min** and **Max** values from the table into each variable's row. They stop a value
   that would push a hole off the bracket.

## 2. The base

1. Drag a **Cube** in.
2. Under **Parameters**, press the link button beside **Size X** and choose `length`. Bind
   **Size Y** to `width` and **Size Z** to `thickness`.
3. Set **Position** to `0`, `0`, `2`. Click an empty spot in the view.

## 3. The upright

1. Drag a second **Cube** in. Bind **Size X** to `thickness`, **Size Y** to `width` and **Size Z**
   to `height`. Click an empty spot.
2. In **Objects**, tick **Cube 2** first, then **Cube 1**. The first one moves.
3. Press **⇤ Align**. Press **X inside −**, then **Y center**, then **Z outside +**, and press
   **Escape**. The upright now stands on the base, flush with its end
   ([Align](snap-align.md)).
4. Click an empty spot. In **Objects**, tick **Cube 1** and **Cube 2** and press **∪ Union**.

![A plain L-shaped bracket: a flat base with an upright standing flush at one end.](./screenshots/tutorial-bracket-solid.png)

Align is a step the model remembers, so when a size changes it lines the two up again. A position
you typed stays as typed.

## 4. The holes

1. Click an empty spot. Drag a **Cylinder** in. Bind its **Diameter** to `hole`, set **Height** to
   `30` and **Position** to `-4`, `0`, `0`. Click an empty spot.
2. Add a second the same way at **Position** `12`, `0`, `0`.
3. Add two that lie sideways: bind **Diameter** to `hole`, set **Height** to `60`, set
   **Rotation Y** to `90`, and set **Position** to `-35`, `-8`, `25` for one and `-35`, `8`, `25`
   for the other. Click an empty spot after each.
4. In **Objects**, tick **Union 1** first, then the four cylinders, and press **− Subtract**.

![The bracket with two holes down through its base and two sideways through its upright.](./screenshots/tutorial-bracket-holes.png)

## 5. Change the numbers

In **Variables**, set `thickness` to `6`, `length` to `80` and `screw` to `3`. The base and upright
grow, the upright is still flush at the end, and every hole becomes 3.5 mm.

![The same bracket, longer and thicker, with smaller holes.](./screenshots/tutorial-bracket-changed.png)

The thicker base grows both ways from its typed position, so it now dips 1 mm below the grid. That
does not matter for printing: a slicer drops the part onto its bed.

Set `thickness` back to `4`, `length` to `60` and `screw` to `4`.

## 6. Name it and export it

1. In **Objects**, click the bracket. Press the pencil beside its name, type `Wall bracket` and
   press **Enter**.
2. Choose **File ▾ → Export…**, pick **Selection** and **STL**, and press **Export**. You get
   `wall-bracket.stl`, 60 × 30 × 44 mm.

For a bracket that carries weight, print it lying on its side, so the layers run along the L and
not across the corner.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
