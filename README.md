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

Play with mouse and keyboard, an Xbox or PlayStation controller, or the touch screen of a phone or tablet. The game shows the buttons of what you use. You can see and change the keys and controller buttons in the settings.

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
