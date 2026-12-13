# UMBRA  /  Schwarzschild camera
#
# GNU as, Intel syntax, scalar SSE. No imports. Length unit is R_s = 2GM/c^2.
# setup(time, elevation, roll, zoom) configures one camera. pixel(x,y) returns
# 0xffBBGGRR. One scratch bank per instance, so call serially within a worker.
# Parameters and all intermediates are binary32 unless otherwise indicated.

.intel_syntax noprefix
.section .rodata
zero:       .float 0
one:        .float 1
two:        .float 2
three:      .float 3
four:       .float 4
half:       .float 0.5
quarter:    .float 0.25
negative:   .float -1
degrees:    .float 0.01745329252
tau:        .float 6.28318530718
inv_tau:    .float 0.15915494309
pi:         .float 3.141592654
step:       .float 0.09817477042    # h = pi/32
inv_step:   .float 10.18591636
half_orbit: .float 32
init1:         .float 0.09801714033
init2:         .float 0.00001159341513
init3:         .float 7.848401967e-10
c0:         .float 0.00002322413708
c1:         .float -0.009630544169
c2:         .float 0.01439936798
c3:         .float 0.00005806034269
extent:     .float 6.95
min_b:      .float 0.001
outer:      .float 0.05555555556   # 1/18
inner:      .float 0.33333333333   # 1/3
tiny:       .float 0.0000001
.data
clock:         .float 0
sin_e:         .float 0
cos_e:         .float 0
sin_r:         .float 0
cos_r:         .float 0
frame:         .float 0
dir_x:            .float 0
dir_y:            .float 0
next_node:     .float 0
node_parity:   .float 0
transmission:  .float 0
red:           .float 0
green:         .float 0
blue:          .float 0
probe_b:       .float 0
probe_peak:    .float 0
probe_angle:   .float 0
probe_hits:    .long 0
probe_end:     .long 0            # 0 limit, 1 horizon, 2 infinity
probe_limit:   .long 192          # lower to stop after N steps for inspection
probe_u:       .float 0           # inverse radius at that early stop

.text
.globl setup
setup:
    movss [rip+clock], xmm0
    movss xmm0, [rip+extent]
    divss xmm0, xmm3
    movss [rip+frame], xmm0
    movss xmm9, xmm2
    movss xmm0, xmm1
    mulss xmm0, [rip+degrees]
    call sincos
    movss [rip+sin_e], xmm0
    movss [rip+cos_e], xmm1
    movss xmm0, xmm9
    mulss xmm0, [rip+degrees]
    call sincos
    movss [rip+sin_r], xmm0
    movss [rip+cos_r], xmm1
    ret

.globl pixel
pixel:
    xorps xmm2, xmm2
    movss [rip+red], xmm2
    movss [rip+green], xmm2
    movss [rip+blue], xmm2
    movss [rip+probe_peak], xmm2
    xor eax, eax
    mov [rip+probe_hits], eax
    mov [rip+probe_end], eax
    movss xmm2, [rip+one]
    movss [rip+transmission], xmm2
    movss [rip+node_parity], xmm2

    # Form orthographic impact parameter b and unit screen direction d.
    movss xmm2, xmm0
    mulss xmm2, xmm0
    movss xmm3, xmm1
    mulss xmm3, xmm1
    addss xmm2, xmm3
    sqrtss xmm2, xmm2
    movss xmm3, xmm2
    mulss xmm3, [rip+frame]
    movss [rip+probe_b], xmm3
    maxss xmm2, [rip+tiny]
    divss xmm0, xmm2
    divss xmm1, xmm2
    movss xmm2, xmm0
    mulss xmm2, [rip+cos_r]
    movss xmm3, xmm1
    mulss xmm3, [rip+sin_r]
    subss xmm2, xmm3
    movss [rip+dir_x], xmm2
    mulss xmm0, [rip+sin_r]
    mulss xmm1, [rip+cos_r]
    addss xmm0, xmm1
    movss [rip+dir_y], xmm0

    # In a spherical metric each photon stays in a plane. Its disk crossings
    # are exactly pi apart. The first solves sin(e)cos(p)+dir_y cos(e)sin(p)=0.
    mulss xmm0, [rip+cos_e]
    movss xmm1, [rip+sin_e]
    call node
    mulss xmm0, [rip+inv_step]
    movss [rip+next_node], xmm0

    # u = 1/r, p = azimuth. At infinity u(0)=0, u'(0)=k=1/b.
    # Seed du = u(h)-u(0) through order h^7. The central ray is radial.
    movss xmm0, [rip+probe_b]
    maxss xmm0, [rip+min_b]
    movss xmm1, [rip+one]
    divss xmm1, xmm0
    movss xmm10, [rip+init3]
    mulss xmm10, xmm1
    addss xmm10, [rip+init2]
    mulss xmm10, xmm1
    addss xmm10, [rip+init1]
    mulss xmm10, xmm1
    mulss xmm1, xmm1
    mulss xmm1, [rip+c0]
    movss xmm11, xmm1
    xorps xmm9, xmm9
    xorps xmm12, xmm12
    xorps xmm13, xmm13
    movss xmm14, [rip+next_node]
    movss xmm15, [rip+one]
    xor r11d, r11d

    # Resident state: u, du, c0*k^2, step index, peak u, next node, 1.
    # A centered fourth-order recurrence replaces a four-stage integrator.
    # The inner loop uses u''=1.5u^2-u and u'^2=k^2-u^2+u^3 to eliminate
    # all derivatives from h^2 u'' + h^4 u''''/12. See docs/optics.md.
