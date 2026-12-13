# UMBRA   /   FIVE TRANSITS
#
# 48 seconds, 80 bpm, 16 bars. Stereo signed 16-bit little-endian at 48 kHz.
# GNU as for x86-64 Linux. No samples, libraries or files as inputs.
#   as --64 -o score.o score.s && ld -s -o score score.o
#   ./score > score.s16le
# For Two Predictions add --defsym REPLAY=1 -I src to the assembly step.
#
# Five transit centers in Kepler Q0 photometry of HAT-P-7, measured in days
# from the first binned sample:
#   0.827992  3.032784  5.237957  7.442006  9.647793
# A least-squares fit of the five centers gives P = 2.2048824 days.
# Shift 1/P up 24 octaves. That gives 88.068525 Hz, the orchestra's F2.
# Put all 9.72333837 days in 44 s, followed by 4 s of reverberant decay.
# The five strikes in the glass part below follow this mapping to the sample.
# All other musical choices are compositional.

.intel_syntax noprefix
.equ rate, 48000
.equ frames, 48*rate
.ifdef REPLAY
.include "replay.inc"
.else
.equ tick, 4500                  # eighth of a beat
.section .rodata

# Equal temperament relative to the observed period.
Dflat1:   .float 34.950018
Eb1:      .float 39.230068
F1:       .float 44.034262
Ab1:      .float 52.365858
Bb1:      .float 58.778689
C2:       .float 65.976847
Dflat2:   .float 69.900035
Eb2:      .float 78.460136
F2:       .float 88.068525
Ab2:      .float 104.731717
Bb2:      .float 117.557377
C3:       .float 131.953694
Dflat3:   .float 139.800069
Eb3:      .float 156.920272
F3:       .float 176.137050
G3:       .float 197.707154
Ab3:      .float 209.463433
Bb3:      .float 235.114754
C4:       .float 263.907388
Dflat4:   .float 279.600138
Eb4:      .float 313.840544
F4:       .float 352.274100
G4:       .float 395.414308
Ab4:      .float 418.926866
Bb4:      .float 470.229508
C5:       .float 527.814777
Eb5:      .float 627.681088
F5:       .float 704.548200
Ab5:      .float 837.853732
H6:       .float 528.411150  # exact sixth harmonic of F2
H9:       .float 792.616725  # exact ninth harmonic of F2

# A start and duration are in ticks, level in linear mixer units, pan in
# [-1,1]. Patches overlap into the following bar to let voices crossfade.
.macro note instrument, at, len, pitch, level, pan=0
    .if (\at) < 0 || (\len) < 1 || ((\at)+(\len)) > 512
        .error "Note extends outside the film"
    .endif
    .long \instrument, (\at)*tick, (\len)*tick, \pitch
    .float \level, \pan
.endm

# Input transit centers are integer millionths of a day. Use integer
# arithmetic to round directly into the film's 48 kHz sample clock.
.macro transit microdays, seconds, pitch, level, pan
    .set .Lstart\@, ((\microdays)*100*44*rate+486166918)/972333837
    .if .Lstart\@ < 0 || (\seconds) < 1 || (.Lstart\@+(\seconds)*rate) > frames
        .error "Transit extends outside the film"
    .endif
    .long glass, .Lstart\@
    .long (\seconds)*rate, \pitch
    .float \level, \pan
.endm

# Six pulses against a four-beat bar. The lower two voices alternate sides.
.macro pulse at, root, fifth, mid, top, high
    note felt,  \at,    26, \root,  .052, -.16
    note felt,  \at+6,  25, \fifth, .040,  .33
    note felt,  \at+12, 23, \top,   .034, -.44
    note felt,  \at+16, 26, \mid,   .050,  .12
    note felt,  \at+20, 25, \fifth, .036, -.27
    note felt,  \at+27, 22, \high,  .030,  .42
.endm

