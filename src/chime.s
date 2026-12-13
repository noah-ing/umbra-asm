# UMBRA  /  AA DORADUS  /  two clocks
#
# 40 s of signed stereo PCM, 48,000 frames/s, 16-bit little-endian.
# Linux on x86-64, GNU as. No sound files, libraries or random seed.
#   as --64 -o chime.o src/chime.s && ld -s -o chime chime.o
#   ./chime > chime.s16le
#
# One pair of bells portrays the two stars. Their first separation
# uses the median primary timing residual from tests/contact.py.
# Map an orbit of 0.2615397323 d to 8 film seconds, so a 114.37 min
# offset becomes 116,612 stereo frames. Close the gap by ear after
# that. The two strikes finally share pitch and sample at 24 s.
#
# Transpose the orbital frequency up 23 octaves to 371.226083 Hz.
# All notes are ratios of this pitch. Panning, timbres, later gaps
# and harmony are artistic choices. The score measures no new times.

.intel_syntax noprefix
.equ hz,      48000
.equ frames,  40*hz
.equ period,  2615397323             # units of 1e-10 day
.equ denom,   1440*period
.equ gap,     (11437*100000000*8*hz+denom/2)/denom
.equ octave,  1<<23

# An event holds start, length, patch, frequency numerator and
# denominator, level and pan. Input time and duration in milliseconds.
.macro key patch, at, length, num, den, level, pan=0, delay=0
    .set .Lt\@, (\at)*48+(\delay)
    .if .Lt\@ < 0 || (\length) < 1 || .Lt\@+48*(\length) > frames
        .error "Note outside the film"
    .endif
    .long .Lt\@, (\length)*48, \patch, \num, \den
    .float \level, \pan
.endm

.section .rodata
score:
#       patch     ms   length   ratio    gain     pan     extra frames
    key bronze,  1000,  8500,    1, 1,   .099,  -.63
    key silver,  1000,  7400,    3, 2,   .091,   .63,    gap
    key bronze,  9000,  8800,    9, 8,   .103,  -.44
    key silver,  9000,  7700,    4, 3,   .098,   .44,   (gap+1)/2
    key bronze, 17000,  6700,    6, 5,   .097,  -.20
    key silver, 17000,  6600, 1203,1000, .085,   .20,   (gap+8)/16
    key bronze, 24000, 10000,    3, 2,   .074
    key silver, 24000, 10000,    3, 2,   .064

# A pedal, then the major seventh underneath the second bell.
    key bass,       0,  5000,    1, 8,   .073
    key bow,        0,  5650,    3, 8,   .041,   .15
    key bow,      200,  7400,    1, 2,   .036,  -.24
    key bow,     1160,  7350,    3, 5,   .027,   .29
    key bass,    3280,  5600,    1, 5,   .076
    key bow,     3500,  5660,    2, 5,   .041,   .12
    key bow,     4030,  5660,    8, 9,   .019,  -.30
    key bow,     4440,  4390,    3, 4,   .027,   .12
    key felt,    4800,  3300,    4, 3,   .027,  -.23
    key felt,    5450,  3200,    6, 5,   .038,   .18
    key felt,    6510,  3600,    3, 4,   .041,  -.12
    key felt,    7480,  2500,    1, 2,   .028,   .06

# Contrary motion, first in the low strings, then in the upper voices.
    key bass,    7270,  5360,    2, 9,   .081
    key bow,     7010,  6030,    1, 3,   .048,  -.25
    key bow,     7430,  5660,    4, 9,   .042,   .22
    key bow,     7910,  5320,    3, 4,   .029,   .07
    key bow,     8680,  5730,    1, 1,   .017,  -.28
    key felt,    8000,  3000,    1, 3,   .056,   .03
    key felt,    9640,  3200,    4, 9,   .045,   .28
    key felt,   10980,  2960,    2, 3,   .035,  -.22
    key bass,   11240,  5640,    1, 6,   .090
    key bow,    11170,  5160,    1, 2,   .051,  -.25
    key bow,    11550,  5580,    3, 5,   .047,   .25
    key bow,    12100,  5270,    4, 5,   .030,  -.13
    key bow,    13120,  6710,    3, 2,   .016,   .08
    key felt,   12000,  3500,    1, 3,   .058,  -.04
    key felt,   12750,  3200,    1, 2,   .039,   .22
    key felt,   13500,  3600,    4, 5,   .051,  -.19
    key felt,   14250,  3100,    3, 5,   .036,   .09
    key felt,   15000,  2800,    3, 4,   .031,  -.30

