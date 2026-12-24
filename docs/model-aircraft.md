# Model aircraft: wing loads and the spar

Ask the **Assistant** whether a model aeroplane's wing spar will take a pull-up, or use **Analyse → Wing loads**
([without the Assistant](#without-the-assistant)), and it works out how much the
wing lifts, how that lift loads the wing along its length, and how hard the spar is bent at the root. This page
covers what to ask, what to tell it, what the reply gives, and what it leaves out.

## Will the spar take a 4 g pull-up?

**Before you start.** Connect the Assistant (see [AI partner](ai-partner.md)), and have the wing in the
project as one body. The wing from the [airfoil example](sketch-mode.md#curves-and-airfoils), a lofted airfoil
sketch, works best. Add the spar as a second body that runs along the wing's span (a 10 mm square bar 500 mm long,
say). The spar is optional: without one you get the loads and no stress.

**Example.** After the Assistant has built a wing (see the airfoil example), type:

> The plane weighs 1 kg. Can the spar take a 4 g pull-up?

1. Press **Send**. The Assistant asks for anything it does not know. The most important is the **span**: a wing
   body is read as one half of the wing, so if the body is only a 200 mm panel of a 1000 mm wing, say so
   (*the whole wing is 1000 mm tip to tip*). It does not guess the span, because the loads depend on it.
2. A row named **Analysed wing** appears in the chat while the tool runs. Nothing in your project changes.
3. The reply gives about **20 N** of lift on each half wing (a 1 kg plane at 4 g needs 39 N in all), a bending
   moment at the wing root of about **4 N·m**, and the spar's stress in MPa at its root.
4. It says at what load factor each plastic reaches its limit, as a range. For a 10 mm square PLA spar over a
   500 mm half wing, that is about 7 to 8 g: more than the 4 g you asked about, with no safety factor applied.
5. Under the reply a **Wing loads** card gives the same figures. With a spar it marks the spar's most stressed
   point: press **Show on part** and a ring with the stress in MPa appears on the spar at the root, where the wing
   bends it most. Without a spar the card gives the loads alone, and the ring marks the wing's root.

![The Assistant answering a 4 g pull-up question: lift per half wing, root bending moment, the spar stress and the g at which PLA gives up](screenshots/wing-loads-reply.png)

## Without the Assistant

You do not need an Assistant, a key or a connection to get a wing's loads. Select the wing and the Inspector's
**Analyse** section gives the same answer, from the same figures the Assistant is told.

**Example.** Build the wing panel from the [airfoil example](sketch-mode.md#curves-and-airfoils) and select it.
Scroll the Inspector to **Analyse** and tap **Wing loads**.

1. The panel opens on its inputs. Type `1` in **Mass** (kilograms, the whole plane), leave **Load factor** on `4`,
   and tap **Check**, or press Enter.
2. The panel gives a **Lift** of 39.2 N, 19.6 N per half: four times the plane's 9.81 N weight. With it are the
   **Root shear** in N, the **Root moment** in N·m and the **Stall speed**, which is an estimate. **Assumptions**
   and **Not checked** fold open.
3. If the body is only a printed panel of a longer wing, type the whole span, tip to tip, under **Real span**
   (`1000` for a 1 m plane). Left empty, it is twice the body's own length, and the grey figure in the field says
   what that is. The lift stays the same; the root moment changes with the span.
4. Choose the spar body under **Spar** and pick its **Material**, then tap **Check** again. The list holds the
   project's other bodies, apart from hidden ones. The panel adds the spar's **Peak stress** in MPa, its margins,
   and **Fails at** in g for PLA and for PETG.
5. Tap **Show on part** to see where the spar is most stressed, or, with no spar, the wing's root. The panel folds to
   its title and buttons so it does not cover the marker; tap **See the figures** to open it again, or **Hide marker**
   to take the marker off.

A mass must be above zero before **Check** works, and the load factor stays between 1 and 10. The airspeed is
assumed, as it is for the Assistant; ask the Assistant to use your own. Nothing in your project changes, and an
edit to the wing or the spar runs the check again with the same inputs.

![The Wing loads panel: the wing panel at 1 kg and 4 g lifts 39.2 N, 19.6 N per half](screenshots/wing-panel.png)

## What it tells you

| Figure | Unit | What it is |
|---|---|---|
| Lift, whole wing and each half | N | The load factor times the plane's weight, split between the halves. |
| Shear and bending moment along the span | N and N·m | What the wing carries at each point from root to tip. The root figures are the biggest. |
| Stall speed | m/s | An **estimate** from an assumed maximum lift coefficient of 1.2 (the Assistant says it is assumed). |
| Spar peak stress | MPa | The bending stress at the spar root, from the same hand formula as [strength checks](strength-checks.md). |
| g at which it gives up | g | The load factor times the margin, for PLA and PETG, as a range. |

## What it assumes

The Assistant states these in its reply. Read them before you trust a number.

- **The span.** The body is read as the *right half* of the wing. If it is only a printed panel of a longer
  wing, the real tip-to-tip span in millimetres has to be given, and the panel is stretched to it. Without a
  span, twice the body's own length is used, and the reply says so.
- **The airspeed.** Lift is the load factor times the weight at any speed, so the speed hardly changes the
  loads. If you do not give one, the Assistant assumes a speed at which the pull-up needs a lift coefficient of
  0.6, and says so. A speed so low that the wing would stall is flagged.
- **The flow.** Smooth, attached air with no stall: the lift distribution is a vortex-lattice calculation,
  good for the shape of the loading, not for what happens at the stall.
- **The spar.** Held at its root end and loaded as a cantilever by the wing's root bending moment. Its
  weight, and the wing's own weight (which relieves the load a little), are not subtracted.
- **PLA and heat.** A PLA spar gets a temperature note: PLA softens at about 55 to 60 °C, which a closed car or
  a sunny windowsill can reach. The margins are for room temperature.

## What it does not check

Stall in the pull-up, flutter, the wing's twisting, gusts and a hard landing, the joint between wing and
fuselage, and the glue or skin that shares the spar's load. It never calls a spar safe, and applies no safety
factor: print a prototype and load-test it, with the weight hung on the wing, before you fly it.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
