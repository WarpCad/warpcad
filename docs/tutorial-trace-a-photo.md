# Tutorial: trace a photo into a part

A flat L bracket broke and you want another. You will load a picture of it, give it its real size
from the ruler beside it, let WarpCad trace the outline and its holes, and make it 4 mm thick. It
ends as `traced-part.stl`. [Open the traced part in WarpCad](https://app.warpcad.com/#/share/v1/pZVNbxs3EIbv_RUGz5TA-eSMzr0WKJCiF0GHjbyxFEtaYXedxDX03wuS6zZtnbRAfZG5-_DlzLsznJdw6c592ISfu3G-m8du39_ffRiH8113dz0M8xBiuAxzIcLth5dwvA-bMD328_6w-vLw_sv90wpCDMM1bMJ1PJ6P8_FTv25A2drE39X1XSGv3didp7B5Cfv-Mvdj2GxXbGtUy5wwW2Yhiv98knYxTKfjvp_CZvsaRxH87adz2KQYruPw4Xj6-vW1vH48Xur_w-n5dLz0IYZxOJWYpuF0vA8x7E_D1N-HzTw-9TFch-NlnorkdrtCX5u7u2Zk1cRGEQDW7O7GCSUxZNrFb4CVc_bsJCqoBZS1q4mYWyJjY-xXUFlprBZdhF3cpnXy-meeWJJZtOXkTABECnkXt-brCiVgANDkhZJGpUQGJo2yRgmmnMjfSmN3i6--4fd8O5Sf79mmstZyGlqiBCwWIdEa62mOhC7Cu7hVXFPBCJQlqefovoZCCWVkRC6hK7QECZMRMlJ0aQlKVs05ZysU1Z1OKatlZJbo2MQUyBGZK5ZrGI6KObMIR7PqjKmklEGtfKScmluIROQJoVDcKGYhBiwUNy0wTc4k0bymbcpAyZCqlLa4QAUNQDA61KxNEdXEC5PXuTKcszCyR-clQ8tKmJwa5Y0SUSLT6LkpiahrSi0oXbTEcjJRipBSfWQCnkGoOJ9x-UCJFAGFIySu5WZsJKqQipja4gMLclaBirWqyQ7GlPXrqqH_VTUr8GZoNhODbCyRbPleiamkKLWHEFqSWQFc3C2StCdIkFkstZ7E5lhmS5IMI6XWZWjFHOS3tTAvpYTigl5acQW5GWZJIZma5YjUzCkOJgT2yi01YUwkRGJWOG6cspHlWocrSIugYTYzB4_I7VHZSKbeLhZrObT-RswRl4oiUk8ZsfTIagnZEQCtSET0JVd3VRSpvbTSRQ2JwE1UIi1NiGruiTNJO7XpQYLMmo3edhhwSbfcbuCWcyRv1xa4iKtoNRmkeWUohsrCWjhuHCAUY3a72-62i6H_Mo9P03G4lAlx7ufDUOqp1FI3hhgO_fHhMJeK4Rjmz8dp_rF_qNd_Xbyb--sUNnC7fWtWrca-zKTXNb7Orml-PvXr9jLEMHfjQz-_Oeqmp2s_Tv19mTRvvP5zvi2z75c2U6_dOIca1uduvO672ibj8LHfz6tp7uZy6qd-bKljDGM_DaenuS7DZRjP3SnEcO7Hh76IL1vDJjDPPHy6PD5_0I9Ph2dqXbZ_rCrXoYby9zA3AX9NgG1dcvoXk_7CAwAvO28xTHN3vr59yEt4P4yXsNlCDMuG3e0_HPbHPvxqX_mkvwM) to see it finished.

The steps are written for a computer; on a phone or tablet the same controls sit in
[other places](mobile.md). [Tracing a photo](sketch-tracing.md) says more about each control and
about taking your own photo.

## 1. Get the practice photo

Save this picture: right-click it and choose **Save image as…** (on a phone, press and hold it).

![The practice photo: a dark L-shaped bracket with two round holes on a pale table, above a ruler marked from 0 to 22 cm.](./images/tutorial-trace-photo.jpg)

It is a drawing made to stand in for a photograph, so the answer is known: the bracket is
120 × 100 mm and its holes are 16 mm across.

## 2. Put it under a sketch

1. Start with an empty project (**File ▾ → New**).
2. Drag **Sketch** from the Library into the view. The sketch editor opens.
3. Press **Slices** in the Sketch toolbar.
4. Under **Reference image**, press **Add image…** and choose the picture you saved. It shows
   under the grid with a **Not to scale** badge.

## 3. Give it its real size

1. Press **Set scale**.
2. In the picture, drag along the ruler from its **0** mark to its **10** mark. The numbers are
   centimetres.
3. Type `100`, leave the unit at **mm**, and press **Apply**. The badge now reads
   **1 px = 0.2 mm**.

![The photo under the sketch at its real size, with a dashed line along 100 mm of the ruler and the badge reading 1 px = 0.2 mm.](./screenshots/tutorial-trace-scaled.png)

## 4. Trace it

1. Press **Auto-trace**.
2. Click once on the dark part itself, not on a hole. The banner says
   **Traced 1 outline and 2 holes**.
3. Press **Finish**.

![The traced outline over the bracket, with a dot at each corner and the two holes dashed.](./screenshots/tutorial-trace-outline.png)

With your own photo, this is the moment to drag a stray point back onto the edge.

## 5. Make it solid

1. Press the extrude button in the toolbar (it reads **Linear ▾**) and choose **Linear**.
2. Set **Height** to `4` mm.
3. Press **Slices** again, then **Remove image**. The outline stays. Leaving the photo in would
   save it inside your project, and in any link you share.
4. Press **Done**.

![The finished part: a flat L, 4 mm thick, with two round holes.](./screenshots/examples-traced-part.png)

## 6. Name it and export it

1. In the Inspector open **Objects** and click the part.
2. Press the pencil beside its name, type `Traced part` and press **Enter**.
3. Choose **File ▾ → Export…**, pick **Selection** and **STL**, and press **Export**. You get
   `traced-part.stl`, 120 × 100 × 4 mm.

Before printing a replacement traced from your own photo, check one hole against calipers. A photo
taken at a slant stretches one direction, and no scale setting fixes that.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
