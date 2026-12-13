#!/usr/bin/env python3
"""Extract the fixed J2000 sky. Pinned source files are optional local inputs."""
import argparse
import csv
import hashlib
import io
import json
import math
from pathlib import Path
from urllib.request import urlopen

STARS = (
    "isene/starmap/ef9afa3e1d6b395f9a6b6a9b5c5c87b63bcd8096/data/stars.csv",
    "8b36f9e06f7ab275506213cb6ed61ea75570dbfb19725c31ca189fee9196133b",
)
FIGURES = (
    "ofrohn/d3-celestial/7e720a3de062059d4c5400a379146a601d9010e0/data/constellations.lines.json",
    "294f66bef5d5cf50b1e17f16d2efa1d97a15131612c68dd935adef6e7373e13c",
)


def read(source, local):
    url, checksum = source
    if local:
        raw = local.read_bytes()
    else:
        with urlopen("https://raw.githubusercontent.com/" + url, timeout=60) as response:
            raw = response.read()
    if hashlib.sha256(raw).hexdigest() != checksum:
        raise ValueError("source checksum mismatch for " + url)
    return raw.decode("utf-8")


def stars(table):
    records = []
    for row in csv.reader(io.StringIO(table)):
        if not row or row[0].startswith("#"):
            continue
        ra, dec, mag, bv, _, _, hip, _, name = row
        if not hip or not bv or float(mag) > 6:
            continue
        records.append([int(hip), float(ra), float(dec), float(mag), float(bv), name])
    by_id = {s[0]: s for s in records}
    assert len(by_id) == len(records) == 4989
    assert sum(bool(s[-1]) for s in records) == 326
    assert all(0 <= s[1] < 360 and -90 <= s[2] <= 90 for s in records)
    assert by_id[32349] == [32349, 101.2871, -16.7161, -1.46, 0, "Sirius"]
    assert by_id[11767][-1] == "Polaris" and by_id[11767][2] > 89
    assert by_id[27989][-1] == "Betelgeuse" and by_id[24436][-1] == "Rigel"
    return records


def unit(ra, dec):
    a, d = math.radians(ra), math.radians(dec)
    return math.cos(d)*math.cos(a), math.cos(d)*math.sin(a), math.sin(d)


def figures(geojson, records):
    """Match line vertices to stars on the sphere. Break at missing stars."""
    xyz = [(unit(ra, dec), hip) for hip, ra, dec, *_ in records]
    matches = {}

    def lookup(ra, dec):
        if (ra, dec) not in matches:
            p = unit(ra, dec)
            distance, hip = min((math.dist(p, q), h) for q, h in xyz)
            matches[ra, dec] = hip if distance < 2*math.sin(math.radians(1/60)/2) else None
        return matches[ra, dec]

    lines = {}
    for shape in json.loads(geojson)["features"]:
        group = lines.setdefault(shape["id"], [])  # Serpens has two parts.
        for points in shape["geometry"]["coordinates"]:
            segment = []
            for ra, dec in points:
                hip = lookup(ra, dec)
                if hip is None:
                    if len(segment) >= 2:
                        group.append(segment)
                    segment = []
                elif not segment or hip != segment[-1]:
                    segment.append(hip)
            if len(segment) >= 2:
                group.append(segment)
    assert len(lines) == 88 and all(lines.values())
    assert len(matches) == 757 and list(matches.values()).count(None) == 7
    return lines


def dump(path, value):
    data = json.dumps(value, separators=(",", ":"), allow_nan=False).encode() + b"\n"
    path.write_bytes(data)
    print(hashlib.sha256(data).hexdigest(), path)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--source", type=Path, help="pinned stars.csv instead of a download")
    parser.add_argument("--figures", type=Path, help="pinned constellations.lines.json")
    parser.add_argument("--stars-only", action="store_true", help="omit the constellation lines")
    parser.add_argument("--out", type=Path, default=Path("."))
    args = parser.parse_args()
    args.out.mkdir(exist_ok=True, parents=True)
    records = stars(read(STARS, args.source))
    dump(args.out / "stars.json", records)
    if not args.stars_only:
        dump(args.out / "lines.json", figures(read(FIGURES, args.figures), records))


if __name__ == "__main__":
    main()
