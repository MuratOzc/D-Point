"""City, the southern head building of the station: the same ornaments on what is left of it."""
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from headN import build
from lib import Kit

if __name__ == '__main__':
    Kit('headS', 'city').finish(build)