.Lloop_ray:
    addss xmm9, xmm10
    addss xmm12, xmm15
    maxss xmm13, xmm9
    add r11d, 1
    ucomiss xmm12, xmm14
    jb .Ladvance
    # Quadratic interpolation at the plane, t steps before this sample.
    movss xmm0, xmm12
    subss xmm0, xmm14
    movss xmm1, xmm0
    mulss xmm1, xmm10
    movss xmm2, xmm9
    subss xmm2, xmm1
    movss xmm1, xmm0
    subss xmm1, xmm15
    mulss xmm1, xmm0
    mulss xmm1, [rip+curve]
    movss xmm0, xmm2
    mulss xmm0, [rip+three]
    subss xmm0, [rip+two]
    mulss xmm0, xmm2
    mulss xmm0, xmm1
    addss xmm0, xmm2
    ucomiss xmm0, [rip+outer]
    jbe .Lmiss
    ucomiss xmm0, [rip+inner]
    jae .Lmiss
    call disk
    mov eax, [rip+probe_hits]
    add eax, 1
    mov [rip+probe_hits], eax
.Lmiss:
    addss xmm14, [rip+half_orbit]
    movss xmm0, [rip+node_parity]
    mulss xmm0, [rip+negative]
    movss [rip+node_parity], xmm0
.Ladvance:
    ucomiss xmm9, xmm15
    jae .Lcapture
    ucomiss xmm9, [rip+zero]
    jbe .Lescape
    movss xmm0, [rip+c3]
    mulss xmm0, xmm9
    addss xmm0, [rip+c2]
    mulss xmm0, xmm9
    addss xmm0, [rip+c1]
    mulss xmm0, xmm9
    addss xmm0, xmm11
    addss xmm10, xmm0
    cmp r11d, [rip+probe_limit]
    jl .Lloop_ray
    movss [rip+probe_u], xmm9
    jmp .Lfinish
.Lcapture:
    mov eax, 1
    mov [rip+probe_end], eax
    movss xmm13, xmm15
    subss xmm9, xmm15
    divss xmm9, xmm10
    subss xmm12, xmm9
    jmp .Lfinish
.Lescape:
    mov eax, 2
    mov [rip+probe_end], eax
    divss xmm9, xmm10
    subss xmm12, xmm9
    movss xmm0, xmm12
    mulss xmm0, [rip+step]
    call sky
.Lfinish:
    mulss xmm12, [rip+step]
    movss [rip+probe_angle], xmm12
    movss [rip+probe_peak], xmm13
    call expose
    ret

.section .rodata
curve:  .float 0.002409571387  # h^2 / 4
a1:     .float 0.9998660
a3:     .float -0.3302995
a5:     .float 0.1801410
a7:     .float -0.0851330
a9:     .float 0.0208351

