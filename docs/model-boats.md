# Model boats: waterline, stability and speed

Ask the **Assistant** where a model boat's hull floats, whether it will tip over, and how fast it will go. It works
out the waterline from the hull's shape and the weight you say is aboard, then checks the boat stays upright and
estimates what it takes to push it along. This page covers what to ask, what to tell it, what the reply gives, and
what it leaves out.

## Where does it float?

**Before you start.** Connect the Assistant (see [AI partner](ai-partner.md)), and have the hull in the project as
**one body**, modelled upright with its keel down and its length along the X or Y axis. A hull from a sketch, a
lofted shape or a plain block all work, as long as the body is one closed solid. A hull that is open at the deck
(a tray or a canoe) is fine too: it is read as its outer shell. Know the weight of everything aboard, the hull
itself included, and roughly where the heavy parts sit.

**Example.** With a hull in the project, type:

> All up it weighs 1.5 kg with the battery 100 mm behind the middle. Where does it float?

1. Press **Send**. The Assistant asks for anything it does not know, such as how heavy the battery is, or whether
   the water is fresh or salt. It does not guess weights or positions.
2. A row named **Analysed hull** appears in the chat while the tool runs. Nothing in your project changes.
3. The reply gives the **draught** in millimetres (how deep the lowest point sits), the **freeboard** (how far the
   lowest edge of the deck stands clear of the water), how far the **stern sits down** (the trim, in degrees and as
   the difference between the two ends in millimetres), and whether the boat is **stable**.
4. It also gives the hull speed in knots, and the force and power needed to move the boat at a speed you name
   (or at hull speed, if you did not name one).
5. Under the reply a **Hull waterline** card lists the draught, freeboard, trim, GM and hull speed. Tap
   **Show on part**: the camera frames the hull, a red outline appears on it where the water meets it, and a label
   gives the draught. Tap **Hide marker** to take it off. The outline goes by itself when you edit the project or
   send the next message.

![The Assistant answering where a 1.5 kg boat floats: draught, freeboard, trim, GM and hull speed](screenshots/hull-reply.png)

![The hull with its waterline drawn on it and the draught label](screenshots/hull-waterline.png)

## Without the Assistant

You do not need an Assistant, a key or a connection to ask where a hull floats. Select the hull and the Inspector's
**Analyse** section gives the same answer, from the same figures the Assistant is told.

**Example.** Drag a **Cube** into the 3D view and set its **Size** to X `300`, Y `100`, Z `60`: a box hull 300 mm
long. With it selected, scroll the Inspector to **Analyse** and tap **Where does it float?**.

1. The panel opens on its inputs. Type `1` in **Weight** (kilograms, the whole boat with everything aboard), leave
   **Water** on **Fresh**, and leave **Speed** empty (it then means hull speed). Tap **Check**, or press Enter.
2. The panel gives a **Draught** of 33.3 mm (1 kg displaces 1 litre, and the hull's footprint is 0.03 m², so it sinks
   1 / 30 of a metre) and **Stable**, with the freeboard, trim, GM, hull speed, and the resistance and power at that
   speed. A line under them says a printed hull must be sealed. **Assumptions** and **Not checked** fold open.
3. Tap **Salt**, and the answer greys out: the inputs changed. Tap **Check** again for the sea's 32.5 mm.
4. Tap **Show on part** to see the waterline drawn on the hull with its draught label. The panel folds to its title
   and buttons so the hull is in view; **See the figures** opens it again, and **Hide marker** takes the waterline off.
5. Type `20` in **Weight**: the panel says **Sinks** and gives the most the hull can carry, 1.8 kg in fresh water.

A weight must be above zero (the field turns red and **Check** stays off until it is), and so must a speed if you
give one. The panel puts one weight at the hull's own centre. For a battery or motor at a place along the hull, ask
the Assistant (above). Nothing in your project changes, and an edit to the hull runs the check again with the same
inputs. A body that is not a closed solid, or is not modelled upright, gets a sentence saying why.

![The Where does it float? panel: a 300 mm box hull at 1 kg draws 33.3 mm and is stable, with its waterline shown](screenshots/hull-panel.png)

## What to tell it

| What | How to say it |
|---|---|
| The hull | Have it in the project as one body. The Assistant finds it itself. |
| The weights | *The hull weighs 400 g, the battery 300 g, the motor 150 g.* Every weight, in grams or kilograms. |
| Where they sit | *The battery is 100 mm behind the middle.* Or the name of a block you modelled for the battery: its centre is used. With no place given, a weight sits at the hull's own centre. |
| The water | *In the sea* for salt water. Fresh water is the default, and the reply says so. |
| A speed | *How much power to go 0.5 m/s?* The default is hull speed. |
| A picture | *Where does the hull float? Show me a picture with the waterline drawn.* The reply carries a picture with the outline, a ring and the draught on the hull; the far side of the outline shows through. |

## What it tells you

| Figure | Unit | What it is |
|---|---|---|
| Draught | mm | How deep the lowest point of the hull sits below the water. |
| Freeboard | mm | The height of the lowest deck edge above the water. Negative means water comes over the side. |
| Trim | degrees, mm | Which end sits lower, and by how much. A battery set back puts the stern down. |
| Heel | degrees | A lean to one side, from a weight that is off the centreline. |
| GM | mm | The metacentric height. Above zero, the boat rights itself when it rolls. Below zero, it capsizes. |
| Righting arm | mm | How hard the boat pushes itself upright at each lean, and the lean at which it gives up. |
| Hull speed | knots and m/s | The speed at which a displacement hull climbs its own wave: about 2.43 times the square root of the waterline length in metres. |
| Resistance and power | N and W | What it takes to push the hull through the water at a speed. This is **effective power**: what the propeller must put into the water, before the propeller and the motor take their share. |

A boat that is too heavy for its hull **sinks**, and the reply says so, with the most the hull can carry. A boat
whose weight is too high or whose hull is too narrow **capsizes**, and the reply says so, with the figures at the
last position tried.

## What it assumes

The Assistant states these in its reply. Read them before you trust a number.

- **Still water, upright.** The hull is modelled keel down, and the weights are points at the places given.
- **The hull's own weight is among the weights.** The tool floats whatever total you give it. If you leave out the
  hull's own weight, the boat floats too high.
- **Fresh water**, 1000 kg per cubic metre, unless you say salt (1025).
- **Resistance is a rough estimate.** Friction uses the standard ship-model friction line, which is rough at model
  scale, and the wave term is a rough fit. The reply carries a warning to that effect. Treat the power as the right
  size, not as a measurement.

## It must be sealed

**An FDM-printed hull must be sealed.** Layer lines and infill let water through, so coat the hull (epoxy or a
marine resin, or a sealing primer) and test it for leaks in a bath before the electronics go in. The Assistant
repeats this line every time, and so does the card.

## What it does not check

Waves, wind, turning under power, leaks, and how the weight shifts when the boat leans. It makes no claim about the
strength of the hull's skin or its joints: for a part under load, see [strength checks](strength-checks.md). The
power is what the hull needs, not what the motor draws. Test it in a bath, with ballast you can lift out, before
you trust it on a pond.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
