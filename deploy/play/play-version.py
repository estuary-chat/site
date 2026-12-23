"""Writes the version of Estuary on Google Play to the file given, as {"version": "1.2.3"}.

Play has no API for it, so it's read from the listing's page, as src/lib/release.js does when the
site is built. When it can't be read, this fails and the file keeps the last version that could.
"""

import json
import os
import re
import sys
import urllib.request

LISTING = "https://play.google.com/store/apps/details?id=chat.estuary&hl=en&gl=US"

target = sys.argv[1]
with urllib.request.urlopen(LISTING, timeout=30) as response:
    page = response.read().decode("utf-8")
found = re.search(r'\[\[\["(\d+(?:\.\d+)+)"\]\]', page)
if not found:
    sys.exit("No version in the listing's page")

# Replaced in one step, so a request never gets half a file.
with open(target + ".new", "w") as file:
    json.dump({"version": found[1]}, file)
os.replace(target + ".new", target)
