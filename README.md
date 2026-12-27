# ZILOG — a 1999 DOS demo, reverse-engineered to JavaScript

<!-- screenshots -->
<p align="center">
<a href="https://kassoulet.github.io/zilog_by_sunflower/"><img src="figures/screenshots/1.webp" width="24%" alt="Screenshot 1"></a>
<a href="https://kassoulet.github.io/zilog_by_sunflower/"><img src="figures/screenshots/2.webp" width="24%" alt="Screenshot 2"></a>
<a href="https://kassoulet.github.io/zilog_by_sunflower/"><img src="figures/screenshots/3.webp" width="24%" alt="Screenshot 3"></a>
<a href="https://kassoulet.github.io/zilog_by_sunflower/"><img src="figures/screenshots/4.webp" width="24%" alt="Screenshot 4"></a>
</p>

Pictures of the web port. [Play it in the browser](https://kassoulet.github.io/zilog_by_sunflower/).
<!-- /screenshots -->

Port of **ZILOG** by *Sunflower* (mrock, falcon, visualize, voomie) — a 32-bit DOS demo (PMODE/W, Watcom C, x87 software 3D at 320×200 true colour).
Playable in the browser, with an explainer page (retro context, scene-by-scene notes, asm inner loops, 3D engine).

* **Live site**: `site/` is a static site → GitHub Pages (workflow in `.github/workflows/pages.yml`; enable *Settings → Pages → Source: GitHub Actions*).
  Locally: `python3 -m http.server --directory site` and open http://localhost:8000.
* **Player**: pause, skip scene (← / →), fullscreen (F), scene chips, seek bar. Audio is the ported tracker player running in an AudioWorklet.

## Layout
| path | what |
|---|---|
| `site/index.html`, `site/js/main.js`, `player.js`, `smoothclock.js`, `demo.js` | page, canvas player, picture clock, host that drives scenes from the music position |
| `site/js/core/` | asset container + LZW, GFX and MOB loaders |
| `site/js/lib/` | `fx2d*` (2D/post FX, tables, text, flip), `mesh3d*` (3D engine + rasterisers) |
| `site/js/music/` | `usm.js` (Useless Sound System module player, bit-exact), AudioWorklet |
| `site/js/scenes/` | the 11 loops of `main()` (`scene0..9.js`, credits = `_g5final.js`) and their helpers |
| `site/data/data.dat` | the demo's own asset container (63 LZW files, tail of `ZILOG.EXE`) |
| `re/` | reverse-engineering material: `NOTES.md`, per-area `PORT_*.md`/`SCENE_g*.md`, Ghidra decompilation, Unicorn harness `re/harness/orig.py` |
| `tools/` | `extract.mjs` (container from the EXE), `render-scene.mjs`, `refframe.sh`, `fftest.mjs` (the player in headless Firefox) and `tools/test/` differential tests |

## Verification
Every ported function is compared with the **original machine code** executed under Unicorn (`re/harness/orig.py`):
`tools/test/run_fx2d.sh` (216 vectors), `run_3d.sh` (206 checks, pixel-exact), `run_usm.sh` (all 10 448 music blocks, sample-exact),
`run_g1.sh … run_g5.sh` (scene-specific functions). Whole frames were compared by eye with a DOSBox capture.
Needs python3 with `unicorn` + `capstone` and node ≥ 20. `ZILOG.EXE` (original) is expected in the repo root for `tools/extract.mjs`.

## Picture rate
The original draws at most one picture per tick of its 70 Hz timer, and so does the player. The pictures follow the audio clock without its steps
(`site/js/smoothclock.js`, as in the Tribes port): Firefox moves `AudioContext.currentTime` by 10.7 or 21.3 ms at a time, a refresh at 60 Hz is 16.7 ms.
Measured in every scene for 3 s in muted headless Firefox (`node tools/fftest.mjs`, one run each):

| new ticks shown per second | before | now |
|---|---|---|
| 60 Hz | 52.6 to 54.3 | 60.0 |
| simulated 144 Hz (`--hz=144`) | 69.1 to 70.3 | 70.0 to 70.2 |

* No new picture inside a tick at either rate, and no step back while playing. Scene 0 changes its picture only 20 to 24 times a second.
* The picture is 0.3 ms or less from the audio clock on average per scene, 17 ms at worst. When the sound stops, the picture waits.

## Music and picture
A jump puts the picture and the music at the same time of the music: `UsmPlayer.seekSample` in `site/js/music/usm.js` continues with the very samples an uninterrupted run has there
(checked for 11 places in `tools/test/usm.test.mjs`), and the worklet adds the time the message to it took. The audio context's clock drives both; pause suspends it.
Measured on the samples the worklet really puts out in Firefox, compared with an uninterrupted run in node (`node tools/fftest.mjs --music`; 100 % of the samples equal), music minus picture:

| | before | now |
|---|---|---|
| from the start | +40 ms | -0.3 to 0.0 ms |
| 0.1 to 0.4 s after 14 jumps | +43 to +89 ms | -0.6 to +2.3 ms |
| after five times pause and play | +67 ms | -1.3 to +0.7 ms |

* Before, a jump started the music after the row, without the 40 ms of silence the original's sound buffer puts first, and held the audio clock for 50 to 70 ms on late jumps. Now the player keeps the
  music's state every 5 s, made once before the first sound.
* The pictures are the same as before: 80 pictures (16 jumps, and 40 ticks after each) equal byte for byte those of commit 1ab4966 in Firefox.
* Not checked: Chrome, a real 144 Hz screen, the delay to the loudspeaker (the picture is early by it), and nobody listened.

## CRT option
The player has a "CRT" checkbox (key `C`, remembered in localStorage, default off): a CSS overlay with scanlines (one band per source row) and a faint vignette, display only. The picture is then sized to a whole number k of device pixels per source row (4:3) so the bands never beat; below k = 2 the option is greyed out.

## Credits and rights
ZILOG is © 1999 Sunflower. Original artwork, models and music are theirs and are shown with credit; contact the maintainers to have anything removed.
Sound system: Useless Sound System v1.04 (FreddyV/Useless). DOS extender: PMODE/W (Daredevil & Tran).

## Write-ups on the site

The write-ups are published as HTML next to the player (`site/writeups/`, generated from `WRITEUP-*.md` and the referenced `figures/`; needs pandoc). After editing a write-up, regenerate with:

```
../../tools/mkwriteups.sh . site    # shared script: demoports/tools/mkwriteups.sh REPO_DIR PUBLISH_SUBDIR
```
