# Nine stars, one question

[Try the nine records](https://noah-ing.github.io/umbra-asm/#nine) · [Read the protocol as committed](https://github.com/noah-ing/umbra-asm/blob/7d671f7294abb9cd911d7df666061423ce4ac360/docs/protocol.md) · [Raw scores](../data/arrow.json)

**Could a computer tell which way the records were running?** The primary method got **5 of 9** right. Giving every peak an equal vote got **6 of 9** right. Neither result demonstrates reliable performance. A clean, isolated flare can have a sharp rise and a long tail. The five most prominent windows on a star can contain other kinds of variability, trends or instrumental effects.

## The experiment

We developed the [pulse fit](pulse.md) on LP 310-34. Then we included **every file** from [a separate public set](https://github.com/spencerw/tess_flare/tree/8b759fdd528790ad0d532eb68e4ccf3a39f8e7bb/test_files) of nine TESS targets. We knew the filenames, direction assignments and headers beforehand. We [committed](https://github.com/noah-ing/umbra-asm/commit/7d671f7294abb9cd911d7df666061423ce4ac360) the sample hashes, procedure and executable search code before scoring those nine light curves. This is a retrospective test of a particular hypothesis on a small convenience sample.

The algorithm received elapsed times and normalized corrected flux. Across **155,589 usable readings**, it scored 28,638 local maxima. In each record it selected five windows by the stronger of the two fits. The signed difference below is the summed improvement in squared error for the fast-rise template minus that of its mirror, in squared percentage points. A negative value favors reversed time.

| TESS ID | Sector | Order shown | Fast-rise votes | Difference | Primary call |
| ---: | ---: | --- | ---: | ---: | --- |
| 29779873 | 1 | Reversed | 0 | −557.86 | Reversed |
| 31740375 | 1 | Forward | 4 | +124.18 | Forward |
| 32150630 | 1 | Reversed | 3 | +84.95 | Forward |
| 53842685 | 1 | Forward | 1 | −78.00 | Reversed |
| 92873799 | 1 | Reversed | 3 | +0.93 | Forward |
| 389363695 | 1 | Forward | 3 | −32.76 | Reversed |
| 219423316 | 6 | Reversed | 2 | −94.72 | Reversed |
| 425064757 | 11 | Forward | 5 | +589.53 | Forward |
| 143699381 | 13 | Reversed | 2 | −80.09 | Reversed |

The sixth target separates the two scoring rules. Three windows favored a fast rise. The other two had enough weight to reverse the combined result. We retained the original weighting as the primary method.

The [control](../tools/arrow.mjs) shuffles each record's brightness values 64 ways at the same timestamps. The primary method got 307 of 576 assignments right and the secondary method got 297. These permutations reuse the same nine records. They do not create 576 independent stars.

## A surprising correct call

The eighth target received five fast-rise votes. [Folding its full record](binary.md) shows a recurring eclipse pattern at the same times. Remove all five selected cycles and the sharp rise remains in 77 other orbits. Time direction and physical interpretation are different questions.

## What runs in the browser

The [browser extract](../data/windows.json) includes 45 selected windows. Each holds 25 slots in the assigned order. A null marks a missing exposure. The browser reruns [both fits](../src/pulse.s) on those measurements each time it builds the challenge. All 90 gains match the full search. The challenge randomizes the order of the nine targets and keeps each direction assignment fixed. The answer key is local, so it also works offline. There are no accounts, scores sent to a server or tracking scripts.

## Repeat the whole search

Use Python 3.9+, Make and Node 18+. Downloading the [pinned sample](../data/tess-sample.json) takes about 18 MB. From the repository root, run

```sh
make wasm
python3 tools/tess_sample.py --download --fits build/nine
node tools/arrow.mjs build/nine --control > build/arrow.json
cmp data/arrow.json build/arrow.json
node tools/windows.mjs build/nine > build/windows.json
cmp data/windows.json build/windows.json
node tests/nine.mjs
```

The files are original NASA Ames SPOC products preserved in the linked repository. TESS is funded by NASA's Science Mission Directorate. Reprocessed products from the current archive can differ. These time-direction judgments neither identify the source of a flash nor classify any star.