.text
# atan2(y,-x), y>0, by half-angle reduction to an odd atan polynomial.
node:
    movss xmm2, xmm0
    mulss xmm2, xmm2
    movss xmm3, xmm1
    mulss xmm3, xmm3
    addss xmm2, xmm3
    sqrtss xmm2, xmm2
    movss xmm3, xmm0
    mulss xmm3, [rip+negative]
    maxss xmm3, xmm0
    addss xmm2, xmm3
    divss xmm1, xmm2
    movss xmm2, xmm1
    mulss xmm2, xmm2
    movss xmm3, [rip+a9]
    mulss xmm3, xmm2
    addss xmm3, [rip+a7]
    mulss xmm3, xmm2
    addss xmm3, [rip+a5]
    mulss xmm3, xmm2
    addss xmm3, [rip+a3]
    mulss xmm3, xmm2
    addss xmm3, [rip+a1]
    mulss xmm3, xmm1
    addss xmm3, xmm3
    ucomiss xmm0, [rip+zero]
    jbe .Lnear
    movss xmm0, [rip+pi]
    subss xmm0, xmm3
    ret
.Lnear:
    movss xmm0, xmm3
    ret

.section .rodata
s13: .float 1.6059044e-10
s11: .float -2.5052108e-8
s9:  .float 2.75573192e-6
s7:  .float -0.0001984126984
s5:  .float 0.00833333333
s3:  .float -0.16666666667
t14: .float -1.14707456e-11
t12: .float 2.0876757e-9
t10: .float -2.75573192e-7
t8:  .float 0.0000248015873
t6:  .float -0.001388888889
t4:  .float 0.04166666667
t2:  .float -0.5
.text
# radians -> sin, cos. Range reduction is symmetric around zero.
sincos:
    movss xmm1, xmm0
    mulss xmm1, [rip+inv_tau]
    movss xmm2, [rip+half]
    ucomiss xmm1, [rip+zero]
    jae .Lround
    mulss xmm2, [rip+negative]
.Lround:
    addss xmm1, xmm2
    cvttss2si eax, xmm1
    cvtsi2ss xmm1, eax
    mulss xmm1, [rip+tau]
    subss xmm0, xmm1
    movss xmm2, xmm0
    mulss xmm2, xmm2
    movss xmm1, [rip+t14]
    movss xmm3, [rip+s13]
    mulss xmm1, xmm2
    mulss xmm3, xmm2
    addss xmm1, [rip+t12]
    addss xmm3, [rip+s11]
    mulss xmm1, xmm2
    mulss xmm3, xmm2
    addss xmm1, [rip+t10]
    addss xmm3, [rip+s9]
    mulss xmm1, xmm2
    mulss xmm3, xmm2
    addss xmm1, [rip+t8]
    addss xmm3, [rip+s7]
    mulss xmm1, xmm2
    mulss xmm3, xmm2
    addss xmm1, [rip+t6]
    addss xmm3, [rip+s5]
    mulss xmm1, xmm2
    mulss xmm3, xmm2
    addss xmm1, [rip+t4]
    addss xmm3, [rip+s3]
    mulss xmm1, xmm2
    mulss xmm3, xmm2
    addss xmm1, [rip+t2]
    addss xmm3, [rip+one]
    mulss xmm1, xmm2
    mulss xmm0, xmm3
    addss xmm1, [rip+one]
    ret

