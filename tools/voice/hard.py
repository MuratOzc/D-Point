"""What makes a take win: a grown man yells it, hoarse and with all his strength. A low voice counts for nothing: whoever shouts goes up."""

SHOUT, MALE = 0.85, 0.8


def yells(t):
    """`t` from loud.py. Half of the shouted lines of real actors reach 0.86."""
    return t["shout"] >= SHOUT and t["male"] >= MALE and t["whisper"] < 0.01


def hard(m, t):
    """`m` from measure.py, `t` from loud.py."""
    return 2 * t["shout"] + 0.3 * t["male"] + 0.8 * m["rough"] + 0.3 * min(1, max(-1, m["effort"] / 6)) - max(0, m["pitch"] - 330) / 120 - max(0, 180 - m["pitch"]) / 120