# The third pair leaves a slow beat at the center of the image.
    key bass,   15190,  5410,    3,20,   .089
    key bow,    14810,  5670,    3, 8,   .052,   .25
    key bow,    15250,  5150,    4, 9,   .042,  -.23
    key bow,    15920,  6080,    1, 1,   .039,  -.11
    key bow,    16310,  5550,    3, 4,   .031,   .21
    key felt,   16000,  4250,    3,10,   .072,  -.04
    key felt,   16750,  3100,    3, 8,   .043,  -.16
    key felt,   17500,  3700,    4, 9,   .054,   .25
    key felt,   18250,  3570,    1, 2,   .040,  -.17
    key felt,   19000,  3190,    3, 4,   .046,   .23
    key felt,   19500,  2900,    4, 5,   .027,  -.26

# Hold the ninth, tighten to a dominant, clear a space for the downbeat.
    key bass,   19100,  5000,    3,16,   .105
    key bow,    18870,  5010,    9,32,   .046,  -.21
    key bow,    19100,  4870,    2, 3,   .044,   .10
    key bow,    19480,  3170,    4, 5,   .031,  -.19
    key bow,    20010,  4130,    9, 8,   .019,   .24
    key bow,    20420,  3780,   15,16,   .033,  -.15
    key felt,   20000,  3790,    3, 8,   .084,   .05
    key felt,   20750,  3030,    9,16,   .051,  -.22
    key felt,   21500,  2350,    2, 3,   .055,   .14
    key felt,   22000,  1830,    3, 4,   .050,  -.18
    key felt,   22500,  1430,    9, 8,   .032,   .12
    key felt,   23000,  1100,   15,16,   .036,  -.15

# Shared attack on C sharp, D major ninth beneath it.
    key felt,   24000,  5000,    1, 5,   .113
    key felt,   24000,  3780,    1, 2,   .054,   .18
    key bass,   23600,  5580,    1,10,   .108
    key bow,    23160,  6350,    3,10,   .065,   .15
    key bow,    23370,  5920,    1, 2,   .063,  -.24
    key bow,    23610,  5890,    3, 4,   .045,   .19
    key bow,    23600,  5680,    8, 9,   .040,   .04
    key bow,    23900,  5260,    6, 5,   .031,  -.18
    key bow,    24180,  4600,    2, 1,   .014,   .21
    key felt,   25480,  4100,    6, 5,   .043,  -.21
    key felt,   26500,  4470,    1, 1,   .046,   .12
    key bass,   27150,  5750,    1, 9,   .102
    key bow,    26930,  5540,    1, 3,   .057,  -.15
    key bow,    27400,  5080,    4, 9,   .045,   .22
    key bow,    27360,  5540,    9,16,   .042,  -.17
    key bow,    27980,  5370,    1, 1,   .027,   .13
    key bow,    28180,  4550,    4, 3,   .021,  -.28
    key felt,   28000,  4510,    2, 9,   .086
    key felt,   29010,  3780,    2, 3,   .049,   .19
    key felt,   30020,  3640,    8, 9,   .045,  -.17
    key felt,   31040,  3270,    9, 8,   .037,   .22

# Settle on an open fifth. The last answer comes from both sides.
    key bass,   31100,  7210,    1, 8,   .087
    key bow,    30850,  6880,    3, 8,   .049,   .20
    key bow,    31250,  6440,    1, 2,   .046,  -.21
    key bow,    31540,  5020,    9,16,   .021,   .11
    key bow,    31910,  5800,    3, 4,   .031,  -.28
    key felt,   32000,  5820,    1, 4,   .085
    key felt,   33720,  4690,    3, 4,   .039,   .15
    key bronze, 35000,  4900,    1, 2,   .048
    key silver, 35000,  4900,    1, 1,   .027
    .long -1

# Each row of a patch is four modes. The first two integers are
# attack and release lengths in frames. Then frequency ratios, left
# and right gains and per-second decay constants, one vector apiece.
.macro timbre name, attack, release, groups
    .balign 16
    \name:
    .long \attack, \release, \groups, 0
.endm

