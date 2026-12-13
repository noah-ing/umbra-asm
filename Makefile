.PHONY: all native wasm web offline score check sweep clean film master preview
.DELETE_ON_ERROR:
all: native web
native: build/umbra build/survey build/score build/sun
wasm: build/optics.wasm build/transit.wasm build/forest.wasm build/pulse.wasm build/recorder.wasm build/contact.wasm build/blocks.wasm
web: docs/index.html
offline: build/UMBRA-02.html docs/UMBRA-02.zip
score: build/score.s16le

build:
	mkdir -p $@

build/%.o: src/%.s | build
	$(AS) --64 -o $@ $<

build/umbra: build/main.o build/optics.o src/elf.ld
	$(LD) -s -z noexecstack -o $@ $(filter %.o,$^) -T src/elf.ld

build/survey: build/survey.o build/transit.o src/elf.ld
	$(LD) -s -z noexecstack -o $@ $(filter %.o,$^) -T src/elf.ld

build/score: build/score.o
	$(LD) -s -z noexecstack -o $@ $^

build/score.s16le: build/score
	$< > $@

build/optics.wasm: src/optics.s tools/lift.py | build
	python3 tools/lift.py $< $@

build/transit.wasm build/forest.wasm build/pulse.wasm build/contact.wasm build/blocks.wasm: build/%.wasm: src/%.s tools/arena.py tools/lift.py | build
	python3 tools/arena.py $< $@