# -------------------------------------------------------------------------
# Film stock. Coherent two-dimensional noise in sheared, co-rotating
# coordinates produces the fine structure. There are no images to sample.
.section .rodata
bias:      .float 128
inv_hash:  .float 4.656612873e-10
.text
# Signed value noise in [-1,1]. Domain is translated to positive cells.
# Clobbers xmm0..5 and integer temporaries except r11d.
noise:
    addss xmm0, [rip+bias]
    addss xmm1, [rip+bias]
    cvttss2si ecx, xmm0
    cvttss2si edx, xmm1
    cvtsi2ss xmm2, ecx
    cvtsi2ss xmm3, edx
    subss xmm0, xmm2
    subss xmm1, xmm3
    movss xmm2, [rip+three]
    movss xmm3, xmm2
    subss xmm2, xmm0
    subss xmm3, xmm1
    subss xmm2, xmm0
    subss xmm3, xmm1
    mulss xmm0, xmm0
    mulss xmm1, xmm1
    mulss xmm0, xmm2
    mulss xmm1, xmm3
    imul ecx, 0x1f123bb5
    imul edx, 0x05491333
    add ecx, edx
    mov eax, ecx
    call mix
    cvtsi2ss xmm2, eax
    add ecx, 0x1f123bb5
    mov eax, ecx
    call mix
    cvtsi2ss xmm3, eax
    add ecx, 0x05491333
    mov eax, ecx
    call mix
    cvtsi2ss xmm5, eax
    sub ecx, 0x1f123bb5
    mov eax, ecx
    call mix
    cvtsi2ss xmm4, eax
    subss xmm3, xmm2
    subss xmm5, xmm4
    mulss xmm3, xmm0
    mulss xmm5, xmm0
    addss xmm2, xmm3
    addss xmm4, xmm5
    subss xmm4, xmm2
    mulss xmm4, xmm1
    addss xmm2, xmm4
    mulss xmm2, [rip+inv_hash]
    movss xmm0, xmm2
    ret

mix:
    mov edx, eax
    shr edx, 16
    xor eax, edx
    imul eax, 0x7feb352d
    mov edx, eax
    shr edx, 15
    xor eax, edx
    imul eax, 0x846ca68b
    mov edx, eax
    shr edx, 16
    xor eax, edx
    ret

.section .rodata
orb_rate:   .float -4.2
spiral:     .float 0.78
medium:     .float 0.34
fine:       .float 0.26
grain:      .float 0.18
turb:       .float 0.44
stretch:    .float 2.85
octave:     .float 2.117
fade_in:    .float 5
fade_out:   .float 18
haze:       .float 0.18
opaque:     .float 0.72
doppler:    .float 0.7071067812
rel:        .float 1.5
intensity:  .float 166
warm:       .float 0.45
cool:       .float 0.15
.data
radius:   .float 0
inv_rad:  .float 0
speed:    .float 0
.text

