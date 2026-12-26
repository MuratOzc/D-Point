"""The two men on the radio. Neither exists: a speech model builds each from `design`, he yells READING, and every order is then yelled after that reading.
The descriptions ask for effort and never for a deep, smoky or growling voice: that makes the model murmur. Who speaks when: mateVoice and crewVoice in src/sound/radio/lines.ts."""

YELL = " Yelling at the top of his lungs with full force, throat strained and hoarse, extremely loud, explosive, short and very fast."

CAST = {
    "drill": {"name": "drill sergeant", "design": "Drill sergeant screaming an order. Male, 45 years old, New York accent, rough harsh voice, furious, aggressive."},
    "east": {"name": "officer", "design": "Russian officer, male, 48 years old, heavy Russian accent, harsh rough voice, screaming orders in English over gunfire and tank engines, furious."},
}
for man in CAST.values():
    man["design"] += YELL

READING = "Attack! Attack! Go, go, go! Tank on the left! Fire!"