timbre bronze, 242, 66100, 3
    .float 1, .9988, 2.015, 2.714
    .float .79, .13, .224, .054
    .float .74, .22, .194, .065
    .float .49, .63, .84, 1.86
    .float 1.0022, 3.009, 4.122, 5.402
    .float .153, .090, .039, .021
    .float .08, .105, .057, .019
    .float .91, 1.50, 2.22, 2.81
    .float 6.21, 7.991, 9.25, 13.77
    .float .029, .012, .016, .015
    .float .021, .021, .012, .017
    .float 4.91, 5.42, 10, 25

timbre silver, 320, 69900, 3
    .float 1, 1.0008, 2.0003, 2.351
    .float .72, .25, .176, .074
    .float .78, .12, .218, .044
    .float .42, .61, .74, 1.11
    .float .9975, 3.994, 4.007, 5.017
    .float .071, .117, .043, .049
    .float .192, .042, .102, .057
    .float .97, 1.21, 1.36, 2.41
    .float 6.539, 7.25, 8.155, 14.42
    .float .031, .018, .022, .016
    .float .033, .022, .015, .028
    .float 3.11, 4.92, 8.3, 15

timbre felt, 534, 42360, 3
    .float 1, 2.001, 3.004, 4.008
    .float .82, .30, .14, .048
    .float .82, .30, .14, .048
    .float 1.27, 1.51, 2.02, 2.9
    .float 1.003, 5.01, 6.016, 7.052
    .float .15, .036, .016, .011
    .float .06, .028, .011, .015
    .float 2, 3.5, 5.3, 7.2
    .float 8.121, 10.207, 11.23, 13.154
    .float .053, .039, .029, .032
    .float .046, .046, .047, .024
    .float 11, 19, 27, 44

timbre bass, 42000, 70800, 3
    .float 1, 2, 3.003, 4
    .float .68, .42, .252, .139
    .float .68, .42, .252, .139
    .float .045, .12, .165, .23
    .float 1.997, 2.0028, 3.998, 4.998
    .float .113, .040, .067, .012
    .float .040, .113, .027, .046
    .float .13, .13, .25, .34
    .float 4.005, 5.997, 8.004, 11.993
    .float .037, .072, .048, .014
    .float .061, .056, .038, .021
    .float .15, .24, .32, .44

timbre bow, 67400, 97200, 4
    .float .9986, 1.0015, .9947, 1.0049
    .float .412, .114, .259, .194
    .float .131, .381, .103, .369
    .float .032, .042, .057, .024
    .float 1.998, 2.006, 2.994, 3.007
    .float .214, .096, .105, .032
    .float .101, .229, .049, .097
    .float .053, .081, .137, .155
    .float 4.008, 5.005, 6.014, 7.991
    .float .073, .043, .035, .037
    .float .085, .038, .053, .024
    .float .17, .21, .31, .24
    .float 4.988, 7.985, 9.994, 12.003
    .float .031, .022, .014, .009
    .float .019, .030, .011, .017
    .float .17, .18, .27, .31

.macro fill name, value
    .balign 16
    \name: .float \value, \value, \value, \value
.endm
fill one,       1
fill three,     3
fill duration,  48000
fill wet,       .133
fill hp,        .017
fill lp,        .408
fill spread,    .65
fill unit8,     .3535533905932738
fill level,     1.75
fill pcm,       30720
.balign 16
advance:  .float 1,-1,1,-1
sign_1:   .long 0,0x80000000,0,0x80000000
sign_2:   .long 0,0,0x80000000,0x80000000
swapLR:   .long 0,0x80000000,0x80000000,0
loss_A:   .float .961, .9475, .9293, .9090
loss_B:   .float .8915, .8746, .8623, .8520
lift:     .long octave
days:     .long 86400
P:        .long period
scale:    .double 1.0e10
fade:     .float 153600
mx:       .long 0x9fc0

.bss
.balign 64
mix:      .skip frames*8               # float stereo, compressed in place
epsilon:  .skip 16
velocity: .skip 16
tails:    .skip 8*8192*4               # eight circular mono delay lines

.text
.globl _start
_start:
    ldmxcsr [rip+mx]
    lea r15, [rip+score]
    movaps xmm15, [rip+one]

