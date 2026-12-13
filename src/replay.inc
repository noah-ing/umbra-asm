# UMBRA   /   TWO PREDICTIONS
#
# An alternate 48-second cue for the engine in score.s. The picture gives
# the five strikes their times. Kepler-10 supplies their levels and the
# tuning reference. The remaining notes and the instruments are artistic choices.
#
# From the project root:
#   as --64 --defsym REPLAY=1 -I src -o build/replay.o src/score.s
#   ld -s -z noexecstack -o build/replay build/replay.o
#   build/replay > build/replay.s16le

.equ tick, 6000                 # eighth of a second
.equ epoch_a, 1386847119008     # Q1, in 10^-10 days, as in docs/prediction.md
.equ epoch_b, 5463153952244     # Q6, earlier dip
.equ epoch_c, 5915760722344     # Q6, later dip
.equ span, epoch_c-epoch_a
.equ gap,  epoch_c-epoch_b
.equ turns, (span+gap/2)/gap    # round to the nearest number of cycles
.if turns != 10
    .error "The ten-note clock must match the cycle count"
.endif

.section .rodata
.balign 8
# P = span / (10^10 * turns) days. Transpose 1/P upward by 28 octaves.
# Use 10^10 / 86400 = 3125000 / 27 so both integers fit in 53 bits.
pitch_num: .quad (1<<28)*3125000*turns
pitch_den: .quad span*27
ppm_scale: .float 5625

.text
.Ltune_replay:
    cvtsi2sd xmm0, qword ptr [rip+pitch_num]
    cvtsi2sd xmm1, qword ptr [rip+pitch_den]
    divsd xmm0, xmm1              # approximately 68.601261 Hz
    lea rdi, [rip+ratios]
    lea rsi, [rip+end_ratios]
.Lfrequency:
    cvtsi2sd xmm1, dword ptr [rdi]
    cvtsi2sd xmm2, dword ptr [rdi+4]
    mulsd xmm1, xmm0
    divsd xmm1, xmm2
    cvtsd2ss xmm1, xmm1
    movss [rdi], xmm1
    add rdi, 8
    cmp rdi, rsi
    jb .Lfrequency

    # Use each rounded flux drop in ppm as a linear gain before mixing.
    lea rdi, [rip+score]
    lea rsi, [rip+end_strikes]
.Ldepth:
    cvtsi2ss xmm0, dword ptr [rdi+16]
    divss xmm0, [rip+ppm_scale]
    movss [rdi+16], xmm0
    add rdi, 24
    cmp rdi, rsi
    jb .Ldepth
    ret

# Just intonation. Each numerator is replaced with its frequency in Hz
# once, before the first oscillator is initialized.
.data
.balign 8
ratios:
Dflat1: .long  1,2
Gb1:    .long  2,3
Ab1:    .long  3,4
A1:     .long  4,5
Bb1:    .long  5,6
Dflat2: .long  1,1
Ab2:    .long  3,2
A2:     .long  8,5
Bb2:    .long  5,3
Dflat3: .long  2,1
Eb3:    .long  9,4
E3:     .long 12,5
F3:     .long  5,2
Ab3:    .long  3,1
Bb3:    .long 10,3
B3:     .long 18,5
Dflat4: .long  4,1
Eb4:    .long  9,2
E4:     .long 24,5
F4:     .long  5,1
Ab4:    .long  6,1
Bb4:    .long 20,3
Dflat5: .long  8,1
Eb5:    .long  9,1
F5:     .long 10,1
Ab5:    .long 12,1
Dflat6: .long 16,1
end_ratios:

.macro strike sec, key, ppm, pan
    .if (\sec)<0 || ((\sec)+4)*rate > frames
        .error "Strike outside the film"
    .endif
    .long marker, (\sec)*rate, 4*rate, \key, \ppm
    .float \pan
.endm

.macro note inst, at, duration, key, level, pan=0
    .if (\at)<0 || (\duration)<1 || ((\at)+(\duration))*tick > frames
        .error "Note outside the film"
    .endif
    .long \inst, (\at)*tick, (\duration)*tick, \key
    .float \level, \pan
.endm

# A lower metronome note and an upper response a little later.
.macro cycle n, low, high, level, pan
    note clock, 168+8*\n,   11, \low,  \level, \pan
    note reed,  168+8*\n+3, 15, \high, .026,   -\pan