.balign 16
score:
    # Glass. Start = round(days * 44 * 48000 / 9.72333837)
    # Harmonics of the orbital clock in order: 6, 8, 6, 9, 4.
    transit  827992, 7, H6, .043, -.17
    transit 3032784, 7, F5, .047,  .23
    transit 5237957, 7, H6, .066, -.10
    transit 7442006, 7, H9, .062,  .16
    transit 9647793, 4, F4, .038,  0

    # Low voices
    note keel,    4, 67, F1,     .043
    note keel,   62, 71, Dflat2, .060
    note keel,  126, 71, C2,     .074
    note keel,  190, 71, Bb1,    .087
    note keel,  254, 40, Ab1,    .096
    note keel,  286, 40, Eb2,    .076
    note keel,  318, 72, Dflat2, .102
    note keel,  382, 40, Eb2,    .085
    note keel,  414, 40, C2,     .055
    note keel,  446, 62, F1,     .043

    note felt,   64, 48, Dflat1, .041
    note felt,  192, 54, Bb1,    .042
    note felt,  256, 56, Ab1,    .055
    note felt,  320, 56, Dflat1, .096
    note felt,  352, 56, Dflat1, .074
    note felt,  384, 52, Eb1,    .072

    # F minor. Open fifth at the threshold.
    note silk,    0, 72, C3,     .030, -.22
    note silk,    3, 71, F3,     .025,  .31
    note silk,   16, 53, Ab3,    .024, -.36
    note silk,   27, 54, C4,     .018,  .15
    note silk,   35, 38, G4,     .010,  .52
    # D-flat major ninth
    note silk,   54, 86, Ab2,    .030,  .21
    note silk,   58, 76, F3,     .036, -.14
    note silk,   64, 73, C4,     .025,  .45
    note silk,   74, 67, Eb4,    .020, -.28
    note silk,   85, 58, Ab4,    .008,  .15
    # A-flat over C
    note silk,  117, 83, Eb3,    .033, -.36
    note silk,  121, 82, Ab3,    .038,  .20
    note silk,  123, 69, Bb3,    .019, -.03
    note silk,  135, 61, C4,     .026, -.45
    note silk,  137, 80, Eb4,    .019,  .43
    # B-flat minor eleventh
    note silk,  180, 85, F3,     .047,  .05
    note silk,  186, 76, Bb3,    .032,  .35
    note silk,  190, 70, Dflat4, .031, -.29
    note silk,  193, 86, Ab4,    .020, -.10
    note silk,  199, 62, Eb4,    .018,  .18
    note silk,  219, 45, F4,     .021,  .42
    # Passing bass and the suspended dominant of A-flat
    note silk,  244, 52, C3,     .047, -.28
    note silk,  247, 50, F3,     .039,  .34
    note silk,  249, 47, Ab3,    .034,  .02
    note silk,  251, 43, C4,     .032, -.39
    note silk,  262, 65, Eb4,    .026, -.32
    note silk,  266, 64, F4,     .030,  .36
    note silk,  275, 55, Bb2,    .038,  .11
    note silk,  281, 57, F3,     .037, -.20
    note silk,  280, 46, Ab3,    .034, -.44
    note silk,  282, 45, Bb3,    .039,  .38
    note silk,  292, 50, Bb4,    .020,  .48
    # D-flat Lydian. The ninth harmonic of F2 enters above the chord.
    note silk,  307, 89, Ab2,    .049, -.14
    note silk,  312, 76, F3,     .055,  .34
    note silk,  315, 77, Ab3,    .043, -.45
    note silk,  308, 85, C4,     .049, -.18
    note silk,  317, 82, Eb4,    .040,  .40
    note silk,  321, 74, F4,     .028, -.23
    note silk,  315, 67, Ab4,    .026,  .13
    note silk,  333, 58, C5,     .016, -.36
    note silk,  336, 69, G4,     .025,  .35
    note silk,  352, 43, Eb5,    .014,  .44
    note silk,  308, 56, F5,     .012,  .08
    note silk,  331, 54, Ab5,    .010, -.71
    note silk,  358, 70, Bb4,    .016,  .28
    # Home
    note silk,  374, 53, Bb2,    .042, -.33
    note silk,  376, 49, G3,     .043,  .29
    note silk,  378, 44, Bb3,    .031, -.11
    note silk,  381, 56, Eb4,    .023, -.40
    note silk,  385, 41, F4,     .019,  .19
    note silk,  402, 55, Eb3,    .032,  .44
    note silk,  407, 54, Ab3,    .030, -.29
    note silk,  410, 44, Bb3,    .018,  .31
    note silk,  412, 50, C4,     .022, -.04
    note silk,  432, 73, C3,     .035,  .10
    note silk,  438, 70, F3,     .023, -.29
    note silk,  442, 64, Ab3,    .020,  .37
    note silk,  448, 54, G4,     .008, -.37

    # The felt hammers and sparse quarter-note fragments
    note piano,   9, 59, C4,     .039, -.09
    note piano,  22, 52, G4,     .021,  .17
    note piano,  32, 56, Ab4,    .029, -.18
    note piano,  55, 49, G4,     .024,  .20
    note piano,  64, 53, F4,     .052, -.13
    note piano,  76, 52, C4,     .038,  .07
    note piano,  92, 57, Eb4,    .035, -.19
    note piano, 105, 53, Ab3,    .036,  .15
    note piano, 122, 59, C4,     .026, -.20
    note piano, 133, 57, Eb4,    .047, -.02
    note piano, 155, 56, Bb4,    .028,  .15
    note piano, 163, 56, Ab4,    .041, -.17
    note piano, 185, 48, Eb4,    .037, -.08
    note piano, 193, 54, Dflat4, .060, -.01
    note piano, 210, 57, F4,     .047,  .20
    note piano, 224, 54, Ab4,    .045, -.13
    note piano, 240, 50, Bb4,    .037,  .16
    note piano, 264, 48, Ab4,    .052, -.16
    note piano, 276, 48, G4,     .044,  .14
    note piano, 288, 49, F4,     .053, -.18
    note piano, 300, 51, Eb4,    .045,  .07
    note piano, 310, 50, Bb4,    .044, -.11
    note piano, 320, 56, C5,     .075,  .06
    note piano, 336, 54, Eb5,    .043, -.09
    note piano, 348, 53, F5,     .042,  .14
    note piano, 374, 54, Eb5,    .043, -.12
    note piano, 385, 52, Bb4,    .059,  .12
    note piano, 399, 51, G4,     .042, -.10
    note piano, 412, 51, F4,     .038,  .11
    note piano, 422, 58, Eb4,    .044, -.08
    note piano, 435, 55, C4,     .034,  .03
    note piano, 442, 47, G4,     .022, -.22
    note piano, 449, 58, F3,     .038, -.13

    # Gradual emergence of the six-note figure
    note felt,   64, 38, Dflat3, .031, -.12
    note felt,   80, 35, Ab3,    .027,  .27
    note felt,   96, 36, F3,     .036, -.28
    note felt,  108, 32, C4,     .021,  .40
    note felt,  118, 29, Ab3,    .021, -.23
    pulse 128, C3, Eb3, Ab3, C4, Bb3
    pulse 160, C3, Eb3, Ab3, Bb3, Eb4
    pulse 192, Bb2, F3, Bb3, Dflat4, Ab3
    pulse 224, Bb2, F3, Bb3, Dflat4, F4
    pulse 256, Ab2, C3, F3, Ab3, C4
    pulse 288, Eb3, Bb3, F3, Eb4, Ab3
    pulse 320, Dflat3, Ab3, F3, C4, Eb4
    pulse 352, Dflat3, Ab3, F3, Eb4, C4
    pulse 384, Eb3, Bb3, G3, F4, Eb4
    note felt,  416, 36, C3,     .035, -.12
    note felt,  428, 32, Eb3,    .029,  .27
    note felt,  436, 33, Ab3,    .018, -.21
    .long 0

