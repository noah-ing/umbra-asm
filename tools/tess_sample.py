"""Verify a frozen set of two-minute TESS files, optionally downloading missing inputs.

This checks bytes and hashes only. It never decodes brightness measurements.
The manifest records the original SPOC release for each target.
"""
import argparse
from hashlib import sha1, sha256
import json
from pathlib import Path
import re
from urllib.request import urlopen


MIRROR = ("https://raw.githubusercontent.com/spencerw/tess_flare/"
          "8b759fdd528790ad0d532eb68e4ccf3a39f8e7bb/test_files/")


def verify(manifest, fits, download=False):
    sample = json.loads(manifest.read_bytes())
    records = sample["files"]
    if (sample["mirror"] != MIRROR or len(records) != 9 or
            len({r["tic"] for r in records}) != 9):
        raise ValueError("Expected nine targets from the pinned TESS sample")
    for row in records:
        name = row["product"]
        match = re.fullmatch(r"tess\d{13}-s(\d{4})-(\d{16})-\d{4}-s_lc\.fits", name)
        if not match or tuple(map(int, match.groups())) != (row["sector"], row["tic"]):
            raise ValueError("Invalid product name or target")
        path = fits/name
        fetch = download and not path.exists()
        if fetch:
            with urlopen(MIRROR+name, timeout=60) as response:
                data = response.read(row["bytes"]+1)
        else:
            data = path.read_bytes()
        blob = sha1(f"blob {len(data)}\0".encode()+data).hexdigest()
        if (len(data) != row["bytes"] or sha256(data).hexdigest() != row["sha256"]
                or blob != row["git_blob"]):
            raise ValueError(f"Unexpected file size or hash for {name}")
        if fetch:
            fits.mkdir(parents=True, exist_ok=True)
            path.write_bytes(data)
        print(f"Verified {name}")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--manifest", type=Path, default=Path("data/tess-sample.json"))
    parser.add_argument("--fits", type=Path, default=Path("build/raw"))
    parser.add_argument("--download", action="store_true", help="Fetch missing files")
    args = parser.parse_args()
    verify(args.manifest, args.fits, args.download)