# At each node the azimuth on the disk is proportional to (dir_x sin e, dir_y).
# A half-turn swaps sides. Rotate this vector at a rate proportional to r^-1.5.
disk:
    movss [rip+inv_rad], xmm0
    movss xmm1, [rip+one]
    divss xmm1, xmm0
    movss [rip+radius], xmm1
    sqrtss xmm2, xmm0
    mulss xmm0, xmm2
    movss [rip+speed], xmm0
    mulss xmm0, [rip+clock]
    mulss xmm0, [rip+orb_rate]
    mulss xmm1, [rip+spiral]
    addss xmm0, xmm1
    call sincos
    movss xmm2, [rip+dir_x]
    mulss xmm2, [rip+sin_e]
    movss xmm3, [rip+dir_y]
    movss xmm4, xmm2
    mulss xmm4, xmm2
    movss xmm5, xmm3
    mulss xmm5, xmm3
    addss xmm4, xmm5
    maxss xmm4, [rip+tiny]
    sqrtss xmm4, xmm4
    movss xmm5, [rip+node_parity]
    divss xmm5, xmm4
    mulss xmm2, xmm5
    mulss xmm3, xmm5
    movss xmm6, xmm2
    mulss xmm6, xmm1
    movss xmm7, xmm3
    mulss xmm7, xmm0
    subss xmm6, xmm7
    mulss xmm3, xmm1
    mulss xmm2, xmm0
    addss xmm3, xmm2
    movss xmm7, xmm3

    # Low-frequency distortion followed by five octaves of radial filaments.
    movss xmm0, [rip+radius]
    addss xmm0, xmm6
    movss xmm1, xmm7
    mulss xmm1, [rip+three]
    call noise
    mulss xmm0, [rip+turb]
    mulss xmm6, [rip+quarter]
    addss xmm6, xmm0
    addss xmm6, [rip+radius]
    mulss xmm6, [rip+stretch]
    mulss xmm7, [rip+rel]
    movss xmm0, xmm6
    movss xmm1, xmm7
    call noise
    movss xmm8, xmm0
    mulss xmm8, [rip+half]
    mulss xmm6, [rip+octave]
    mulss xmm7, [rip+octave]
    movss xmm0, xmm6
    movss xmm1, xmm7
    call noise
    mulss xmm0, [rip+medium]
    addss xmm8, xmm0
    mulss xmm6, [rip+octave]
    mulss xmm7, [rip+octave]
    movss xmm0, xmm6
    movss xmm1, xmm7
    call noise
    mulss xmm0, [rip+fine]
    addss xmm8, xmm0
    mulss xmm6, [rip+octave]
    mulss xmm7, [rip+octave]
    movss xmm0, xmm6
    movss xmm1, xmm7
    call noise
    mulss xmm0, [rip+grain]
    addss xmm8, xmm0
    mulss xmm6, [rip+octave]
    mulss xmm7, [rip+octave]
    movss xmm0, xmm6
    movss xmm1, xmm7
    call noise
    mulss xmm0, [rip+haze]
    addss xmm8, xmm0
    addss xmm8, [rip+one]
    maxss xmm8, [rip+zero]
    mulss xmm8, xmm8
    mulss xmm8, xmm8
    addss xmm8, [rip+haze]

    # Smooth inner / outer rims. Photons can collect several disk images.
    movss xmm0, [rip+radius]
    movss xmm1, [rip+fade_out]
    subss xmm1, xmm0
    mulss xmm1, [rip+haze]
    subss xmm0, [rip+three]
    mulss xmm0, [rip+fade_in]
    minss xmm0, [rip+one]
    minss xmm1, [rip+one]
    mulss xmm1, xmm1
    mulss xmm0, xmm1
    mulss xmm8, xmm0
    mulss xmm8, [rip+transmission]
    mulss xmm0, [rip+opaque]
    movss xmm1, [rip+one]
    subss xmm1, xmm0
    mulss xmm1, [rip+transmission]
    movss [rip+transmission], xmm1

    # Frequency ratio for circular orbits, with a stylized emission curve.
    # g = sqrt(1 - 1.5/r) / (1 + b dir_x cos(e) / sqrt(2 r^3)).
    movss xmm0, [rip+inv_rad]
    mulss xmm8, xmm0
    mulss xmm8, xmm0
    mulss xmm8, xmm0
    mulss xmm8, [rip+intensity]
    mulss xmm0, [rip+rel]
    movss xmm1, [rip+one]
    subss xmm1, xmm0
    sqrtss xmm1, xmm1
    movss xmm2, [rip+probe_b]
    mulss xmm2, [rip+dir_x]
    mulss xmm2, [rip+cos_e]
    mulss xmm2, [rip+speed]
    mulss xmm2, [rip+doppler]
    addss xmm2, [rip+one]
    divss xmm1, xmm2
    mulss xmm8, xmm1
    mulss xmm8, xmm1
    movss xmm0, xmm8
    addss xmm0, [rip+red]
    movss [rip+red], xmm0
    mulss xmm8, xmm1
    movss xmm0, xmm8
    mulss xmm0, [rip+warm]
    addss xmm0, [rip+green]
    movss [rip+green], xmm0
    mulss xmm8, xmm1
    mulss xmm8, [rip+cool]
    addss xmm8, [rip+blue]
    movss [rip+blue], xmm8
    ret