# Voice patches. The header is attack and release in samples, group count,
# then a bit mask used to stagger the starting phase. Each group is
# four oscillators with frequency ratios, L/R gains, and decay rates in s^-1.
.balign 16
keel:
    .long 52224, 65088, 2, 0
    .float 1,    2,     2.998, 4.005
    .float .86,  .38,   .156,  .068
    .float .86,  .38,   .156,  .068
    .float .022, .050,  .105,  .156
    .float 1.996,2.003, 5.006, 6.001
    .float .125, .040,  .043,  .014
    .float .040, .125,  .029,  .030
    .float .124, .145,  .312,  .414
silk:
    .long 81216, 93120, 4, 16383
    .float 1.000, .9963, 1.0027, 1.0007
    .float .370,  .440,  .083,   .147
    .float .370,  .105,  .406,   .161
    .float .017,  .024,  .030,   .020
    .float 1.995, 2.005, 2.997,  3.006
    .float .087,  .232,  .134,   .038
    .float .231,  .083,  .024,   .139
    .float .049,  .070,  .085,   .097
    .float 3.990, 4.006, 5.009,  6.975
    .float .073,  .031,  .058,   .013
    .float .027,  .076,  .029,   .031
    .float .103,  .115,  .119,   .185
    .float 7.983, 9.019, 11.99,  15.97
    .float .026,  .014,  .009,   .004
    .float .014,  .021,  .006,   .009
    .float .078,  .122,  .085,   .135
