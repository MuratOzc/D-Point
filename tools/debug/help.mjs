export const HELP = `Pictures and measurements of the running game. The page stays open between calls, and every order runs on the code as it is on the disk:
change a line, give the order again. Without a new map order the scene is made again by itself.

  node tools/debug.mjs "map city veh=tiger1 q=low" "shot a.png"         a battle and its picture          (city valley desert snow coast; q=low|medium|high|ultra)
  node tools/debug.mjs "cam me dist=14 dir=160 up=4" "shot b.png"       another view, same battle         (or cam x,+h,z look=x,z)
  node tools/debug.mjs "cost"                                           ms of graphics card and processor ("cost s=10" in 10 s of battle)
  node tools/debug.mjs "compare city-low tank-high"                     master as the branch left it, then the working copy: one sheet, changed pixels, light, ms, memory
                                                                        (without names every place, about 4 minutes; against=<commit or folder>; unchanged code: Low 0.0 %, High up to 2 %, the turning hangar 10 %)
  node tools/debug.mjs "eval return v.pos"                              anything else in the page         (d debug, g game, s session, w world, v your vehicle)

Several orders in one call run one after the other. --help all shows every order: fight, bots, X-ray, breaking, menus, films.
`;
export const ALL = `node tools/debug.mjs [--size 1600x900] [--out dir] [--quiet] [--keep 600 | --once] [--against <dir>] [--port n] "<order>" "<order>" ...     or a file with one order per line (# starts a remark)

--keep: idle seconds the page stays open (15 while others wait for a browser); the order close ends it at once, --once closes it after the call.
--port: every copy of the repository has a page and a port of its own; with a port that already serves the game, that server is used and "reload" is up to you.
The battle stands on held time: it moves only when an order says so, and then as fast as the processor allows.

Scene
map <id> [seed=7 veh=tiger1 at=<place> weather=storm@17.5 era=ww2 bots=0 foes=0 q=low|medium|high|ultra view=chase countries=1]   same map and seed again: a fresh battle in 1 to 2 s; anew=1 builds it again
     countries: 1 as it is played (your side fits veh), or your side: germany allies nato russia
veh <id> [at=<place> kmh= up= view= foliage=3 decal=]  your vehicle              foe | friend <id> [as=T1 at=<place> up=<m higher>]      others; they stand still, aircraft fly on straight
put <me|T1> <place> [kmh=40]                           weather <kind[@hour]>    hour 21
view chase|sight|binocular|cockpit|bombsight           head <deg right> <deg up> | off  (the pilot's)
cam <spot> look=<spot> [fov=]                          cam <spot|T1|me> dist=14 dir=160 up=4 [look=<spot>]      cam off
     dir: degrees around the spot (0 is +z, 90 is +x), for a vehicle 0 is in front of it; it follows the vehicle
Fight
run <s> [until <js>]      drive <spot> [speed=1 max=180]      aim <spot|T1|off> [zero=m]      fire      tap|down|up <key or action> ...  (down noseUp holds the stick)      mouse <dx> <dy>
bot [me|T1] [cook|recruit|regular|veteran|off] [target=T2]      a bot takes the wheel; with a target it knows of nobody else
hit <me|T1> [by=<me|T2|vehicle id> round=<part of its name> at=<x,y,z in metres of the hull | part or man> dir=<deg, 0 its front> steep= dist= kill=1]      one round arrives for certain and tells what it did; kill=1: and it is the end of it
xray <T1> [t=<s>] | off   its last hit, large          kill <T1> [ammo|crew|fire]      end win|lose|draw   on to the results
break <spot|prop:12|kind:silo> [r=5]      blast <spot> [kg=5 air=1]      heavy [n=32 at=<spot>] | off      a big fight around you that never dies down: for frame times and films
say kill [by=me|<name>|none veh= on=<name> onveh= with="PzGr. 39" cause=ammo help=me foe=1]      say reward <text> [sp=80]      say notice <text> [tone=good|bad]      say chat <text>      overlay messages without the deed
Menus
page menu|solo|online|vehicles|loading      page deploy [veh=t34_85 sp=3000]  (after map)      click <words on a button>      size 1920x1080 [scale=1]  (drawn pixels per pixel; without: 1.75 on ultra, a 4K player has 1)
Look
shot <file.png|jpg> [hud=on|off] [wait=<s of battle before it>]      strip <file> n=6 every=0.25      film <file.mp4> [s=5 fps=30 hud=on|off]
near [kind] [r=150 at=<spot> n=12]      events [type ...] [full=1]      state [js]      hash      eval <js, may await>  or  eval @file.js      reload (loads the page anew; new code is taken without it)
Measure
cost [n=48]             ms of the graphics card and of the processor for the present picture, dials and screens alive, battle held
cost s=10               the same over 10 s of battle, with p99, worst and shaders built: "heavy" "cost s=10"
cost without=<js>       also without an object or pass of the picture, in turn: without=g.battle.stage.rigs.get(v.id).cockpit   (a group with lamps in it builds shaders anew and changes the light: hide its parts)
live <s>                real time, frame gaps and the worst of them.
--against <dir>         a second page with the files in <dir>/src and <dir>/public laid over the present game (an older build). Every order goes to both, \`cost\` measures them in turn, \`shot x.png\` adds x-old.png, x-diff.png and
                        the share of changed pixels. An empty <dir> shows how much is only noise

<spot>: x,z   x,y,z   x,+h,z (over the ground)   me   T1   prop:12   kind:silo (the nearest)        <place>: <spot>@<degrees or a spot to face>, or <spot> dist=30 dir=90 (that far off, facing it)
In js: d debug, g game, s session, w world, v your vehicle; performance.now stands still, d.clock.wall() does not. The interface is hidden while a \`cam\` stands, unless hud=on.
`;