.endm

.balign 16
score:
    # Fixed five-hour windows from Clock.predict, rounded to whole ppm.
    # First Q1 and Q6, then held-out Q2. The second level is measured
    # at the predicted center. Peak B is about 41 minutes later.
    # Changing the latter cannot change the tuning or the earlier strikes.
    strike  7, Dflat5, 405, -.08
    strike 14, Ab4,    358,  .10
    strike 16, Dflat5, 366, -.08
    strike 34, Ab4,    338, -.12
    strike 38, Dflat5, 374,  .12
end_strikes:

    # 0-7 s. Wind and open fifths, with very small points of light.
    note cloud,   0,  64, Dflat2, .050,  .01
    note silk,    1,  74, Ab3,    .027, -.27
    note silk,    4,  54, Eb4,    .020,  .17
    note cloud,  13,  45, Ab4,    .010,  .05
    note dust,    6,  19, Dflat5, .012, -.42
    note dust,   18,  24, Ab5,    .010,  .38
    note dust,   34,  14, Eb5,    .014, -.25
    note reed,   23,  28, Dflat4, .037, -.10
    note reed,   37,  23, Ab3,    .029,  .25
    note reed,   46,  26, Eb4,    .033, -.06

    # 7-14 s. A quiet minor third establishes the first sighting.
    note deep,   54,  57, Dflat1, .089
    note deep,   56,  48, Dflat2, .039
    note silk,   51,  70, E3,     .039,  .24
    note silk,   56,  62, B3,     .031, -.17
    note cloud,  59,  55, Ab3,    .033,  .03
    note silk,   65,  64, Eb4,    .016,  .46
    note wood,   64,  13, Ab2,    .056, -.07
    note reed,   67,  27, Ab4,    .026,  .25
    note wood,   76,  14, E3,     .037, -.41
    note reed,   81,  22, B3,     .033,  .32
    note wood,   87,  11, Ab3,    .028, -.13
    note reed,   93,  21, Dflat4, .034, -.41
    note wood,  100,  13, B3,     .031,  .33
    note wood,  105,  13, Ab2,    .034, -.16

    # 14-21 s. The second and third cues are two seconds apart on screen.
    note deep,  105,  44, A1,     .088
    note cloud, 102,  52, E3,     .046,  .06
    note silk,  107,  51, Dflat4, .029, -.40
    note silk,  111,  47, Ab3,    .036,  .13
    note silk,  116,  37, B3,     .019,  .27
    note wood,  112,  10, A2,     .044, -.09
    note wood,  118,  11, Ab3,    .033, -.20
    note reed,  122,  24, E4,     .033,  .26
    note wood,  128,  10, E3,     .044,  .24
    note wood,  134,  11, Dflat4, .027, -.32
    note reed,  140,  19, B3,     .030,  .23
    note deep,  141,  36, Ab1,    .087
    note cloud, 139,  36, Eb3,    .041, -.13
    note dust,  143,  20, Eb5,    .011,  .40
    note silk,  136,  42, Ab4,    .021,  .26
    note silk,  142,  42, Dflat4, .026, -.12
    note wood,  144,  12, Ab2,    .061, -.07
    note wood,  148,  11, Eb3,    .029,  .24
    note reed,  151,  20, Ab3,    .046, -.17
    note wood,  154,  11, B3,     .028,  .21
    note reed,  157,  19, Dflat4, .031, -.31
    note reed,  161,  21, Eb4,    .038,  .21
    note dust,  157,  21, Ab5,    .011, -.37

    # 21 s. Opening into the major third and the orbital harmonic series.
    note deep,  167,  48, Dflat2, .090
    note deep,  168,  41, Dflat1, .088
    note silk,  159,  56, Dflat3, .049, -.21
    note silk,  160,  63, Ab3,    .038,  .06
    note cloud, 161,  48, Dflat4, .032, -.14
    note silk,  162,  62, F4,     .036,  .12
    note reed,  168,  36, F4,     .079, -.04
    note reed,  169,  33, Ab4,    .043,  .05
    note dust,  170,  24, Dflat5, .048, -.32
    note dust,  172,  28, Eb5,    .023,  .44
    note dust,  180,  33, Ab5,    .014, -.39
    note silk,  165,  47, F5,     .012, -.21
    note silk,  171,  74, Eb4,    .027, -.30
    note silk,  178,  73, Ab4,    .020,  .19

    # Ten cycles separate A and C. Count them here, one per second.
    cycle 0, Dflat3, Ab3,    .053,  .15
    cycle 1, Ab3,    Eb4,    .044,  .23
    cycle 2, F3,     Ab4,    .048,  .33
    cycle 3, Dflat3, F4,     .046,  .13
    cycle 4, Ab3,    Dflat4, .043,  .02
    cycle 5, Bb2,    F4,     .053,  .01
    cycle 6, F3,     Ab4,    .047,  .14
    cycle 7, Dflat3, Eb4,    .049,  .24
    cycle 8, Ab3,    F4,     .043,  .31
    cycle 9, F3,     Dflat4, .049,  .40

    # A question hangs over an exposed fifth. Let the clock fall silent.
    note deep,  203,  43, Bb1,    .099
    note silk,  201,  47, F3,     .049,  .27
    note cloud, 205,  44, Dflat4, .030, -.27
    note silk,  217,  46, Bb4,    .017,  .29
    note reed,  215,  23, Dflat5, .033,  .17
    note reed,  230,  22, Ab4,    .027, -.27
    note cloud, 237,  42, Ab2,    .046, -.14
    note silk,  233,  48, Eb4,    .031,  .14
    note silk,  239,  42, Ab3,    .028, -.18
    note dust,  249,  17, Eb5,    .014, -.38
    note dust,  254,  15, Ab5,    .010,  .29

    # 34 s. The first prediction opens onto G-flat major ninth.
    note deep,  271,  39, Gb1,    .108
    note silk,  268,  50, Dflat3, .051, -.22
    note silk,  266,  47, F3,     .040,  .07
    note silk,  265,  44, Bb3,    .042,  .06
    note cloud, 268,  54, Dflat4, .036, -.34
    note wood,  272,  16, Dflat2, .067
    note dust,  273,  26, Dflat5, .027,  .12
    note dust,  275,  27, F5,     .019, -.31
    note silk,  265,  47, Ab4,    .023, -.34
    note reed,  279,  30, F4,     .043, -.01
    note reed,  287,  26, Dflat4, .046,  .23
    note dust,  293,  29, Bb4,    .023, -.20
    note wood,  297,  12, Ab3,    .033,  .28

    # 38 s. The second prediction shifts to the right.
    note deep,  303,  38, Ab1,    .113
    note wood,  304,  16, Ab2,    .077
    note silk,  295,  54, Eb3,    .051,  .21
    note silk,  297,  57, Ab3,    .057, -.20
    note silk,  301,  48, Bb3,    .033,  .24
    note cloud, 296,  48, Eb4,    .028,  .04
    note cloud, 302,  54, Ab4,    .023, -.39
    note silk,  294,  46, Dflat5, .026, -.09
    note dust,  305,  24, Ab5,    .024,  .21
    note dust,  307,  26, Dflat6, .011, -.17
    note reed,  311,  31, Bb4,    .037, -.23
    note reed,  318,  26, Ab4,    .040,  .33
    note dust,  322,  20, Eb5,    .016, -.19
    note reed,  327,  22, Eb4,    .038,  .02

    # 42 s. Return to the orbital root over four octaves.
    note deep,  334,  47, Dflat1, .077
    note deep,  335,  46, Dflat2, .058
    note cloud, 329,  53, Dflat3, .032, -.08
    note silk,  329,  51, F3,     .048, -.27
    note silk,  333,  49, Ab3,    .040,  .15
    note silk,  333,  46, Dflat4, .018, -.26
    note silk,  331,  47, Eb4,    .020,  .36
    note reed,  336,  42, F4,     .050,  .14
    note reed,  340,  39, Dflat4, .033, -.23
    note dust,  344,  31, Ab4,    .017,  .14
    note silk,  331,  46, F4,     .020, -.20
    note dust,  350,  30, Dflat5, .010, -.28
    .long 0

