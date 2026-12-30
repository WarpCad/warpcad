# Changelog

## [1.38.0](https://github.com/WarpCad/warpcad/compare/v1.37.0...v1.38.0) (2026-12-30)

### Features

* **ai:** capture_view draws analyse_hull's waterline (TODO/ai-087) ([dc83fae](https://github.com/WarpCad/warpcad/commit/dc83fae736b3a583e7021f63520fe69ab3192681))
* **ai:** lighten_part and Analyse -> Lighten land editable pockets ([c6fa61b](https://github.com/WarpCad/warpcad/commit/c6fa61b5e5d88b44a661b4ea6b126981a3ad3028))
* **core:** hold the topology optimiser to straight-through cuts (TODO/core-154) ([bd403b4](https://github.com/WarpCad/warpcad/commit/bd403b4fb428e14a76238b3e204ab685d91ce95e))
* **core:** Lighten cuts a bracket along two axes (TODO/core-156) ([217951a](https://github.com/WarpCad/warpcad/commit/217951a98857063d7234c9ac955734e1c142e556))
* **core:** trace a cut layout into a sketch of pockets (TODO/core-155) ([c0bc81b](https://github.com/WarpCad/warpcad/commit/c0bc81ba59eacd42d112b0b7a0f7b643372944b7))
* **inspector:** add Lighten to the Analyse section (TODO/ui-210) ([a2286db](https://github.com/WarpCad/warpcad/commit/a2286db0bafcd3214756da1d06b31d6d9243fe1b))
* **inspector:** add Wing loads to the Analyse section (TODO/ui-211) ([674964b](https://github.com/WarpCad/warpcad/commit/674964bcfe79c6a3ec88db75cc265c3d8a87b8d2))
* **inspector:** ask which way a lightened part prints (TODO/ui-214) ([e12c218](https://github.com/WarpCad/warpcad/commit/e12c2184aeef369e22fcab5065741df8948c60b8))
* **io:** compress exported 3MF files (TODO/io-068) ([e524a2f](https://github.com/WarpCad/warpcad/commit/e524a2fa35fd0dc6f3cb445cb09572921c6359b6))
* **io:** export a 3MF that keeps each part's colour (TODO/io-066) ([868c8ea](https://github.com/WarpCad/warpcad/commit/868c8eaedfeab7d386db2277649a30511f98604e)), references [#B0B0B0](https://github.com/WarpCad/warpcad/issues/B0B0B0)
* **viewport:** add Use the mesh now to end Lighten's pocket search ([2e2b3a4](https://github.com/WarpCad/warpcad/commit/2e2b3a445bbc7a6dfd85315c0d1e58e9ef792e0e))

### Bug Fixes

* **ai:** keep a live MCP session while its call runs (TODO/ai-090) ([44340ac](https://github.com/WarpCad/warpcad/commit/44340ac67b5c91bfef97c44d6c8afd725c29a4bc))
* **ai:** keep Undo AI turn on after a turn that keeps nothing (TODO/ai-092) ([0259078](https://github.com/WarpCad/warpcad/commit/0259078292b823c2ff7e2601b84d5090ef1e7b02))
* **ai:** listen once for a kept-alive socket closing (TODO/ai-094) ([6104984](https://github.com/WarpCad/warpcad/commit/610498412ec637eb690cc5ac6a0187f094317268))
* **ai:** pass the app's progress through the Claude desktop extension as it arrives (TODO/ai-095) ([4fa4065](https://github.com/WarpCad/warpcad/commit/4fa4065ebc90cd0d432e22be018e9f8164966f82))
* **ai:** say how a loft twist narrows the middle in the create tool ([2b1e3f6](https://github.com/WarpCad/warpcad/commit/2b1e3f67f2644d633dc451486ca461b510d5ad40))
* **ai:** say when a broken extension call may have landed (TODO/ai-097) ([7bc2791](https://github.com/WarpCad/warpcad/commit/7bc279116cce142073a9d68e52323efe7b9fc88b))
* **ai:** say when a lightened part's margin is below 1 (TODO/core-184) ([a6fcab4](https://github.com/WarpCad/warpcad/commit/a6fcab41e40b217fa12328d07a80b9c62408d63b))
* **ai:** say when a Loft an agent made could not follow a Twist (TODO/ai-096) ([29f574e](https://github.com/WarpCad/warpcad/commit/29f574ea6dec17e042ec077d7a0bfbd71566f4ae))
* **ai:** send progress on a queued or running MCP call (TODO/ai-091) ([b498091](https://github.com/WarpCad/warpcad/commit/b4980910ab88d79c9b5dc77e1121b41c2becc091))
* **ai:** Stop marks only its own turn's rows "not kept" (TODO/ai-088) ([4167954](https://github.com/WarpCad/warpcad/commit/4167954b7d1420cc2f919207254d4119e942c34d))
* **ai:** tell a mesh's peak at the faces from the rest (TODO/core-186) ([596a613](https://github.com/WarpCad/warpcad/commit/596a6130d8ba1a1aab83b6eacc5728dc7968fb82))
* **ai:** wait 330 s for lighten_part in the Mac app (TODO/ai-089) ([617b2d2](https://github.com/WarpCad/warpcad/commit/617b2d2123c1f322bca1ebaa12e647bd06da4805))
* **core:** build a mirrored Loft as the mirror image (core-178) ([400b392](https://github.com/WarpCad/warpcad/commit/400b3926a131681adcdd39790d56c07efe9994a3))
* **core:** build both hands of a worm alike (TODO/core-193) ([95ef2fa](https://github.com/WarpCad/warpcad/commit/95ef2fa0127181a4796ec0849bb35d197aacfd31))
* **core:** build the same Loft whichever way its outlines face (core-191) ([3886a8b](https://github.com/WarpCad/warpcad/commit/3886a8b16279d2001066b2a80fe690f6492dfd54))
* **core:** build warped Loft walls on the smooth surface (TODO/core-171) ([cc28ffc](https://github.com/WarpCad/warpcad/commit/cc28ffce1ee4cdefd4766c30644f89c85393712c))
* **core:** close open edges in overlapping-part exports (core-159) ([1514300](https://github.com/WarpCad/warpcad/commit/1514300f0415a3227740621dc738cde3e3551ee1))
* **core:** close the four-face side left by a corner insert (core-163) ([5c47c86](https://github.com/WarpCad/warpcad/commit/5c47c8678d3a812422bed6e32eadab8353ac31bd))
* **core:** close the leftover open sides of overlapping parts (core-161) ([ecfa145](https://github.com/WarpCad/warpcad/commit/ecfa14534b9b2c61457c2ce34ce16cbce812f56d))
* **core:** count the faces the STL writer drops (core-207) ([377beee](https://github.com/WarpCad/warpcad/commit/377beeef251eef57c5518f5b28aa528df361c489))
* **core:** cut the faces a boolean would misread after Offset (core-166) ([d2f7351](https://github.com/WarpCad/warpcad/commit/d2f735136a51eeaea5e7a05fb624b03d7807a466))
* **core:** even walls between symmetric Loft outlines (core-192) ([a71519d](https://github.com/WarpCad/warpcad/commit/a71519de7f8368ac97c5edf5f9701a2b2d8127f6))
* **core:** extrude Text labels as closed solids (core-213) ([a070df9](https://github.com/WarpCad/warpcad/commit/a070df9af754ce50ba7fcfd406796d22e5195fa3))
* **core:** find narrow grooves in Strength check, and stop halving a rounded end (TODO/core-215) ([672bdcd](https://github.com/WarpCad/warpcad/commit/672bdcd8252809173e3884988bd8b7a2e2fc1d6b))
* **core:** give every browser engine the same Lighten pockets (TODO/core-169) ([e6c7cf1](https://github.com/WarpCad/warpcad/commit/e6c7cf18394d771d6358942fe8eff09e0b77a13d))
* **core:** join Loft corners; some saved Lofts change shape (TODO/core-168) ([4d13a01](https://github.com/WarpCad/warpcad/commit/4d13a01bc14c073b93c0c24be0dd3485d1734c7b))
* **core:** keep a lightened mesh's flat faces in the original's planes (TODO/core-153) ([f147917](https://github.com/WarpCad/warpcad/commit/f1479179ab437a8cdc5f3c8affb79ee7f9414b5d))
* **core:** keep a load on a lightened mesh on the face's own middle (TODO/core-202) ([d49cbe1](https://github.com/WarpCad/warpcad/commit/d49cbe1b36a1d65a1c520850fa99ad1d7166a083))
* **core:** keep a load on its line when checking a lightened mesh (TODO/core-185) ([e8184fd](https://github.com/WarpCad/warpcad/commit/e8184fd1e9b950ee202490dccff83cbdc3461959))
* **core:** keep cut faces whole when Split merges them (core-177) ([f9615e5](https://github.com/WarpCad/warpcad/commit/f9615e546ad9deb8132358d11190db2f29417003))
* **core:** keep Loft pairs on their corners whatever the other slices have (TODO/core-195) ([d821018](https://github.com/WarpCad/warpcad/commit/d8210180c5e56b11af9765eb7f85383e9c923de4))
* **core:** keep the cap face missing from an exported union (core-160) ([55842af](https://github.com/WarpCad/warpcad/commit/55842af5043450d189e5e53441a320887cbb2deb))
* **core:** lay print pieces on the right face of a repaired part (core-162) ([f7e70bd](https://github.com/WarpCad/warpcad/commit/f7e70bd79097c24b4b760c02bab783dafa2e154d))
* **core:** Lighten's pockets no longer change with load (TODO/core-167) ([77fb945](https://github.com/WarpCad/warpcad/commit/77fb94550ddc8ad34824bbf7be3e99359b04d2bb))
* **core:** look past side points on rounded outlines in a Loft (core-181) ([aa508e9](https://github.com/WarpCad/warpcad/commit/aa508e9153ad7bc0579a34e1af0bf10afa64db43))
* **core:** make a left and a right twist the same size (core-179) ([cfb9ec1](https://github.com/WarpCad/warpcad/commit/cfb9ec15a196682786570c2dbcb666edfba0f35b))
* **core:** make the lightening bench's mesh case match lighten_part (TODO/core-157) ([252ddb4](https://github.com/WarpCad/warpcad/commit/252ddb44efc50d6186bef1826d18a777f5207c39))
* **core:** match Loft corners past points on a side (TODO/core-172) ([a32458a](https://github.com/WarpCad/warpcad/commit/a32458a15a25aee19f12c3a72ccd26e2b58ef0aa))
* **core:** measure surface area from each face's outline (core-164) ([43fd66d](https://github.com/WarpCad/warpcad/commit/43fd66da8bc67fdab499e6b61ce0b1b25ed39037))
* **core:** merge flat faces correctly after every solid boolean (TODO/core-190) ([46a860f](https://github.com/WarpCad/warpcad/commit/46a860f4f32ef1b2179afa43d5f8187a424861a7))
* **core:** open a project when one step can't be built (core-204) ([a912fed](https://github.com/WarpCad/warpcad/commit/a912fed7596e0fc41cd71f8753ee0a7cecfbb259))
* **core:** read a lightened member's ends where the original faces had them (TODO/core-214) ([ec75d66](https://github.com/WarpCad/warpcad/commit/ec75d668a3353ff09eb4f14281b3bb956498975c))
* **core:** refuse a rim op that loses a small step (TODO/core-205) ([fb50fa5](https://github.com/WarpCad/warpcad/commit/fb50fa598e54cc1605d26d20c14f27602acf6684))
* **core:** refuse Fillet and Chamfer on leaning walls (TODO/core-187) ([018c2e4](https://github.com/WarpCad/warpcad/commit/018c2e4cc0d6d996e7df29c5a03eb4bd01d3de16))
* **core:** refuse Fillet on sloped walls in plain words (core-176) ([e8c36e7](https://github.com/WarpCad/warpcad/commit/e8c36e7f308707a73b0dd2d5f2befc5d4ab9efcd))
* **core:** say a face is too narrow for a Fillet or Chamfer in plain words (TODO/core-211) ([cd2baa2](https://github.com/WarpCad/warpcad/commit/cd2baa270b61f33eb869e43a0454d170287dca26))
* **core:** say when a face Lighten must keep needs support (TODO/core-197) ([7c1bc2f](https://github.com/WarpCad/warpcad/commit/7c1bc2faf5d7c45ee801f6b487cfd61734f8726e))
* **core:** say when Lighten keeps more than prints that way up (TODO/core-198) ([ede4c62](https://github.com/WarpCad/warpcad/commit/ede4c625225db128383ce5ca678d6584de4238a9))
* **core:** say where a step stops a Fillet or Chamfer (TODO/core-188) ([ec54255](https://github.com/WarpCad/warpcad/commit/ec542556b238a0059d5cc3bc33c935fa35a0c7b5))
* **core:** say why Lighten cannot print a part that way up, and name the beds that work (TODO/core-174) ([e71cd5b](https://github.com/WarpCad/warpcad/commit/e71cd5b4155e8e6d72c6ecc5519bd617cae70860))
* **core:** show a lightened mesh's stress from fine cells (core-175) ([7103360](https://github.com/WarpCad/warpcad/commit/710336080449ae65d8a59ec19ddfcf26eb93c9cd))
* **core:** start round Loft bottoms from the rings above (TODO/core-212) ([c0beb1d](https://github.com/WarpCad/warpcad/commit/c0beb1dc37646748da5f8b3b62304e2097269598))
* **core:** stop a Loft cutting corners past side points on equal counts (core-180) ([6245428](https://github.com/WarpCad/warpcad/commit/6245428d2a5cd795662c349db1ab25ce9732a58a))
* **core:** stop a wing cut writing one STL side from four faces ([7d85ee6](https://github.com/WarpCad/warpcad/commit/7d85ee6915860f8b439c2f3b606725555130134e))
* **core:** stop Lighten refusing pockets over a volume jump (TODO/core-170) ([401460b](https://github.com/WarpCad/warpcad/commit/401460b700b84b671d2c2c71e80d8c0b74b10d0f))
* **core:** take a Fillet on a turned and moved holed part (core-206) ([50bf257](https://github.com/WarpCad/warpcad/commit/50bf257659ca015563b4819959bc6f5fea7ebeb1))
* **core:** turn a Loft by its typed Twist (TODO/core-173) ([966031f](https://github.com/WarpCad/warpcad/commit/966031fe2c780937c1fb8a27d6a3fbc4332bc9f1))
* **inspector:** fold the Analyse panel off its marker (TODO/ui-213) ([b29d909](https://github.com/WarpCad/warpcad/commit/b29d909123e88512ea7fcd3d9dba2f8e0906c05b))
* **inspector:** word the Analyse panel's refusals for a person (TODO/ui-212) ([58f5481](https://github.com/WarpCad/warpcad/commit/58f5481cdcd5af6c7f86069cb5ddfe24b87320be))
* **render:** draw large models as far out as the camera goes (TODO/render-013) ([755a7a7](https://github.com/WarpCad/warpcad/commit/755a7a7f4d366f4ab9f9cdce8066473edfad380b))
* **render:** section cap wins over a coplanar face (TODO/testing-080) ([4b25dcb](https://github.com/WarpCad/warpcad/commit/4b25dcb75d1750068f827a4896f9fee985ec23b3))
* **ui:** hold the Analyse panel's buttons at its foot (TODO/ui-225) ([0603623](https://github.com/WarpCad/warpcad/commit/06036230f575c21cd54f57c54f09c27b63331030))
* **ui:** keep Send in the Assistant's sheet while Connect an agent shows (TODO/ui-240) ([660dea5](https://github.com/WarpCad/warpcad/commit/660dea5b7488f38ad742f05338b146d9cb2b4c79))
* **ui:** keep Send inside the Assistant's sheet in a short window (TODO/ui-236) ([c724387](https://github.com/WarpCad/warpcad/commit/c724387c0a5f31c243ef4222903be4e097acf769))
* **ui:** keep the Analyse panel off the navigation pad (TODO/ui-221) ([f7bf048](https://github.com/WarpCad/warpcad/commit/f7bf0488c5288cb02c8b6254d56dd7ff2dd77d5e))
* **ui:** keep the Analyse panel off the toolbar in a short phone window (TODO/ui-237) ([d676376](https://github.com/WarpCad/warpcad/commit/d676376d681cb8fd0a929666de5fc44b91c8dcc1))
* **ui:** keep the Assistant's composer on screen in a short phone window (TODO/ui-233) ([f7ef7cc](https://github.com/WarpCad/warpcad/commit/f7ef7cc235c25041bbacd7cea84c93b381d61bc7))
* **ui:** keep the File button out from under the Assistant on narrow phones (TODO/ui-235) ([4c05ad6](https://github.com/WarpCad/warpcad/commit/4c05ad62057a82b8107b1fc7ea1417483b9f78d5))
* **ui:** keep the phone Analyse panel under the toolbar with the strip up (TODO/ui-229) ([5ec44b3](https://github.com/WarpCad/warpcad/commit/5ec44b3ee716f549fcd17360ae4e44a3d430bf5c))
* **ui:** keep Tilt and Overlap panels off the nav pad (TODO/ui-224) ([72029ec](https://github.com/WarpCad/warpcad/commit/72029ec483fa8b917604ce492c556053e71c34c7))
* **ui:** open Strength check and Stress analysis at their head (ui-234) ([75b699d](https://github.com/WarpCad/warpcad/commit/75b699d732c153a5e4081b5d5ba497a8da7fa4dc))
* **ui:** point a combined shape to History; let a used sketch move ([23a09a1](https://github.com/WarpCad/warpcad/commit/23a09a190fd074e09506795512de3e49b3501d3d))
* **ui:** say when a Loft twist is too large to follow (TODO/ui-230) ([1da3bbd](https://github.com/WarpCad/warpcad/commit/1da3bbd57c223e409c3713c516d9f9d6095e591a))
* **ui:** say when a strength or stress margin means the part would break (TODO/core-200) ([d50dd2e](https://github.com/WarpCad/warpcad/commit/d50dd2e1a4b221bb58a9cc52e991ba52cdea9e9b))
* **ui:** scroll a new Analyse result to the top of its panel ([64a3832](https://github.com/WarpCad/warpcad/commit/64a38325542b2c9a08c874cc79c7a5c14bd2317a))
* **ui:** shorten a long History row to three names and a count (TODO/ui-220) ([912d932](https://github.com/WarpCad/warpcad/commit/912d932c55ab18910070dae2b02a9f8f3f957eff))
* **ui:** show the Tilt test angle to one decimal, and write nothing back from an untouched number field (TODO/ui-231) ([9f16274](https://github.com/WarpCad/warpcad/commit/9f16274fab33ad43a03031c94c9b0fd9324d64eb))
* **ui:** stand the phone sheets on the offline and update strip (ui-223) ([740fb09](https://github.com/WarpCad/warpcad/commit/740fb094cc7431e18489fd86920c52c74bb9d178))
* **ui:** stand the tablet Assistant sheet on the strip (ui-228) ([4d7d3aa](https://github.com/WarpCad/warpcad/commit/4d7d3aa6d5663fca80d4d3205771134c653b0b91))
* **ui:** step Analyse panel aside for the Library on phones (ui-227) ([ada3499](https://github.com/WarpCad/warpcad/commit/ada34991260e3d31c70926c426539cb4938208c7))
* **ui:** step the Analyse panel aside for History on phones (ui-222) ([dd32d6f](https://github.com/WarpCad/warpcad/commit/dd32d6faa404aae545f1672e00dae4a59a74deff))
* **ui:** step the Analyse panel aside for the Assistant on phones (ui-226) ([d7b87d7](https://github.com/WarpCad/warpcad/commit/d7b87d744fb7bc8e2cc7581c8fd3e6dac2791627))
* **ui:** stretch the Analyse panel's held buttons over its side padding ([c03ae6f](https://github.com/WarpCad/warpcad/commit/c03ae6f1f602c9f2c2717999cf3cbeb241d55843))
* **viewport:** frame Show on part above the Assistant sheet (TODO/ui-217) ([5c9dfd4](https://github.com/WarpCad/warpcad/commit/5c9dfd48dd49208b1d2b2b2cb04f4ba3bcdd1adf))
* **viewport:** lift the phone's navigation toggle above the Analyse panel (TODO/ui-215) ([640e33b](https://github.com/WarpCad/warpcad/commit/640e33bcc0dda6f2229c4baffc85ba75ea860868))

### Performance Improvements

* **core:** factor the modal stiffness once so Vibration finishes on thin parts ([8e7fbf1](https://github.com/WarpCad/warpcad/commit/8e7fbf13477b36beb05aef89a1af23b7baed12e0)), references [#2](https://github.com/WarpCad/warpcad/issues/2)
* **core:** factor the pocket layout in blocks, to the same bits (TODO/perf-015) ([37ad8a0](https://github.com/WarpCad/warpcad/commit/37ad8a01c488c896c9210954cd253bc29b2e0d7c))
* **core:** multigrid in Lighten's mesh optimisation (TODO/perf-014) ([3321b53](https://github.com/WarpCad/warpcad/commit/3321b53f5cccc035f5772d07f1858b85ba926d22))
* **core:** precondition static solves with multigrid (TODO/perf-013) ([15bebc2](https://github.com/WarpCad/warpcad/commit/15bebc23cf138ae58dc5efb785140f598bc26626))
* **core:** reuse the decimation's neighbour lists in Lighten (TODO/perf-016) ([6b526ee](https://github.com/WarpCad/warpcad/commit/6b526ee976684474e3f29b8575888df43e685027))
* **core:** reuse the pocket layout's factor memory (TODO/perf-018) ([1e6987c](https://github.com/WarpCad/warpcad/commit/1e6987c837aa03e9252e6604e66ac6cdaa7ce237))
* **core:** shorten Lighten's two-axis pocket layout (TODO/perf-017) ([e723494](https://github.com/WarpCad/warpcad/commit/e723494fe5b320179ea4567bcbaa9dac8216a5b7))
* **core:** store the factor's shared row lists once so a thin box fits (TODO/perf-012) ([b7f40c0](https://github.com/WarpCad/warpcad/commit/b7f40c08bf06cfe94af4c38c742a8269184975d1))

## [1.37.0](https://github.com/WarpCad/warpcad/compare/v1.36.0...v1.37.0) (2026-12-24)

### Features

* **ai:** analyse_tipping, the angle a standing part tips over at (TODO/ai-085) ([21790d2](https://github.com/WarpCad/warpcad/commit/21790d2f20b4ffc8344235ac5b918cb69ba6739e))
* **inspector:** add Stress analysis with progress and Stop ([39c5b53](https://github.com/WarpCad/warpcad/commit/39c5b53a2589bd99abfa5177c9ab0ce6c72cb40d))
* **ui:** an Analyse section in the Inspector, starting with Will it tip? (TODO/ui-206) ([5737f16](https://github.com/WarpCad/warpcad/commit/5737f163db19480ceae19ae512e7c6d4c3cfad30))
* **ui:** Strength check in the Analyse section (TODO/ui-208) ([8c28681](https://github.com/WarpCad/warpcad/commit/8c2868136dbbcef28d5a44adf731d4be6ef5f527))
* **ui:** Where does it float? in the Analyse section (TODO/ui-207) ([d8a002d](https://github.com/WarpCad/warpcad/commit/d8a002d98cbd737a633c2599ec4d0748c2168072))

## [1.36.0](https://github.com/WarpCad/warpcad/compare/v1.35.0...v1.36.0) (2026-12-23)

### Features

* **ai:** analyse_frame splits a load between legs, struts and rails (TODO/ai-079) ([2342f8a](https://github.com/WarpCad/warpcad/commit/2342f8a0db99fc73925ee2e719dce5d2b7cb773f))
* **ai:** analyse_hull gives a model boat's waterline, stability and speed (TODO/ai-083) ([75f6ca5](https://github.com/WarpCad/warpcad/commit/75f6ca5e542eb2023531af4cd518409dcb70832c))
* **ai:** analyse_stress runs a full stress or vibration analysis of a body from the Assistant (TODO/ai-080) ([2fa3aca](https://github.com/WarpCad/warpcad/commit/2fa3aca182b3dd32693911048afe10d778d701b3))
* **ai:** analyse_wing gives a model wing's lift and what the spar carries (TODO/ai-082) ([82dcb7f](https://github.com/WarpCad/warpcad/commit/82dcb7fb4b5747e1c5f9fb059f279df0611a55d1))
* **ai:** capture_view draws a strength check's marker for agents without a viewport (TODO/ai-084) ([2bee1e6](https://github.com/WarpCad/warpcad/commit/2bee1e6f582765778e66e9d4a94a2dfb1d093b8b))
* **ai:** check_strength reports where a body breaks, by hand formula, with assumptions (TODO/ai-078) ([6b7672c](https://github.com/WarpCad/warpcad/commit/6b7672c18b992a133cf319c3b2848ecba2f93b82))
* **ai:** lighten_part makes a body lighter while it still carries its loads (TODO/ai-081) ([74b789b](https://github.com/WarpCad/warpcad/commit/74b789b5ca0acfeee47d09097843594f3e863c2f))
* **ai:** list_print_materials, so the Assistant quotes sourced strength figures (TODO/ai-077) ([0431258](https://github.com/WarpCad/warpcad/commit/043125889076600b1679bc72ddd9ee7145624344))
* **core:** creep allowable and fatigue-life band for printed parts, each a range with its source (TODO/core-144) ([e6dcf87](https://github.com/WarpCad/warpcad/commit/e6dcf87de04906afc938510b0cf4b1121d229f20))
* **core:** frame solver, beams and truss bars joined at nodes, with loads, reactions and buckling margins (TODO/core-138) ([c9603ea](https://github.com/WarpCad/warpcad/commit/c9603eac49113990c26bb01bbebee143993b65d4))
* **core:** hand strength formulas for printed parts, with worked examples (TODO/core-137) ([0313d00](https://github.com/WarpCad/warpcad/commit/0313d0035e51d2bbd5a8ca9146461bf4ef1b5f46))
* **core:** hydrostatic float position, righting arm and rough hull resistance (TODO/core-147) ([675d4aa](https://github.com/WarpCad/warpcad/commit/675d4aa67a103d4d12e77441e966547e0c1cfc4b))
* **core:** linear static stress solver for a whole voxel body, with the stress across the print layers (TODO/core-141) ([0ec6260](https://github.com/WarpCad/warpcad/commit/0ec6260ae120d808392962de1097f402e37ab869))
* **core:** measure a body's mass properties and a section's properties (TODO/core-135) ([9c76bdd](https://github.com/WarpCad/warpcad/commit/9c76bddf5e30830a954d549a520ce8ae039a7aa4))
* **core:** natural frequencies and mode shapes of a voxel body, with point masses and rigid-body modes (TODO/core-142) ([02909a3](https://github.com/WarpCad/warpcad/commit/02909a3702fcf922ca8e4a1c284d637fa9c63550))
* **core:** SIMP topology optimisation for printing, with an overhang filter and a watertight mesh result (TODO/core-143) ([2b29b90](https://github.com/WarpCad/warpcad/commit/2b29b90b0f181a8a77b4f28b360eba92ad3814dd))
* **core:** sourced material and print model for PLA and PETG, with orientation and infill (TODO/core-136) ([690625c](https://github.com/WarpCad/warpcad/commit/690625c1480e9bf6e7fdcde09a80ea6d565db41a))
* **core:** sparse CSR matrices and a Jacobi conjugate-gradient solver in typed arrays (TODO/core-139) ([4bb3842](https://github.com/WarpCad/warpcad/commit/4bb3842a2faba535b7141d21e54710c812b7a4c5))
* **core:** steady heat conduction through a voxel body, with the region above the softening temperature (TODO/core-145) ([662faa4](https://github.com/WarpCad/warpcad/commit/662faa46963b508a3cdcadb847fca784d5b83e1e))
* **core:** vortex-lattice solver for a model wing's lift and bending loads (TODO/core-146) ([cb63c06](https://github.com/WarpCad/warpcad/commit/cb63c06721b07b49485259eb4f8f88948b8c7d3e))
* **core:** voxel mesh of a watertight body, with node numbering and surface-node lookups (TODO/core-140) ([4d93f63](https://github.com/WarpCad/warpcad/commit/4d93f6339b27bc3545f5e35e33c87f7986f77d93))
* **render:** colour a body by an analysis result, with a legend (TODO/render-012) ([5709e79](https://github.com/WarpCad/warpcad/commit/5709e79dfdd19ebe4b45af5195a1470150c485df))
* **testing:** printable test coupons, break procedure and strength script (TODO/testing-076) ([c42c068](https://github.com/WarpCad/warpcad/commit/c42c0680fc1d68932f129f01c0521be129e450b6))
* **ui:** strength check card in the Assistant, with a marker on the critical point (TODO/ui-205) ([a6e4913](https://github.com/WarpCad/warpcad/commit/a6e4913e68de009b9e75d251ce355ff50c76fbf9))

### Bug Fixes

* **agents:** the Affected-files parser skips bare extensions named in prose ([4162be5](https://github.com/WarpCad/warpcad/commit/4162be5f481eeef066d35d937377d2f14811cb2b))
* **core:** the export's repair keeps a deliberate thin skin instead of halving it (TODO/core-149) ([37b6394](https://github.com/WarpCad/warpcad/commit/37b6394b06d035a4a81f1e662b399a6122548459))
* **core:** the thin-skin guard's budget is capped in mm^3, so a skin survives in a body of 140 mm or more (TODO/core-151) ([1b9100b](https://github.com/WarpCad/warpcad/commit/1b9100bad9ecffe626193dba69965fc04496a48e))
* **sketch:** a positive slice Twist is washout; the docs, hint and fixture said the opposite (TODO/sketch-010) ([44ea0b4](https://github.com/WarpCad/warpcad/commit/44ea0b4be8e34b8037fc9a7788530ed8d46c6ccb))

## [1.35.0](https://github.com/WarpCad/warpcad/compare/v1.34.0...v1.35.0) (2026-12-22)

### Features

* **native:** offer WarpCad for .warpcad and .ndjson files on Android (TODO/io-065) ([f3a654a](https://github.com/WarpCad/warpcad/commit/f3a654a279321ee7c23ce98f0bf5f1dd46e244f2))
* **native:** offer WarpCad for .warpcad files in Finder and File Explorer (TODO/io-062) ([d6af926](https://github.com/WarpCad/warpcad/commit/d6af9268e2080a2fb9c93d9b6c57c4b9b07a3dd3))
* **ui:** collapse the navigation controls to one popup icon below the labelled Library (TODO/ui-202) ([a9c6e14](https://github.com/WarpCad/warpcad/commit/a9c6e148b32230c170ba910e473e704c7f117430))
* **ui:** collapse the Operations toolbar to group launchers on phones and narrow panes (TODO/ui-204) ([dca71c4](https://github.com/WarpCad/warpcad/commit/dca71c47167e1b4d5dfb47f25894b1f15d8ea792))
* **ui:** the Section button joins the navigation controls (TODO/ui-203) ([a44db98](https://github.com/WarpCad/warpcad/commit/a44db9818b1d067f8001d2902e52fa3846176045))

### Bug Fixes

* **agents:** keep main checkouts and lanes up to date when lanes finish ([b6304f4](https://github.com/WarpCad/warpcad/commit/b6304f4c576f8d83f519eab10964637486b54400))
* **build:** count lane placeholder ids in roadmap:check (TODO/build-048) ([a097fc3](https://github.com/WarpCad/warpcad/commit/a097fc38ea26ceccca0ba72266987b031a84266b))
* **build:** drop two shell permissions nothing calls (TODO/build-047) ([4027dd6](https://github.com/WarpCad/warpcad/commit/4027dd6f80d63b5281be1c4684dbbc8f3b6ac7b1))
* **core:** bound a helical sketch's turns and a label's length (TODO/core-132) ([e14ae0d](https://github.com/WarpCad/warpcad/commit/e14ae0d9662c5571c83d8b09c4b8f84e1dd4bc81))
* **core:** fix theme colour, WebMCP chip and export worker fallback ([6c39248](https://github.com/WarpCad/warpcad/commit/6c39248ac68831fa8c6274d2cb376c95d9484181))
* **io:** check a file opened from outside before copying it in ([8f8e91d](https://github.com/WarpCad/warpcad/commit/8f8e91d31c215d39e069963648d1fa409e406bf9)), references [#1](https://github.com/WarpCad/warpcad/issues/1)
* **io:** share one worker request/reply helper so a silent import or export worker ends (TODO/io-059) ([d00b460](https://github.com/WarpCad/warpcad/commit/d00b4607d5f94bf1e7738bd8ada2d8734852e1a8))
* **native:** hand file drops back to the page on Mac and Windows (TODO/io-060) ([c90c50f](https://github.com/WarpCad/warpcad/commit/c90c50f6cab92d51cd5d891747dca7f298dbde95))
* **native:** keep saved-before flag outside web storage (TODO/io-064) ([1dd40fb](https://github.com/WarpCad/warpcad/commit/1dd40fb32864c11a7949a0ec261341a910f0ba03))
* **native:** open a session-less MCP client's link before its first call (TODO/ai-076) ([4fb4207](https://github.com/WarpCad/warpcad/commit/4fb42079bbd3f6de854ee0df3d349d667cde29ab))
* **native:** tell the page when the shell queues a file, so one that arrives while the app is in front opens (TODO/io-063) ([052f4b8](https://github.com/WarpCad/warpcad/commit/052f4b8756a3728407640f56a0c3648f3d689243))
* **ui:** draw the focus ring on seven rules that dropped the outline (TODO/ui-193) ([2f848b3](https://github.com/WarpCad/warpcad/commit/2f848b35ec4a9af95bf225c6fa08e8ba33a4ac49))
* **ui:** give the repair dialog the row-hover input rules the lists use (TODO/ui-199) ([5c7eccb](https://github.com/WarpCad/warpcad/commit/5c7eccbc107fb4909b32d29ddc00c0d32f4d834e))
* **ui:** load your own link's copy and edit from the Shared view's builds (TODO/core-133) ([9c1378e](https://github.com/WarpCad/warpcad/commit/9c1378e42339c3b9b1107db6736986cda5d30544))
* **ui:** make the installed app's title bar follow the chosen theme (TODO/ui-194) ([0de5741](https://github.com/WarpCad/warpcad/commit/0de5741edb104d4af4d13970edd9fcb020a75bba))
* **ui:** make the tokens a restyler edits change something (TODO/ui-195) ([a7729ee](https://github.com/WarpCad/warpcad/commit/a7729ee7fdb8e8103d5bab307075481ca9f52a1d))
* **ui:** mark an invalid field under every style (TODO/ui-198) ([83a0c58](https://github.com/WarpCad/warpcad/commit/83a0c583cf88c60c6b5bfacf0a494ea1e59c49da))
* **ui:** open Assistant while WebMCP tools load (TODO/testing-074) ([39e9e5c](https://github.com/WarpCad/warpcad/commit/39e9e5cd246164c364db238b45e62a8d6829057c))

## [1.34.0](https://github.com/WarpCad/warpcad/compare/v1.33.0...v1.34.0) (2026-12-21)

### Features

* **build:** claim backlog tasks through files ([684ed6a](https://github.com/WarpCad/warpcad/commit/684ed6a9f88f908f5dcbc8bf8ecdb1ed8d957b0f))
* **build:** create isolated lanes for backlog agents ([ca5a1d3](https://github.com/WarpCad/warpcad/commit/ca5a1d302675ae25a29dc9161e72e1c89d82c05f))
* **build:** find the agents workspace and identify processes ([231b32c](https://github.com/WarpCad/warpcad/commit/231b32c8e98101df628a6789ed92ce522b21c3de))
* **build:** land lane work on main one task at a time ([adb4975](https://github.com/WarpCad/warpcad/commit/adb49753b7ab0b0a16713c7663d39d3d0d392c24))
* **build:** land website and step23mf tasks ([5cef584](https://github.com/WarpCad/warpcad/commit/5cef584270144937438fd6dc0f5473e7e99f34c9))
* **build:** pick the next unclaimed backlog task ([ff8ac83](https://github.com/WarpCad/warpcad/commit/ff8ac83874a83a7d0311b4443855a3ce70a2b983))
* **build:** queue heavy npm scripts for the slot ([e0bb336](https://github.com/WarpCad/warpcad/commit/e0bb336675ba0aafe7176f4c95cc96e175e08c34))
* **build:** read the website's and step23mf's backlogs ([c34aafd](https://github.com/WarpCad/warpcad/commit/c34aafdac2c313965487222c68663fc61d4b2cfd))
* **build:** run one heavy job at a time ([49f7595](https://github.com/WarpCad/warpcad/commit/49f7595cba264f78428e5c73424c9d29ce83b670))
* **build:** start lanes in auto mode with Remote Control by default ([2c571d1](https://github.com/WarpCad/warpcad/commit/2c571d146bde973fe1f6ed97cb23c3693c7e934f))
* **build:** write lane.sh to start an agent in a lane ([0d428a3](https://github.com/WarpCad/warpcad/commit/0d428a3ddf3fb4315ece3c29dd393c2485acf245))
* **testing:** tell new failures from known ones ([bcc4415](https://github.com/WarpCad/warpcad/commit/bcc4415b2ffa8ab8231f813aa231e52f14d252c1))
* **ui:** open a pasted WarpCad link from the File menu (TODO/ui-191) ([a7c6074](https://github.com/WarpCad/warpcad/commit/a7c60749674492c8979ea8bbd004dd13d222177c))

### Bug Fixes

* **ai:** an opacity-only change saves no colour, so a see-through shape keeps following the theme (TODO/ai-073) ([6a8e29a](https://github.com/WarpCad/warpcad/commit/6a8e29a304f020ca4c8844567d74c467161a7288))
* **ai:** several MCP clients can be connected to the Mac app; the extension ends its session on close (TODO/ai-067) ([c6b2d7e](https://github.com/WarpCad/warpcad/commit/c6b2d7e77abddc1b7f4ed3d17c92a83bc2f734d5))
* **ai:** the Anthropic requests refuse redirects, so the API key cannot follow one to another origin (TODO/ai-072) ([25c40fa](https://github.com/WarpCad/warpcad/commit/25c40fa21f2b906bba32dc6298ad701477b53cee))
* **ai:** the Claude desktop extension finds WarpCad again after a failed call (TODO/ai-066) ([d16fa8a](https://github.com/WarpCad/warpcad/commit/d16fa8a1695da953dbc8567689662af43dab2e7e))
* **ai:** the native app's host serves the guide and the prompts (TODO/ai-069) ([eeda5bd](https://github.com/WarpCad/warpcad/commit/eeda5bd13c18ba02acc130c83588ca57cb9b8ab5))
* **ai:** time limits in the desktop extension (TODO/ai-075) ([4dcd743](https://github.com/WarpCad/warpcad/commit/4dcd743b47e77f46163e5253d17bd0ba754d45e4))
* **build:** adopt from where the work is, per lane, and cheaply ([b2445a8](https://github.com/WarpCad/warpcad/commit/b2445a8e491f9175a64db5d460ed2776ba14c5b6))
* **build:** check and land only what a task changed, and keep the owner's files ([6f51c9a](https://github.com/WarpCad/warpcad/commit/6f51c9acd2b27eba2fd248d01fc83ee20c47844a))
* **build:** hold the slot until the whole job group is gone ([94ef4ce](https://github.com/WarpCad/warpcad/commit/94ef4ce964d7bbe4d4ec79187dbfe4840bf11bd8))
* **build:** keep a red e2e run's evidence before the re-run (TODO/testing-071) ([8198007](https://github.com/WarpCad/warpcad/commit/819800782b3fb02f1f11d401aa87cc0634937c9a))
* **build:** keep lane refresh off working clones and past failures ([c9d7c91](https://github.com/WarpCad/warpcad/commit/c9d7c9160a4d38ca1e3e59d8f24ee58e9ee23194))
* **build:** keep the grace period on Ctrl-C and ignore stale slot records ([d4a695c](https://github.com/WarpCad/warpcad/commit/d4a695c1840794de3e1f9cf6431e650524767187))
* **build:** mark a failed task the way roadmap:check reads it, and never hang fail ([aff9fbf](https://github.com/WarpCad/warpcad/commit/aff9fbf4b1a4f92d37e845874c140642f65a0dae))
* **build:** mark a failed website task's Open tasks row, and let an owed step23mf mark go ([379962e](https://github.com/WarpCad/warpcad/commit/379962e8271dd96a63e8006d54b8a0833c9faf58))
* **build:** name the processes that stall the slot ([30ac85c](https://github.com/WarpCad/warpcad/commit/30ac85cdfa36dd33dcee8a98312f666ffd0bac2d))
* **build:** pin ps locale and time zone, make the symlink test real ([aff31d3](https://github.com/WarpCad/warpcad/commit/aff31d3b20266354e949ef0bc86430c322743ce9))
* **build:** re-enter claims on resume and never stall on an adoption ([5b2809e](https://github.com/WarpCad/warpcad/commit/5b2809e1fdf48cb8ae6b0d9eff2711caf2214e4b))
* **build:** resolve task file paths against main ([7d1d3f8](https://github.com/WarpCad/warpcad/commit/7d1d3f8a5b4cc8479035335886a82041362ddaf8))
* **build:** resume a lane's own landing after the squash commit, and keep a failed task out until it is marked ([0a9226a](https://github.com/WarpCad/warpcad/commit/0a9226a2a4cbdcca227278333d5a2968c653abb6))
* **build:** send the page view with our own fetch, drop gtag.js ([9f59d9d](https://github.com/WarpCad/warpcad/commit/9f59d9d89e594f2c0d70b526c50d536091d6de7a))
* **build:** start npm shims on Windows and queue docs:gifs ([d0712b5](https://github.com/WarpCad/warpcad/commit/d0712b51d04a1f498096c0f0c87a6f918f3ee9c6))
* **build:** the Claude desktop extension is zipped by the repo's own writer, not an unpinned npx package (TODO/build-045) ([3c418b2](https://github.com/WarpCad/warpcad/commit/3c418b297b181b9962b9d86bbea23cf02a8e0cae))
* **core:** a renamed body's History creation row reads its new name (TODO/core-121) ([403f132](https://github.com/WarpCad/warpcad/commit/403f1327417259223594c305e821cff48953977a))
* **core:** a shared project is built in a worker with a time limit and Cancel, so a short link no longer freezes the tab (TODO/core-123) ([58c1da4](https://github.com/WarpCad/warpcad/commit/58c1da47c0f10edfab70ea9509f46808cb978b55))
* **core:** bound a record's own segments count (TODO/core-128) ([a7d8924](https://github.com/WarpCad/warpcad/commit/a7d89247cea29a465cb8031e35ac0070ba72f260))
* **core:** deepen the other iPhone plateaus to Apple's camera glass (TODO/core-120) ([b26ab1f](https://github.com/WarpCad/warpcad/commit/b26ab1f896fbd5d55ed7f65499c93bb93f0e96a5))
* **core:** error reports reduce every URL to its origin and redact paths and project file names (TODO/core-122) ([cb0aec5](https://github.com/WarpCad/warpcad/commit/cb0aec5660fdc11224672ebf5525756a9c6377bf))
* **core:** group.align's offset lands on the named axes only (TODO/core-117) ([a77464f](https://github.com/WarpCad/warpcad/commit/a77464fa8393bf13862ed8c521c9a95f8f82d1a7))
* **core:** put back part definitions a failed batch adopted ([01b3927](https://github.com/WarpCad/warpcad/commit/01b3927ee89289d317286ec01da54e701ab6d8f6))
* **docs:** re-record the save-load stills the SelectInput move left stale (TODO/ui-185 follow-up) ([744fefa](https://github.com/WarpCad/warpcad/commit/744fefa1e8e469be8c6f6d015e318f402ae89412))
* **io:** a crashed image worker no longer leaves a photo import pending (TODO/io-052) ([64d70b8](https://github.com/WarpCad/warpcad/commit/64d70b8e7ee9624195a44114c78c94f714e42570))
* **io:** Android and Windows apps keep the API key and GitHub token in browser storage instead of failing to save them (TODO/io-053) ([8bcdbe0](https://github.com/WarpCad/warpcad/commit/8bcdbe07ab4179bc1a9d4abbd018f8319295c4c0))
* **io:** ask before the first write to a gist or snippet a file claims (TODO/io-056) ([0d6305a](https://github.com/WarpCad/warpcad/commit/0d6305a2d9f2cf5b49f25c9161077506204bb84f))
* **io:** bringing in your own gist's newer copy no longer reads as a change not saved (TODO/io-051) ([0859589](https://github.com/WarpCad/warpcad/commit/0859589b0d40e39f74b1d3dba0da26917875fcfd))
* **io:** opening another project drops the old project's save targets (TODO/io-055) ([3cd0f0e](https://github.com/WarpCad/warpcad/commit/3cd0f0eeecdb24693d014624bac1fef157736010))
* **io:** say when saved data is gone on Android, Windows and Mac ([c4e7470](https://github.com/WarpCad/warpcad/commit/c4e74701713d4ed4b6e9388342a9ffe119e5947e))
* **mcp:** register WarpCad for every folder with the copied setup command ([a8dce57](https://github.com/WarpCad/warpcad/commit/a8dce57d8c31627479d7f0626b9991d6403d5d13))
* **mcp:** the Claude desktop extension keeps its access token off the port search (TODO/ai-071) ([db0b567](https://github.com/WarpCad/warpcad/commit/db0b567f44309ea800135a66c87f0266a8df24d7))
* **mcp:** two servers can no longer both hold the project lock after a crash (TODO/io-054) ([409a7ea](https://github.com/WarpCad/warpcad/commit/409a7eab26f9cfaad8c2dd796a89caa84f9d04fe))
* **styles:** one spec checks all eight themes for contrast, and the five pairs that failed now pass (TODO/testing-067) ([4326180](https://github.com/WarpCad/warpcad/commit/4326180aa10828b47afe887832902436a1d2ae1d)), references [#566c86](https://github.com/WarpCad/warpcad/issues/566c86) [#465a70](https://github.com/WarpCad/warpcad/issues/465a70) [#838d98](https://github.com/WarpCad/warpcad/issues/838d98) [#687381](https://github.com/WarpCad/warpcad/issues/687381) [#986912](https://github.com/WarpCad/warpcad/issues/986912)
* **styles:** the style guard now fails on hand-written focus rings, tap sizes, blur, font stacks and raw controls (TODO/testing-066) ([1485764](https://github.com/WarpCad/warpcad/commit/14857644d275c272d66d8eff8b73c0fa7c2d17ab))
* **testing:** let only a complete, clean run vouch for a landing ([0adb6ce](https://github.com/WarpCad/warpcad/commit/0adb6cec1200456685fa5020d6273f0ccb48330f))
* **testing:** measure CPU use now, not over the last minute ([39be31a](https://github.com/WarpCad/warpcad/commit/39be31a6944a41d78c0aabf36d90ce1b5fc7001e))
* **ui:** 3:1 focus rings and 4.5:1 text contrast in every theme ([502f780](https://github.com/WarpCad/warpcad/commit/502f7807151a4e8dc473a6d1c9ee4ec7669173a1))
* **ui:** Escape acts on the menu or field in use before it closes Section or the Assistant (TODO/ui-183) ([351e529](https://github.com/WarpCad/warpcad/commit/351e529629460979956315b19f8a61dde2830eed))
* **ui:** forced Light or Dark sets color-scheme (TODO/ui-192) ([9e45f8f](https://github.com/WarpCad/warpcad/commit/9e45f8f56039973784f36e2ebefcf017c9c622c5))
* **ui:** keep body overlays below the header and top safe area (TODO/ui-189) ([aebd0cc](https://github.com/WarpCad/warpcad/commit/aebd0cc36d4ee3ec909ad5025146ee420755e99d))
* **ui:** keep shortcuts off the scene behind an open dialog (TODO/ui-196) ([63ea4ba](https://github.com/WarpCad/warpcad/commit/63ea4baab44ee9094208ec35a21e5f74356c7558))
* **ui:** let every style reach the header buttons (TODO/testing-072) ([f62cffa](https://github.com/WarpCad/warpcad/commit/f62cffa15e6925fb0e1b7b2327fe7ad9e8dc50f4))
* **ui:** name the app, not the browser, in native screens (TODO/ui-190) ([7cbcb39](https://github.com/WarpCad/warpcad/commit/7cbcb395eb85396e3c86f9b9f67b8cb702849c02))
* **ui:** one error line, announced as an alert (TODO/ui-197) ([5393f43](https://github.com/WarpCad/warpcad/commit/5393f4319459b90e23f662dcfbf406430cef7e2b))
* **ui:** the connect-agent card folds on a short phone so the composer stays on screen (TODO/ui-182) ([7a67144](https://github.com/WarpCad/warpcad/commit/7a671448a6fcbeee732a642b03ef13c0aaf19d2e))
* **ui:** the header buttons stay put when the AI working chip comes and goes (TODO/ui-181) ([05d601b](https://github.com/WarpCad/warpcad/commit/05d601b150790b0f42c5e695fba1922ec86ec629))
* **ui:** the phone's dock sheets sit above the whole Library tab (TODO/ui-184) ([7ce8857](https://github.com/WarpCad/warpcad/commit/7ce8857339696b2e95b13cacf0d84138c7cf2317))
* **ui:** the secret-pasting screens say where the secret really is, per platform (TODO/ui-188) ([43b1211](https://github.com/WarpCad/warpcad/commit/43b121133c1f6b4a741c0bb4d8d17ffdd8aadd61))

### Performance Improvements

* **core:** copy shared projects from worker builds (TODO/core-129) ([0945d03](https://github.com/WarpCad/warpcad/commit/0945d035a4b7ed2ffd6c94765bc27ae4916de9ab))

## [1.33.0](https://github.com/WarpCad/warpcad/compare/v1.32.0...v1.33.0) (2026-12-14)

### Features

* **ai:** add MCP 2026-07-28 cache hints and unknown-URI error (TODO/ai-061) ([f5c73e5](https://github.com/WarpCad/warpcad/commit/f5c73e51b6c4e3f0c713bbac28fc374db2c722b4))
* **ai:** honour WebMCP execute signal before the endpoint hand-off (TODO/ai-064) ([6b1ab2d](https://github.com/WarpCad/warpcad/commit/6b1ab2d22b6989eabbd5237c79c9da0264e09fef))
* **ai:** let the agent set a step's condition (TODO/ai-060) ([1abe5df](https://github.com/WarpCad/warpcad/commit/1abe5dffc39f9e9ada6e0b2ebf12e1e6298b06a1))
* **ai:** live MCP host serves sessionless 2026-07-28 clients (TODO/ai-062) ([e3c0ebe](https://github.com/WarpCad/warpcad/commit/e3c0ebe2879e053a602cf0d42db07f56d74f3a0d))
* **ai:** live MCP works from npm start alone (TODO/ai-059) ([2b0d3e4](https://github.com/WarpCad/warpcad/commit/2b0d3e45feb66f9918788e341b461a5496deb109))
* **core:** let a rotation follow a variable (TODO/core-118) ([4a68b3e](https://github.com/WarpCad/warpcad/commit/4a68b3e3ddf5d799073c2b41a1318b6cb1fa183e))
* **io:** offer Include STL files when publishing a gist ([3d3bf48](https://github.com/WarpCad/warpcad/commit/3d3bf48780553384351247860541072e1fc6f236)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **mcp:** add a Claude desktop extension for the Mac app's live MCP endpoint ([7d6308e](https://github.com/WarpCad/warpcad/commit/7d6308ede667eba0c18df72967f11a6fb5154a10))
* **render:** cut the live viewport with a section plane (TODO/render-010) ([6f01b68](https://github.com/WarpCad/warpcad/commit/6f01b684450b760df9d518f9fbaa64b008cd1a49))
* **ui:** add a Section control to the viewport chrome (TODO/ui-175) ([9886bf9](https://github.com/WarpCad/warpcad/commit/9886bf98877ac1ef3f02c90e7d0e795ccf0dce6a))
* **ui:** add a Tilt test that shows what a part hits as it rocks in ([bda979f](https://github.com/WarpCad/warpcad/commit/bda979f848de3aeb04285b34541fd02f41c91bf3)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **ui:** add an Overlap check that shows where selected solids hit ([79eb2ca](https://github.com/WarpCad/warpcad/commit/79eb2ca3a9bbe4a2724aef711e3679a3af7a84e5)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **ui:** Install for Claude desktop in the Live MCP access sheet (TODO/ui-180) ([d2035ab](https://github.com/WarpCad/warpcad/commit/d2035abc44103a9b60704a54cda83e2064311fb5))
* **ui:** say when a cut leaves a thin skin (TODO/ui-172) ([a1de954](https://github.com/WarpCad/warpcad/commit/a1de954c9e26cf391994b77b41af5d9db6af4c89)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **ui:** show collisions in red while a body is moved or turned (TODO/ui-178) ([8f7e2db](https://github.com/WarpCad/warpcad/commit/8f7e2db8c6a8dfabd24ae0caea8d0b330e62f8a6)), references [#3](https://github.com/WarpCad/warpcad/issues/3)

### Bug Fixes

* **ai:** stop agent-made projects publishing with no request or reply ([4891961](https://github.com/WarpCad/warpcad/commit/4891961ada7e525fe74ddc39c2cc840c774b9c89))
* **core:** deepen the iPhone 17 Pro plateau to Apple's camera glass ([99a4953](https://github.com/WarpCad/warpcad/commit/99a495383f567eb23a7f37e51d7862b37c2fe12c)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **core:** give Camera Module 3 the lens diameter Raspberry Pi draws ([9e0d068](https://github.com/WarpCad/warpcad/commit/9e0d068e602b8fdd2a4b4b917cb5f08cbd1e1f94)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **core:** let a condition on one param ignore its body's other measured fields ([70d93dd](https://github.com/WarpCad/warpcad/commit/70d93dd4599aef6ff7a3b8975bff185fdd59f7b3)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **core:** make the Pi 2 and 3 HDMI socket 6.5 mm tall, as Raspberry Pi draws it ([7448f8f](https://github.com/WarpCad/warpcad/commit/7448f8fe147df12ddc68b95c9bc2718f3cca839d)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **core:** name a renamed body by its current name in refusals (TODO/core-116) ([524154d](https://github.com/WarpCad/warpcad/commit/524154d565a661c7dfec3bc3cf6cf008458d4410))
* **core:** pass a switched-off cut through when its cutter is off too (TODO/core-119) ([430e3cb](https://github.com/WarpCad/warpcad/commit/430e3cb386dd63ffa9593b68a8f82c52223ddbf3)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **core:** put HQ camera mounting holes where Raspberry Pi draws them ([c66436d](https://github.com/WarpCad/warpcad/commit/c66436dd5c6d55f4d3b6f56f540d60a231260710)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **core:** treat faces within 0.01 mm as flush in a boolean (TODO/core-111) ([a2c8d2e](https://github.com/WarpCad/warpcad/commit/a2c8d2e52b40a898ce60f07013b1efb0656bd959))
* **inspector:** draw read-only boxes as plain text (TODO/ui-170) ([b595176](https://github.com/WarpCad/warpcad/commit/b5951760220fb901a3ed1bb0663a7e7742fe4797)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **io:** keep a gist's README first by naming generated STLs <project>_<body>.stl (TODO/io-049) ([9e9511b](https://github.com/WarpCad/warpcad/commit/9e9511b85bf80e275e968654f439bd507e14b45c))
* **io:** keep the save chip level after a no-op merge (TODO/io-047) ([29b9fe7](https://github.com/WarpCad/warpcad/commit/29b9fe7bbe955b6b90724310616cfaabf9e4e474)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **io:** name GitLab's 10-file limit when a snippet is full (TODO/io-046) ([a5553fe](https://github.com/WarpCad/warpcad/commit/a5553fec32f72aee7dea3918645aad090414dee5)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **io:** name hidden bodies a gist's STL files leave out ([1b7ed29](https://github.com/WarpCad/warpcad/commit/1b7ed29aae00fc6c33016e4cccce15a62452610b)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **ui:** fix the 28 dev-server e2e failures and the product bugs behind them (TODO/testing-062) ([7246946](https://github.com/WarpCad/warpcad/commit/7246946a321922696dbd22da2bc097ffab5a16a0))
* **ui:** keep History's padding with a release version label (TODO/ui-173) ([3afbf5c](https://github.com/WarpCad/warpcad/commit/3afbf5c37330ac6b60a949e90dbd32cf81b94de2)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **ui:** keep the Share sheet on screen and refresh tablet screenshots ([7d10a5b](https://github.com/WarpCad/warpcad/commit/7d10a5b2a3c1443e34c9b81efafb43e38fd58297))
* **ui:** scroll a refused binding's reason into view (TODO/ui-179) ([1b5c16a](https://github.com/WarpCad/warpcad/commit/1b5c16a1e28c0a07740ae49f646ae1ee2f168ca7)), references [#3](https://github.com/WarpCad/warpcad/issues/3)

### Performance Improvements

* **core:** intersect each part with its own piece in the exact tilt check (TODO/perf-009) ([baa363a](https://github.com/WarpCad/warpcad/commit/baa363a89e3cdbb00b6906700b496c654ac088e2)), references [#3](https://github.com/WarpCad/warpcad/issues/3)

## [1.32.0](https://github.com/WarpCad/warpcad/compare/v1.31.0...v1.32.0) (2026-12-06)

### Features

* **ai:** let the agent check and picture a tilt (TODO/ai-057) ([1f53d85](https://github.com/WarpCad/warpcad/commit/1f53d852f1bb7e0710ab9398def3dc6a5bd97e55))
* **ai:** let the agent set colour and opacity and draw overlaps in red (TODO/ai-056) ([6917bed](https://github.com/WarpCad/warpcad/commit/6917bed261db64abc955f556377a6e99f88d395b))
* **ai:** one npm start serves WarpCad for a local agent (TODO/ai-058) ([76690b4](https://github.com/WarpCad/warpcad/commit/76690b437d55bd46eabeacc02e227e0fba3eaba0))
* **core:** report which parts overlap between bodies, and the closest gap (TODO/core-113) ([122cf87](https://github.com/WarpCad/warpcad/commit/122cf87cb5fa145ac0a787f1bdc1eafd77ffec51))
* **core:** tilt a body about an edge and find the angles where it hits (TODO/core-114) ([f7522e2](https://github.com/WarpCad/warpcad/commit/f7522e2c0824e920c6d708999b10f229e7631305))
* **ui:** set a body's or part's opacity from the Inspector's Color control (TODO/ui-174) ([d8f2c86](https://github.com/WarpCad/warpcad/commit/d8f2c86defab0171a1b15859d07e30015c6eed81))

### Bug Fixes

* **core:** bind a second field beside a measuring formula (TODO/core-112) ([939d800](https://github.com/WarpCad/warpcad/commit/939d800a104f69d989746b3d3eca726501a900d1))

## [1.31.0](https://github.com/WarpCad/warpcad/compare/v1.30.0...v1.31.0) (2026-12-06)

### Features

* **io:** add a GitLab snippet client beside the gist client (TODO/io-044) ([b9dd5d9](https://github.com/WarpCad/warpcad/commit/b9dd5d954c798ea9034de50488973254437e9f40))
* **io:** save and share a project as a GitLab snippet (TODO/io-045) ([39efca5](https://github.com/WarpCad/warpcad/commit/39efca53ee2d3a88b85aafa19f72ee830548e8fd))
* **ui:** link back to the gist from the shared view (TODO/ui-171) ([8b6a942](https://github.com/WarpCad/warpcad/commit/8b6a942bc267bb3a116b18459a76f1d3f5d2d678))

### Bug Fixes

* **io:** point STEP refusal at step23mf and route dropped STEP files ([a6ca8e3](https://github.com/WarpCad/warpcad/commit/a6ca8e3efb698ea974b97351e5b407f629e3ead9))
* **test:** give slow gear and AI spec tests a 20 s timeout (TODO/testing-052) ([b0fa8a7](https://github.com/WarpCad/warpcad/commit/b0fa8a7bdcae07cb66ca04a70dea2f1fba9fd327))
* **test:** run related tests in the changed scope (TODO/testing-051) ([5aacaf6](https://github.com/WarpCad/warpcad/commit/5aacaf693c5b49ebb28a2b9395fb5d5f037866ff))
* **ui:** fit the header's controls at 641 to 819 px (TODO/ui-169) ([e52cf75](https://github.com/WarpCad/warpcad/commit/e52cf75def474ef47f4726312284007eda8b1eb9))
* **viewport:** draw one shadow per move arrow (TODO/testing-053) ([430fec4](https://github.com/WarpCad/warpcad/commit/430fec44ef5d910c50eb3497dce6c38f32c6ef0d))

## [1.30.0](https://github.com/WarpCad/warpcad/compare/v1.29.0...v1.30.0) (2026-12-04)

### Features

* **core:** name the browser engine with each load time (TODO/perf-008) ([365e3df](https://github.com/WarpCad/warpcad/commit/365e3df8ccb2f5e22d06cd0de410338da97113e6))

## [1.29.0](https://github.com/WarpCad/warpcad/compare/v1.28.0...v1.29.0) (2026-12-04)

### Features

* **core:** time page-load stages and send them to Sentry as metrics ([353ba16](https://github.com/WarpCad/warpcad/commit/353ba169c12a527cade3685f477b978a85002412))
* **ui:** export STLs from the shared view (TODO/ui-166) ([027d74e](https://github.com/WarpCad/warpcad/commit/027d74ede046dbe1b1155b5057779ef0987ac783))
* **ui:** hinge two selected bodies in one step (TODO/core-098) ([69df31a](https://github.com/WarpCad/warpcad/commit/69df31a204de1ee1aaf51331a964985f8233fb4c))

### Bug Fixes

* **core:** a flush body keeps nothing inside the hinge pin's clearance (TODO/core-102) ([2a512c7](https://github.com/WarpCad/warpcad/commit/2a512c7b46815b2929411124488b4b55fbbf4cb2))
* **core:** carry the clevis tang's block past the axis (TODO/core-106) ([ed47269](https://github.com/WarpCad/warpcad/commit/ed47269101265cece62b38c06e8a662679171711))
* **core:** close the turned gear cuts that read open at a coarse weld (TODO/core-099) ([4eab7e2](https://github.com/WarpCad/warpcad/commit/4eab7e2f9bbd202d6364a8ad5deb2d46571fa15a))
* **core:** close three planetary gear neck cases in the flat-face cleanup (TODO/core-094) ([1a94f9a](https://github.com/WarpCad/warpcad/commit/1a94f9a805c41a66930d7fc8eacb800c610bab89))
* **core:** re-run the sliver cleanup after a cut closes (TODO/core-096) ([208f639](https://github.com/WarpCad/warpcad/commit/208f6396f2eb597b2e1a6d2bb0dc0d2f250afc90))
* **core:** round right-hand thread crests, drop a folded sliver (TODO/core-103) ([ec9d880](https://github.com/WarpCad/warpcad/commit/ec9d88080a4456009c3158137b1eb371f1eba8fc))
* **core:** space M4 to M8 thread rows past Cura's 30 µm weld ([b45f150](https://github.com/WarpCad/warpcad/commit/b45f1502080046261ba3ce4845a385d1e0c780e8))
* **core:** turn a centred hinge's knuckles half a facet (TODO/core-101) ([f8ab31f](https://github.com/WarpCad/warpcad/commit/f8ab31f2d410ebea318dc8bf6d1ccdfe333a6146))
* **core:** turn side B's knuckles with the pose (TODO/core-104) ([4ff80fd](https://github.com/WarpCad/warpcad/commit/4ff80fdb8c59b9c54786daa831a1e19fa042a671))
* **core:** turn the captive hinge pin half a facet (TODO/core-097) ([abb4a1a](https://github.com/WarpCad/warpcad/commit/abb4a1a809d6cccd2aee59774b7d56613913cc24))
* **core:** turn the clevis's tang with the pose (TODO/core-105) ([1c1b53b](https://github.com/WarpCad/warpcad/commit/1c1b53b591991654aa120e118125533ffeea5c27))
* **io:** name a gist's README after its project (TODO/io-043) ([13fc6f6](https://github.com/WarpCad/warpcad/commit/13fc6f6acbc90058ef81bccb31301cca99ea8ce1))
* **ui:** show which History note is open again (TODO/ui-167) ([acec394](https://github.com/WarpCad/warpcad/commit/acec394d6ac2682f902c6fe23e75bce7e6fc03e7))
* **viewport:** keep camera still until a drag is decided (TODO/ui-168) ([7b72801](https://github.com/WarpCad/warpcad/commit/7b728018022750fd8af120b6a786d86c1e0c4a64))

## [1.28.0](https://github.com/WarpCad/warpcad/compare/v1.27.0...v1.28.0) (2026-11-30)

### Features

* **core:** bevel gear hub, set screw and nut trap (TODO/core-087) ([771bfb6](https://github.com/WarpCad/warpcad/commit/771bfb60518e3e7a51933bd473d0523ab8fd89da))
* **core:** helical thread rod, hole cutter and nut (TODO/core-074) ([4e1f776](https://github.com/WarpCad/warpcad/commit/4e1f7767ed362385092e6dbb7aad10def7394802))
* **core:** herringbone relief groove on gear.spur (TODO/core-062) ([5144a44](https://github.com/WarpCad/warpcad/commit/5144a44c2648ffb285f2dafc12753489870e8438))
* **core:** planetary gear set in the Library (TODO/core-049) ([8c5df05](https://github.com/WarpCad/warpcad/commit/8c5df05cadf4d8b8d545a4f2af5a38d8ef2221c5))
* **core:** print-in-place and bolted hinges in the kernel (TODO/core-095) ([15a65e5](https://github.com/WarpCad/warpcad/commit/15a65e5cc6c5f89fac7a40b48f97f38a4f3243ed))
* **core:** shaft and hub options on the gear recipes (TODO/core-048) ([3106fb3](https://github.com/WarpCad/warpcad/commit/3106fb35ec8532b6edb5c6fdb4b20efeb0934aac))
* **ui:** gears section in the Library with a parametric Inspector ([a6a4ddd](https://github.com/WarpCad/warpcad/commit/a6a4ddda893336274170935d96f69fb1acb33bb5))
* **ui:** hinges in the Library and Inspector (TODO/ui-165) ([754adfe](https://github.com/WarpCad/warpcad/commit/754adfe0622197e8c1148b26ea4ddd630aa6fb17))
* **ui:** mesh two gears from the Operations toolbar (TODO/ui-058) ([9fa4f72](https://github.com/WarpCad/warpcad/commit/9fa4f72dd0ee0c48809fcdd15cb3c2b3d8db1b80))
* **ui:** Threads in the Library and Inspector (TODO/ui-080) ([05e5262](https://github.com/WarpCad/warpcad/commit/05e5262023692a863800b5ec9925511a64d213bc))

### Bug Fixes

* **ai:** describe gear and thread counts as whole numbers (TODO/ai-053) ([85f0f74](https://github.com/WarpCad/warpcad/commit/85f0f7470a1912286611461d8dad1468f14fdafe))
* **ai:** let agents set a gear's Shaft & hub features (TODO/ai-055) ([c1cdc3b](https://github.com/WarpCad/warpcad/commit/c1cdc3bc258b06e0585d46f9ec9c9e724c6d10c5))
* **ai:** let set_params reach every listed setting (TODO/ai-054) ([bbbd3f7](https://github.com/WarpCad/warpcad/commit/bbbd3f79dce8aecd891d1bc78657f68304c71316))
* **ai:** send no Assistant tool as strict (TODO/ai-052) ([bb78a99](https://github.com/WarpCad/warpcad/commit/bb78a99b50704cda643a5f6d46039f7c3c8b4fde))
* **core:** clean cap slivers on the bounding box (TODO/core-090) ([a1ca2cd](https://github.com/WarpCad/warpcad/commit/a1ca2cdb27fd95217a54995b303384e74a58816d))
* **core:** close merged and holed gear sets on export (TODO/core-089) ([7a8979b](https://github.com/WarpCad/warpcad/commit/7a8979b5062f37a7c160532d59f1a961e9cc55b2))
* **core:** close open edges left by a thread subtract (TODO/core-091) ([82f0920](https://github.com/WarpCad/warpcad/commit/82f0920742bf686ae53d3e1f44cd6b85ebbfe1f6))
* **core:** gear sets export as separate closed pieces (TODO/core-088) ([c9e7f20](https://github.com/WarpCad/warpcad/commit/c9e7f20fb7050c6cb1536b15e9f7db89e42c799d))
* **core:** stop the print check reporting corners as thin walls (TODO/core-093) ([f61980e](https://github.com/WarpCad/warpcad/commit/f61980e35cfcd4e5700e3dfc3653d7bebd1e2859))

## [1.27.0](https://github.com/WarpCad/warpcad/compare/v1.26.0...v1.27.0) (2026-11-24)

### Features

* **ai:** the Live MCP sheet shows the token for the on-device address on iOS and Android (TODO/ai-042) ([c55ae2b](https://github.com/WarpCad/warpcad/commit/c55ae2b079a08a51ff8b7f4e89043c92ff79dbaa))

### Bug Fixes

* **ui:** Show on a merge banner scrolls the conflicted History row into view (TODO/ui-164) ([a4892a4](https://github.com/WarpCad/warpcad/commit/a4892a494cc72107f01ff088680893ef81fc6a24))
* **ui:** show the version line in Help while it loads or cannot load (TODO/build-040) ([85dab95](https://github.com/WarpCad/warpcad/commit/85dab95972eadeac86ae3dfca688db86ab37632f))
* **ui:** the Wi-Fi switch follows the host and shows why it was refused (TODO/ai-043) ([476d90c](https://github.com/WarpCad/warpcad/commit/476d90ccba854e192e8ea231b0b902822cae4726))

## [1.26.0](https://github.com/WarpCad/warpcad/compare/v1.25.0...v1.26.0) (2026-11-23)

### Features

* **ui:** let the user fold the navigation pad away at every width (TODO/ui-163) ([21a8530](https://github.com/WarpCad/warpcad/commit/21a853028fddf7807ded5c55b287c5981ab1afad))
* **ui:** name and colour the view cube's faces by axis (TODO/ui-162) ([ce99e84](https://github.com/WarpCad/warpcad/commit/ce99e849ae1d5ef494d414a88d12f9b5af8d3d35))
* **ui:** shrink the view cube on a touch tablet to 64 px (TODO/ui-161) ([fe69d50](https://github.com/WarpCad/warpcad/commit/fe69d5078c183fd799d897f0d7df50ec1dc492fa))

## [1.25.0](https://github.com/WarpCad/warpcad/compare/v1.24.0...v1.25.0) (2026-11-23)

### Features

* **io:** set the gist README's prompt limit, warn before it cuts, mark an omitted reply (TODO/io-041) ([ceb30f4](https://github.com/WarpCad/warpcad/commit/ceb30f460fd6829043e50aa6af9a6a09434ee7fe))
* **viewport:** replace the axis-triad orientation gizmo with the shaded view cube (TODO/ui-158) ([ac295a0](https://github.com/WarpCad/warpcad/commit/ac295a029791b5b14e7713ea3e9a2131c5cde7e1))

### Bug Fixes

* **ui:** broken-step box leads with the step number and the row's chip, one Re-link label, a reason that says what Re-link does, selected row scrolled into view (TODO/ui-155) ([ad36b5f](https://github.com/WarpCad/warpcad/commit/ad36b5fd8a6e63f8f841f3b44a954d2d9ed2b8d6))
* **ui:** name the red clearance in the view and finish four chrome partials (TODO/ui-153) ([91ef4dc](https://github.com/WarpCad/warpcad/commit/91ef4dc2bc1170faf172e58c868ddab8f0db7849))
* **ui:** one solid amber broken chip, a why line in the Inspector box, one sentence for the rollback strip and marker (TODO/ui-160) ([8db59de](https://github.com/WarpCad/warpcad/commit/8db59de0c84bffc78c442f925a40589ee096f8da))
* **ui:** plain red-area wording, strong Split kind state, Align axis rule and mirrored halves, labelled Align and Split (TODO/ui-159) ([4012c70](https://github.com/WarpCad/warpcad/commit/4012c706a78abcfc8508be106f8b27a6e61aaca8))

### Performance Improvements

* **core:** keep a cut's operands in the worker so a repeat cut sends nothing for them (TODO/core-086) ([bb3ffe9](https://github.com/WarpCad/warpcad/commit/bb3ffe98215c53e3da8c7722e71a0d04bf5b7652))
* **render:** measure indexed result meshes as no gain; keep a triangle-cost control bench (TODO/render-009) ([03c0392](https://github.com/WarpCad/warpcad/commit/03c03929c4df15afa5727c515d4137e932a0e1ae))

## [1.24.0](https://github.com/WarpCad/warpcad/compare/v1.23.0...v1.24.0) (2026-11-22)

### Features

* **ai:** add delete_bodies so agents can delete a body (TODO/ai-051) ([bf042a5](https://github.com/WarpCad/warpcad/commit/bf042a52bfa31044e2f48503df1d4f0395405572))
* **ai:** let an agent leave the project ready to publish as a gist (TODO/io-040) ([abe42cc](https://github.com/WarpCad/warpcad/commit/abe42cc6245b78ac145b82a050d4995afac9d816))
* **inspector:** give variables a description and keep labels short (TODO/ui-157) ([fc3b659](https://github.com/WarpCad/warpcad/commit/fc3b659cf4f950fd9b5140a7526a569e131a046c))

## [1.23.0](https://github.com/WarpCad/warpcad/compare/v1.22.0...v1.23.0) (2026-11-20)

### Features

* **ai:** add Copy setup for a browser agent to the Assistant (TODO/ui-156) ([8a9a4db](https://github.com/WarpCad/warpcad/commit/8a9a4db2137a19861759690370e4b03cc51f9a03))

### Bug Fixes

* **ai:** list every op name on list_ops' first WebMCP page (TODO/ai-050) ([8506f23](https://github.com/WarpCad/warpcad/commit/8506f2335742d931f1bdf8d23137be458edfc0f6))

## [1.22.0](https://github.com/WarpCad/warpcad/compare/v1.21.0...v1.22.0) (2026-11-20)

### Bug Fixes

* **io:** say so in the Export popover when a body in scope is empty (TODO/io-039) ([0d156af](https://github.com/WarpCad/warpcad/commit/0d156af595f92aefbe8bd2a1eff29da72f429bc1))
* **io:** say so in the Export popover when a body in scope is empty, code and specs (TODO/io-039) ([3ab6d11](https://github.com/WarpCad/warpcad/commit/3ab6d11a8dd280723e481ba1f63f6c57dd54911f))
* **ui:** one name, one button and one reason for a broken step in History and the Inspector (TODO/ui-154) ([93ce46c](https://github.com/WarpCad/warpcad/commit/93ce46c5cb77148f59a8893485fca59d40a02ce6))

## [1.21.0](https://github.com/WarpCad/warpcad/compare/v1.20.0...v1.21.0) (2026-11-20)

### Bug Fixes

* **ui:** finish the five cold-read chrome fixes ui-128 did not take (TODO/ui-145) ([319b1a3](https://github.com/WarpCad/warpcad/commit/319b1a3432bd3e7d5e55d3d83f3024454d18dd67))
* **ui:** give a broken History step one name, one amber look and a Re-link you can see (TODO/ui-146) ([796ff9b](https://github.com/WarpCad/warpcad/commit/796ff9bee166a8bf80af434302c516beaaf953e2))
* **ui:** give the navigation chrome's Orbit, Pan, Select and gear buttons a real 44 px height (TODO/ui-149) ([b17fb67](https://github.com/WarpCad/warpcad/commit/b17fb67b5de7e8e819ebf41e97e3bae8451e3311))
* **ui:** keep a dimension label's digits clear of the gizmo's rings and arms (TODO/ui-147) ([87881f0](https://github.com/WarpCad/warpcad/commit/87881f0f4884983e3278c096eec946f0826a6b44))
* **ui:** keep the navigation chrome clear of the grid scale readout at 670 px (TODO/ui-149 regression) ([80a5aa5](https://github.com/WarpCad/warpcad/commit/80a5aa58e7fa48e489b2a5f06f25d7a60431e3fe))
* **ui:** keep the second import's placement start clear of the phone Operations toolbar (TODO/ui-149 regression) ([eb30ec3](https://github.com/WarpCad/warpcad/commit/eb30ec34d5224a26950c0eba1b8d63362aac6afa))
* **ui:** open a six-button view picker when a fingertip taps the phone's orientation triad (TODO/ui-148) ([1bf5500](https://github.com/WarpCad/warpcad/commit/1bf5500c428a12af27d19f810eb500ad24424348))
* **ui:** place a Butterfly key by tapping the cut face at the default phone framing (TODO/ui-143) ([234ade6](https://github.com/WarpCad/warpcad/commit/234ade612c30c3f3af623a4af8db333e6563ac3b)), references [#2](https://github.com/WarpCad/warpcad/issues/2) [#3](https://github.com/WarpCad/warpcad/issues/3)

## [1.20.0](https://github.com/WarpCad/warpcad/compare/v1.19.0...v1.20.0) (2026-11-20)

### Features

* **core:** add modify.offset, an offset that moves every face by one distance (TODO/ai-049) ([dec76a2](https://github.com/WarpCad/warpcad/commit/dec76a2ec69295fde81d91e306de5ee86250229d))
* **ui:** pick the theme or style from File > Appearance, with or without Help loading (TODO/ui-151) ([01b335f](https://github.com/WarpCad/warpcad/commit/01b335f602d0235e32c190837e72af5b5f4fe313))
* **ui:** show and edit a variable's Min and Max, refuse out-of-range values before commit (TODO/ui-140) ([74f0873](https://github.com/WarpCad/warpcad/commit/74f087315de8d2cbc1acaf0542d6177cf9db973b)), references [#1](https://github.com/WarpCad/warpcad/issues/1)

### Bug Fixes

* **io:** keep the first device's edit when a second device updates the same gist within a minute (TODO/io-038) ([6b8c40d](https://github.com/WarpCad/warpcad/commit/6b8c40d0b45566226c60dce2997fd0fdeb93cf61))
* **io:** release the corner that pinches four faces onto one edge in a cut scan export (TODO/io-033) ([b6ed59e](https://github.com/WarpCad/warpcad/commit/b6ed59e3e4c2085d94d3be1ffc869e8a3859aea2))
* **render:** hide the dimension lines while a rotate-ring drag is moving (TODO/ui-139) ([5308418](https://github.com/WarpCad/warpcad/commit/53084184b45b08dd9f52d1cdc030188249505861)), references [#1](https://github.com/WarpCad/warpcad/issues/1)
* **render:** make the Objects-list hover tint clearly visible on the default body (TODO/ui-138) ([f76dd84](https://github.com/WarpCad/warpcad/commit/f76dd84ed7b492b520abdbb66e4e0af3f7b17424)), references [#1](https://github.com/WarpCad/warpcad/issues/1)
* **ui:** keep a group's other parts when the toolbar runs a boolean on one part (TODO/ui-141) ([449de51](https://github.com/WarpCad/warpcad/commit/449de517da0adf65def438b70b732a36fcc0b856))
* **ui:** show the latest activity row in the Assistant's Half sheet at phone width (TODO/ui-142) ([9734dba](https://github.com/WarpCad/warpcad/commit/9734dba08bad66bdd3f86f50ce0da5acb97b5df8)), references [#2](https://github.com/WarpCad/warpcad/issues/2)

### Performance Improvements

* **core:** start Sentry after the first drawn frame, not during boot (TODO/perf-006) ([0633b2a](https://github.com/WarpCad/warpcad/commit/0633b2abc982c6b99a5956dc1d3703836e48ff8f))
* **core:** transfer a whole-model cut's operands to the worker instead of cloning them (TODO/core-085) ([c538f29](https://github.com/WarpCad/warpcad/commit/c538f29f333c1cb96cfdf65656004099fdf7ceac))

## [1.19.0](https://github.com/WarpCad/warpcad/compare/v1.18.0...v1.19.0) (2026-11-19)

## [1.18.0](https://github.com/WarpCad/warpcad/compare/v1.17.0...v1.18.0) (2026-11-19)

### Features

* **ai:** cut a port opening with a Pi's keep-out and keep the Pi (TODO/ai-047) ([a5d9edc](https://github.com/WarpCad/warpcad/commit/a5d9edce9a723b1aa7fb204a6b05f2ff5e208b91))
* **ai:** keep a group's other parts, name bodies, measure parts in a group (TODO/ai-041) ([7a8fb45](https://github.com/WarpCad/warpcad/commit/7a8fb45cb0666b09bfc7cc87fa983c06c8ae14ec))
* **ai:** read any step's params and copy a part, so add-clearances handles a round pin (TODO/ai-045) ([03b1d0f](https://github.com/WarpCad/warpcad/commit/03b1d0f4ff3e3f06fbfa3aa024f4fff0a527b1f7))
* **ai:** resize a placed body directly with set_params (TODO/ai-046) ([02c512e](https://github.com/WarpCad/warpcad/commit/02c512ea3f5a16e4eef9aedcc3a9d56bbacb2612))
* **ai:** the Live MCP sheet says the token is sent unencrypted, and follows the app's address (TODO/ai-036) ([0525fc5](https://github.com/WarpCad/warpcad/commit/0525fc537c33c1a3b1d401e673a2fc9a2f069430))
* **core:** size a tongue from a hollow shell's wall so a box lid locates (TODO/ai-048) ([9f09021](https://github.com/WarpCad/warpcad/commit/9f09021974aa8daeea7da9ac813f059b1b1b6b73)), references [#2](https://github.com/WarpCad/warpcad/issues/2)
* **help:** render native Help from app.warpcad.com through a sanitiser (TODO/ui-119) ([7faa7a8](https://github.com/WarpCad/warpcad/commit/7faa7a8468492984fda4089dfc19eb79c9d3f3fb))
* **io:** ask the browser for persistent storage and say when saved data was cleared (TODO/io-028) ([284fd8f](https://github.com/WarpCad/warpcad/commit/284fd8f424a3c0cebb25fa6df4cc4a0d52b1f806))
* **io:** save, open and export real files in the iOS app (TODO/io-014) ([6b580c3](https://github.com/WarpCad/warpcad/commit/6b580c351b9a54881a2ee87e006a5e1cc092f35e))
* **mcp:** serve WarpCad skills over MCP, add-clearances and create-enclosure (TODO/ai-035) ([9afe4fd](https://github.com/WarpCad/warpcad/commit/9afe4fd7d09eece88b666f3692e94e8cbc8e500d))
* **native:** an MCP server inside the iOS and macOS app (TODO/ai-026) ([2b858a3](https://github.com/WarpCad/warpcad/commit/2b858a3efbda3dc84d798dd6f16618c6b17152d0))
* **native:** open links that leave the app in the system browser (TODO/build-029) ([a7289fa](https://github.com/WarpCad/warpcad/commit/a7289fa1e2c633ec6240d012ed516c2f0dd03a5d))
* **render:** restore the 3D view after a lost WebGL context (TODO/render-006) ([a2f241b](https://github.com/WarpCad/warpcad/commit/a2f241bf173ab4d398164fb1f1bb1c64befab160))
* **render:** the 3D view reads its colours from the theme tokens (TODO/render-008) ([e2d6ecd](https://github.com/WarpCad/warpcad/commit/e2d6ecd3ac093217570e2a1a68753901d0e3ff3d)), references [#ffffff](https://github.com/WarpCad/warpcad/issues/ffffff) [#fff](https://github.com/WarpCad/warpcad/issues/fff) [#rgb](https://github.com/WarpCad/warpcad/issues/rgb)
* **storage:** keep the Anthropic key and GitHub token in the iOS Keychain (TODO/ai-025) ([c9b3447](https://github.com/WarpCad/warpcad/commit/c9b3447081f5994bd89bdcbcee25c8886fc9651d))
* **storage:** mirror the autosave and My parts to app files on iOS (TODO/io-015) ([6887239](https://github.com/WarpCad/warpcad/commit/6887239f15243bb7eca1bc85b48f7d273c645bc9))
* **storage:** save projects as name.warpcad, keep opening .ndjson (TODO/io-035) ([9e5575c](https://github.com/WarpCad/warpcad/commit/9e5575c1352968b3078d0ce7874e8e9e6e1998b7))
* **ui:** BaseSheet takes a clear scrim, a stack opt-out, a dock tier and an anchored card (TODO/ui-116) ([5996f0e](https://github.com/WarpCad/warpcad/commit/5996f0eb91debea5c90a6aaef6776963bffcb2ec))
* **ui:** choose System, Dark or Light in the Help sheet, one module decides the theme (TODO/ui-113) ([a8fbaf3](https://github.com/WarpCad/warpcad/commit/a8fbaf3fa03a36cc0c17b972f7cc8c8e351d5d56))
* **ui:** one set of overlay behaviours - Escape stack, focus trap, outside click, keyboard inset (TODO/ui-110) ([07ce51e](https://github.com/WarpCad/warpcad/commit/07ce51e463c90497d2ae3e9e8c43763255493861))
* **ui:** one unit-aware NumberField replaces two number-entry patterns (TODO/ui-115) ([be87f6a](https://github.com/WarpCad/warpcad/commit/be87f6a05679c622832974821657359676d2e60e))
* **ui:** six styles (Kids, Glass, Art Deco, Minimal, Blueprint, Pixel) under Help > Style ([87398c2](https://github.com/WarpCad/warpcad/commit/87398c2f8ef4772c16535eb6470cd0258c550b1f)), references [docs/help.md#styles](https://github.com/docs/help.md/issues/styles)
* **ui:** tell the native shell the theme so the iOS status bar follows it (TODO/ui-121) ([0f15344](https://github.com/WarpCad/warpcad/commit/0f15344fdcaca48e0fab156b46cdf8c0a552ba39))
* **ui:** theme-sweep tokens and the one global reduced-motion rule (TODO/ui-118) ([f66a6ad](https://github.com/WarpCad/warpcad/commit/f66a6ad9ef812ce30e92bccab1ef4aad37a3f4c2))

### Bug Fixes

* **ai:** reword origin chip, stale refusal, conflict strip (TODO/ai-039) ([f54fd30](https://github.com/WarpCad/warpcad/commit/f54fd309baf1a742bc0f5f45aa0545ce92d610a3))
* **ai:** show a body's variable bindings in describe_scene and describe_body (TODO/ai-040) ([883a920](https://github.com/WarpCad/warpcad/commit/883a92026ec9e4bdbcd5062de48296db62043dc7))
* **ai:** the dev server binds IPv4 loopback so the registered MCP endpoint answers (TODO/ai-037) ([93ead35](https://github.com/WarpCad/warpcad/commit/93ead35de7a40a9823496e3889649b4c01702d99))
* **build:** the native bundle carries one CSP, the shell's (TODO/build-032) ([39aa00f](https://github.com/WarpCad/warpcad/commit/39aa00f3bb8701b4dcd6af8c2258788310254d8b))
* **core:** a cut dense imported scan exports a closed STL (TODO/io-031) ([76425f1](https://github.com/WarpCad/warpcad/commit/76425f1d9ab8f21078ff6531809f40c998f9eccc))
* **core:** a sketch's Linear twist takes its steps from the resolution (TODO/core-083) ([ae71993](https://github.com/WarpCad/warpcad/commit/ae719936d89a9e4577bde786c620371ff735a124))
* **core:** report a fixed code, not document names, for user-facing errors (TODO/core-082) ([c0beb35](https://github.com/WarpCad/warpcad/commit/c0beb3537dec49b8c8cbc5d1a1183dc37c3dbc2a))
* **core:** scale a sketch's automatic Twist steps with outline elongation (TODO/core-084) ([0b92fd1](https://github.com/WarpCad/warpcad/commit/0b92fd1bdf8e6edffa1049cf867ece3c601581e6))
* **inspector:** scroll a parameter refusal above the phone Delete row (TODO/ui-136) ([b639f76](https://github.com/WarpCad/warpcad/commit/b639f76db9c72cd96dfbfd991fb018e02a039198))
* **io:** clear Cura's "overlapping faces" on a cut dense scan (TODO/io-032) ([1f142a0](https://github.com/WarpCad/warpcad/commit/1f142a0e71028f3e3bbc268c08872e9d899708b9)), references [#2](https://github.com/WarpCad/warpcad/issues/2)
* **io:** Mac and Windows keep projects and exports in Documents/WarpCad, not all of Documents (TODO/io-029) ([9340ad4](https://github.com/WarpCad/warpcad/commit/9340ad49da9e228e9fba752ee174cf4e9fb04182))
* **io:** reject a gist token with no Gists permission at Connect (TODO/io-037) ([8bfe8aa](https://github.com/WarpCad/warpcad/commit/8bfe8aa3edb651bcca4c7dacc1ea14e7f4838757)), references [#1](https://github.com/WarpCad/warpcad/issues/1) [#2](https://github.com/WarpCad/warpcad/issues/2)
* **mcp:** a live MCP session whose connection ended stops counting as a client (TODO/ai-038) ([14a64b1](https://github.com/WarpCad/warpcad/commit/14a64b106f70ad47c5c22626c04d5d5802adfbc7))
* **scripts:** skip tracked files deleted in the working tree in spdx check ([36822ff](https://github.com/WarpCad/warpcad/commit/36822ff19ef4f50d4c4c3827202263d920b8b2a9))
* **sketch:** widen the Line close radius for a fingertip (TODO/sketch-009) ([9552b7a](https://github.com/WarpCad/warpcad/commit/9552b7a0fc4aae8f743db88606399672fa661d77))
* **ui:** BasePopover places its frame on whole pixels (TODO/ui-116) ([c95d393](https://github.com/WarpCad/warpcad/commit/c95d393b62aeca10d6e7631f53e8ffd40db7b6fb))
* **ui:** fix four cold-read chrome items, file the rest (TODO/ui-128) ([5b92b43](https://github.com/WarpCad/warpcad/commit/5b92b436a464e44fce0211c08056f6cef4e865e4))
* **ui:** fold the navigation pad when the canvas is too narrow for the scale readout (TODO/ui-124) ([88c419f](https://github.com/WarpCad/warpcad/commit/88c419fdc1a268a7d6c0b5c787ab14ca7cb10ee3))
* **ui:** give each save-status dot its own shape (TODO/ui-133) ([4b746f3](https://github.com/WarpCad/warpcad/commit/4b746f3bdef5cb1530c84ef7733297eae28edea7))
* **ui:** keep header, toolbars and side panels clear of the device safe areas (TODO/ui-120) ([b36a242](https://github.com/WarpCad/warpcad/commit/b36a242b59f5b3f406225e5db9c5fe031ae6ae31))
* **ui:** plain fillet, size and broken-step messages (TODO/ui-129) ([0e183bf](https://github.com/WarpCad/warpcad/commit/0e183bf61a9a287e8599351d1e47f3ce5fa47978))
* **ui:** reword Repeat, Bolt, BOM and Save-sheet text (TODO/ui-127) ([be69f3e](https://github.com/WarpCad/warpcad/commit/be69f3e0b6e7d2ef92e2ab0567e0308b187fc998))
* **ui:** the Split sheet's phone grid rules apply again (TODO/ui-116) ([518f20d](https://github.com/WarpCad/warpcad/commit/518f20dc5a124a4e5f348b85148d8e800c31d755))
* **ui:** the Undo refusal says what to do, in the status chip (TODO/ui-125) ([734085a](https://github.com/WarpCad/warpcad/commit/734085a20ec9a4eef4c24adf8f4969ed4d69256d))
* **viewport:** keep labels in view, widen phone ring (TODO/ui-130) ([053359a](https://github.com/WarpCad/warpcad/commit/053359ad78ed42c7ecfd6dbc40f30b13398f4280))
* **viewport:** keep rotate dial readout clear of the toolbar (TODO/ui-131) ([6ca43fc](https://github.com/WarpCad/warpcad/commit/6ca43fc27eb50556e063f62a127ac3c09dfb5b4c))
* **viewport:** let a Pan-mode drag from a gizmo ring pan the view (TODO/ui-126) ([77998ee](https://github.com/WarpCad/warpcad/commit/77998ee21ceb1d9e90c0b26a6cac10a682d60e2f))
* **viewport:** place split-face connector markers with the true perspective projection (TODO/ui-137) ([11c1a20](https://github.com/WarpCad/warpcad/commit/11c1a2079e6b5fa074d3ac97bd2bbea82e0d3c0d))
* **viewport:** reserve the orientation dial's width in the sketch toolbar on tablets ([bd10e7e](https://github.com/WarpCad/warpcad/commit/bd10e7e4dcc7eb9e5eac8318dcb8b15a50bd9a39))
* **viewport:** select a text label by its whole box (TODO/ui-132) ([dbc01dd](https://github.com/WarpCad/warpcad/commit/dbc01dd96e07b7afcc5c338e3204ca4c4ffa4734))
* **viewport:** stop orientation dial caps stealing taps from neighbours (TODO/ui-134) ([c325119](https://github.com/WarpCad/warpcad/commit/c3251193cf3fdf048fc4cf09a74507d3843607c9))
* **viewport:** widen phone nav mode row toward the tap size (TODO/ui-135, partial) ([f10919d](https://github.com/WarpCad/warpcad/commit/f10919d1650d67dcf7fb90fa93c59ac14df9812c))

### Performance Improvements

* **bench:** measure the bundle load against a deployed URL with --url (TODO/perf-005) ([df85e15](https://github.com/WarpCad/warpcad/commit/df85e152968fc5802b764315d8034bd8b9e2afb7)), references [#1](https://github.com/WarpCad/warpcad/issues/1)

## [1.17.0](https://github.com/WarpCad/warpcad/compare/v1.16.0...v1.17.0) (2026-11-10)

### Features

* **io:** keep a 3MF's object colours as each part's colour (TODO/io-027) ([cf08c20](https://github.com/WarpCad/warpcad/commit/cf08c20afc5e093eb5e289c9fa71741bf4860b2c))

## [1.16.0](https://github.com/WarpCad/warpcad/compare/v1.15.0...v1.16.0) (2026-11-10)

## [1.15.0](https://github.com/WarpCad/warpcad/compare/v1.14.0...v1.15.0) (2026-11-10)

### Features

* **ui:** import an STL or 3MF into the project from File → Import model… (TODO/ui-107) ([e376b5d](https://github.com/WarpCad/warpcad/commit/e376b5da16d8e46b20b576b0201756a03ba139d0))
* **ui:** show platform and shell version in Help inside a native shell ([4ca61a0](https://github.com/WarpCad/warpcad/commit/4ca61a0fb8d8737ba48b874623f99ee8e25ab91e))

### Bug Fixes

* **core:** a formula name prefers the live body, not its consumed ancestors (TODO/ui-106) ([b4a6057](https://github.com/WarpCad/warpcad/commit/b4a6057db910f42bdfedcfd45dc978d46d4af5cd)), references [#id](https://github.com/WarpCad/warpcad/issues/id)
* **testing:** wait for a real frame before reading the docs zoom (TODO/testing-008) ([7fb75e7](https://github.com/WarpCad/warpcad/commit/7fb75e7a927a1ab3d976a510decda551646531b1))
* **ui:** check library names against My parts only; saved parts are fixed (TODO/ui-105) ([02715d0](https://github.com/WarpCad/warpcad/commit/02715d0763b9d20c75a1cdddeaa77e99b9ba7320))
* **ui:** keep the History Apply button's text readable on hover (TODO/ui-103) ([a4abdfa](https://github.com/WarpCad/warpcad/commit/a4abdfa791646cf7e715a06af162bb5299673c1d))
* **ui:** list a rounded Cube's History fields from the Inspector schema (TODO/ui-102) ([0cee076](https://github.com/WarpCad/warpcad/commit/0cee076f2b0253b04c2d7357b4090d76cb907ef2))
* **ui:** show a refused Inspector edit under its field (TODO/ui-100) ([1474968](https://github.com/WarpCad/warpcad/commit/14749684a2d0de310e1be5c9659c8a9415059601))
* **ui:** size the shared enum select to tap height in WebKit (TODO/ui-101) ([0f933bc](https://github.com/WarpCad/warpcad/commit/0f933bc8008f4e907cbd6fb6b38c2fad8b158124))

### Performance Improvements

* **core:** run whole-model booleans in the kernel worker (TODO/core-079) ([6f067f0](https://github.com/WarpCad/warpcad/commit/6f067f0edcddc620f5b5e63bd9329e76d1eb60dd))

## [1.14.0](https://github.com/WarpCad/warpcad/compare/v1.13.0...v1.14.0) (2026-11-08)

### Features

* **inspector:** corner radius and rounded axis for a Cube in a group ([9295c8e](https://github.com/WarpCad/warpcad/commit/9295c8eb9fb3e87441f9624bba23b2400dec1eaa))

## [1.13.0](https://github.com/WarpCad/warpcad/compare/v1.12.0...v1.13.0) (2026-11-08)

### Features

* **core:** give the Cube a corner radius and rounding axis (TODO/core-080) ([16b2d51](https://github.com/WarpCad/warpcad/commit/16b2d517e428fb9319f24a3d08c7bca92ec91d35))

### Bug Fixes

* **render:** test that a coloured part keeps its colour through Hidden by default (TODO/ui-099) ([9493bc7](https://github.com/WarpCad/warpcad/commit/9493bc79e79d4b0196b6037efe581145f4feebae))

## [1.12.0](https://github.com/WarpCad/warpcad/compare/v1.11.0...v1.12.0) (2026-11-06)

### Features

* **ai:** serve the live MCP bridge from npm run preview ([f17a9a6](https://github.com/WarpCad/warpcad/commit/f17a9a6850ab6d5504adff6d29835a41948888b1))

### Bug Fixes

* **render:** paint a shown hidden part with its own colour (TODO/ui-098) ([e0309ea](https://github.com/WarpCad/warpcad/commit/e0309eaeaedca0782de35225bcea7369c0370ac7))
* **ui:** a second part tick drops the body instead of measuring it whole (TODO/ui-097) ([9c2e12b](https://github.com/WarpCad/warpcad/commit/9c2e12b5a5a79481ca5a0ce3dba6d7f15f40dc3f))

## [1.11.0](https://github.com/WarpCad/warpcad/compare/v1.10.0...v1.11.0) (2026-11-06)

## [1.10.0](https://github.com/WarpCad/warpcad/compare/v1.9.0...v1.10.0) (2026-11-06)

### Bug Fixes

* **ui:** list a project-only My parts row only while the project uses it (TODO/ui-096) ([934656a](https://github.com/WarpCad/warpcad/commit/934656a47988a70614a51e98dcf49bbc42ddecba))

## [1.9.0](https://github.com/WarpCad/warpcad/compare/v1.8.0...v1.9.0) (2026-11-06)

### Bug Fixes

* **ui:** let a My parts entry that fails to load be deleted (TODO/ui-095) ([8457bb7](https://github.com/WarpCad/warpcad/commit/8457bb702510ab488282df75103216ae89a851ce))

## [1.8.0](https://github.com/WarpCad/warpcad/compare/v1.7.0...v1.8.0) (2026-11-05)

### Features

* **inspector:** rename a part of a group or imported model (TODO/ui-094) ([2719b56](https://github.com/WarpCad/warpcad/commit/2719b560c93c69ebbd37acabbac95511e830d109))
* **ui:** one grouped AI menu in the 390 px header (TODO/ui-078) ([ccc4184](https://github.com/WarpCad/warpcad/commit/ccc418428382833206d7cc3b330c67f1088783d1))

### Bug Fixes

* **ui:** keep Show all in the Objects header with a body selected (TODO/ui-090) ([d103bf1](https://github.com/WarpCad/warpcad/commit/d103bf1a688d667909b3f8350d2446cd116eb209))
* **ui:** reword repeat body move refusal to say what to do (TODO/ui-074) ([5deedbd](https://github.com/WarpCad/warpcad/commit/5deedbd3642a2caf74302c9fe844a6dbf5f590fd))

## [1.7.0](https://github.com/WarpCad/warpcad/compare/v1.6.0...v1.7.0) (2026-11-04)

## [1.6.0](https://github.com/WarpCad/warpcad/compare/v1.5.0...v1.6.0) (2026-11-04)

### Features

* **ai:** formula tools and prompt rule, part 3 of 4 (TODO/core-078) ([86aa7cc](https://github.com/WarpCad/warpcad/commit/86aa7cc7db99b2683ed3d214ab3491525a5a520f))
* **ai:** per-project AI step limit, default 1,000 (TODO/ai-033) ([79182d9](https://github.com/WarpCad/warpcad/commit/79182d99e0cf4764fe44b70167c2999740242074))
* **core:** calculated variables fold, part 2 of 4 (TODO/core-078) ([e9e816f](https://github.com/WarpCad/warpcad/commit/e9e816fbc1329d42df4314d3ad0ed1b967a2916d))
* **core:** formula language, part 1 of calculated variables (TODO/core-078) ([e5a2012](https://github.com/WarpCad/warpcad/commit/e5a20124d8a0918f42beb51d304ab64e87d7403b))
* **core:** Group merges parts of groups, with a prefix (TODO/core-076) ([a95c042](https://github.com/WarpCad/warpcad/commit/a95c042cfd171658439f842ac549573b55f3d6f4))
* **core:** index which parts each prompt made, changed or passed through (TODO/ui-092, part 2) ([4a3ad43](https://github.com/WarpCad/warpcad/commit/4a3ad4367c8a6e3030415209ab73faa52b4ed36f))
* **core:** keep a long request as one prompt, up to 20,000 characters (TODO/ui-092, part 1) ([48330d6](https://github.com/WarpCad/warpcad/commit/48330d69f8e9ba8d1d08e5e50b9bdda89a37e58f))
* **core:** mark a Group's part hidden by default (TODO/ui-093) ([97f11b4](https://github.com/WarpCad/warpcad/commit/97f11b4cdbb30e2aae1c7edee1453f2c22f2694c))
* **docs:** publish an agent prompting guide with a generated tool reference (TODO/docs-029) ([cc45a06](https://github.com/WarpCad/warpcad/commit/cc45a06ca243921c17560f9a8c05883b421213fa))
* **docs:** record every docs picture in light and dark (TODO/docs-030) ([3a00437](https://github.com/WarpCad/warpcad/commit/3a004377dcbe100449a74175ac8021e781f55070))
* **io:** import a 3MF as one part with selectable sub-parts (TODO/io-024) ([747d5a9](https://github.com/WarpCad/warpcad/commit/747d5a98b821c7368b67e09df44a24984f35c3be))
* **ui:** a Prompts view that shows what each request made (TODO/ui-092, part 3) ([47ece2b](https://github.com/WarpCad/warpcad/commit/47ece2b3fd648a9886a745a680fa3a6da2364d8d))
* **ui:** edit and remove requests and replies in the Prompts view (TODO/ui-092, part 4) ([1ca8f29](https://github.com/WarpCad/warpcad/commit/1ca8f29cea2694bd0c42d1f5529a626341344b67))
* **ui:** the Inspector's Prompt row links to the Prompts view (TODO/ui-092, part 5) ([b1d60ee](https://github.com/WarpCad/warpcad/commit/b1d60ee3cfdf30bf3c53169e2e00e7038629589e))
* **variables:** formula panel, docs and acceptance, part 4 of 4 (TODO/core-078) ([c12e33c](https://github.com/WarpCad/warpcad/commit/c12e33ceb8a2acb50b50f7cf0d633fd8f4c77527))

### Bug Fixes

* **ai:** answer an early Assistant click once the stored key has loaded (TODO/ai-034) ([7973287](https://github.com/WarpCad/warpcad/commit/797328714fe45c2d4ff25ebc1934db64b0d7cee8))
* **build:** count hand test runs for the commit green check ([ff41aee](https://github.com/WarpCad/warpcad/commit/ff41aeec1d6992d2977c8ad2b28e4b7cd5963406))
* **core:** keep a recoloured body's colour through a plain Group (TODO/core-077) ([65c848b](https://github.com/WarpCad/warpcad/commit/65c848ba5b8544fa5c1d4697f3b3dddbd75be3d3))

### Performance Improvements

* **boot:** defer the code the app does not use at boot (TODO/perf-003) ([1b1eeed](https://github.com/WarpCad/warpcad/commit/1b1eeed2387e3e3585ad4147de5efab9d29c77a3))

## [1.5.0](https://github.com/WarpCad/warpcad/compare/v1.4.0...v1.5.0) (2026-11-02)

### Features

* **ai:** agents save their reply and problems met in the project (TODO/ai-032) ([c1869ac](https://github.com/WarpCad/warpcad/commit/c1869ac27d836646b9606cd48be841c46a332101))
* **docs:** published help is a versioned contract with a slug lockfile (TODO/docs-028) ([aaffb66](https://github.com/WarpCad/warpcad/commit/aaffb66f8030da3a3a247af6af113d2c99663195))
* **help:** a cold help link to a removed page says so and opens Contents (TODO/testing-012) ([2172422](https://github.com/WarpCad/warpcad/commit/2172422571794ad1b59b0122c17069d8db825717))
* **home-page:** the warpcad.com page lists every docs page (TODO/docs-027) ([51e949b](https://github.com/WarpCad/warpcad/commit/51e949b3bd50c2e82bfa94069256d617dcd08bcb))
* **io:** gist README carries the project brief (TODO/io-023) ([c741da7](https://github.com/WarpCad/warpcad/commit/c741da703927030d91b580039d3f13e4ceac5d8a))
* **share:** show the project description as an About popup on share links (TODO/ui-091) ([fd51a3e](https://github.com/WarpCad/warpcad/commit/fd51a3efe398138c9b8c70cfe77916a8341916c0))

### Bug Fixes

* **testing:** wait for the phone Inspector before the prompt-response reads it ([ad06915](https://github.com/WarpCad/warpcad/commit/ad069152a090191fa533c5e7cbb0d0468a319e5f))

## [1.4.0](https://github.com/WarpCad/warpcad/compare/v1.3.0...v1.4.0) (2026-10-29)

### Features

* **ai:** agents store the prompt that made a part, as its own record (TODO/ai-031) ([2cc2b77](https://github.com/WarpCad/warpcad/commit/2cc2b771f3c2afb786584396eadb64ba2391a374))
* **ai:** list_ops summary, ops and kind filters so learning the catalogue stops costing ~7.6k tokens (TODO/ai-030) ([311fe8d](https://github.com/WarpCad/warpcad/commit/311fe8d13d017a1cc86148dfd65f561a06e3a97f))
* **ai:** MCP prompts start, build and check-print, with Copy starter buttons (TODO/ai-029) ([69becf3](https://github.com/WarpCad/warpcad/commit/69becf3df275f9b7b13d601deafae4225bab2b71))
* **ai:** MCP server instructions carry the working method (TODO/ai-027) ([60cdeee](https://github.com/WarpCad/warpcad/commit/60cdeee8d14e1de9be3b72ac511af84e41819cd8))
* **ai:** serve the modelling guide as the MCP resource warpcad://guide (TODO/ai-028) ([78b60e1](https://github.com/WarpCad/warpcad/commit/78b60e1a36988507ec83e27e49e41cca9e8aa39b))
* **io:** File ▾ → Save as gist… creates and saves a project's gist (TODO/io-021) ([7a17298](https://github.com/WarpCad/warpcad/commit/7a1729898484921757050f5d1651c24c0bb61537))
* **io:** the gist README lists the prompts that made the project (TODO/io-022) ([bc5053a](https://github.com/WarpCad/warpcad/commit/bc5053a4c2c3459bcaa013d64b86e410aa955d8c))
* **io:** Update gist merges the gist's newer revision first instead of refusing (TODO/io-019) ([f243338](https://github.com/WarpCad/warpcad/commit/f2433389db503407868c21f4a0c6f94cc319e05e))

### Bug Fixes

* **io:** the Share sheet's Name is the gist's title (TODO/io-020) ([0e9bd1c](https://github.com/WarpCad/warpcad/commit/0e9bd1c5d9b6b258a46a492f8b15c5246a94198e))

## [1.3.0](https://github.com/WarpCad/warpcad/compare/v1.2.0...v1.3.0) (2026-10-28)

### Features

* **io:** gist storage — token decision, link, README and client (TODO/io-017, stage 1) ([7544786](https://github.com/WarpCad/warpcad/commit/7544786788949bf60e1ac250c4a27bf244928101))
* **io:** share a project as a gist — connect, publish, update, open, stop (TODO/io-017, stage 2) ([e44340a](https://github.com/WarpCad/warpcad/commit/e44340ab5435ef37ef009c5dcb96588854d2cfca))

## [1.2.0](https://github.com/WarpCad/warpcad/compare/v1.1.0...v1.2.0) (2026-10-27)

## [1.1.0](https://github.com/WarpCad/warpcad/compare/v1.0.0...v1.1.0) (2026-10-27)

### Features

* **core:** split with butterfly keys (TODO/core-075, stage 2) ([85d80fe](https://github.com/WarpCad/warpcad/commit/85d80feb87638f35d7f8184c1ee19a87028220c4))
* **core:** split with loose dowels, printed or bought (TODO/core-075, stage 1) ([220b02d](https://github.com/WarpCad/warpcad/commit/220b02dbe69eb992d244d260daf5c3b79f91e227))
* **core:** split with loose tenons and disc magnets (TODO/core-075, stage 3) ([0ae6f36](https://github.com/WarpCad/warpcad/commit/0ae6f362b2c94e9fdec0bf3ad9c0dd769ca4295c))
* **core:** split with seam joints — dovetail, puzzle tabs, half lap, finger (TODO/core-075, stage 4) ([ebfb0ae](https://github.com/WarpCad/warpcad/commit/ebfb0ae636f2e52f48ccf478cd1dd9f3adbb588c))
* **io:** share a project by link — Share sheet and read-only Shared view (TODO/io-016, stage 2) ([4b7be07](https://github.com/WarpCad/warpcad/commit/4b7be07bf6aea3b96c5000bb228d563d84091f86))
* **io:** share-link format and decoder — the project inside the URL fragment (TODO/io-016, stage 1) ([8fbe0e5](https://github.com/WarpCad/warpcad/commit/8fbe0e541fea478a424a76bc1c79369900b4b117))
* **ui:** ease the panel grid between tiers as the window narrows (TODO/ui-079 stage 7) ([adc1e36](https://github.com/WarpCad/warpcad/commit/adc1e36325fb47e7e1be2671f6239c65f80636e4))
* **ui:** group the Operations toolbar into Combine/Arrange/Shape launchers between laptop and phone width (TODO/ui-082) ([9d0b5de](https://github.com/WarpCad/warpcad/commit/9d0b5de590c369a79e5de84bad5c182a44dae245))
* **ui:** hide and show bodies and parts from the Objects list (TODO/ui-089) ([3b1bfcd](https://github.com/WarpCad/warpcad/commit/3b1bfcd66c288c51d2e7f90c325c87a823ff0f13))
* **ui:** let the operation panels be moved by a grip (TODO/ui-087, stage 1) ([07f9ef1](https://github.com/WarpCad/warpcad/commit/07f9ef12f7d892d8947bbedf1872b0b1121b7649))
* **ui:** Library section launchers and section pop-out between laptop and phone width (TODO/ui-081) ([6dff759](https://github.com/WarpCad/warpcad/commit/6dff7595f5578e37bd3d6e31d364ef510f3aae81))
* **ui:** one seven-position row per axis in the Align popover (TODO/ui-086) ([09b971e](https://github.com/WarpCad/warpcad/commit/09b971e7e50904f98d65bd295f478330656ec494))

### Bug Fixes

* **ui:** correct the Shift-held marquee spec to the documented Ctrl+Shift gesture (TODO/ui-083) ([dedfbc0](https://github.com/WarpCad/warpcad/commit/dedfbc05a44dbd80553887f05c7defa0a22b48f2))
* **ui:** make the Align popover's in and half icons read apart (TODO/ui-088) ([c058d68](https://github.com/WarpCad/warpcad/commit/c058d68385b087352fd1d7c452c529a703935bf6))
* **ui:** stop the Library sheet scrolling sideways in Safari (TODO/ui-085) ([de57ec0](https://github.com/WarpCad/warpcad/commit/de57ec06299c8c040a56ae4fff3afe3e013582f2))

## 1.0.0 (2026-10-21)

### Features

* **ai:** add the Assistant chat panel with Stop and Undo AI turn (TODO/ai-006) ([6f56a01](https://github.com/WarpCad/warpcad/commit/6f56a0117fc39ca5756f5593e642ed358a2b4eec))
* **ai:** add the tool registry the AI agent and MCP server share (TODO/ai-002) ([548f61b](https://github.com/WarpCad/warpcad/commit/548f61b3d5b14c1a6eab12da87fdea83729f6442))
* **ai:** alias navigator.modelContext and show why WebMCP offers no tools (TODO/ai-024) ([466eced](https://github.com/WarpCad/warpcad/commit/466eced2331acb09b0f9d32f470b7ff42fb3ad14))
* **ai:** an Assistant turn lands by merge, so you keep editing while it works (TODO/ai-017) ([ee2d140](https://github.com/WarpCad/warpcad/commit/ee2d1400ecc358b6d66819b3400b3a635af88dd7))
* **ai:** Claude Code edits the project you have open, over a dev-host live bridge (TODO/ai-012) ([a172b8c](https://github.com/WarpCad/warpcad/commit/a172b8c300d1094fd7f25d5c0daa694b5a53eb1a))
* **ai:** connect the user's own API key behind a Key sheet and a CSP (TODO/ai-004) ([d4fe05c](https://github.com/WarpCad/warpcad/commit/d4fe05c98833480378c25ace01c097bd021ff07d))
* **ai:** let Claude Code drive a project file over MCP (TODO/ai-009) ([e619550](https://github.com/WarpCad/warpcad/commit/e619550d6025353a6243cdbc3fbf27dcb52fd7c8))
* **ai:** let the assistant see and measure its own work (TODO/ai-007) ([59e1481](https://github.com/WarpCad/warpcad/commit/59e1481a2dfe6904cfd1b97601460dd578f15cb4))
* **ai:** point no-key users at the subscription route and show estimated cost (TODO/ai-013) ([f5e0bc1](https://github.com/WarpCad/warpcad/commit/f5e0bc175f1cb714cf99687f23ec533fce1e100a))
* **ai:** project-variable tools for the assistant and MCP, landed as a diff (TODO/ai-014) ([ebab3d7](https://github.com/WarpCad/warpcad/commit/ebab3d7721fbd5c3690735949be73e51fb23817d))
* **ai:** record design intent and standing instructions in the project (TODO/ai-003) ([0d98422](https://github.com/WarpCad/warpcad/commit/0d984220d1a4d53aadbc7ae66eac6deb61d5fae7))
* **ai:** turn an attached drawing into a named library group (TODO/ai-008) ([89a3f3d](https://github.com/WarpCad/warpcad/commit/89a3f3dd59093c1d4a839cfa3d56890b5350b228))
* **ai:** WebMCP transport — browser agents can drive the open tab (TODO/ai-021) ([01bb7bc](https://github.com/WarpCad/warpcad/commit/01bb7bcf5fc43c644f106208075d3c677bea0741))
* **build:** a reload picks up a new deploy, and an open tab is told (TODO/build-005) ([9859ede](https://github.com/WarpCad/warpcad/commit/9859edee1a29e0734648997c947bcad929ae559b))
* **build:** add `stamp gate` so a green tree prompts before re-testing ([d54a055](https://github.com/WarpCad/warpcad/commit/d54a05563dfa3949180c6796279ae9f212c4224a))
* **build:** deploy to GitHub Pages under a configurable base path ([d4528fa](https://github.com/WarpCad/warpcad/commit/d4528fad6f9cb9c4bfed7d168abc81b00268b30d))
* **build:** GA4 page views that are off until the build is given a Measurement ID (TODO/build-007) ([cae5acf](https://github.com/WarpCad/warpcad/commit/cae5acfb74e2cb6868cb77dceb8b4eebbc7c9896))
* **build:** generate the PWA and favicon icons from one script ([68e7151](https://github.com/WarpCad/warpcad/commit/68e7151d2fce6ea4dd83414f93f715772239bd8a))
* **build:** let WARPCAD_LIVE_BRIDGE=0 turn off the dev live MCP bridge (TODO/build-008) ([0265525](https://github.com/WarpCad/warpcad/commit/0265525a33e4e16ad3ac63efc7c84b42af3af4e1))
* **build:** Sentry error reporting that is inert without a DSN, scrubbed, with hidden source maps (TODO/build-004) ([9adb6f9](https://github.com/WarpCad/warpcad/commit/9adb6f9158ea19623757983199b154d31d78c931))
* **build:** ship THIRD-PARTY-NOTICES.txt and link it from Help (TODO/build-011) ([5546188](https://github.com/WarpCad/warpcad/commit/5546188bee6faae523c692e5c3b8375ceb27ec27))
* **build:** stop CI on push; gate git push on stored test results (TODO/build-014) ([54aa578](https://github.com/WarpCad/warpcad/commit/54aa57868fadd32be263df2cc2fb9337b23001f6))
* **core:** a linked Repeat record that re-places a body's steps at every matching part (TODO/core-061) ([23ea1b5](https://github.com/WarpCad/warpcad/commit/23ea1b5e3a0ae1f31fafc7dee7e3578cc9146f7c))
* **core:** a Subtract with a Pi's mounting hole keeps the Pi (TODO/core-064) ([6d85a54](https://github.com/WarpCad/warpcad/commit/6d85a546547b7c94033f20579fca021ba9aff14d))
* **core:** add a per-body/per-part colour override to the document model (TODO/data-005) ([805d6f4](https://github.com/WarpCad/warpcad/commit/805d6f4fe375afa625abf8fbc47def8e1a7a9a9a))
* **core:** add the four accessory composite recipes (TODO/core-018) ([44ab502](https://github.com/WarpCad/warpcad/commit/44ab5022a6e2d7b8faeb780cbd8bdecd573a6cb2))
* **core:** add the four small-display composite recipes (TODO/core-017) ([ecc747c](https://github.com/WarpCad/warpcad/commit/ecc747cacbab076bbb6445b50410aee72cbf72cb))
* **core:** add the pure merge core — position keys, LWW registers, tombstones (TODO/data-009) ([e12afb7](https://github.com/WarpCad/warpcad/commit/e12afb7fc807b8b5d07f72801852883e147acc55))
* **core:** add the raspberrypi.bplus composite recipe (TODO/core-014) ([9654412](https://github.com/WarpCad/warpcad/commit/9654412f2fd89e63e931b46132bc824d7bce31f7))
* **core:** add the raspberrypi.cameraModule composite recipe (TODO/core-015) ([bb9e51a](https://github.com/WarpCad/warpcad/commit/bb9e51a2e92ec8d07eb53319ebe201f3d2bb186f))
* **core:** add the touch-display composite recipes, board param dropped (TODO/core-016) ([a0e29b6](https://github.com/WarpCad/warpcad/commit/a0e29b656301625fd76fda4fde0dba407dac3726))
* **core:** angled bisect, and the y-axis defect its fixtures exposed (TODO/core-021) ([ea8a513](https://github.com/WarpCad/warpcad/commit/ea8a5136e1a322b2a827346bb73e2aeead239a52))
* **core:** bevel-pair placement and the gear.bevelPair recipe (TODO/core-046) ([108540b](https://github.com/WarpCad/warpcad/commit/108540b46054fda2c37988c36e287c2240c7bb54))
* **core:** carry V1 part colours on composite recipe records (TODO/core-026) ([4a4a1cf](https://github.com/WarpCad/warpcad/commit/4a4a1cfcfc40124df717b881abdceb797b44ef57))
* **core:** design-wide curve resolution with a per-export override (TODO/core-035) ([eef6de6](https://github.com/WarpCad/warpcad/commit/eef6de6975e0011017a182d46d026ac6864d902e))
* **core:** document.batch merges a record step with a revision into one Undo step (TODO/core-056) ([9904c5d](https://github.com/WarpCad/warpcad/commit/9904c5de398992dad0f5c1a3c1ea8cb725d895bb))
* **core:** drill mounting holes through raspberrypi.* boards (TODO/core-034) ([edfbf77](https://github.com/WarpCad/warpcad/commit/edfbf7785b7841d0fb306c5585ba176b8a3d4a8f))
* **core:** gear meshing math and a gear.pair recipe (TODO/core-044) ([b0b09f7](https://github.com/WarpCad/warpcad/commit/b0b09f7b5c46d3b6f3d22fdb7724bf4a1d8a987f))
* **core:** gear.spur composite and profile.gear native op (TODO/core-041) ([e7a387d](https://github.com/WarpCad/warpcad/commit/e7a387db4bdbc16636067ea545661a5cd0ee21ee))
* **core:** group.snap/group.align ops with sub-part operands (TODO/core-013) ([5fce224](https://github.com/WarpCad/warpcad/commit/5fce224af07b8c1d4ac94102ab41962c91f6b99b))
* **core:** hand-placed connectors on a split face — placements param, wedge and screw-boss kinds (TODO/core-059) ([a74a371](https://github.com/WarpCad/warpcad/commit/a74a3719df617bc207e6eabf7e9ef2d4a3a5fb37))
* **core:** hardware.bearing composite recipe — DIN 625/ISO 15 (TODO/core-023) ([f18a0a4](https://github.com/WarpCad/warpcad/commit/f18a0a4eca8db6b3fa0c597a860f660d790bef50))
* **core:** hardware.nut composite recipe, dimensionally diffed against V1 (TODO/core-010) ([5c0fe91](https://github.com/WarpCad/warpcad/commit/5c0fe910cd2816a25eaaadf87324cf73fd3d47ab))
* **core:** hardware.screw composite family, PanHead and FlatHead (TODO/core-027) ([80ad2c1](https://github.com/WarpCad/warpcad/commit/80ad2c1ea15411c4ebd2f7c28024f410ec010ffa))
* **core:** hardware.washer composite recipe, dimensionally diffed against V1 (TODO/core-011) ([e5d5730](https://github.com/WarpCad/warpcad/commit/e5d573047a420adaf8274f2ccc0821dd3e56acba))
* **core:** helical and herringbone gears via a twisted extrude (TODO/core-042) ([b64cc19](https://github.com/WarpCad/warpcad/commit/b64cc19996d9153545f9b45463df325198bfb32e))
* **core:** internal ring gear and rack as their own registry entries (TODO/core-043) ([f872f84](https://github.com/WarpCad/warpcad/commit/f872f841a297ca2db83f102ab61d68403f3e8482))
* **core:** involute spur-gear profile generator with V1 parity fixtures (TODO/core-040) ([6cd0626](https://github.com/WarpCad/warpcad/commit/6cd0626397219df659cfb570ee631216a3e94d5d))
* **core:** kernel-adapter spike — Group port + hardware.bolt end-to-end (TODO/core-001) ([d9452ae](https://github.com/WarpCad/warpcad/commit/d9452aecbee8a81f2112c2efc8260d82c7368cce))
* **core:** kit-part recipes for Board, BoardFrame and Anchor (TODO/core-012) ([5674138](https://github.com/WarpCad/warpcad/commit/567413825ff87d102f9304e297b1594b32bf8e50))
* **core:** let a boolean name a composite's sub-part, and keep parts through a transform (TODO/core-024) ([cba53fc](https://github.com/WarpCad/warpcad/commit/cba53fc3374bec0d4794020b605005b74a9123e5))
* **core:** NDJSON action log + resilient document replay engine (TODO/core-002) ([ab365e4](https://github.com/WarpCad/warpcad/commit/ab365e412667686a6658a65129f779952704d19a))
* **core:** one Bolt / screw Library part with a Type dropdown (TODO/core-060) ([931b685](https://github.com/WarpCad/warpcad/commit/931b685285b274987d196a30e2ac794999c01d73)), references [#16](https://github.com/WarpCad/warpcad/issues/16)
* **core:** one Raspberry Pi Screen Library row with a Screen model dropdown (TODO/core-058) ([9d6a590](https://github.com/WarpCad/warpcad/commit/9d6a590e0ef44cbaf41ba7eb96857e17ccdcbf13))
* **core:** phone Library item picks a handset model and case, and its plateau is its own part (TODO/core-057) ([1a785c4](https://github.com/WarpCad/warpcad/commit/1a785c4e5c8ed5fb8175d849a989d215d70af13e))
* **core:** port Enlarge/Fit/Bisect to the op registry (TODO/core-019) ([226766d](https://github.com/WarpCad/warpcad/commit/226766d58719a49113afc15f1ac8df1b785f4050))
* **core:** port the remaining opaque V1 colours on raspberrypi.* recipes (TODO/core-033) ([ebeef01](https://github.com/WarpCad/warpcad/commit/ebeef01cc2fb67ad97ba9350dad076a95a3bf2e0))
* **core:** primitive resize swaps the creation record so snapped dependents follow (TODO/data-007) ([93451e1](https://github.com/WarpCad/warpcad/commit/93451e15fa2a7ea51250f16dca58b32ce9506dca))
* **core:** project file version 2 — merge metadata in the state line, validated as untrusted data (TODO/data-011) ([c6bab02](https://github.com/WarpCad/warpcad/commit/c6bab026406a6308536c7630fbe90169cf218820))
* **core:** project variables: a named value any param can be bound to (TODO/core-050) ([87be2df](https://github.com/WarpCad/warpcad/commit/87be2df4bea03ce3f1954f582ed318076585f837))
* **core:** rename a body or group with one undoable style.rename record (TODO/core-038) ([86d4669](https://github.com/WarpCad/warpcad/commit/86d46698729b5e13aeded3ed5c8ec5867738fa8f))
* **core:** Repeat leaves out a step you didn't make instead of refusing (TODO/core-063) ([4745a43](https://github.com/WarpCad/warpcad/commit/4745a435f779828cd828ec6f5ce299ed3d9aabf3))
* **core:** revise a past log step, not only append (TODO/data-004) ([e7a9548](https://github.com/WarpCad/warpcad/commit/e7a954846194cc2517aaae2af029e0ad4e1c9bb8))
* **core:** rim fillet/chamfer ops, and the finding that edge fillet is out of reach (TODO/core-003) ([7ba9e19](https://github.com/WarpCad/warpcad/commit/7ba9e1954bad6c98134fbb93178036b50786481b))
* **core:** scope record ids by replica and give every document a Lamport clock (TODO/data-008) ([b8a9ec9](https://github.com/WarpCad/warpcad/commit/b8a9ec9ccc46b4299aa6f2b0c262932c2e4e80f3))
* **core:** serialize the scene or a selection to STL, OBJ and glTF (TODO/io-003) ([71cbbda](https://github.com/WarpCad/warpcad/commit/71cbbdaac08de6cdde597110be5a7e3940b0c714))
* **core:** ship 45 bolt sizes with matching nuts and washers (TODO/core-052) ([2bac1ed](https://github.com/WarpCad/warpcad/commit/2bac1edbbdff5695f187b39c0a9da2eb7fd96403)), references [0-#10](https://github.com/0-/issues/10)
* **core:** straight bevel gear with a computed pitch cone (TODO/core-045) ([9ad21a9](https://github.com/WarpCad/warpcad/commit/9ad21a9f5d9e3346f1768d33cc0d7742eb55e023))
* **core:** the document carries merge state and can mergeFrom another replica (TODO/data-010) ([ea0abd2](https://github.com/WarpCad/warpcad/commit/ea0abd2f6d56f39538bd32efc66fe980cd52c1ed))
* **core:** transform.mirror, a reflected copy beside the original (TODO/core-028) ([9037796](https://github.com/WarpCad/warpcad/commit/90377962c53e4b500348c9de82aa39f9ce342566))
* **core:** user-defined library parts as data-defined composites (TODO/core-037) ([bf1133f](https://github.com/WarpCad/warpcad/commit/bf1133f324c3101624fcf39664189ed6ea3e90f5))
* **core:** worm and worm wheel, gear.worm / gear.wormWheel / gear.wormPair (TODO/core-047) ([d256b75](https://github.com/WarpCad/warpcad/commit/d256b75ec10617d80ba76bb8dc2f7a7b49b21a4e))
* **docs:** record Playwright movies and convert them to GIFs (TODO/docs-006) ([c537730](https://github.com/WarpCad/warpcad/commit/c5377307e8fd34603273f15f02410b093466de59))
* **inspector:** add a Bill of materials section tallying placed hardware (TODO/ui-038) ([163c17a](https://github.com/WarpCad/warpcad/commit/163c17ae89af62dd5c06f1d9b823e2c7bd7587c0))
* **inspector:** add an Align to origin row to Transform (TODO/ui-050) ([1f36119](https://github.com/WarpCad/warpcad/commit/1f36119c4795f4c5958cd4107949ad1f426abbfa))
* **inspector:** delete the selected bodies, or remove one part of a group (TODO/ui-051) ([1a6781e](https://github.com/WarpCad/warpcad/commit/1a6781ed73956c5b529249cf30011b1d76b8fc79))
* **inspector:** edit composite params, repair what they break (TODO/ui-052) ([b146605](https://github.com/WarpCad/warpcad/commit/b14660598a1e9b32eb912323ee92e41a20bceccc))
* **inspector:** fold the Objects list into the Inspector, with hover-to-highlight (TODO/ui-049) ([935d17a](https://github.com/WarpCad/warpcad/commit/935d17ace1ede67b45de1adaa0ae3a8cb2a9b140))
* **inspector:** make a selected primitive's own parameters editable (TODO/ui-029) ([759850d](https://github.com/WarpCad/warpcad/commit/759850dcaf3b4adfdad35210a7d823c9fc4b48ba))
* **inspector:** recolour a selected body or sub-part from the Inspector (TODO/ui-037) ([cd8ff57](https://github.com/WarpCad/warpcad/commit/cd8ff575d83f0463f690ea42bb82e6f4a990f070)), references [#rrggbb](https://github.com/WarpCad/warpcad/issues/rrggbb)
* **inspector:** selection attaches a gizmo, dimension lines and a param panel ([7d5d296](https://github.com/WarpCad/warpcad/commit/7d5d296b08580ca400f7e8d00fd84119e37e038f))
* **inspector:** show a selected body's hidden parts on demand (TODO/ui-047) ([2178e62](https://github.com/WarpCad/warpcad/commit/2178e629accbce65bb731b7d8c81b4b60e9da4ab))
* **inspector:** variables panel and a bind control on every bindable field (TODO/ui-059) ([abeaa8c](https://github.com/WarpCad/warpcad/commit/abeaa8c8f088eb28df0b1c6d4e0cbc6875732a34))
* **io:** a project file changed on disk merges into the open project (TODO/io-010) ([7363a13](https://github.com/WarpCad/warpcad/commit/7363a131fcb9aba2bc7d3b2c5cb8fa0ba6289ea9))
* **io:** a stale hosted save merges the repository copy instead of asking (TODO/io-011) ([db164aa](https://github.com/WarpCad/warpcad/commit/db164aaf82331a7b6c2396765dc94527e953d8b9))
* **io:** autosave and restore the document, with a save-status chip (TODO/io-001) ([6192983](https://github.com/WarpCad/warpcad/commit/61929830db0792cd5226d3c949165db624e4f19a))
* **io:** import an STL into My parts as a placeable, cuttable mesh part (TODO/io-009) ([0945113](https://github.com/WarpCad/warpcad/commit/0945113e0b83031141ec943d05cffe4e03c47215))
* **io:** save the project to a GitHub repo, refusing stale writes (TODO/io-002) ([5159681](https://github.com/WarpCad/warpcad/commit/5159681dcf6be1ece88aced07183659c03a36014))
* **io:** split a body into printable pieces and export each as a flat STL (TODO/io-007) ([a89ea50](https://github.com/WarpCad/warpcad/commit/a89ea5045b786e3622dc787a728db745d2490820))
* **io:** warn on focus when a handle-less file may have changed (TODO/io-012) ([6448c37](https://github.com/WarpCad/warpcad/commit/6448c37c177c81219b1223ef03703b8bc1eefa27))
* **kit:** Phone stand-in to subtract a camera-plateau pocket from a plate ([a7beead](https://github.com/WarpCad/warpcad/commit/a7beead2066d2ec845342978ddf1ed9f9aa8bb61))
* **licensing:** CLA, licence text and pre-push CLA backstop for the App Store (TODO/build-016) ([5fac3d9](https://github.com/WarpCad/warpcad/commit/5fac3d98c3ac6006d479e7f60388b7dd2b14f144))
* **render:** add a Text label row with a retypeable Inspector field (TODO/render-002) ([a33d2cf](https://github.com/WarpCad/warpcad/commit/a33d2cf6d1d11e47d9ad4b36621073008036a97a))
* **render:** hide hardware.bolt's tap clearance solid by default (TODO/render-004) ([c786e44](https://github.com/WarpCad/warpcad/commit/c786e442ecee1788ea90dc8c6f5ff8f8ac60770a))
* **render:** mount the app's real root view — 3D viewport, grid, orientation triad, nav chrome (TODO/render-001) ([325664c](https://github.com/WarpCad/warpcad/commit/325664ce9ef9b6c3c6b796ac54ae62592b9eb003))
* **render:** render composite recipes' own baked-in part colours (TODO/render-003) ([c4b2fc1](https://github.com/WarpCad/warpcad/commit/c4b2fc119176e291725c369df2892312d35a8ef2))
* **sketch:** add sketch mode and the line entity (TODO/ui-020) ([38e070c](https://github.com/WarpCad/warpcad/commit/38e070cea63e56689a3dc9bdc3cbc62b0726633e))
* **sketch:** Auto-trace a photographed part to scale from one tap (TODO/sketch-004) ([8ec4e95](https://github.com/WarpCad/warpcad/commit/8ec4e95ff6ce288a26568732848436ea848e6169))
* **sketch:** curve helpers and a lofted, twisted airfoil wing (TODO/sketch-008) ([21cf379](https://github.com/WarpCad/warpcad/commit/21cf37995b86b3a61ff755e275e8128261fd583d))
* **sketch:** drag, add and delete an outline's points (TODO/sketch-002) ([a29bea0](https://github.com/WarpCad/warpcad/commit/a29bea06d7f66dadfbcedc3523dd9d02bf860208))
* **sketch:** load a reference photo onto a slice and set its scale from a ruler (TODO/sketch-003) ([51a2c88](https://github.com/WarpCad/warpcad/commit/51a2c88f71f6662db6421f0df362816cfb21d578)), references [#1](https://github.com/WarpCad/warpcad/issues/1)
* **sketch:** make a sketch a primitive that always extrudes to a solid (TODO/sketch-001) ([4c32435](https://github.com/WarpCad/warpcad/commit/4c32435ecc6618c435e23914e1e8c277cb08de7d))
* **sketch:** make the Line tool continuous (TODO/sketch-006) ([e23df3f](https://github.com/WarpCad/warpcad/commit/e23df3f392508deb01905a00ea21070deba2bed9))
* **sketch:** Select tool, toolbar Delete and selection feedback (TODO/sketch-005) ([e94baff](https://github.com/WarpCad/warpcad/commit/e94baff30d8d3dd0564ae890ef3e2ff604af21a9)), references [#3](https://github.com/WarpCad/warpcad/issues/3)
* **sketch:** snap new outlines to existing ones, with a Snap toggle (TODO/sketch-007) ([798f4ec](https://github.com/WarpCad/warpcad/commit/798f4ec9e4edda03ab001c3a9446a887a5b530d2))
* **timeline:** re-link an inactive tail onto the record an insert moved (TODO/data-006) ([9ebf2e8](https://github.com/WarpCad/warpcad/commit/9ebf2e8dbb546b06872fef0cb278dc3d5d8907d5))
* **ui:** "Combine into group" operation — Group.assemble toolbar button (TODO/ui-015) ([547422d](https://github.com/WarpCad/warpcad/commit/547422de536bc3d82e7a9ca81f68850ba90d2c7b))
* **ui:** a Repeat button and panel that place one part, then apply it to every matching hole (TODO/ui-069) ([2bfc637](https://github.com/WarpCad/warpcad/commit/2bfc6376329b340fbfd7c8161cd34118b8e04534))
* **ui:** add a Hardware Library section, and place composites by supersession (TODO/ui-030) ([b650887](https://github.com/WarpCad/warpcad/commit/b650887e2d51a8ca39c52ddf38da1f582b966833))
* **ui:** add a Live MCP access button to the phone header (TODO/ui-075) ([511cf15](https://github.com/WarpCad/warpcad/commit/511cf154caf176886d11903b80af9b57ea6bc2bc))
* **ui:** add an Objects list to select bodies no click can reach (TODO/ui-041) ([b5005dc](https://github.com/WarpCad/warpcad/commit/b5005dc7ab910113cb62f298113af78007b6f210))
* **ui:** add File > Export... with a scope and format popover (TODO/ui-034) ([2a653ac](https://github.com/WarpCad/warpcad/commit/2a653acc1cd8e45a80beccbc5d296e875e18c5b2))
* **ui:** add File ▸ New to start an empty project (TODO/ui-054) ([3a154eb](https://github.com/WarpCad/warpcad/commit/3a154eba2938be71dcb31357e1871452fd1bf03a))
* **ui:** add Fillet/Chamfer rim operation to the Operations toolbar (TODO/ui-027) ([3bcdaa7](https://github.com/WarpCad/warpcad/commit/3bcdaa76407d4a911d0ac3615917bad992a758c9))
* **ui:** add Snap/Align operation to the Operations toolbar (TODO/ui-026) ([b3f0f71](https://github.com/WarpCad/warpcad/commit/b3f0f71c2b4e0661139eb2e20a94b3666b6b85e2))
* **ui:** add the File menu — save, open and hosted storage in the header (TODO/ui-033) ([02c38aa](https://github.com/WarpCad/warpcad/commit/02c38aa454950c852d897dbce437f2b579e79836))
* **ui:** add the History panel — preview, edit, suppress, reorder and roll back past steps (TODO/ui-032) ([c491c0b](https://github.com/WarpCad/warpcad/commit/c491c0b6e6b580ba69a6d38d8598231b6218e3b4))
* **ui:** boolean Union/Subtract/Intersect toolbar, count-gated (TODO/ui-014) ([4a23fa2](https://github.com/WarpCad/warpcad/commit/4a23fa244c5dc8b478fc2019b931701dbc333c48))
* **ui:** click into a group to select one part (TODO/ui-016) ([d1f6a86](https://github.com/WarpCad/warpcad/commit/d1f6a86dc26fb610af0f36fe112b901b1f94c0e6))
* **ui:** configurable mouse-nav preset for viewport pan/orbit, persisted (TODO/ui-019) ([a330027](https://github.com/WarpCad/warpcad/commit/a3300272cf598f9e75fb423bdfb75c058da8a64f))
* **ui:** drag-box (marquee) multi-select in the viewport (TODO/ui-024) ([e37da66](https://github.com/WarpCad/warpcad/commit/e37da661226bc2e4d36179ecf6bfa91937a65c1c))
* **ui:** drag-place any of 7 primitives, on a new command layer ([720c70e](https://github.com/WarpCad/warpcad/commit/720c70ebceb9773ce290d396c8e93e8d5f3e6c61))
* **ui:** draggable gizmo handles and editable transform fields (TODO/ui-012) ([105da3f](https://github.com/WarpCad/warpcad/commit/105da3f34b5210dd98ca288761c3724414733303))
* **ui:** Enlarge/Fit/Bisect resize and cut controls (TODO/ui-028) ([82ea87c](https://github.com/WarpCad/warpcad/commit/82ea87cff8164eaa585554711db676d138e71222))
* **ui:** expandable Objects-list part rows, so an enclosed composite's sub-part can be a boolean operand (TODO/ui-042) ([bab9fe6](https://github.com/WarpCad/warpcad/commit/bab9fe6897d587a50828dabebca3e9cc67c1ab9f))
* **ui:** File ▾ → Merge file…, merge strip, conflict reasons and Undo merge (TODO/ui-062) ([31328be](https://github.com/WarpCad/warpcad/commit/31328bef551b7f7ee89c09a4ae5e59eaaa395c91))
* **ui:** fold the Assistant to its header while an MCP agent is connected (TODO/ui-071) ([018ea27](https://github.com/WarpCad/warpcad/commit/018ea278440b96709d4149b1206b9b5d9b88e217))
* **ui:** hide the translate arms while a rotate dial is showing (TODO/ui-064) ([8918514](https://github.com/WarpCad/warpcad/commit/891851489d4898471210b1e91c0293edf280d27e))
* **ui:** let Snap/Align address a drilled-in sub-part (TODO/ui-035) ([1ef9b9c](https://github.com/WarpCad/warpcad/commit/1ef9b9c3b3dfe032dc52ce4aeda4107cbba0934b))
* **ui:** let Union/Subtract/Intersect cut with one named part of a composite (TODO/ui-040) ([e479310](https://github.com/WarpCad/warpcad/commit/e4793109ea0ae5cb12defd7d619a3ee4762d491c))
* **ui:** Library icon rail with row pop-out, compact nav pad and triad (TODO/ui-084) ([708b037](https://github.com/WarpCad/warpcad/commit/708b0373291b75f66d91e04d4b2a054477abeb88))
* **ui:** link the AGPL source from every Help page ([2d06664](https://github.com/WarpCad/warpcad/commit/2d066646f92535f002978f11511a66128f996742))
* **ui:** make the whole composite catalogue draggable, with a model picker (TODO/ui-031) ([de4f3b1](https://github.com/WarpCad/warpcad/commit/de4f3b1ad8708e8ec4156956c4d5035182561230))
* **ui:** name a part or group in the Inspector with an inline field (TODO/ui-056) ([ccf4cd9](https://github.com/WarpCad/warpcad/commit/ccf4cd9f333027eacc0cc4f2a175511ef2c502db))
* **ui:** one Align tool for Snap, Align and Align to origin (TODO/ui-060) ([39a5a2d](https://github.com/WarpCad/warpcad/commit/39a5a2d466fa602ee9a6c0e97cac27b606c7e32c))
* **ui:** Place connectors on the Split sheet's cut face — tap, drag and kind-switch markers (TODO/ui-067) ([d1a3d75](https://github.com/WarpCad/warpcad/commit/d1a3d75ea80d1c83e4bf1c1c8499e400553080cc))
* **ui:** put the angled Bisect controls in the Bisect popover (TODO/ui-036) ([f5943b3](https://github.com/WarpCad/warpcad/commit/f5943b3dd0e0491aaa14add450df7fd03910d522))
* **ui:** rotate dial drawn larger than the part, other rings hidden mid-drag (TODO/ui-064) ([705367e](https://github.com/WarpCad/warpcad/commit/705367ee37d71f9983cec83be130fff965ceab3f))
* **ui:** rotate dial with Shift 5° and speed-sensitive touch steps (TODO/ui-064) ([61511ed](https://github.com/WarpCad/warpcad/commit/61511eda42b22b0d862b1553a6e063bb84da3061))
* **ui:** rotate rings pick the step from drag speed on every pointer type (TODO/ui-066) ([216433a](https://github.com/WarpCad/warpcad/commit/216433a3312c106011dffee9dc6ba69151ad1ad1))
* **ui:** save a group to the library and place it from My parts (TODO/ui-055) ([8899d68](https://github.com/WarpCad/warpcad/commit/8899d682bfc7657e1de07309d97933ecd60f0614))
* **ui:** Shift+left-drag or right-drag pans the viewport (TODO/ui-018) ([99a6808](https://github.com/WarpCad/warpcad/commit/99a6808c0dd1761cd62ee43806e505ac937051e5))
* **ui:** ship the docs inside the app and put a ? on every tool pop-up (TODO/ui-061) ([3f238f0](https://github.com/WarpCad/warpcad/commit/3f238f03f5a01e0d0ae025834d9c0d075e8dc310))
* **ui:** show the release version beside the header title (TODO/ui-077) ([313274e](https://github.com/WarpCad/warpcad/commit/313274e67827328fb26f9e63d99c09694d762d4e))
* **ui:** Snap/Align names a part on both operands (TODO/ui-063) ([c280677](https://github.com/WarpCad/warpcad/commit/c280677346a7b1b2a14fccd6d12054dc82fed069))
* **ui:** the Library remembers each part's last-used params (TODO/ui-068) ([b7f9f08](https://github.com/WarpCad/warpcad/commit/b7f9f0888cda8e3a74a6910c9f27b74fa5183020))
* **ui:** tiered Operations toolbar and fluid panel grid (TODO/ui-079 stages 1-3) ([fe01ae5](https://github.com/WarpCad/warpcad/commit/fe01ae596ad162d83ce3b5cbe4f8269634777cbf))
* **ui:** translate arrows show a ruler with Shift 1 mm and speed-sensitive steps (TODO/ui-065) ([ebd6c72](https://github.com/WarpCad/warpcad/commit/ebd6c721cabdc12a6671145c135db1e7be388b74))
* **ui:** undo and redo, scoped by transaction origin (TODO/data-003) ([8ab034a](https://github.com/WarpCad/warpcad/commit/8ab034af9adc2b71fe968c35a1f8f0df9ebff208))
* **viewport:** add a Mirror operation that adds a reflected copy (TODO/ui-039) ([e080feb](https://github.com/WarpCad/warpcad/commit/e080febc2f285b07e1b8a15b9f7f4f2d564cf861))
* **viewport:** dashed snap guides that line a drag-placed part up with the nearest one (TODO/ui-013) ([2d35372](https://github.com/WarpCad/warpcad/commit/2d3537244021ad2bc1a21a7bdb517b1ee9b8f031))

### Bug Fixes

* **ai:** describe group.snap's outside+ side correctly (TODO/ai-022) ([ffca82b](https://github.com/WarpCad/warpcad/commit/ffca82b38f4bfec8c56550482cca3a89777bae9a))
* **ai:** finish agent-neutral timed live MCP access (TODO/ai-023) ([4737651](https://github.com/WarpCad/warpcad/commit/47376513037969ab608e78320ad0ab531ed2604a))
* **ai:** replace the subscription route's placeholder command with npm run mcp:add (TODO/ai-016) ([4e7b8ba](https://github.com/WarpCad/warpcad/commit/4e7b8ba7798ba50a4d6eaf8d75e1baec06615d8d))
* **ai:** the Assistant panel says Claude Code is editing, not "paste a key" (TODO/ai-020) ([9cd59f5](https://github.com/WarpCad/warpcad/commit/9cd59f5f4a0417b6be3a9ad3523a4e9eb334425e))
* **build:** keep docs-* projects in fast mode workers; raise GIF budget to 24 s ([4523e24](https://github.com/WarpCad/warpcad/commit/4523e24e0024aca8ae38158fd0e607d5a282ccea))
* **build:** paint dark background before first stylesheet loads (TODO/build-002) ([16f6b88](https://github.com/WarpCad/warpcad/commit/16f6b88fe3a2865630bc2810ff948090eca1930f))
* **core:** a composite expands into its own group, not the caller's scene (TODO/core-020) ([3d8adc4](https://github.com/WarpCad/warpcad/commit/3d8adc4858e7b7e40facb39abef20757e3483930))
* **core:** bisect's `negative` is always the min-side half, on every axis (TODO/core-022) ([27930ae](https://github.com/WarpCad/warpcad/commit/27930ae0dd40673c1584f3ce27837f7a52a0d2e5))
* **core:** carry the Leave-broken flag into the export re-fold (TODO/core-053) ([9f9a7c1](https://github.com/WarpCad/warpcad/commit/9f9a7c1b0171e6116d06d4f992b2bb9b9e69b178))
* **core:** compose a body's rotation instead of summing its deltas (TODO/core-004) ([162d407](https://github.com/WarpCad/warpcad/commit/162d407255491f7c3215168e7bdf4b5a7c545bb6))
* **core:** keep user colour overrides when a group is saved as a part (TODO/core-054) ([2112f77](https://github.com/WarpCad/warpcad/commit/2112f77a1a0995083c9d0066a2bfe06c825f1405))
* **core:** let a placed part ending in a translate be saved again (TODO/core-055) ([e7e952c](https://github.com/WarpCad/warpcad/commit/e7e952cb61a814a7e0f249d0698af81596118a23))
* **core:** mint a project id so a merge refuses an unrelated project (TODO/data-013) ([6ffa7bc](https://github.com/WarpCad/warpcad/commit/6ffa7bcd2892ccb28142987761119555ef59882a))
* **core:** name the base operand in a boolean's History row (TODO/core-036) ([5a93cb0](https://github.com/WarpCad/warpcad/commit/5a93cb0ab5cdd38543921e45f62d47da512fb121))
* **core:** snap the rim sweep's section onto the solid's corners (TODO/io-006) ([21733d5](https://github.com/WarpCad/warpcad/commit/21733d5ea2a5360e700782594d3c0db024ca7dfb))
* **inspector:** make a param edit on a moved body one Undo step (TODO/ui-044) ([62462ec](https://github.com/WarpCad/warpcad/commit/62462ec60e84d14df7a5f87e4a209fd9431d3a4c))
* **io:** insert the T-junction vertices the serializer's own repair misses (TODO/io-004) ([1c153c7](https://github.com/WarpCad/warpcad/commit/1c153c7e4b6e9bba9502cff760d17448d1d27fb9))
* **io:** make the .glb watertight too, and record why it should be (TODO/io-005) ([e7e913c](https://github.com/WarpCad/warpcad/commit/e7e913c8ec4998eb1e8a06ad4581b9041cded843))
* **io:** Save downloads a copy when the browser offers the picker but refuses the write (TODO/io-008) ([40cebf1](https://github.com/WarpCad/warpcad/commit/40cebf19ef0382baa555ca124412cd404df3052b))
* **io:** write the path-validation control-character range as an escape, not a raw NUL (TODO/io-002 follow-up) ([af37d49](https://github.com/WarpCad/warpcad/commit/af37d491c9b0aabf55f6d8b120c2d7a6ae3ba691))
* **kernel:** fillet and chamfer bevel the rim of a hole correctly (TODO/core-051) ([bc7fe84](https://github.com/WarpCad/warpcad/commit/bc7fe84b4f3926c487818792eca07265c684bc23))
* **merge:** a same-clock tie prefers the person's step (TODO/data-014) ([1bcfd6e](https://github.com/WarpCad/warpcad/commit/1bcfd6e1844d88f772a96d3238f871fe5d082673))
* **render:** hide touchDisplay7inch's noGoPower keep-out by default (TODO/render-005) ([4c8de6b](https://github.com/WarpCad/warpcad/commit/4c8de6b7ad7d7558147cfc33e4363e80e7490410))
* **render:** scale the transform gizmo to the selected body's own bounds (TODO/ui-017) ([fbcfcdd](https://github.com/WarpCad/warpcad/commit/fbcfcddbe60502fc2d11472fb53e8d588d797cc0))
* **ui:** close Operations popovers on Escape, not just Cancel/backdrop (TODO/ui-053) ([9488d79](https://github.com/WarpCad/warpcad/commit/9488d79ba9d391386fce3e477f1178de63577cc9))
* **ui:** dock the Inspector tab under an open Library sheet on phones (TODO/ui-070) ([e1f6530](https://github.com/WarpCad/warpcad/commit/e1f65303e8a112af76e1730e20583a78db075a88))
* **ui:** refuse Save to library on a repeat, up front (TODO/ui-076) ([1edc0c4](https://github.com/WarpCad/warpcad/commit/1edc0c44ba3d7d10af98835402f706be796d26ec))
* **ui:** stop the autosave chip sliding the File button out from under a click (TODO/testing-001) ([0584db1](https://github.com/WarpCad/warpcad/commit/0584db1bbf456b9d8bd38658dd93d163b03a25dd))
* **ui:** stop the phone nav chrome overlapping the Operations toolbar (TODO/ui-043) ([6c68819](https://github.com/WarpCad/warpcad/commit/6c68819b213e3a72d5cab6ac0a07f7a3a1aaa666))
* **ui:** suppress WebKit's post-touch compat click; add trusted-touch selection coverage (TODO/ui-045) ([6427c8f](https://github.com/WarpCad/warpcad/commit/6427c8f8207d3641e50677b3f90c90d365e2f1d3))
* **viewport:** add direction-arrow markers to the gizmo's rotate rings (TODO/ui-022) ([b8f9eb6](https://github.com/WarpCad/warpcad/commit/b8f9eb69ff4e00ae492ae699ec0294542528613a))
* **viewport:** dimension lines measure the body's own frame (TODO/ui-023) ([e4b5de1](https://github.com/WarpCad/warpcad/commit/e4b5de1f2df494e8273cd4f048956498b53f8f2d))
* **viewport:** fold phone nav chrome to a toggle while a sheet raises it (TODO/ui-046) ([4006e3e](https://github.com/WarpCad/warpcad/commit/4006e3eb8ae266f4b26fcdda45a9fe3b18af9e9a))
* **viewport:** give the transform gizmo's handles a shaded, 3D look (TODO/ui-021) ([e03405a](https://github.com/WarpCad/warpcad/commit/e03405a4c028a595d16855a27ed02ba36e02f8da))
* **viewport:** let the orientation gizmo's spoke triad read through its caps (TODO/ui-025) ([c6d14d2](https://github.com/WarpCad/warpcad/commit/c6d14d23742d964279b9c067320e79c90bf15d10))
* **viewport:** shrink the gizmo's move arrows to small cones outside their rings (TODO/ui-048) ([2a67389](https://github.com/WarpCad/warpcad/commit/2a67389afa0843d5d6398eb81f04ce5045ad23f0))

### Performance Improvements

* **bench:** measure the production bundle's load time; the >500 kB warning alone does not justify a split (TODO/perf-002) ([2827d12](https://github.com/WarpCad/warpcad/commit/2827d125672a33b42f41f6e5c7629ae4155f5ada))
* **core:** History row actions reuse unchanged builds instead of re-folding (TODO/core-031) ([80689a2](https://github.com/WarpCad/warpcad/commit/80689a20d3a76c07082027ef9fe41a5f6a09fdea))
* **core:** kernel evaluation worker RPC; composite measurement off the main thread (TODO/core-029) ([77861c1](https://github.com/WarpCad/warpcad/commit/77861c1ef7789acb55379918c2a0a15ec124c558))
* **core:** Undo/Redo restore the captured state instead of re-folding (TODO/core-030) ([ee6f8f5](https://github.com/WarpCad/warpcad/commit/ee6f8f5228af6da09476eb5c44e86d1c8a6846fc))
* **export:** move export into a worker and make the T-junction repair near-linear (TODO/perf-001) ([ae41870](https://github.com/WarpCad/warpcad/commit/ae41870d61764bf9f1b9d31ade7b3d517831483f))
* **ui:** announce Open/Load/restore and paint a frame before the fold (TODO/core-032) ([483235c](https://github.com/WarpCad/warpcad/commit/483235c2f5c71d95d003c54edcae0f9a2d23173d))

All notable changes to WarpCad. Written by `release-it` on each release (`.github/workflows/release.yml`)
from the Conventional Commit history; do not edit the generated sections by hand.

<!-- SPDX-License-Identifier: CC-BY-SA-4.0 -->
