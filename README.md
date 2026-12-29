# D Point

A War Thunder inspired battle game that runs right in your browser. Tanks, planes and helicopters fight for three sites. Nothing to install.

**[Play now](https://dpoint.muratozcan.me)**

![A Tiger on a hill road fires its gun and the flash lights up the dusk](.github/readme/battle.jpg)

<p>
  <img src=".github/readme/altay.jpg" alt="An Altay rolls across the dry desert floor at sunset, a tank burning behind it" width="49%">
  <img src=".github/readme/plane.jpg" alt="A Mustang banks towards the camera with its guns firing, an enemy fighter in flames behind it over the evening sea" width="49%">
  <img src=".github/readme/storm.jpg" alt="A Gepard fires into a stormy sky while lightning strikes and a jet falls burning" width="49%">
  <img src=".github/readme/snow.jpg" alt="A T-34-85 in winter paint fires its gun in the snow below high mountains" width="49%">
</p>

## The game

- **49 vehicles**: 33 on the ground, 14 planes and 2 helicopters.
  - Second World War: Germany against the Allies (USA and USSR), from the Tiger I and the T-34-85 to the P-51 Mustang and the Bf 109.
  - Modern: NATO (USA, Germany, United Kingdom, Italy and Turkey) against Russia, from the M1A2 Abrams and the T-90M to the F-16C and the Ka-52.
- **Five maps**: a green river valley with farms and hedges, a desert oil town, a winter mountain pass, a ruined city and a harbour coast.
- **Real armour and ballistics**: the plate, its angle and the distance decide if a shot goes through. An X-ray view then shows what it hit inside.
- **Alone or online**: six battles are always open, both eras with 32, 12 or 6 on each side; one sleeps while nobody is in it. And alone the same sizes against bots. Bots take the empty seats.
- **Weather and time of day**: from a clear dawn to fog, a thunderstorm, a blizzard or a dust storm.

## Controls

These are the keys at the start. You can change all of them in the settings.

| Tank | Key |
| --- | --- |
| Drive and steer | W, A, S, D |
| Aim | Mouse |
| Fire the main gun | Left mouse |
| Machine guns | Space |
| Gunner sight | Left Shift |
| Measure the distance | R |
| Set the sight farther or nearer | Mouse wheel, in the sight |
| Repair, when stopped | F |
| Map | M |

| | Plane | Helicopter |
| --- | --- | --- |
| Steer | Mouse | Mouse |
| W / S | More or less power | Climb or sink |
| A / D | Roll | Slide to the side |
| Q / E | Rudder | Turn |
| Left mouse | Fire the guns | Fire the guns |
| Space | Drop or launch the selected weapon | Launch the selected weapon |
| F | Flaps | Hover on the spot |
| G | Flares | Flares |

### Controller

An Xbox or PlayStation controller works in the browser, in the menus too: connect it and press a button. The game shows its buttons while you use it and the keys again as soon as you touch the mouse or the keyboard. You can change the buttons, the sensitivity and the vibration in the settings.

| Button (PlayStation) | Tank | Plane | Helicopter |
| --- | --- | --- | --- |
| Left stick | Drive and steer | Power, roll | Climb or sink, slide |
| Right stick | Aim | Steer | Steer |
| RT (R2) | Fire the main gun | Fire the guns | Fire the guns |
| LT (L2) | Gunner sight, while held | Zoom | Zoom |
| RB (R1) | Machine guns | Drop or launch | Launch |
| A (Cross) | Repair, put out a fire | Flaps | Hover on the spot |
| B (Circle) | Smoke | Flares | Flares |
| X (Square) | Measure the distance | Lock an aircraft | |
| Y (Triangle) | Next weapon | Next weapon | Next weapon |
| D-pad | Kind of round | Weapon | Weapon |
| Press the left stick | Mark an enemy | Follow the bomb | Follow the missile |
| Press the right stick | Magnify, in the sight | Cockpit | Cockpit |
| View (Create) | Map | Map | Map |
| Menu (Options) | Pause menu | Pause menu | Pause menu |

Hold LB (L1) for the second meaning:

| LB (L1) and | Tank | Plane | Helicopter |
| --- | --- | --- | --- |
| Left stick | | Rudder, nose | Turn, fly ahead or back |
| LT (L2) | Look around | Look around | Look around |
| RB (R1) | Show your team a point | Show your team a point | Show your team a point |
| A (Cross) | Tow | Landing gear | |
| B (Circle) | Radio messages, choose with a stick | Radio messages | Radio messages |
| X (Square) | Artillery | Bombs or rockets for each press | Rockets for each press |
| Y (Triangle) | Thermal picture | Bombsight | |
| D-pad up, down | Set the sight, or move the camera | Move the camera | Move the camera |
| D-pad right, left | Drive by itself, faster or slower | | |
| Press the left stick | Leave the vehicle, hold | Leave the vehicle, hold | Leave the vehicle, hold |
| Press the right stick | Binoculars | | |
| View (Create) | Scores | Scores | Scores |

After a loss, **Ride along** (R) in the deploy menu shows the battle from behind a teammate until you return: left and right mouse for the next and the previous one, Space to go back and deploy. On a controller: X in the deploy menu, then RT, LT and A.

### On a phone or tablet

Hold it sideways. The buttons appear by themselves at the first touch, and only those you need at the moment.

- **Tank**: put the left thumb down to drive, drag with the right one to aim. Fire with the large button, or with the small one on the left while you aim.
- **Plane**: drag to aim, the slider on the left is the throttle.
- **Helicopter**: the left thumb climbs, sinks and slides, drag to aim.
- A second finger on the picture looks around. Tap the small map for the large one and for artillery.
- On an iPhone, add the page to the home screen to get the full screen.

The signs follow what you used last: a finger, a controller, or mouse and keyboard.

It has not been tried on many devices yet.

## Run it yourself

You need [Node.js](https://nodejs.org) 22, version 22.18 or later.

```sh
npm ci
npm run build
npm start
```

Then open http://localhost:8788. Set `PORT` to use another port.

Many effects are silent in your copy, such as explosions, tracks and breaking walls. They are made with recordings from the free [#GameAudioGDC bundle](https://sonniss.com/gameaudiogdc/) of Sonniss, which may be used in the game but not published here.

## Working on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the server and the page at http://localhost:5173, both follow your changes |
| `npm run check` | Checks the types of the whole project |
| `npm run test:quick` | Runs all tests except the long ones; words after `--` choose files, for example `npm run test:quick -- tests/net` |
| `npm run test:long` | Runs the long tests only |
| `npm test` | Runs all tests |
| `npm run playthrough` | Before a release, after `npm run build`: plays one online battle in a hidden browser, from the menu to the end, in about a minute |

The maps and the vehicles are made ahead of time and sent as finished files. The build, the development server and the tests make these files in `built` by themselves when one is missing or out of date.

| Folder | What is in it |
| --- | --- |
| `src` | The game: battle rules, vehicles, maps, picture, sound and menus |
| `server` | The server for online battles |
| `public` | Models, pictures, sounds and fonts the page loads |
| `art` | Scripts and sources the models and pictures are made from |
| `tools` | Helpers for development, tests and pictures |
| `tests` | The tests |

GitHub checks every pull request: commit messages, types, the build and the quick tests, spread over four machines by the times in `tests/times.json`. The long tests are started by hand before a release: on GitHub under Actions > Checks > Run workflow, or here with `npm run test:long`.

How to report a bug or send a change: [CONTRIBUTING.md](CONTRIBUTING.md)

## Credits

Sources of the textures, models and sounds: [public/assets/CREDITS.md](public/assets/CREDITS.md)

D Point is a fan-made game of its own. It is not connected to Gaijin Entertainment or War Thunder, and uses nothing from it.

## License

© 2026 MuratOzc. The code is free to use under the [GNU Affero General Public License, version 3](LICENSE): whoever publishes or hosts a changed version shares its code too.

The license covers the code only. Pictures, models, sounds and fonts are not part of it; the terms of those from others are in [public/assets/CREDITS.md](public/assets/CREDITS.md) and [public/fonts/OFL.txt](public/fonts/OFL.txt).