# Voice patches use the same four-lane layout as Five Transits.
.section .rodata
.balign 16
deep:                          # a soft low pedal with audible upper octaves
    .long 28776, 51200, 2, 0
    .float 1, 2, 3, 4
    .float .784, .370, .146, .045
    .float .784, .370, .146, .045
    .float .038, .106, .187, .129
    .float 2.008, 1.992, 4.982, 6.003
    .float .082, .025, .021, .026
    .float .025, .082, .029, .015
    .float .05, .05, .18, .20
silk:                          # bowed, almost hollow
    .long 79968, 90336, 3, 32767
    .float 1.0000, .99795, 1.0029, .9992
    .float .365, .502, .070, .190
    .float .365, .052, .515, .206
    .float .012, .014, .014, .025
    .float 1.997, 2.003, 2.993, 3.008
    .float .070, .183, .155, .046
    .float .184, .060, .051, .152
    .float .044, .049, .031, .046
    .float 4.019, 5.003, 6.012, 8.027
    .float .067, .041, .016, .012
    .float .021, .054, .048, .020
    .float .106, .024, .093, .086
cloud:                         # phase-spread air and a weak fifth
    .long 122880, 130560, 2, 16383
    .float 1.001, .999, 1.5008, 1.4985
    .float .734, .196, .051, .184
    .float .214, .720, .203, .046
    .float .015, .013, .024, .039
    .float 3.002, 4.005, 5.990, 8.016
    .float .096, .043, .039, .011
    .float .121, .026, .021, .019
    .float .073, .061, .141, .092
