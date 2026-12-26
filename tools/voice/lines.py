"""Everything that is shouted on the radio, about a second each: one order, nothing before it and nothing after it.
mate = players and bots, hq = the team radio, crew = the own tank. The game knows the ids from src/sound/radio/lines.ts."""

MATE = {
    "attackA": ["Attack the A point!", "Attack A!", "Go for A! Go!"],
    "attackB": ["Attack the B point!", "Attack B!", "Go for B! Go!"],
    "attackD": ["Attack the D point!", "Attack D!", "Go for D! Go!"],
    "defendA": ["Defend the A point!", "Defend A!", "Hold the A point!"],
    "defendB": ["Defend the B point!", "Defend B!", "Hold the B point!"],
    "defendD": ["Defend the D point!", "Defend D!", "Hold the D point!"],
    "cover": ["Cover me!", "Cover me! Now!", "Give me cover!"],
    "artillery": ["Artillery!", "Artillery! Fire!", "Call artillery!"],
    "follow": ["Follow me!", "On me!", "Stay with me!"],
    "letsGo": ["Let's go!", "Go, go, go!", "Let's move!"],
    "retreat": ["Fall back!", "Pull back!", "Get out of there!"],
    "watchMark": ["Watch the mark!", "Check the mark!", "Eyes on the mark!"],
    "yes": ["Yes!", "Roger!", "Copy!"],
    "no": ["No!", "Negative!", "No way!"],
    "thanks": ["Thanks!", "Thank you!", "Thanks, man!"],
    "sorry": ["Sorry!", "My bad!", "My mistake!"],
    "goodShot": ["Good hit!", "Good shot!", "Nice shot!"],
    "repairMe": ["Need repairs!", "I need repairs!", "Repair me!"],
    "towMe": ["Need a tow!", "Hook me up!", "Pull me out!"],
}

HQ = {
    "start": ["Move out!", "All tanks, go!", "Go! Move out!"],
    "tookA": ["We took A!", "The A point is ours!", "We have A!"],
    "tookB": ["We took B!", "The B point is ours!", "We have B!"],
    "tookD": ["We took D!", "The D point is ours!", "We have D!"],
    "lostA": ["We lost A!", "They took A!", "We lost the A point!"],
    "lostB": ["We lost B!", "They took B!", "We lost the B point!"],
    "lostD": ["We lost D!", "They took D!", "We lost the D point!"],
    "underA": ["Enemy on A!", "They're on A!", "Get back to A!"],
    "underB": ["Enemy on B!", "They're on B!", "Get back to B!"],
    "underD": ["Enemy on D!", "They're on D!", "Get back to D!"],
    "artyOwn": ["Friendly artillery!", "Our guns are firing!", "Shells on the way!"],
    "artyFoe": ["Incoming!", "Artillery! Move!", "Take cover!"],
    "airOwn": ["Friendly plane!", "Air support!", "That plane's ours!"],
    "airFoe": ["Enemy aircraft!", "Enemy plane!", "Plane! Look up!"],
    "winning": ["We're winning! Push!", "Keep pushing!", "Don't let up!"],
    "losing": ["We're losing! Move!", "Get on the points!", "Wake up! Fight!"],
    "fewOurs": ["Last reserves!", "We're almost out!", "Stay alive!"],
    "fewTheirs": ["Finish them!", "They're almost done!", "One more push!"],
    "nukeOwn": ["Protect the bomber!", "Our bomber's up!", "Guard that bomber!"],
    "nukeFoe": ["Nuke! Shoot it down!", "Kill that bomber!", "Enemy nuke!"],
    "victory": ["We won!", "Victory!", "We did it!"],
    "defeat": ["We lost!", "It's over!", "They beat us!"],
}

CREW = {
    "loaded": ["Loaded!", "Ready!", "Gun's ready!"],
    "held": ["Armor held!", "Bounced!", "No damage!"],
    "through": ["We're hit!", "They got us!", "They got through!"],
    "kill": ["Got him!", "Target destroyed!", "Enemy down!"],
    "fire": ["We're on fire!", "Fire! Fire!", "Put it out!"],
    "track": ["Track's gone!", "Lost the track!", "We're stuck!"],
    "wheel": ["Wheel's gone!", "Lost a wheel!", "Wheel's off!"],
    "barrel": ["Barrel's gone!", "Gun's broken!", "We can't shoot!"],
    "gunnerOut": ["Gunner's down!", "Gunner's hit!", "Lost the gunner!"],
    "driverOut": ["Driver's down!", "Driver's hit!", "Lost the driver!"],
    "repaired": ["Fixed! Go!", "It's fixed!", "Repairs done!"],
    "missile": ["Missile!", "Incoming missile!", "Missile! Dodge!"],
    "outAP": ["Out of AP!", "No more AP!", "AP's gone!"],
    "outAPCR": ["Out of tungsten!", "No more tungsten!", "Tungsten's gone!"],
    "outSabot": ["Out of darts!", "No more darts!", "Darts are gone!"],
    "outHE": ["Out of HE shells!", "No more HE!", "HE's gone!"],
    "outHEAT": ["Out of HEAT!", "No more HEAT!", "HEAT's gone!"],
    "outATGM": ["Out of missiles!", "No more missiles!", "Missiles are gone!"],
    "towed": ["We're hooked up!", "Pull! Pull!", "Cable's on! Pull!"],
}

SETS = {"mate": MATE, "hq": HQ, "crew": CREW}
OFTEN = {"attackA", "attackB", "attackD", "defendA", "defendB", "defendD", "cover", "yes", "no", "loaded", "held", "through"}
PARTS = {"drill": ("mate", "crew", "hq"), "east": ("mate", "crew")}


def script(man):
    """Key and text of every take he owes: `line.version`, further takes of the same words with b and c behind."""
    return {f"{line}.{n}{take}": text for part in PARTS[man] for line, texts in SETS[part].items() for n, text in enumerate(texts) for take in (("", "b", "c") if line in OFTEN else ("",))}