piano:
    .long 428, 61440, 4, 0
    .float 1,    1.0013, 2.0008, 1.9982
    .float .63,  .22,    .28,    .085
    .float .51,  .34,    .15,    .213
    .float .81,  1.21,   1.48,   1.95
    .float 3.005,4.013,  5.028,  6.05
    .float .13,  .074,   .040,   .027
    .float .12,  .080,   .045,   .019
    .float 2.01, 3.36,   4.5,    6.91
    .float .998, 7.073,  8.112,  9.163
    .float .099, .030,   .018,   .012
    .float .141, .015,   .018,   .009
    .float 2.60, 8,      10,     12
    .float 10.33,11.47,  13.66,  15.93
    .float .028, .014,   .026,   .013
    .float .025, .020,   .015,   .016
    .float 35,   40,     51,     57
felt:
    .long 307, 24768, 3, 0
    .float 1,    2.003,  3.007,  4.023
    .float .95,  .36,    .156,   .082
    .float .95,  .36,    .156,   .082
    .float 3.57, 3.84,   5.62,   6.25
    .float .994, 5.031,  6.030,  7.092
    .float .053, .059,   .030,   .010
    .float .102, .049,   .033,   .024
    .float 4,    8.8,    12,     15
    .float 8.2,  9.66,   12.05,  14.97
    .float .044, .028,   .017,   .015
    .float .036, .032,   .021,   .013
    .float 24,   28,     32,     32
glass:
    .long 905, 72960, 3, 0
    .float 1,    .9994,  2.003,  2.714
    .float .64,  .23,    .181,   .034
    .float .45,  .45,    .152,   .043
    .float .415, .580,   .852,   1.735
    .float 1.002,3.998,  5.402,  6.339
    .float .16,  .078,   .035,   .016
    .float .08,  .083,   .040,   .022
    .float .83,  1.22,   2.8,    3.9
    .float 3.999, 4.682, 7.959,  9.721
    .float .063, .016,   .038,   .014
    .float .059, .023,   .028,   .019
    .float 1.13, 3.2,    2.36,   4.13

.endif

.macro splat name, x
    .balign 16
    \name: .float \x,\x,\x,\x