clock:                         # little wooden escapement
    .long 185, 14112, 3, 0
    .float 1, 2.0007, 3.009, 4.0004
    .float .851, .375, .217, .468
    .float .851, .375, .217, .468
    .float 3.62, 5.25, 6.08, 6.87
    .float 8.026, 8.61, 12.008, 15.90
    .float .225, .091, .133, .091
    .float .244, .056, .108, .101
    .float 10.02, 18.44, 19.01, 27.5
    .float 11.218, 16.73, 22.08, 28.01
    .float .109, .073, .052, .019
    .float .098, .081, .050, .026
    .float 37, 53, 68, 89
wood:                          # short, rounded marimba transient
    .long 304, 13440, 2, 0
    .float 1, 2.001, 3.999, 9.92
    .float .942, .167, .295, .058
    .float .942, .165, .310, .057
    .float 5.2, 8.6, 13.4, 28
    .float .986, 5.32, 6.78, 13.4
    .float .075, .124, .059, .030
    .float .093, .118, .068, .021
    .float 7.4, 26, 31, 49
reed:                          # sing softly after the attack
    .long 1520, 37536, 2, 0
    .float 1, .9984, 2.0002, 3.003
    .float .631, .308, .280, .051
    .float .717, .222, .241, .078
    .float 1.07, 1.45, 2.19, 3.19
    .float .9998, 4.026, 6.025, 8.056
    .float .183, .087, .092, .047
    .float .214, .112, .050, .081
    .float 2.72, 6.0, 8.3, 9.2
dust:                          # distant, high and light
    .long 5202, 27840, 2, 0
    .float 1, 1.0023, 2.008, 2.982
    .float .716, .160, .170, .055
    .float .440, .496, .120, .025
    .float 1.09, 1.32, 1.88, 4.35
    .float 4.018, 4.033, 6.005, 8.172
    .float .120, .031, .027, .012
    .float .030, .109, .020, .016
    .float 3.3, 4, 5.3, 8
marker:                        # five observations on two tuned metal bars
    .long 732, 50000, 3, 0
    .float 1, 1.0005, 2.006, 2.991
    .float .589, .280, .239, .072
    .float .454, .438, .196, .102
    .float .71, 1.02, 1.48, 1.63
    .float 3.997, 4.024, 6.073, 8.04
    .float .154, .082, .067, .039
    .float .110, .115, .094, .034
    .float 2.77, 3.04, 4.42, 5.7
    .float 2.781, 5.968, 9.776, 10.027
    .float .057, .042, .027, .010
    .float .051, .040, .015, .026
    .float 7.8, 11, 12, 15

winds:
    .long 0, 6*rate, 3*rate
    .float .006
    .long 8*rate, 6*rate, 4*rate
    .float .008
    .long 15*rate, 6*rate, 4*rate
    .float .012
    .long 22*rate, 4*rate, 5*rate
    .float .010
    .long 28*rate, 6*rate, 2*rate
    .float .010
    .long 34*rate, 4*rate, 4*rate
    .float .013
    .long 39*rate, 3*rate, 5*rate
    .float .008
    .long 0,0,0,0
