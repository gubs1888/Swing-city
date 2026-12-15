<img width="1453" height="914" alt="Screenshot From 2026-08-09 14-17-05" src="https://github.com/user-attachments/assets/bb71235b-7b9a-40aa-9906-da3607a07176" />
# 🕷️ Swing City — Sunset Edition

[Play Swing City on Vercel](https://swing-city-two.vercel.app)

**Swing City** is a high-speed **3D Spider-Man-inspired web-swinging game prototype** built for the browser using **JavaScript and Three.js**.

Swing between skyscrapers, dive to build speed, run along walls, leap across rooftops, and maintain momentum while navigating a dense Manhattan-inspired city.

The project focuses primarily on **movement, momentum, and the feeling of web-swinging** rather than combat, missions, or story content.

---

## 🎮 Gameplay

Swing City is designed around fast and fluid superhero traversal.

Attach webs to surrounding buildings, use gravity and momentum to accelerate through the city, release at the right moment to launch yourself forward, dive from skyscrapers to gain speed, and transition between swinging, wall-running, jumping, and rooftop traversal.

The chase camera automatically follows the player, so the entire game can be controlled using the keyboard without mouse movement or pointer lock.

---

## ✨ Features

### 🕸️ Web Swinging

* Dual left/right web system
* Physics-inspired swinging
* Elastic web tension
* Momentum preservation
* Forward-aware web anchor selection
* Swing pumping for additional speed
* Mid-air web release and reattachment
* Independent left and right web controls

### 🏃 Movement

* High-speed aerial traversal
* Air steering
* Dive mechanic for building speed
* Rooftop landing
* Wall running
* Wall jumping
* Coyote-time jumping
* Buffered jump inputs
* Swing-assisted jumps
* Responsive turning at high speeds

### 🏙️ City

* Large procedural Manhattan-style environment
* Dense skyscraper corridors
* Downtown-inspired skyline
* Reflective glass buildings
* Procedural facade and window details
* Rooftops designed for traversal
* Two suspension bridges and a playable north bank
* Sunset and night environments

### 🎥 Camera & Visuals

* Automatic third-person chase camera
* Ultra-wide close-follow perspective
* Speed-responsive field of view
* Peripheral speed streaks
* Center reticle
* Vignette effects
* Sunset sky, atmospheric haze and night lighting
* Stable camera behavior during high-speed swings

### 🦸 Character

* Original placeholder superhero
* Articulated arms and legs
* Running poses
* Swinging poses
* Jumping and aerial movement
* Procedural movement animation

### 🔊 Audio

Procedurally generated sound effects for:

* Wind
* Web firing
* Swinging
* Jumping
* Landing
* Building impacts
* Passing traffic, city rumble and water along the river

Sound can be enabled or disabled at any time.

---

## 🕹️ Controls

| Key                | Action                       |
| ------------------ | ---------------------------- |
| **↑ Up Arrow**     | Accelerate / move forward    |
| **↓ Down Arrow**   | Brake / reverse at low speed |
| **← → Arrow Keys** | Steer                        |
| **Z**              | Hold left web                |
| **X**              | Hold right web               |
| **C**              | Web zip toward a clear roof edge |
| **Space**          | Jump / wall-jump / swing hop |
| **Shift**          | Dive and build aerial speed  |
| **F**              | Flip during free flight      |
| **N**              | Toggle sunset / night        |
| **P**              | Show FPS and render resolution |
| **U**              | Toggle the HUD               |
| **H**              | Open or close the tutorial   |
| **V**              | Center the camera after dragging |
| **M**              | Toggle sound                 |
| **R**              | Return to the chosen starting point |

> The camera is completely automatic. Mouse movement and pointer lock are not required.

On touchscreens, use the directional pad to accelerate, brake, and steer. Hold either web button to swing, tap Jump to leap, or hold Dive in midair.

Choose **East bridge** or **West bridge** on the start screen and hold ↑ to reach the north bank. You can also start on the north bank and head back downtown. Falling into the river puts you back at a nearby bridge approach.

### Graphics presets

* **Ultra** adds ambient occlusion and extends the detail range.
* **Quality** uses shadows, bloom and speed blur.
* **Performance** adjusts internal resolution with frame time and keeps speed blur.
* **Low** uses a reduced resolution and shorter detail range without shadows, bloom or speed blur.

Press **P** during play to check frame rate and internal resolution on your device. For a repeatable route, use the same start location, viewport and direction of travel on each preset.

---

## 🛠️ Tech Stack

| Technology        | Purpose                                        |
| ----------------- | ---------------------------------------------- |
| **JavaScript**    | Core game programming                          |
| **Three.js**      | 3D rendering and scene management              |
| **WebGL**         | Browser-based GPU rendering                    |
| **Vite**          | Development server and production build system |
| **HTML5**         | Application structure                          |
| **CSS3**          | HUD, controls, and visual presentation         |
| **Web Audio API** | Procedural game audio                          |

The current prototype implements its movement and swinging logic directly in JavaScript rather than relying on a full external game engine.

---

## 🚀 Getting Started

### Prerequisites

Install:

* **Node.js**
* **npm**

Then clone the repository:

```bash
git clone <YOUR-REPOSITORY-URL>
cd swing-city
```

Install the dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Vite will display a local address, normally:

```text
http://localhost:5173
```

Open it in your browser and start swinging.

---

## 📦 Production Build

Create an optimized production build with:

```bash
npm run build
```

Preview the production build locally:

```bash
npm run preview
```

The compiled application will be generated inside:

```text
dist/
```

The `dist/` directory is intentionally excluded from Git.

---

## 📁 Project Structure

```text
swing-city/
│
├── public/
│   └── assets/
│       └── Static textures and character assets
│
├── src/
│   ├── main.js
│   │   └── Three.js scene, game loop, movement,
│   │       swinging physics and audio
│   │
│   ├── realism.css
│   │   └── Environment presentation
│   │
│   ├── sound.css
│   │   └── Sound-control interface
│   │
│   └── style.css
│       └── Core UI and HUD styles
│
├── index.html
├── package.json
└── README.md
```

---

## 🧠 How the Swinging Works

The web-swinging system is built around momentum-based traversal.

When a web attaches to a valid point on a building, the player is constrained relative to that anchor while still being affected by velocity and gravity.

This allows the player to:

1. Fall and gain speed.
2. Attach a web to a skyscraper.
3. Convert downward momentum into forward swinging momentum.
4. Pump the swing to increase speed.
5. Release the web at the correct moment.
6. Launch through the city.
7. Attach another web and continue the movement chain.

The goal is to reward **timing and momentum management** rather than simply pulling the player toward a predefined point.

---

## 🎯 Project Goals

Swing City is primarily an experiment in building satisfying superhero traversal mechanics directly in the browser.

The project explores:

* Momentum-based web swinging
* High-speed 3D browser gameplay
* Procedural urban environments
* Responsive character traversal
* Automatic high-speed camera systems
* Lightweight browser-based game architecture

The long-term goal is to make traversal itself enjoyable enough that simply moving around the city feels like the game.

---

## Rooftop traversal and city details

Press **C** or tap **Zip** while facing a nearby roof edge with a clear approach. When the HUD shows **JUMP TO LAUNCH**, press **Space** or tap **Jump** to launch forward. Hold **Forward** into a facade to climb. Keep holding it near a low, clear lip to vault over the edge.

The hero uses a procedural bone hierarchy with articulated shoulders, elbows, hips, knees, ankles, spine, and neck. Webs extend from the animated wrists, ripple on attachment, and sag when slack.

The city spans 27 × 27 blocks. Twin-wing towers add split rooflines, curbside benches line selected blocks, and traffic and pedestrian routes extend into the outer streets. Road markings share an instanced mesh, and web anchor searches use the local collision grid. The moving sunlight shadow volume advances in texel-sized increments.

---

## ⚡ Performance

Because Swing City runs directly inside a web browser, performance is an important part of the project.

The environment therefore uses lightweight procedural geometry and repeated facade details instead of extremely high-poly city assets.

Future development will explore techniques such as:

* Instanced rendering
* Level of Detail (LOD)
* Frustum culling
* Object pooling
* Distance-based environment generation

These techniques should allow the city to become significantly larger without sacrificing smooth traversal.

---

## ⚠️ Disclaimer

Swing City is an **independent fan-made technical prototype** created for educational and experimental purposes.

The project is inspired by superhero web-swinging mechanics and Spider-Man-style traversal, but the game itself uses an **original placeholder hero and fictional city environment**.

No official Marvel or Spider-Man character models, logos, story content, animations, audio, or assets are included in this repository.

**Spider-Man and related characters are trademarks and intellectual property of Marvel Entertainment.**

This project is not affiliated with, endorsed by, or sponsored by Marvel Entertainment, Sony Interactive Entertainment, Insomniac Games, or any related company.

---

---

**Built with JavaScript + Three.js.**

*Swing. Release. Dive. Repeat.*
<img width="1091" height="704" alt="Screenshot From 2026-08-09 13-59-31" src="https://github.com/user-attachments/assets/896211ed-5549-4c3b-8339-b0d5bb29de02" />