.endm
splat unity,   1
splat three,   3
splat quarter, .25
splat dt,      .0000208333333333333
splat pi_rate, .0000654498469497874
splat c7,     -.000396825396825397
splat c5,      .0166666666666667
splat c3,     -.3333333333333333
splat two,     2
splat damp,    .466
splat gain,    .927
splat hp,      .022
splat diff,    .61
splat wet,     .158
splat echo,    .129
splat master,  2.20
slowness: .float .0000361, .0000273, .0000529, .000077
flutter:  .float .000973, -.00117, .00131, -.000889
splat pcm,     32200
delta:    .float 1,-1,1,-1
rotation: .float 1,-1,-1,1
fade_len: .float 159360
mxcsr:    .long 0x9fc0

.section .bss
.balign 64
bus: .skip frames*8            # interleaved float32, reduced to int16 in place

# Input ECX is the note length. XMM4 holds two int32 ramp lengths.
# Count elapsed and remaining samples simultaneously in neighboring lanes.
.macro contour_init
    cvtdq2ps xmm4, xmm4
    shufps xmm4, xmm4, 0x44
    movaps xmm5, xmm15
    divps xmm5, xmm4
    xorps xmm4, xmm4
    cvtsi2ss xmm4, ecx
    shufps xmm4, xmm4, 0x11
    movaps xmm6, [rip+delta]
.endm

# Return smoothstep(min(elapsed/attack, remaining/release, 1)) in XMM1.
.macro contour
    movaps xmm0, xmm4
    mulps xmm0, xmm5
    addps xmm4, xmm6
    movaps xmm1, xmm0
    shufps xmm1, xmm1, 0xb1
    minps xmm0, xmm1
    minps xmm0, xmm15
    movaps xmm1, [rip+three]
    subps xmm1, xmm0
    subps xmm1, xmm0
    mulps xmm0, xmm0
    mulps xmm1, xmm0
.endm

.section .text
.globl _start
_start:
    ldmxcsr [rip+mxcsr]
.ifdef REPLAY
    call .Ltune_replay
.endif
    lea r15, [rip+score]
    movaps xmm15, [rip+unity]
.Lnote:
    mov r14d, [r15]
    test r14d, r14d
    jz .Lwind
    mov r12d, [r14+8]
    lea r13, [r14+16]
.Lgroup:
    # Each lane rotates by omega = 2*pi*f/rate. Coupled quadrature
    # oscillators use a half-step offset to limit amplitude drift.
    mov eax, [r15+12]
    movss xmm0, [rax]
    shufps xmm0, xmm0, 0
    mulps xmm0, [r13]
    mulps xmm0, [rip+pi_rate]
    movaps xmm1, xmm0
    mulps xmm1, xmm0
    movaps xmm10, [rip+c7]
    mulps xmm10, xmm1
    addps xmm10, [rip+c5]
    mulps xmm10, xmm1
    addps xmm10, [rip+c3]
    mulps xmm10, xmm1
    addps xmm10, [rip+two]
    mulps xmm10, xmm0             # epsilon approximates 2 sin(omega/2)
    xorps xmm8, xmm8
    movaps xmm0, xmm10
    mulps xmm0, xmm10
    mulps xmm0, [rip+quarter]
    movaps xmm9, xmm15
    subps xmm9, xmm0
    sqrtps xmm9, xmm9             # initial cosine at omega/2

    # Stagger string sections deterministically so voices enter mid-cycle.
    mov eax, [r15+12]
    mov eax, [rax]              # hash the pitch bits and starting sample
    xor eax, [r15+4]
    imul eax, eax, 0x41c64e6d
    shr eax, 16
    and eax, [r14+12]
    jz .Llevels
.Llead:
    movaps xmm0, xmm9
    mulps xmm0, xmm10
    addps xmm8, xmm0
    movaps xmm1, xmm8
    mulps xmm1, xmm10
    subps xmm9, xmm1
    dec eax
    jnz .Llead