# -------------------------------------------------------------------------
# Distant field. The direction of escape determines the sky sample.
.section .rodata
sky_size:   .float 6.6
nebula:     .float 0.029
sky_floor:  .float 0.023
star_zoom:  .float 109
star_zoom2: .float 297
star_size:  .float 0.008
star_soft:  .float 0.010
starglow:   .float 0.57
spectral:   .float 0.61
stardust:   .float 0.74
.text
sky:
    call sincos
    movss xmm6, xmm0
    movss xmm7, xmm0
    mulss xmm6, [rip+dir_x]
    mulss xmm7, [rip+dir_y]
    mulss xmm1, [rip+quarter]
    addss xmm6, xmm1
    subss xmm7, xmm1
    movss xmm0, xmm6
    movss xmm1, xmm7
    mulss xmm0, [rip+sky_size]
    mulss xmm1, [rip+sky_size]
    call noise
    addss xmm0, [rip+one]
    movss xmm8, xmm0
    movss xmm0, xmm6
    movss xmm1, xmm7
    mulss xmm0, [rip+half_orbit]
    mulss xmm1, [rip+half_orbit]
    call noise
    mulss xmm0, [rip+medium]
    addss xmm8, xmm0
    mulss xmm8, xmm8
    mulss xmm8, [rip+nebula]
    addss xmm8, [rip+sky_floor]
    movss xmm0, xmm6
    movss xmm1, xmm7
    mulss xmm0, [rip+star_zoom]
    mulss xmm1, [rip+star_zoom]
    call stars
    addss xmm8, xmm0
    movss xmm0, xmm6
    movss xmm1, xmm7
    mulss xmm0, [rip+star_zoom2]
    mulss xmm1, [rip+star_zoom2]
    call stars
    mulss xmm0, [rip+grain]
    addss xmm8, xmm0
    mulss xmm8, [rip+transmission]
    movss xmm0, xmm8
    mulss xmm0, [rip+spectral]
    addss xmm0, [rip+red]
    movss [rip+red], xmm0
    movss xmm0, xmm8
    mulss xmm0, [rip+stardust]
    addss xmm0, [rip+green]
    movss [rip+green], xmm0
    addss xmm8, [rip+blue]
    movss [rip+blue], xmm8
    ret

.section .rodata
sky_bias: .float 512
jitter: .float 0.0025
.text
stars:
    addss xmm0, [rip+sky_bias]
    addss xmm1, [rip+sky_bias]
    cvttss2si eax, xmm0
    cvttss2si ecx, xmm1
    cvtsi2ss xmm2, eax
    cvtsi2ss xmm3, ecx
    imul eax, 0x1f123bb5
    imul ecx, 0x05491333
    add eax, ecx
    call mix
    cmp eax, 0x70000000
    jl .Lempty
    subss xmm0, xmm2
    subss xmm1, xmm3
    subss xmm0, [rip+grain]
    subss xmm1, [rip+grain]
    mov ecx, eax
    and ecx, 255
    cvtsi2ss xmm2, ecx
    mulss xmm2, [rip+jitter]
    subss xmm0, xmm2
    shr eax, 8
    mov ecx, eax
    and ecx, 255
    cvtsi2ss xmm2, ecx
    mulss xmm2, [rip+jitter]
    subss xmm1, xmm2
    mulss xmm0, xmm0
    mulss xmm1, xmm1
    addss xmm0, xmm1
    addss xmm0, [rip+star_size]
    movss xmm1, [rip+star_soft]
    divss xmm1, xmm0
    mulss xmm1, xmm1
    shr eax, 16
    and eax, 15
    cvtsi2ss xmm0, eax
    mulss xmm0, [rip+grain]
    mulss xmm0, xmm0
    mulss xmm0, xmm1
    ret
.Lempty:
    xorps xmm0, xmm0
    ret

.section .rodata
white:     .float 255.99
ring:      .float 2.59807621
glare:     .float 0.00054
glare_min: .float 0.000050
.text
# Narrow optical bloom around the critical orbit, then a soft film shoulder.
expose:
    movss xmm0, [rip+probe_b]
    subss xmm0, [rip+ring]
    mulss xmm0, xmm0
    addss xmm0, [rip+glare_min]
    movss xmm1, [rip+glare]
    divss xmm1, xmm0
    movss xmm0, [rip+red]
    addss xmm0, xmm1
    mulss xmm1, [rip+stardust]
    movss xmm2, [rip+green]
    addss xmm2, xmm1
    mulss xmm1, [rip+half]
    addss xmm1, [rip+blue]
    movss xmm3, xmm0
    movss xmm4, xmm2
    movss xmm5, xmm1
    addss xmm3, [rip+one]
    addss xmm4, [rip+one]
    addss xmm5, [rip+one]
    divss xmm0, xmm3
    divss xmm2, xmm4
    divss xmm1, xmm5
    mulss xmm0, [rip+white]
    mulss xmm2, [rip+white]
    mulss xmm1, [rip+white]
    cvttss2si eax, xmm0
    cvttss2si edx, xmm2
    cvttss2si ecx, xmm1
    shl edx, 8
    shl ecx, 16
    or eax, edx
    or eax, ecx
    or eax, 0xff000000
    ret

.section .note.GNU-stack,"",@progbits
