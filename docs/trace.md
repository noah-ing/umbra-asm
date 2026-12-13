# Step through starlight

[Open the register viewer](https://noah-ing.github.io/umbra-asm/#trace) · [x86-64 source](../src/pulse.s) · [Recorder](../tools/probe.py) · [Native comparison](../tests/trace.mjs)

Open peak 1. At **step 27**, the highlighted instruction is `addss xmm5, xmm11`. Its native encoding is `F3 41 0F 58 EB`. The low lane of xmm5 now holds about **113.614**. It started with the measured peak and just received the first pair of weighted brightness readings.

Click **Pair**. The two orange points move out by another two minutes. Each pair contributes to the ordinary and time-reversed fits. Click **Result** for the reduction in squared error in each direction. Peak 4 favors the opposite direction from peak 1.

## What is recorded

The standard [pulse fitter](pulse.md) uses a 359-byte native instruction stream. Its 75 instructions include a 33-instruction loop. The same assembly is lifted into WebAssembly for the browser. A second, instrumented build inserts a recorder around the instructions. This build is larger. The browser executes WebAssembly and uses the [native encoding](../data/pulse.hex) for the listing.

The recorder saves eax and esi, the low 32 bits of xmm0 through xmm12, and the instruction index. It initializes unused input lanes to zero. Each snapshot uses 64 bytes, starting at offset 256 in the instrumented arena. The input and numerical outputs occupy bytes 0–227. Offset 232 holds the length in eight-byte slots. The recording uses r9d and r11d as scratch registers outside the scientific calculation.

The listing shows the instruction just executed. The recorder stores both snapshots for the compare and conditional jump just before the pair. Neither instruction changes a displayed register. This keeps the compare adjacent to its branch. The return snapshot is recorded immediately before returning. The viewer omits flags, high SIMD lanes, pointers and the recorder's own instructions.

## Reading the loop

| Register | During accumulation |
| --- | --- |
| eax, esi | Current eight-byte slot and end slot relative to the first pair |
| xmm1, xmm2 | Template sum and brightness sum |
| xmm3, xmm4 | Sums of the squared template and squared brightness |
| xmm5, xmm6 | Forward and reversed cross products |
| xmm7–xmm10 | Paired flux and template weights, then their squares |
| xmm11, xmm12 | Temporary products and sums |

After the loop several registers change roles. A final division fits each nonnegative amplitude. Multiplying by the centered cross product gives the reduction in squared error.

## Verify the browser trace on Linux

```sh
make check
```

GNU as and the browser translator consume the same instrumented listing. For 45 windows from the [nine-star test](nine.md) and five LP 310-34 events in both directions, the two builds produce **23,100 identical snapshots**. That checks **346,500 scalar register values**. The final seven numerical outputs also agree with the uninstrumented fits. The [separate numerical test](../tests/pulse.mjs) compares the ordinary kernel with independent double-precision arithmetic.