.Llevels:
    movss xmm0, [r15+20]
    shufps xmm0, xmm0, 0
    movss xmm1, [r15+16]
    shufps xmm1, xmm1, 0
    movaps xmm13, xmm15
    subps xmm13, xmm0
    mulps xmm13, xmm1
    mulps xmm13, [r13+16]
    movaps xmm14, xmm15
    addps xmm14, xmm0
    mulps xmm14, xmm1
    mulps xmm14, [r13+32]
    movaps xmm0, [r13+48]
    mulps xmm0, [rip+dt]
    movaps xmm11, xmm15
    subps xmm11, xmm0
    movaps xmm12, xmm15

    mov eax, [r15+4]
    lea rdi, [bus+rax*8]
    mov ecx, [r15+8]
    movq xmm4, [r14]
    contour_init
    xorps xmm3, xmm3
    xorps xmm7, xmm7
    cmp r14d, OFFSET FLAT:silk
    jne .Lvoice
    movaps xmm7, [rip+flutter]
.Lvoice:
    # Slow, differing vibrato rates on the bowed strings only.
    movaps xmm0, xmm7
    mulps xmm0, [rip+slowness]
    addps xmm3, xmm0
    movaps xmm1, xmm3
    mulps xmm1, [rip+slowness]
    subps xmm7, xmm1
    movaps xmm2, xmm15
    addps xmm2, xmm3
    mulps xmm2, xmm10
    movaps xmm0, xmm9
    mulps xmm0, xmm2
    addps xmm8, xmm0
    movaps xmm1, xmm8
    mulps xmm1, xmm2
    subps xmm9, xmm1

    contour
    mulps xmm1, xmm12
    mulps xmm12, xmm11
    mulps xmm1, xmm8
    movaps xmm0, xmm1
    mulps xmm0, xmm13
    mulps xmm1, xmm14

    # Four partials per channel to a stereo pair, using only SSE2.
    movaps xmm2, xmm0
    shufps xmm0, xmm1, 0x44
    shufps xmm2, xmm1, 0xee
    addps xmm0, xmm2
    movaps xmm1, xmm0
    shufps xmm1, xmm1, 0xb1
    addps xmm0, xmm1
    shufps xmm0, xmm0, 0x88
    movq xmm1, [rdi]
    addps xmm0, xmm1
    movq [rdi], xmm0
    add rdi, 8
    dec ecx
    jnz .Lvoice
    add r13, 64
    dec r12d
    jnz .Lgroup
    add r15, 24
    jmp .Lnote

# The room is three allpass diffusers into an eight-line feedback network.
# The delay lengths are mutually prime. A loss filter in each feedback
# path lets high harmonics die away faster than the low strings.
.macro advance index, len
    inc \index
    cmp \index, \len
    jb .Lskip\@
    xor \index, \index
.Lskip\@:
.endm
.macro diffuser idx, short, len
    .pushsection .bss
    .balign 16
.Ldiff\@:
    .skip \len*8
    .popsection
    movq xmm1, [.Ldiff\@+\idx*8]
    movaps xmm2, xmm0
    mulps xmm2, [rip+diff]
    subps xmm1, xmm2
    movaps xmm2, xmm1
    mulps xmm2, [rip+diff]
    addps xmm0, xmm2
    movq [.Ldiff\@+\idx*8], xmm0
    movaps xmm0, xmm1
    advance \short, \len
.endm
.macro delay id, len
    .pushsection .bss
    .balign 16
    line\id: .skip \len*4
    .equ len\id, \len
    .popsection
    xor r\id\()d, r\id\()d
.endm
.macro read4 dst, a,b,c,d
    movss \dst, [line\a+r\a*4]
    movss xmm0, [line\b+r\b*4]
    unpcklps \dst, xmm0
    movss xmm1, [line\c+r\c*4]
    movss xmm0, [line\d+r\d*4]
    unpcklps xmm1, xmm0
    movlhps \dst, xmm1