.Levent:
    mov eax, [r15]
    test eax, eax
    js .Lroom
    mov r14d, [r15+8]
    lea r13, [r14+16]
    mov r12d, [r14+8]

    # Half an angular step at the pitch of the note. Keep it on the
    # x87 stack for the partials. P needs an unsigned 32-bit load.
    mov eax, [rip+P]
    push rax
    fldpi
    fimul dword ptr [rip+lift]
    fmul qword ptr [rip+scale]
    fild qword ptr [rsp]
    fdivp
    add rsp, 8
    fidiv dword ptr [rip+days]
    fidiv dword ptr [rip+duration_i]
    fimul dword ptr [r15+12]
    fidiv dword ptr [r15+16]

.Lgroup:
    xor eax, eax
.Ltune:
    fld st(0)
    fmul dword ptr [r13+rax]
    fsincos
    fstp dword ptr [velocity+rax]
    fadd st(0), st(0)
    fstp dword ptr [epsilon+rax]
    add eax, 4
    cmp eax, 16
    jne .Ltune

    # Four modes start at zero displacement. Half-step velocity and
    # epsilon = 2 sin(pi f / Fs) keep the resonators in tune.
    xorps xmm8, xmm8
    movaps xmm9, [rip+velocity]
    movaps xmm10, [rip+epsilon]
    movaps xmm0, [r13+48]
    divps xmm0, [rip+duration]
    movaps xmm11, xmm15
    subps xmm11, xmm0
    movaps xmm12, xmm15

    movss xmm0, [r15+24]
    shufps xmm0, xmm0, 0
    movss xmm1, [r15+20]
    shufps xmm1, xmm1, 0
    movaps xmm6, xmm15
    subps xmm6, xmm0
    mulps xmm6, xmm1
    mulps xmm6, [r13+16]
    movaps xmm7, xmm15
    addps xmm7, xmm0
    mulps xmm7, xmm1
    mulps xmm7, [r13+32]

    mov eax, [r15]
    lea rdi, [mix+rax*8]
    mov ecx, [r15+4]
    movq xmm0, [r14]
    cvtdq2ps xmm0, xmm0
    shufps xmm0, xmm0, 0x44
    movaps xmm5, xmm15
    divps xmm5, xmm0
    xorps xmm4, xmm4
    cvtsi2ss xmm4, ecx
    shufps xmm4, xmm4, 0x11

.Lsample:
    movaps xmm0, xmm9
    mulps xmm0, xmm10
    addps xmm8, xmm0
    movaps xmm0, xmm8
    mulps xmm0, xmm10
    subps xmm9, xmm0

    # Count attack and release in adjacent lanes. The smoothstep
    # envelope has zero slope where it joins the exponential tail.
    movaps xmm0, xmm4
    addps xmm4, [rip+advance]
    mulps xmm0, xmm5
    movaps xmm1, xmm0
    shufps xmm1, xmm1, 0xb1
    minps xmm0, xmm1
    minps xmm0, xmm15
    movaps xmm1, [rip+three]
    subps xmm1, xmm0
    subps xmm1, xmm0
    mulps xmm0, xmm0
    mulps xmm1, xmm0
    mulps xmm1, xmm12
    mulps xmm12, xmm11
    mulps xmm1, xmm8

    # Stereo dot products, reduced together.
    movaps xmm0, xmm1
    mulps xmm0, xmm6
    mulps xmm1, xmm7
    movaps xmm2, xmm0
    unpcklps xmm0, xmm1
    unpckhps xmm2, xmm1
    addps xmm0, xmm2
    movhlps xmm2, xmm0
    addps xmm0, xmm2
    movq xmm3, [rdi]
    addps xmm0, xmm3
    movq [rdi], xmm0
    add rdi, 8
    dec ecx
    jnz .Lsample

    add r13, 64
    dec r12d
    jnz .Lgroup
    fstp st(0)
    add r15, 28
    jmp .Levent

.section .rodata
duration_i: .long hz

# Indices run from 0 through 8191. Each line has its own prime delay.
.macro pick dst, line, n
    lea ebx, [rax-\n]
    and ebx, 8191
    movss \dst, [tails+\line*32768+rbx*4]
.endm
.macro gather dst, n, a, b, c, d
    pick \dst, \n, \a
    pick xmm0, (\n+1), \b
    unpcklps \dst, xmm0
    pick xmm1, (\n+2), \c
    pick xmm0, (\n+3), \d
    unpcklps xmm1, xmm0
    movlhps \dst, xmm1
.endm
.macro scatter src, n
    .irp i, 0,1,2,3
    movss [tails+(\n+\i)*32768+rax*4], \src
    shufps \src, \src, 0x39
    .endr
