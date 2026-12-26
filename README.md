# D Point

A War Thunder inspired battle game that runs right in your browser. Tanks, planes and helicopters fight for three sites. Nothing to install.

**[Play now](https://dpoint.muratozcan.me)**

![A Tiger on a hill road fires its gun and the flash lights up the dusk](.github/readme/battle.jpg)

<p>
  <img src=".github/readme/plane.jpg" alt="A Mustang banks low over the beach with an enemy fighter behind it" width="49%">
  <img src=".github/readme/snow.jpg" alt="Two T-34-85 in winter paint drive through a snowy village" width="49%">
  <img src=".github/readme/storm.jpg" alt="A Gepard fires into a stormy sky while lightning strikes and a jet falls burning" width="49%">
  <img src=".github/readme/city.jpg" alt="A T-34-85 and a Sherman in the ruined city beside a burning tank" width="49%">
</p>

## The game

- **47 vehicles**: 31 on the ground, 14 planes and 2 helicopters.
  - Second World War: Germany against the Allies (USA and USSR), from the Tiger I and the T-34-85 to the P-51 Mustang and the Bf 109.
  - Modern: NATO (USA, Germany, United Kingdom and Italy) against Russia, from the M1A2 Abrams and the T-90M to the F-16C and the Ka-52.
- **Five maps**: a green river valley with farms and hedges, a desert oil town, a winter mountain pass, a ruined city and a harbour coast.
- **Real armour and ballistics**: the plate, its angle and the distance decide if a shot goes through. An X-ray view then shows what it hit inside.
- **Alone or online**: ten against ten in the official big battles, up to twelve on each side in your own. Bots can take the empty seats.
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

After a loss, **Ride along** (R) in the deploy menu shows the battle from behind a teammate until you return: left and right mouse for the next and the previous one, Space to go back and deploy.

## Run it yourself

You need [Node.js](https://nodejs.org) 22, version 22.18 or later.

```sh
npm ci
npm run build
npm start
```

Then open http://localhost:8788. Set `PORT` to use another port.

## Working on it

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts the server and the page at http://localhost:5173, both follow your changes |
| `npm run check` | Checks the types of the whole project |
| `npm run test:quick` | Runs all tests except the long ones; words after `--` choose files, for example `npm run test:quick -- tests/net` |
| `npm run test:long` | Runs the long tests only |
| `npm test` | Runs all tests |

The maps and the vehicles are made ahead of time and sent as finished files. The build, the development server and the tests make these files in `built` by themselves when one is missing or out of date.

| Folder | What is in it |
| --- | --- |
| `src` | The game: battle rules, vehicles, maps, picture, sound and menus |
| `server` | The server for online battles |
| `host` | Packs the game for a Windows web server |
| `public` | Models, pictures, sounds and fonts the page loads |
| `art` | Scripts and sources the models and pictures are made from |
| `tools` | Helpers for development, tests and pictures |
| `tests` | The tests |

GitHub checks every pull request: commit messages, types, the build and the quick tests, spread over four machines by the times in `tests/times.json`. The long tests are started by hand before a release: on GitHub under Actions > Checks > Run workflow, or here with `npm run test:long`.

Commit messages follow [Conventional Commits](https://www.conventionalcommits.org), for example `fix(battle): stop tanks sliding on ice`. A hook checks them.
Changes come in as pull requests. The form asks what changes, whether players will notice it, and how it was checked.

## Credits

Sources of the textures, models and sounds: [public/assets/CREDITS.md](public/assets/CREDITS.md)

D Point is a fan-made game of its own. It is not connected to Gaijin Entertainment or War Thunder, and uses nothing from it.

© 2026 MuratOzc. All rights reserved.