.endm
.macro store4 src, a,b,c,d
    movss [line\a+r\a*4], \src
    shufps \src, \src, 0x39
    movss [line\b+r\b*4], \src
    shufps \src, \src, 0x39
    movss [line\c+r\c*4], \src
    shufps \src, \src, 0x39
    movss [line\d+r\d*4], \src
    advance r\a\()d, len\a
    advance r\b\()d, len\b
    advance r\c\()d, len\c
    advance r\d\()d, len\d
.endm

.section .rodata
# Filtered stereo breath. Each swell opens its filter on the approach.
.balign 16
.ifndef REPLAY
winds:
    .long 0,  6*rate,  2*rate
    .float .009
    .long 8*rate,  5*rate,  5*rate
    .float .007
    .long 17*rate,  7*rate,  3*rate
    .float .014
    .long 24*rate,  8*rate,  6*rate
    .float .023
    .long 34*rate,  3*rate,  6*rate
    .float .009
    .long 40*rate,  2*rate,  6*rate
    .float .006
    .long 0,0,0,0
.endif
seed: .long 0x361fed7a, 0x19b4c5da, 0, 0
splat intnorm, 4.656612873e-10
splat high,    .034
splat air,     .28
splat floor,   .039
.text
.Lwind:
    lea r15, [rip+winds]
    movaps xmm10, [rip+seed]
.Lswell:
    mov ecx, [r15+4]
    test ecx, ecx
    jz .Lroom
    add ecx, [r15+8]
    mov eax, [r15]
    lea rdi, [bus+rax*8]
    movq xmm4, [r15+4]
    contour_init
    movss xmm7, [r15+12]
    shufps xmm7, xmm7, 0
    xorps xmm8, xmm8
    xorps xmm9, xmm9
    xorps xmm11, xmm11
.Lnoise:
    contour
    movaps xmm2, xmm1
    mulps xmm2, [rip+air]
    addps xmm2, [rip+floor]
    mulps xmm1, xmm7

    # Two independent xorshift32 streams drive the low-pass filters.
    movdqa xmm0, xmm10
    pslld xmm0, 13
    pxor xmm10, xmm0
    movdqa xmm0, xmm10
    psrld xmm0, 17
    pxor xmm10, xmm0
    movdqa xmm0, xmm10
    pslld xmm0, 5
    pxor xmm10, xmm0
    cvtdq2ps xmm0, xmm10
    mulps xmm0, [rip+intnorm]
    subps xmm0, xmm8
    mulps xmm0, xmm2
    addps xmm8, xmm0
    movaps xmm0, xmm8
    subps xmm0, xmm11
    mulps xmm0, [rip+diff]
    addps xmm11, xmm0
    movaps xmm0, xmm11
    subps xmm0, xmm9
    movaps xmm3, xmm0
    mulps xmm3, [rip+high]
    addps xmm9, xmm3
    mulps xmm0, xmm1
    movq xmm1, [rdi]
    addps xmm0, xmm1
    movq [rdi], xmm0
    add rdi, 8
    dec ecx
    jnz .Lnoise
    add r15, 16
    jmp .Lswell

.Lroom:
    delay 8, 1499
    delay 9, 1867
    delay 10, 2131
    delay 11, 2437
    delay 12, 2699
    delay 13, 2969
    delay 14, 3187
    delay 15, 3469
    xor eax, eax
    xor ebx, ebx
    xor ebp, ebp
    xor edx, edx
    xorps xmm10, xmm10
    xorps xmm11, xmm11
    xorps xmm12, xmm12
    lea rdi, [rip+bus]
    mov rsi, rdi
    mov ecx, frames
