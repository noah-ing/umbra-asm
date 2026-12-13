.PHONY: all native wasm web check clean
all: native web
native: build/umbra
wasm: build/optics.wasm
web: docs/index.html
check: all
	node tests/check.mjs

build:
	mkdir -p $@

build/%.o: src/%.s | build
	$(AS) --64 -o $@ $<

build/umbra: build/main.o build/optics.o src/elf.ld
	$(LD) -s -z noexecstack -o $@ $(filter %.o,$^) -T src/elf.ld

build/optics.wasm: src/optics.s tools/lift.py | build
	python3 tools/lift.py $< $@

docs/index.html: web/scope.html build/optics.wasm
	python3 -c "import pathlib as p,base64 as b; print(p.Path('$<').read_text().replace('__OPTICS__',b.b64encode(p.Path('build/optics.wasm').read_bytes()).decode()))" > $@

clean:
	rm -rf build

.PHONY: film
film: build/umbra
	python3 tools/flyby.py | ffmpeg -hide_banner -loglevel error -y -f image2pipe -framerate 24 -vcodec ppm -i - -vf scale=1536:960:flags=lanczos -c:v libx264 -threads 4 -crf 16 -pix_fmt yuv420p -movflags +faststart build/UMBRA-01.mp4