.endm
.macro butterfly bank, perm, mask
    movaps xmm0, \bank
    shufps xmm0, xmm0, \perm
    xorps \bank, [rip+\mask]
    addps \bank, xmm0
.endm

# A short all-pass stage for the stereo reverb send.
.macro diffuse delay
    .pushsection .bss
    .balign 16
.Lbuffer\@:
    .skip 8192*8
    .popsection
    lea ebx, [rax-\delay]
    and ebx, 8191
    movq xmm1, [.Lbuffer\@+rbx*8]
    movaps xmm2, xmm0
    mulps xmm2, [rip+spread]
    subps xmm1, xmm2
    movaps xmm2, xmm1
    mulps xmm2, [rip+spread]
    addps xmm0, xmm2
    movq [.Lbuffer\@+rax*8], xmm0
    movaps xmm0, xmm1
.endm

.text
.Lroom:
    lea rdi, [rip+mix]
    mov rsi, rdi
    mov ecx, frames
    xor eax, eax
    xorps xmm10, xmm10
    xorps xmm11, xmm11
    xorps xmm12, xmm12
.Lreflect:
    gather xmm8, 0, 1399, 1873, 2549, 3313
    gather xmm9, 4, 3989, 4657, 5147, 5563

    # Air loss. Higher frequencies decay fastest. The two banks of
    # four taps are also decoded directly into the stereo field.
    subps xmm8, xmm10
    subps xmm9, xmm11
    mulps xmm8, [rip+lp]
    mulps xmm9, [rip+lp]
    addps xmm10, xmm8
    addps xmm11, xmm9
    movaps xmm14, xmm10
    xorps xmm14, [rip+swapLR]
    subps xmm14, xmm11
    movhlps xmm0, xmm14
    addps xmm14, xmm0
    mulps xmm14, [rip+wet]

    # A normalized eight-point Hadamard matrix redistributes reflected
    # energy. Each butterfly leaves sums in one half and differences
    # in the other. The line losses approximate a five-second RT60.
    movaps xmm8, xmm10
    movaps xmm9, xmm11
    mulps xmm8, [rip+loss_A]
    mulps xmm9, [rip+loss_B]
    butterfly xmm8, 0xb1, sign_1
    butterfly xmm9, 0xb1, sign_1
    butterfly xmm8, 0x4e, sign_2
    butterfly xmm9, 0x4e, sign_2
    movaps xmm0, xmm8
    addps xmm8, xmm9
    subps xmm0, xmm9
    movaps xmm9, xmm0
    mulps xmm8, [rip+unit8]
    mulps xmm9, [rip+unit8]

    # Keep the lowest bass close. Scatter the rest into the room.
    movq xmm13, [rsi]
    movaps xmm0, xmm13
    subps xmm0, xmm12
    movaps xmm1, xmm0
    mulps xmm1, [rip+hp]
    addps xmm12, xmm1
    diffuse 379
    diffuse 683
    diffuse 971
    movlhps xmm0, xmm0
    addps xmm8, xmm0
    shufps xmm0, xmm0, 0xb1
    xorps xmm0, [rip+swapLR]
    addps xmm9, xmm0
    scatter xmm8, 0
    scatter xmm9, 4
    inc eax
    and eax, 8191

    # Soft saturation x/(1+x^4)^(1/4), then a smooth fade to silence.
    addps xmm13, xmm14
    mulps xmm13, [rip+level]
    movaps xmm0, xmm13
    mulps xmm0, xmm0
    mulps xmm0, xmm0
    addps xmm0, xmm15
    sqrtps xmm0, xmm0
    sqrtps xmm0, xmm0
    divps xmm13, xmm0
    cvtsi2ss xmm0, ecx
    divss xmm0, [rip+fade]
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
    jnz .Lreflect

    lea rsi, [rip+mix]
    mov edx, frames*4
.Lwrite:
    mov eax, 1
    mov edi, 1
    syscall
    cmp rax, -4
    je .Lwrite
    test rax, rax
    jle .Lfailed
    add rsi, rax
    sub rdx, rax
    jnz .Lwrite
    xor edi, edi
    jmp .Lexit
.Lfailed:
    mov edi, 1
.Lexit:
    mov eax, 60
    syscall
.section .note.GNU-stack,"",@progbits