.Lmix:
    # Read the taps and roll off high frequencies on each reflection.
    read4 xmm8, 8,9,10,11
    read4 xmm9, 12,13,14,15
    subps xmm8, xmm10
    subps xmm9, xmm11
    mulps xmm8, [rip+damp]
    mulps xmm9, [rip+damp]
    addps xmm10, xmm8
    addps xmm11, xmm9

    # Roll off bass on the reverb send. Three allpasses spread early echoes.
    movq xmm13, [rsi]
    movaps xmm0, xmm13
    subps xmm0, xmm12
    movaps xmm1, xmm0
    mulps xmm1, [rip+hp]
    addps xmm12, xmm1
    # A dotted eighth-note return (6 ticks), panned across the field.
    # Feed it once to both paths before the room starts to diffuse it.
    .pushsection .bss
    .balign 16
    repeat: .skip 6*tick*8
    .popsection
    movq xmm1, [repeat+rax*8]
    movq [repeat+rax*8], xmm0
    advance eax, 6*tick
    shufps xmm1, xmm1, 0xb1
    mulps xmm1, [rip+echo]
    addps xmm13, xmm1
    addps xmm0, xmm1
    diffuser rbx, ebx, 347
    diffuser rbp, ebp, 503
    diffuser rdx, edx, 769

    # Householder reflection: subtract a quarter of the sum from each line.
    movaps xmm1, xmm10
    addps xmm1, xmm11
    movaps xmm2, xmm1
    shufps xmm2, xmm2, 0x4e
    addps xmm1, xmm2
    movaps xmm2, xmm1
    shufps xmm2, xmm2, 0xb1
    addps xmm1, xmm2
    mulps xmm1, [rip+quarter]
    movaps xmm8, xmm10
    movaps xmm9, xmm11
    subps xmm8, xmm1
    subps xmm9, xmm1
    mulps xmm8, [rip+gain]
    mulps xmm9, [rip+gain]
    movlhps xmm0, xmm0
    addps xmm8, xmm0
    shufps xmm0, xmm0, 0xb1
    mulps xmm0, [rip+rotation]
    addps xmm9, xmm0
    store4 xmm8, 8,9,10,11
    store4 xmm9, 12,13,14,15

    # Decode the room, then combine the wet and dry signals.
    movaps xmm1, xmm11
    mulps xmm1, [rip+rotation]
    addps xmm1, xmm10
    movaps xmm2, xmm1
    shufps xmm2, xmm2, 0x4e
    addps xmm1, xmm2
    mulps xmm1, [rip+wet]
    addps xmm13, xmm1

    # Symmetric tape-like soft knee and a smooth fade to digital silence.
    mulps xmm13, [rip+master]
    movaps xmm1, xmm13
    mulps xmm1, xmm1
    addps xmm1, xmm15
    sqrtps xmm1, xmm1
    divps xmm13, xmm1
    cvtsi2ss xmm0, ecx
    divss xmm0, [rip+fade_len]
    minss xmm0, xmm15
    shufps xmm0, xmm0, 0
    movaps xmm1, [rip+three]
    subps xmm1, xmm0
    subps xmm1, xmm0
    mulps xmm0, xmm0
    mulps xmm0, xmm1
    mulps xmm13, xmm0
    mulps xmm13, [rip+pcm]
    cvtps2dq xmm13, xmm13
    packssdw xmm13, xmm13
    movd [rdi], xmm13
    add rdi, 4
    add rsi, 8
    dec ecx
    jnz .Lmix

    lea rsi, [rip+bus]
    mov edx, frames*4
.Lwrite:
    mov eax, 1
    mov edi, 1
    syscall
    cmp rax, -4
    je .Lwrite
    test rax, rax
    jle .Lerr
    add rsi, rax
    sub rdx, rax
    jnz .Lwrite
    xor edi, edi
    jmp .Lexit
.Lerr:
    mov edi, 1
.Lexit:
    mov eax, 60
    syscall

.section .note.GNU-stack,"",@progbits
