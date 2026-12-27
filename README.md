# ZILOG — a 1999 DOS demo, reverse-engineered to JavaScript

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
| simulated 144 Hz (`--hz=144`) | 69.1 to 70.3 | 69.3 to 70.2 |

* No new picture inside a tick at either rate, and no step back while playing. Scene 0 changes its picture only 20 to 24 times a second.
* The picture is 2.5 ms or less from the audio clock on average per scene, 28 ms at worst, except for the second after a jump into a late scene: preparing the music there
  stops the audio clock for 50 to 70 ms (before too), and the picture runs up to 73 ms ahead until it is pulled back.
* When the sound stops, the picture waits. After a jump the picture is at the asked time; the music starts at the beginning of its row, so it can be up to a row off (as before, not measured).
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
