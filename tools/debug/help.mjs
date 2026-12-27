import { readdirSync } from 'node:fs';
import { SITUATIONS } from './situations.mjs';

const TOPICS = {
  scene: { what: 'a battle, vehicles, weather, camera, places', example: '"map city veh=tiger1 weather=storm@17.5 q=low" "foe t34_85 as=T1 at=me dist=80 dir=front" "cam T1 dist=12 up=3" "shot a.jpg"', text: `map <id> [veh=tiger1 at=<place> weather=storm@17.5 era=ww2 bots=0 foes=0 q=phone|low|medium|high|ultra view=chase countries=1]   same map again: a fresh battle in 1 to 2 s, with another q= in 5 to 12 s; anew=1 builds it again
     countries: 1 as it is played (your side fits veh), or your side: germany allies nato russia
veh <id> [at=<place> kmh= up= view= foliage=3 decal= paint=]  your vehicle              foe | friend <id> [as=T1 at=<place> up=<m higher>]      others; they stand still, aircraft fly on straight
put <me|T1> <place> [kmh=40]                           weather <kind[@hour]>    hour 21
view chase|sight|binocular|cockpit|bombsight           head <deg right> <deg up> | off  (the pilot's)
cam <spot> look=<spot> [fov=]                          cam <spot|T1|me> dist=14 dir=160 up=4 [look=<spot>]      cam off
     both: pan= tilt= roll= degrees after it has aimed, to place the subject off the middle; dir=sun the light behind the camera, dir=sun+180 against it
     dir: degrees around the spot (0 is +z, 90 is +x), for a vehicle 0 is in front of it; it follows the vehicle
put also takes site:1, a capture point. dir=front, dir=front+15: from the front of the vehicle

<spot>: x,z   x,y,z   x,+h,z (over the ground)   me   T1   prop:12   kind:silo (the nearest)        <place>: <spot>@<degrees or a spot to face>, or <spot> dist=30 dir=90 (that far off, facing it)
     named places: site:B   spawn   spawn:red:2   runway   runway:red (a plane stands on it); a start faces its own way
In js: d debug, g game, s session, w world, v your vehicle, st store, use('src/x.ts') or use('three') the running module; performance.now stands still, d.clock.wall() does not. The interface is hidden while a \`cam\` stands, unless hud=on.
hide sites|hud|<css selector> ...      out of the picture until hide off, the next map or page (sites: the rings of the capture points)` },
  ready: { what: 'situations by one word, save and load', example: '"scene wreck" "shot w.jpg" "save mine" "page menu" "load mine"', text: `scene <name> [map= veh= q= weather= foe= dist= bots= foes=]   ready made, in 1 to 8 s:
${Object.entries(SITUATIONS).map(([k, x]) => `     ${k.padEnd(9)} ${x.what}`).join('\n')}
save <name>      load <name>      the orders since the last map, given again on the present code; each name has its own. load last: those of a scene that was lost` },
  fight: { what: 'time, driving, bots, hits, wrecks, messages', example: '"scene duel" "bot me veteran target=T1" "run 30 until impact" "read vehicles"', text: `run <s> [until <word|js>]      drive <spot> [speed=1 max=180]      aim <spot|T1|off> [zero=m]      fire      step <n> (ticks of 1/60 s)      tap|down|up <key or action> ...  (down noseUp holds the stick)      mouse <dx> <dy>
     words for until: shot impact hit kill explosion reloaded crater prop smoke flare lightning track reward captured battle dead landed; if it does not come in time the call fails
begin   ends the countdown before the battle      approach [dist= kmh=]   your plane on its way down to its runway
bot [me|T1] [cook|recruit|regular|veteran|off] [target=T2]      a bot takes the wheel; with a target it knows of nobody else
hit <me|T1> [by=<me|T2|vehicle id> round=<part of its name> at=<x,y,z in metres of the hull | part or man> dir=<deg, 0 its front> steep= dist= kill=1]      one round arrives for certain and tells what it did; kill=1: and it is the end of it
xray <T1> [t=<s>] | off   its last hit, large          kill <T1> [ammo|crew|fire]      end win|lose|draw   on to the results
break <spot|prop:12|kind:silo> [r=5]      blast <spot> [kg=5 air=1]      heavy [n=32 at=<spot>] | off      a big fight around you that never dies down: for frame times and films
say kill [by=me|<name>|none veh= on=<name> onveh= with="PzGr. 39" cause=ammo help=me foe=1]      say reward <text> [sp=80]      say notice <text> [tone=good|bad]      say chat <text>      overlay messages without the deed` },
  menus: { what: 'pages and screens', example: '"screen phone" "page settings tab=Sound" "read" "check" "shot s.jpg"', text: `page menu|solo|online|host|vehicles|loading|settings [tab=Sound]      page deploy [veh=t34_85 sp=3000] | pause | results  (after map)      click <words on a button>  (waits up to 2 s for it)      wait <s>  (in a menu real time, in a battle the same as run)      size 1920x1080 [scale=1]  (drawn pixels per pixel; without: 1.75 on ultra, a 4K player has 1)
     click also says what else moved on the page
screen: see --help hands
read [screen|vehicles]      every button and text with its place, size, on or off; in a battle also the vehicles, what the bots want, online the delay
names vehicles|maps|decals|paints|weather|props|sites|spawns      the ids; names alone: maps, sites and starts` },
  hands: { what: 'touch, controller, keys, mouse, screen sizes', example: '"screen phone" "map valley veh=tiger1 q=low" "touch down 1 150,300" "touch move 1 150,240" "run 2" "touch up" "shot t.jpg"', text: `Real events of the browser; the battle moves while they last.
screen phone|small|android|upright|tablet|laptop|desktop|full|844x390 [touch=1 dpr=2 notch=<left,top,right,bottom>]      stays until the next one; from or to touch the page loads anew and does its orders again
touch down <finger> <place> [<finger> <place> ...]      touch move <finger> <place> ... [steps=8]      touch up [<finger> ...]      touch tap <place> [hold=0.3]      touch drag <place> <place>
     two thumbs: "touch down 1 150,300 2 700,200" "touch move 1 150,240" "run 2" "touch up"
pad <button> ... [hold=0.5]      pad down|up <button> ...      pad stick left|right <x,y> [hold=2]      pad out | plug [kind=ps]      A B X Y LB RB LT RT View Menu L3 R3 Up Down Left Right
     drive and look into the sight: "pad down LT" "pad stick left 0,-1 hold=2"
key <Tab|Enter|KeyM> ... [hold=1]      type <text>      hover|press <place> [button=right]      wheel <place> [by=300]
     <place> on the screen: 420,200   50%,30%   words on a button   a touch button of the game (fire)` },
  look: { what: 'pictures, sheets, films, small scenes, cards', example: '"map valley veh=tiger1 q=low" "each paint=grey,whitewash,night" "veh tiger1 paint={paint}" "cam me dist=10" "shot crop=25%,20%,50%,60%" "sheet p.jpg"', text: `shot <file.png|jpg> [hud=on|off] [wait=<s of battle before it> crop=<x,y,w,h in pixels or %> zoom=2]      strip <file> [n=6 every=0.25 single=1]   a row of pictures in one file      film <file.mp4> [s=5 fps=30 hud=on|off]
near [kind] [r=150 at=<spot> n=12]      events [type ...] [full=1]      state [js]      hash      eval <js, may await>  or  eval @file.js  (an expression gives its value, statements need return)      reload (loads the page anew; new code is taken without it)
each <name>=<a,b,c> [<name>=...]      the orders after it once per choice, {name} stands for it; ends at sheet or done
sheet <file.jpg> [cols=3]      all pictures since the last one side by side, each with its name; a shot before it needs no file
sheet <file.jpg> <picture or *.png> ... [cols=3 wide=640 crop=25%,20%,50%,60%]      the same from files, also other than of the game      diff <old.png> <new.png> [difference.png]      how far two files differ
cut <vehicle> <file.png> [wide=1600 yaw=35 pitch=12 paint= decal= foliage= turret= gun= gear=0 wreck=ammo]      a vehicle alone, clear around it, ends at its edges
     each s=phone,tablet,desktop: "screen {s}"      each q=low|ultra w=clear@14|storm@18: "map city q={q} weather={w}"
card full|etc2|software      or card= behind map. etc2: your real card says it has no S3TC, quick, shows which way the game then takes and what that costs. software: slow, a processor draws and has ETC2 itself,
                             the only way to see pictures packed as ETC2. Neither is the speed of a phone
lab <bench> [name=value ...]      a small scene without a map: ${readdirSync(new URL('../../src/dev/lab/benches', import.meta.url)).filter((f) => f.endsWith('.ts')).map((f) => f.slice(0, -3)).join(' ')}; "lab vehicle id=m26 wreck=ammo"` },
  faults: { what: 'what is wrong with a picture or a page', example: '"screen phone" "page menu" "check"', text: `After every shot the lines "look ..." say what is wrong: black, white or pink patches, missing pictures, numbers that are none, texts over each other or cut off, things outside the screen.
check                   all of it for the present page or battle, on touch screens also what is too small for a finger
flicker [s=1]           the battle runs, the camera stands: pixels that turn bright and dark in turn
popping <spot> <spot> [look=<spot> n=120]      the camera flies there; steps where far more of the picture jumps than usual, with their place. Fly clear of trees
     "popping 0,+40,900 0,+40,300"` },
  online: { what: 'several players on a real server, with a slow line', example: '"online players=2 delay=120 loss=1" "drive 0,0 max=5" "run 5" "as B" "read vehicles" "shot b.jpg" "offline"', text: `online [players=1-4 delay=<ms there and back> jitter=<ms> loss=<%> map= era= bots= veh=]      a game server of this copy, one page per player, 20 to 30 s
as B                    the orders after it go to player B
line delay= jitter= loss=      changes the line while they play
rule player=A at=x,z@deg sp= clock= kills= into=<vehicle>      the server's own test orders
offline                 ends it. Online the clock runs as it does for players` },
  measure: { what: 'ms, memory, owners, compare with master', example: '"map city veh=tiger1 q=low" "cost" "owners"', text: `cost [n=48]             ms of the graphics card and of the processor for the present picture, dials and screens alive, battle held
cost s=10               the same over 10 s of battle, with p99, worst and shaders built: "heavy" "cost s=10"
cost without=<js>       also without an object or pass of the picture, in turn: without=g.battle.stage.rigs.get(v.id).cockpit   (a group with lamps in it builds shaders anew and changes the light: hide its parts)
live <s>                real time, frame gaps and the worst of them.
compare [place ...] [against=<commit or folder> fresh=1]      every place: city xray breaking valley tank plane desert helicopter snow coast, each with -low or -high, low, high, hangar; about 4 minutes, the second time 2. Unchanged code: 0.0 %, breaking-low up to 0.6 %, hangar 10 %
                        * marks numbers of master kept from an earlier call; fresh=1 measures both in turn, for differences of the ms
--against <commit|master|dir>   a second page with an older build, or with the files in <dir>/src and <dir>/public laid over the present game. Every order goes to both, \`cost\` measures them in turn, \`shot x.png\` adds x-old.png, x-diff.png and
                        the share of changed pixels. An empty <dir> shows how much is only noise
owners [n=10]           who holds the triangles and the memory, largest first; with --against also what changed:   --against master "map city veh=tiger1 q=low" "owners" "cost"
Address of the page, also on a phone
?look=<words with commas>  hangar and battle, to find what a device draws wrong: bad (pixels that are no number turn magenta)  nobloom  nobeams  nosmooth  highp (no short numbers in shaders)  noshadow
     hangar only: noao  nomirror` },
};
const page = (k) => `${k}: ${TOPICS[k].what}\n  node tools/debug.mjs ${TOPICS[k].example}\n\n${TOPICS[k].text}\n`;
export const HELP = `Everything about the running game in one command. Your page stays open between calls and is yours alone (--name <x>, else one per folder); every order runs on the code as it is on the disk.
Several orders in one call run one after the other; the first that fails ends the call with one line.

  node tools/debug.mjs "map city veh=tiger1 q=low" "shot a.jpg"       a battle and its picture, 8 s, then 1 s     (city valley desert snow coast)
  node tools/debug.mjs "scene wreck" "shot b.jpg"                     a situation by one word                     (${Object.keys(SITUATIONS).join(' ')})
  node tools/debug.mjs "screen phone" "page settings" "shot c.jpg"    a menu on a phone; faults are told by themselves
  node tools/debug.mjs "read"                                         what is on the screen as text
  node tools/debug.mjs "lab vehicle id=tiger1 yaw=60" "shot d.jpg"    a vehicle, house or plant alone
  node tools/debug.mjs "compare city-low"                             master beside the working copy: pixels, ms, memory
  node tools/debug.mjs "eval return v.pos"                            anything else (d debug, g game, s session, w world, v your vehicle)

--help <topic>, each with an example, --help <order> for its lines alone, or --help all:
${Object.entries(TOPICS).map(([k, t]) => `  ${k.padEnd(9)}${t.what}`).join('\n')}
`;
const INTRO = `node tools/debug.mjs [--size 1600x900] [--out dir] [--quiet] [--keep 600 | --once] [--against <dir>] [--name me] [--port n] "<order>" "<order>" ...     or a file with one order per line (# starts a remark)

--name: every name has a page completely of its own: browser, server, ports, screen, scene and saved orders, and the same name in another copy of the repository is another page. Without a name there is one page
        for the folder, so several agents in one folder each give a name: --name anna. Give the same name every time
Places: three pages are open at once. A call that finds none free says who holds them. A page idle for 20 s gives its place to a caller who waits; one in the middle of a call is never taken.
        The page opens again at your next order, but with nothing in it: the call says YOUR SCENE IS GONE, and orders that need a scene fail until map, page, scene or lab begins one or "load last" gives the lost
        orders again. What eval or the battle did by itself is made again only as far as orders made it. Whoever is done says close and frees the place at once
--keep: idle seconds the page stays open while nobody waits. The order close ends it at once, --once closes it after the call.
--port: not needed. With a port that already serves the game, that server is used and "reload" is up to you.
A script error, a shader that does not compile or a missing element ends the call at once: one line FAILED, with the place in the code, and what was left out. Calls that need more than 100 s say so first.
The battle stands on held time: it moves only when an order says so, and then as fast as the processor allows.
`;
export const ALL = [INTRO, ...Object.keys(TOPICS).map(page)].join('\n');
/** The lines about one order, with the notes that hang below them. */
function linesOf(word) {
  const own = new RegExp(`(^|\\s{4,}|\\| )${word.replace(/[^\w]/g, '')}\\b`), out = [];
  for (const [topic, { text }] of Object.entries(TOPICS)) {
    let on = false;
    for (const l of text.split('\n')) { on = own.test(l) || (on && /^\s{5}/.test(l)); if (on) out.push(`${topic.padEnd(9)}${l}`); }
  }
  return out.join('\n');
}
export const helpOn = (word) => { if (!word) return HELP; if (word === 'all') return ALL; if (TOPICS[word]) return page(word); const found = linesOf(word); if (found) return found; throw new Error(`no topic and no order "${word}", only ${Object.keys(TOPICS).join(' ')} all`); };