SOURCES := $(wildcard web/* data/*) docs/photosphere.jpg tools/probe.py tools/pack.py tools/cinema.py tools/fit_event.py docs/event.md
MODULES := build/optics.wasm build/transit.wasm build/forest.wasm build/pulse.wasm build/recorder.wasm build/contact.wasm build/blocks.wasm
docs/index.html: $(SOURCES) $(MODULES)
	python3 tools/pack.py $@

build/UMBRA-02.html: $(SOURCES) $(MODULES) docs/five-transits.m4a
	python3 tools/pack.py --offline $@

docs/UMBRA-02.zip: build/UMBRA-02.html
	python3 -c "from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED; from pathlib import Path; f=ZipFile('$@','w'); f.writestr(ZipInfo('UMBRA-02.html'), Path('$<').read_bytes(),ZIP_DEFLATED,9); f.close()"

build/%-native.o: tests/%-native.s | build
	$(AS) --64 -o $@ $<

build/%-native: build/%-native.o build/%.o
	$(LD) -s -z noexecstack -o $@ $^

check: all score cue build/chime.s16le build/sun.ppm build/transit-native build/forest-native build/pulse-native build/trace-native build/contact-native build/blocks-native build/pulse.o
	python3 tools/coefficients.py
	python3 tests/sun.py build/sun.ppm
	python3 tools/fit_event.py | cmp - data/event.json
	echo 'f123581bc64b389c8cca3b66d35f73c9b07ff9347f8a659da6079c881a1f7229  build/score.s16le' | sha256sum -c -
	node tests/check.mjs
	node tests/orbits.mjs
	node tests/lens.mjs
	node tests/transit.mjs
	node tests/survey.mjs
	node tests/forest.mjs
	node tests/fits.mjs
	node tests/batch.mjs
	node tests/recovery.mjs
	node tests/viewer.mjs
	node tests/replay.mjs
	node tests/pulse.mjs
	node tests/arrow.mjs
	node tests/nine.mjs
	node tests/binary.mjs
	python3 tests/timing.py
	python3 tests/contact.py
	node tests/contact.mjs
	node tests/blocks.mjs
	python3 tests/chime.py
	python3 tools/probe.py listing build/pulse.o | cmp - data/pulse.hex
	node tests/trace.mjs

sweep: check
	node tests/orbits.mjs --sweep
	node tests/forest.mjs --sweep
	node tests/robustness.mjs --omit

# Each print resumes at a three-second boundary if interrupted.
preview film master: build/umbra build/score.s16le
	python3 tools/cinema.py $(if $(filter film,$@),,--$@)
	ffmpeg -v error -y -i build/$(if $(filter film,$@),print,$@)/picture.mp4 \
	  -f s16le -ar 48000 -ac 2 -i build/score.s16le -map 0:v -map 1:a \
	  -c:v copy -c:a aac -b:a 224k -metadata title='Five Transits' -movflags +faststart build/UMBRA-$@.mp4

# Keep expensive motion-picture reels. Their names include the renderer hash.
clean:
	rm -f build/*.o build/probe.s build/*.wasm build/*-native build/umbra build/survey build/score build/sun build/sun.ppm build/replay build/chime build/*.s16le build/UMBRA-02.html

.PHONY: cue
cue: build/replay.s16le

build/replay.o: src/score.s src/replay.inc | build
	$(AS) --64 --defsym REPLAY=1 -I src -o $@ $<

build/replay: build/replay.o
	$(LD) -s -z noexecstack -o $@ $^

build/replay.s16le: build/replay
	$< > $@

.PHONY: replay
replay: build/UMBRA-10.mp4

build/sun: build/sun.o
	$(LD) -s -z noexecstack -o $@ $^

build/sun.ppm: build/sun
	$< > $@

# Optional portrait short. The core and browser builds do not need Canvas.
build/UMBRA-10.mp4: build/sun.ppm build/replay.s16le $(MODULES) tools/replay.cjs $(SOURCES)
	node tools/replay.cjs | ffmpeg -v error -y -f rawvideo -pix_fmt rgba \
	  -framerate 24 -s 1080x1920 -i - -f s16le -ar 48000 -ac 2 -i build/replay.s16le \
	  -filter_threads 1 -vf scale=in_range=full:out_range=limited:out_color_matrix=bt709 \
	  -c:v libx264 -pix_fmt yuv420p -crf 16 -preset medium -threads 2 \
	  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -c:a aac -b:a 192k \
	  -metadata title='Two Predictions' -movflags +faststart $@
	test "$$(ffprobe -v error -select_streams v -show_entries stream=nb_frames -of csv=p=0 $@)" = 1152

# Compile the same recorder for the browser and the Linux trace comparison.
build/recorder.wasm: src/pulse.s tools/probe.py tools/arena.py tools/lift.py | build
	python3 tools/probe.py wasm $@

build/probe.s: src/pulse.s tools/probe.py | build
	python3 tools/probe.py assembly > $@

build/probe.o: build/probe.s
	$(AS) --64 -o $@ $<

build/trace-native: build/trace-native.o build/probe.o
	$(LD) -s -z noexecstack -o $@ $^

.PHONY: clocks
clocks: build/UMBRA-13.mp4

build/chime: build/chime.o
	$(LD) -s -z noexecstack -o $@ $^

build/chime.s16le: build/chime
	$< > $@
	test "$$(wc -c < $@)" = 7680000

build/clocks-silent.mp4: build/sun.ppm build/contact.wasm tools/late.cjs web/contact.js data/aa-dor.csv
	node tools/late.cjs | ffmpeg -v error -y -f rawvideo -pix_fmt rgba \
	  -framerate 24 -s 1080x1920 -i - -filter_threads 1 \
	  -vf scale=in_range=full:out_range=limited:out_color_matrix=bt709 \
	  -c:v libx264 -pix_fmt yuv420p -crf 16 -preset medium -threads 4 \
	  -color_primaries bt709 -color_trc bt709 -colorspace bt709 -an $@
	test "$$(ffprobe -v error -select_streams v -show_entries stream=nb_frames -of csv=p=0 $@)" = 960

build/UMBRA-13.mp4: build/clocks-silent.mp4 build/chime.s16le
	ffmpeg -v error -y -i $< -f s16le -ar 48000 -ac 2 -i build/chime.s16le \
	  -map 0:v -map 1:a -c:v copy -c:a aac -b:a 192k -metadata title='Two Clocks' -movflags +faststart $@

docs/two-clocks.mp4: build/UMBRA-13.mp4
	ffmpeg -v error -y -i $< -filter_threads 1 -vf scale=720:1280:flags=lanczos \
	  -c:v libx264 -crf 20 -preset slow -threads 4 -pix_fmt yuv420p -c:a aac -b:a 160k -movflags +faststart $@
