# La Capella, Sound Installation Playground v.2

Create your original sound installations using an acoustic digital twin of Centre d'Art La Capella (Barcelona).
Walk through the space in first person, place loudspeakers, spotlights, projectors and images, then press **SHOW** to hear
and see the piece with the real acoustics of the hall.

![La Capella, Sound Installation Playground](docs/screenshot.jpg)

*This is an unofficial website. Non Commercial. For personal and educational Use only.*

- **One file.** `index.html` is the whole app, with the model, textures and impulse response inside. Open it in a browser or upload it to any static host.
- **Nothing leaves your computer.** Audio, video and images are read with the browser's file picker and stay on your computer.
- **Real acoustics.** Every loudspeaker is spatialised (HRTF) and sent through a convolution reverb built from an ambisonic impulse response measured in La Capella.

---

## Contents

1. [Quick start](#quick-start)
2. [Installation Mode](#installation-mode)
3. [SHOW and STOP](#show-and-stop)
4. [Live inputs](#live-inputs)
5. [CAST](#cast)
6. [Projects](#projects)
7. [Audio chain](#audio-chain)
8. [Geometry and light](#geometry-and-light)
9. [Build from source](#build-from-source)
10. [Project structure](#project-structure)
11. [Credits and licences](#credits-and-licences)

---

## Quick start

1. Open `index.html` in a recent Chrome, Edge, Firefox or Safari (double-click works).
2. Press **Enter Installation Mode**. Walk with **W A S D**, hold **Shift** to walk faster, drag to look around.
3. Add a **Loudspeaker** from the menu and load a local audio file into it.
4. Press **SHOW** to start the piece and **STOP** to go back to Installation Mode.

To publish it, upload `index.html` to any web host. Live inputs and CAST need the page served over `https`.

## Installation Mode

| Element | Limit | Settings |
|---|---|---|
| **Loudspeaker** | 8 | Local audio file or live input, once or loop, level fader, sync-linked groups, quadraphony in one click |
| **Spotlight** | 12 | Direction, beam angle, power, colour |
| **Projector** | 3 | Local video or live video, its sound routed to the loudspeakers you choose |
| **Image** | 24 | Hung flat on the walls, with position, width and rotation |

**Light and air:** general light colour and power, daylight through the windows, volumetric fog.
**Listening:** reverberation level, footsteps level, main volume, headphones (binaural) on or off.

Elements are dragged in the 3D view (hold **Shift** for height) or placed by number. The plan in the corner shows where
everything is; click it to go there.

## SHOW and STOP

**SHOW** hides the editing tools and starts every loudspeaker and projector at the same time, so linked groups stay in sync.
**STOP** stops the piece and returns to Installation Mode.

## Live inputs

Allowed by the browser the first time it asks.

- **Loudspeaker, Source: Audio input.** Any input of the computer: audio interfaces and virtual devices such as BlackHole,
  Loopback or VB-Cable. To feed a DAW, send its output to BlackHole (Mac) or VB-Cable (Windows) and choose that input.
  Each loudspeaker can take one channel of the same input.
- **Projector, Source: Camera or capture device.** NDI: install NDI Tools and use *NDI Webcam Input* (Windows) or
  *NDI Virtual Input* (Mac). Syphon or Spout: in OBS add *Syphon Client* (or *Spout2 Capture*) and press
  *Start Virtual Camera*. Capture cards appear here too.
- **Projector, Source: Window or screen.** Captures a window, for example TouchDesigner, Resolume or Max. If the browser
  delivers its sound, it goes to the loudspeakers chosen in *Video sound goes to*.

## CAST

In SHOW, **CAST** gives a link (`https://yoursite/index.html#watch-xxxxxx`). Whoever opens it presses *Watch* and sees and
hears the live view, with the binaural sound in stereo. Up to 10 viewers; the stream ends with **END CAST** or **STOP**.
The tab must stay open and visible.

The public PeerJS service only introduces the browsers to each other; picture and sound travel directly and encrypted (WebRTC).
To use your own server or a TURN relay, define before the main script:

```html
<script>
window.CAPELLA_PEER = { host: 'peer.yoursite.com', port: 443, path: '/', secure: true };
window.CAPELLA_ICE = [{ urls: 'stun:stun.l.google.com:19302' }, { urls: 'turn:turn.yoursite.com:3478', username: '…', credential: '…' }];
</script>
```

## Projects

**Save project** writes a `.capella` file with the whole installation and the media files inside it. **Open project** loads it back.
Live inputs are reopened if the same device is connected; a window capture has to be chosen again.

## Audio chain

```
loudspeaker -> delay (distance / 343 m/s) -+-> air and occlusion filter -> PositionalAudio (HRTF) -> output
                                           +-> bus -> 2 x ConvolverNode, IR W-Y-Z-X -> head rotation -> binaural -> output
footsteps ---------------------------------+-> same bus
```

- The first ~10 ms of the impulse response (direct sound and floor bounce) are removed: each loudspeaker provides its own direct sound from its real position.
- Reverberant level calibrated with Barron's revised theory: T = 4.7 s, V = 3300 m³ (volume of the model), Q = 2.2.
- `assets/eq.json` compensates the spectrum of the balloon used for the measurement. It can be turned off in the menu.

## Geometry and light

Plan and vault from the SketchUp model, corrected with the LiDAR scan; stone textures come from the scan. Units are metres.
Lighting is baked per vertex with a small path tracer (`tools/bake.c`); spotlights and projectors are rendered in real time
with shadow maps, and the fog is a volumetric pass. `model/la-capella-2026.glb` is the cleaned, textured model.
`tools/` holds the scripts that produced the assets, for reference: they expect the paths of the original working folder.

## Build from source

```bash
npm install
npm run build      # src/ + assets/ -> dist/index.html
```

Copy `dist/index.html` over `index.html` to update the published version.

## Project structure

```
index.html          the built app, ready to publish
ahc.ico             favicon
src/
  index.html        page template
  style.css         interface
  main.js           scene, elements, interaction, SHOW / STOP
  render.js         shading, spotlights, projectors, shadows, volumetric fog
  audio.js          spatialisation and real-time convolution
  space.js          plan: walkable areas, floor height, acoustic occlusion
  ui.js             menu, interactive plan, labels
  cast.js           CAST: WebRTC stream and viewer page
  project.js        save and open .capella projects
assets/             geometry, textures, impulse response, footsteps, EQ
model/              la-capella-2026.glb
tools/              scripts used to build the model, textures, light and audio
docs/               screenshot
```

## Credits and licences

- Impulse Responses by Ɇ₥łⱠłØ ₥₳ⱤӾ and Mathias Klenner.
- 3d Model by Ɇ₥łⱠłØ ₥₳ⱤӾ, Mathias Klenner and Joan Lavandeira.
- Footsteps by securesubset ([Freesound 813622](https://freesound.org/s/813622/)).
- Idea and production by The Acoustic Heritage Collective.

The code is released under the MIT licence (see `LICENSE`). The impulse response, the 3D model, the textures and the
footsteps belong to their authors and are not covered by that licence. Built with [three.js](https://threejs.org),
[PeerJS](https://peerjs.com) and [esbuild](https://esbuild.github.io).

---

*La Capella, Sound Installation Playground v.2, The Acoustic Heritage Collective*
