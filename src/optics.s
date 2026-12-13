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
# h=pi/32. Y is a smooth rescaling of inverse radius. Coefficients are
# folded from the orbit derivatives. See docs/optics.md.
init1:      .float 0.00141992293334
init2:      .float -2.52642029447e-7
init3:      .float 1.32528548924e-10
init4:      .float -1.04401180998e-13
forward1:   .float 0.0144864758201
forward2:   .float -4.37778912833e-5
forward3:   .float 2.34341651605e-7
forward4:   .float -1.84287254221e-9
inverse1:   .float 69.0299015728
inverse2:   .float 14.4001362353
inverse3:   .float 0.68688067894
orbit_b0:   .float -0.00963054665561
orbit_b1:   .float 3.40991814810e-7
orbit_c:    .float -5.05284074929e-7
horizon_y:  .float 0.0144429304276
ring_lo:    .float 1.0623551816e-7
critical_band2: .float 0.0016
kcrit:      .float 0.38490017946
orbit_q0:   .float 0.26794919243
orbit_decay: .float 0.90649046219
two_thirds: .float 0.66666666667
eighth:     .float 0.125
sixth:      .float 0.16666666667
radial:     .float 0.30
radial3:    .float 0.04166666667
radial5:    .float 0.00357142857
cap_curve:  .float 0.000034702647
cap_slope:  .float 0.00321276185
esc_slope:  .float 0.00160638092
extent:     .float 6.95
min_b:      .float 0.001
outer:      .float 0.05555555556   # 1/18
inner:      .float 0.33333333333   # 1/3
tiny:       .float 0.0000001
step2:      .float 0.009638285548
ln2:        .float 0.69314718056
seventh:    .float 0.14285714286
fifth:      .float 0.2
third:      .float 0.33333333333
.data
clock:         .float 0
sin_e:         .float 0
cos_e:         .float 0
sin_r:         .float 0
cos_r:         .float 0
frame:         .float 0
dir_x:            .float 0
dir_y:            .float 0
node_index:    .long 0
node_back:     .float 0
first_p:       .float 0
res_y:         .float 0
res_q:         .float 0
res_d:         .float 0
res_b:         .float 0
res_c:         .float 0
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
probe_layer:   .long 0            # 0 film, 1 shift, 2 direct, 3 higher, 4 sky
probe_delay:   .float 0           # first emission, time zero at radial infinity
probe_shift:   .float 0           # first emission frequency ratio
probe_radius:  .float 0           # first emission radius
probe_order:   .long 0            # plane index at first luminous crossing
probe_through: .float 1
lag:           .float 0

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
    movss [rip+probe_delay], xmm2
    movss [rip+probe_radius], xmm2
    movss [rip+probe_shift], xmm2
    xor eax, eax
    mov [rip+probe_hits], eax
    mov [rip+probe_end], eax
    mov [rip+probe_order], eax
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
    # Convert once to the containing step and fractional distance from it.
    # The next crossing is 32 steps later with the same fractional offset.
    cvttss2si r10d, xmm0
    cvtsi2ss xmm1, r10d
    ucomiss xmm0, xmm1
    je .Lwhole
    add r10d, 1
    cvtsi2ss xmm1, r10d
.Lwhole:
    subss xmm1, xmm0
    movss [rip+node_back], xmm1
    movss xmm2, [rip+one]
    subss xmm2, xmm1
    mulss xmm2, [rip+step]
    movss [rip+first_p], xmm2

    # Transform u=1/r into Y to carry a quadratic recurrence. The cubic
    # inverse is only needed at disk intersections, the turn and inspection.
    movss xmm0, [rip+probe_b]
    maxss xmm0, [rip+min_b]
    movss xmm1, [rip+one]
    divss xmm1, xmm0
    movss xmm12, xmm1
    mulss xmm12, [rip+step]
    movss xmm10, [rip+init4]
    mulss xmm10, xmm1
    addss xmm10, [rip+init3]
    mulss xmm10, xmm1
    addss xmm10, [rip+init2]
    mulss xmm10, xmm1
    addss xmm10, [rip+init1]
    mulss xmm10, xmm1
    movss xmm11, xmm1
    mulss xmm11, xmm1
    movss xmm15, xmm11
    mulss xmm15, [rip+orbit_b1]
    addss xmm15, [rip+orbit_b0]
    mulss xmm11, [rip+orbit_c]
    xorps xmm9, xmm9
    xorps xmm13, xmm13
    xorps xmm14, xmm14
    xor r8d, r8d
    xor r9d, r9d
    xor r11d, r11d

    # Within 0.04 R_s of critical impact follow the difference from the
    # analytic separatrix. Otherwise roundoff in the initial slope would
    # be amplified exponentially while the ray circles the photon sphere.
    movss xmm2, [rip+ring]
    subss xmm2, xmm0
    addss xmm2, [rip+ring_lo]
    movss xmm3, xmm2
    mulss xmm3, xmm2
    ucomiss xmm3, [rip+critical_band2]
    ja .Lloop_ray
    call critical_init

    # xmm9..15 = Y, dY, C, hk, closest u, travel integral J, B.
    # r8d = past turn, r9d = critical, r10d = next node, r11d = n.
.Lloop_ray:
    cmp r9d, 0
    je .Lregular
    call critical_step
    jmp .Ltime_step
.Lregular:
    addss xmm9, xmm10
.Ltime_step:
    add r11d, 1
    # Secant slope of the inverse Y -> u, through the quadratic term.
    movss xmm0, xmm9
    addss xmm0, xmm9
    subss xmm0, xmm10
    mulss xmm0, [rip+inverse2]
    addss xmm0, [rip+inverse1]
    mulss xmm0, xmm10
    xorps xmm1, xmm1
    subss xmm1, xmm0
    maxss xmm1, xmm0
    addss xmm1, xmm12
    movss xmm6, [rip+step2]
    divss xmm6, xmm1
    addss xmm14, xmm6
    # A sign change in dY brackets the turn. Refine it once, before
    # restoring any outgoing photon time in disk.
    cmp r8d, 0
    jne .Lnode_test
    ucomiss xmm10, [rip+zero]
    jae .Lnode_test
    call turn
    mov r8d, 1
.Lnode_test:
    cmp r11d, r10d
    jne .Ladvance
    call intersection
    ucomiss xmm0, [rip+outer]
    jbe .Lmiss
    ucomiss xmm0, [rip+inner]
    jae .Lmiss
    mov eax, r10d
    sub eax, 1
    shr eax, 5
    mov [rip+node_index], eax
    maxss xmm13, xmm0
    movss xmm8, xmm14
    mulss xmm6, [rip+node_back]
    subss xmm8, xmm6
    call disk
    mov eax, [rip+probe_hits]
    add eax, 1
    mov [rip+probe_hits], eax
.Lmiss:
    add r10d, 32
    movss xmm0, [rip+node_parity]
    mulss xmm0, [rip+negative]
    movss [rip+node_parity], xmm0
.Ladvance:
    ucomiss xmm9, [rip+horizon_y]
    jae .Lcapture
    ucomiss xmm9, [rip+zero]
    jbe .Lescape
    # dY += Y(Y+B)+C. Four arithmetic instructions update the difference.
    movss xmm0, xmm9
    addss xmm0, xmm15
    mulss xmm0, xmm9
    addss xmm0, xmm11
    addss xmm10, xmm0
    cmp r11d, [rip+probe_limit]
    jl .Lloop_ray
    movss xmm0, xmm9
    call recover
    movss [rip+probe_u], xmm0
    maxss xmm13, xmm0
    cvtsi2ss xmm12, r11d
    jmp .Lfinish

.Lcapture:
    mov eax, 1
    mov [rip+probe_end], eax
    movss xmm13, [rip+one]
    movss xmm0, [rip+probe_b]
    ucomiss xmm0, [rip+radial]
    jae .Lhorizon
    # Direct integral from u=0 to 1 for nearly radial rays. In particular
    # b=0 has exactly zero sweep even though the stepper floors its divisor.
    movss xmm1, xmm0
    mulss xmm1, xmm1
    movss xmm12, [rip+radial5]
    mulss xmm12, xmm1
    addss xmm12, [rip+radial3]
    mulss xmm12, xmm1
    addss xmm12, [rip+one]
    mulss xmm12, xmm0
    mulss xmm12, [rip+inv_step]
    jmp .Lfinish
.Lhorizon:
    # Secant root with curvature and slope corrections at u=1.
    subss xmm9, [rip+horizon_y]
    divss xmm9, xmm10
    movss xmm0, [rip+cap_curve]
    divss xmm0, xmm10
    movss xmm1, xmm9
    addss xmm1, xmm9
    subss xmm1, [rip+one]
    movss xmm2, xmm1
    mulss xmm1, xmm0
    addss xmm1, [rip+one]
    mulss xmm2, [rip+cap_slope]
    addss xmm2, xmm0
    mulss xmm2, xmm1
    movss xmm0, xmm9
    subss xmm0, [rip+one]
    mulss xmm0, xmm9
    mulss xmm0, xmm2
    addss xmm9, xmm0
    cvtsi2ss xmm12, r11d
    subss xmm12, xmm9
    jmp .Lfinish
.Lescape:
    mov eax, 2
    mov [rip+probe_end], eax
    # At infinity the leading secant error is cubic in step size.
    divss xmm9, xmm10
    movss xmm0, [rip+one]
    subss xmm0, xmm9
    movss xmm1, xmm9
    subss xmm1, xmm0
    mulss xmm0, xmm9
    mulss xmm1, [rip+esc_slope]
    mulss xmm0, xmm1
    addss xmm9, xmm0
    cvtsi2ss xmm12, r11d
    subss xmm12, xmm9
    movss xmm0, xmm12
    mulss xmm0, [rip+step]
    mov eax, [rip+probe_layer]
    cmp eax, 0
    jne .Lfinish
    call sky
.Lfinish:
    movss xmm0, [rip+transmission]
    movss [rip+probe_through], xmm0
    mulss xmm12, [rip+step]
    movss [rip+probe_angle], xmm12
    movss [rip+probe_peak], xmm13
    call expose
    ret

# Invert the radial change of variable, xmm0 = Y -> u.
recover:
    movss xmm1, [rip+inverse3]
    mulss xmm1, xmm0
    addss xmm1, [rip+inverse2]
    mulss xmm1, xmm0
    addss xmm1, [rip+inverse1]
    mulss xmm0, xmm1
    ret

# First descending step. Fit a parabola about the preceding sample.
turn:
    movss xmm0, xmm9
    subss xmm0, xmm10
    movss xmm1, xmm0
    addss xmm1, xmm15
    mulss xmm1, xmm0
    addss xmm1, xmm11
    movss xmm2, xmm1
    mulss xmm2, [rip+half]
    subss xmm2, xmm10
    mulss xmm2, xmm2
    addss xmm1, xmm1
    divss xmm2, xmm1
    subss xmm0, xmm2
    call recover
    movss xmm13, xmm0
    ret

# Interpolate the plane crossing. Evaluate curvature one third of the
# way from each endpoint toward the requested point for cubic accuracy.
intersection:
    cmp r11d, 1
    je .Lfirst_node
    movss xmm1, [rip+node_back]
    movss xmm0, xmm1
    mulss xmm0, xmm10
    movss xmm2, xmm9
    subss xmm2, xmm0
    addss xmm0, xmm10
    mulss xmm0, [rip+third]
    movss xmm3, xmm9
    subss xmm3, xmm0
    movss xmm0, xmm3
    addss xmm0, xmm15
    mulss xmm0, xmm3
    addss xmm0, xmm11
    movss xmm3, xmm1
    subss xmm1, [rip+one]
    mulss xmm1, xmm3
    mulss xmm1, [rip+half]
    mulss xmm0, xmm1
    addss xmm0, xmm2
    call recover
    ret
.Lfirst_node:
    # A direct Taylor sample keeps the first interval well-conditioned
    # even for low elevations and a nearly radial photon.
    movss xmm0, [rip+first_p]
    movss xmm1, xmm0
    mulss xmm1, xmm0
    movss xmm2, [rip+probe_b]
    maxss xmm2, [rip+min_b]
    divss xmm0, xmm2
    movss xmm2, xmm0
    mulss xmm2, [rip+eighth]
    subss xmm2, [rip+sixth]
    mulss xmm2, xmm1
    addss xmm2, [rip+one]
    mulss xmm0, xmm2
    ret

# Split b_critical into the nearest float and a residual. Compute the
# slope difference as (b_critical-b) k k_critical instead of subtracting
# the nearly equal rounded reciprocals. The same trick supplies d(k^2).
critical_init:
    mov r9d, 1
    movss [rip+res_y], xmm9
    movss xmm0, [rip+orbit_q0]
    movss [rip+res_q], xmm0
    mulss xmm2, xmm1
    mulss xmm2, [rip+kcrit]
    movss xmm0, xmm1
    addss xmm0, [rip+kcrit]
    movss xmm3, xmm0
    mulss xmm3, xmm2
    movss xmm4, xmm3
    mulss xmm4, [rip+orbit_b1]
    movss [rip+res_b], xmm4
    mulss xmm3, [rip+orbit_c]
    movss [rip+res_c], xmm3
    mulss xmm0, [rip+init2]
    addss xmm0, [rip+init1]
    mulss xmm0, xmm2
    movss [rip+res_d], xmm0
    ret

# The exact critical trajectory is u_c=2/3-4q/(1+q)^2,
# q=(2-sqrt(3)) exp(-p). Solve for z=Y−Y_c by subtracting recurrences:
# ddz = z(z+2Y_c+B) + dB Y_c + dC. This avoids subtracting trajectories.
critical_step:
    movss xmm0, [rip+res_q]
    mulss xmm0, [rip+orbit_decay]
    movss [rip+res_q], xmm0
    movss xmm1, xmm0
    addss xmm1, [rip+one]
    mulss xmm1, xmm1
    mulss xmm0, [rip+four]
    divss xmm0, xmm1
    movss xmm2, [rip+two_thirds]
    subss xmm2, xmm0
    movss xmm0, [rip+forward4]
    mulss xmm0, xmm2
    addss xmm0, [rip+forward3]
    mulss xmm0, xmm2
    addss xmm0, [rip+forward2]
    mulss xmm0, xmm2
    addss xmm0, [rip+forward1]
    mulss xmm0, xmm2
    movss xmm3, [rip+res_d]
    movss xmm2, [rip+res_y]
    addss xmm2, xmm3
    movss [rip+res_y], xmm2
    movss xmm1, xmm0
    addss xmm1, xmm2
    movss xmm10, xmm1
    subss xmm10, xmm9
    movss xmm9, xmm1
    movss xmm1, xmm0
    addss xmm1, xmm0
    addss xmm1, xmm15
    addss xmm1, xmm2
    mulss xmm1, xmm2
    mulss xmm0, [rip+res_b]
    addss xmm0, [rip+res_c]
    addss xmm1, xmm0
    addss xmm3, xmm1
    movss [rip+res_d], xmm3
    ret

.section .rodata
a1:     .float 0.99999588168
a3:     .float -0.33316607085
a5:     .float 0.19800800684
a7:     .float -0.13206151067
a9:     .float 0.07911878866
a11:    .float -0.03315945278
a13:    .float 0.00666252052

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
    movss xmm3, [rip+a13]
    mulss xmm3, xmm2
    addss xmm3, [rip+a11]
    mulss xmm3, xmm2
    addss xmm3, [rip+a9]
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
turb:       .float 0.32
stretch:    .float 2.3
octave:     .float 2.117
fade_in:    .float 5
fade_out:   .float 18
haze:       .float 0.157
opaque:     .float 0.72
doppler:    .float 0.7071067812
rel:        .float 1.5
intensity:  .float 183
warm:       .float 0.415

.data
radius:   .float 0
inv_rad:  .float 0
speed:    .float 0
age:      .float 0
weight:   .float 0
plasma:   .float 0
.section .rodata
inv_rate: .float 0.1683587574      # 1 / (4.2 sqrt(2))
lifetime: .float 24
inv_life: .float 0.04166666667
ice:       .float 0.48
black:     .float 0.32
pale:      .float 0.082
purple:    .float 0.68
remnant:   .float 0.77

.text

# r -> r* = r + ln(r - 1) for r >= 1.5. Split the logarithm at
# powers of two. Its mantissa series then has |(m-1)/(m+1)| <= 1/3.
tortoise:
    movss xmm1, xmm0
    subss xmm1, [rip+one]
    movd eax, xmm1
    mov ecx, eax
    shr ecx, 23
    sub ecx, 127
    and eax, 0x007fffff
    or eax, 0x3f800000
    movd xmm1, eax
    cvtsi2ss xmm2, ecx
    mulss xmm2, [rip+ln2]
    addss xmm0, xmm2
    movss xmm2, xmm1
    subss xmm1, [rip+one]
    addss xmm2, [rip+one]
    divss xmm1, xmm2
    movss xmm2, xmm1
    mulss xmm2, xmm2
    movss xmm3, [rip+seventh]
    mulss xmm3, xmm2
    addss xmm3, [rip+fifth]
    mulss xmm3, xmm2
    addss xmm3, [rip+third]
    mulss xmm3, xmm2
    addss xmm3, [rip+one]
    mulss xmm3, xmm1
    addss xmm3, xmm3
    addss xmm0, xmm3
    ret

# At each node the azimuth on the disk is proportional to (dir_x sin e, dir_y).
# A half-turn swaps sides. Rotate this vector at a rate proportional to r^-1.5.
disk:
    mov eax, [rip+probe_layer]
    cmp eax, 4
    je .Lsilent
    movss [rip+inv_rad], xmm0
    movss xmm1, [rip+one]
    divss xmm1, xmm0
    movss [rip+radius], xmm1
    # J has already been integrated to the disk. Restore r* according
    # to the direction of travel. Time has an arbitrary additive constant.
    movss xmm0, xmm1
    call tortoise
    ucomiss xmm10, [rip+zero]
    jb .Lreturning
    subss xmm8, xmm0
    jmp .Ltime
.Lreturning:
    addss xmm8, xmm0
    movss xmm0, [rip+one]
    divss xmm0, xmm13
    maxss xmm0, [rip+rel]
    call tortoise
    addss xmm0, xmm0
    subss xmm8, xmm0
.Ltime:
    movss [rip+lag], xmm8
    movss xmm2, [rip+inv_rad]
    sqrtss xmm0, xmm2
    mulss xmm0, xmm2
    movss [rip+speed], xmm0
    # Advect two generations of plasma on Keplerian orbits. Crossfade
    # at a finite lifetime so differential rotation never winds a texture
    # into infinitely fine strands. Use the emission time for both fields.
    mulss xmm8, [rip+inv_rate]
    movss xmm0, [rip+clock]
    subss xmm0, xmm8
    mulss xmm0, [rip+inv_life]
    addss xmm0, [rip+half]
    cvttss2si eax, xmm0
    cvtsi2ss xmm1, eax
    subss xmm0, xmm1
    ucomiss xmm0, [rip+zero]
    jae .Lpositive
    addss xmm0, [rip+one]
.Lpositive:
    subss xmm0, [rip+half]
    movss xmm1, xmm0
    movss xmm2, [rip+half]
    ucomiss xmm0, [rip+zero]
    jb .Lyounger
    mulss xmm2, [rip+negative]
.Lyounger:
    addss xmm1, xmm2
    movss [rip+age], xmm1
    movss xmm1, xmm0
    mulss xmm1, [rip+negative]
    maxss xmm1, xmm0
    addss xmm1, xmm1
    movss xmm2, [rip+three]
    subss xmm2, xmm1
    subss xmm2, xmm1
    mulss xmm1, xmm1
    mulss xmm1, xmm2
    movss [rip+weight], xmm1
    call strata
    movss [rip+plasma], xmm8
    movss xmm0, [rip+age]
    call strata
    movss xmm1, [rip+weight]
    movss xmm2, [rip+one]
    subss xmm2, xmm1
    mulss xmm8, xmm1
    movss xmm3, [rip+plasma]
    mulss xmm3, xmm2
    addss xmm8, xmm3
    mulss xmm1, xmm1
    mulss xmm2, xmm2
    addss xmm1, xmm2
    sqrtss xmm1, xmm1
    divss xmm8, xmm1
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
    mov eax, [rip+probe_hits]
    cmp eax, 0
    jne .Lshaded
    movss [rip+probe_shift], xmm1
    movss xmm0, [rip+lag]
    movss [rip+probe_delay], xmm0
    movss xmm0, [rip+radius]
    movss [rip+probe_radius], xmm0
    mov eax, [rip+node_index]
    mov [rip+probe_order], eax
.Lshaded:
    mov eax, [rip+probe_layer]
    cmp eax, 0
    je .Lvisible
    cmp eax, 1
    je .Lcolor
    cmp eax, 2
    jne .Lhigher
    mov eax, [rip+node_index]
    cmp eax, 0
    jne .Lsilent
    jmp .Lvisible
.Lhigher:
    mov eax, [rip+node_index]
    cmp eax, 0
    je .Lsilent
    mulss xmm8, [rip+two]
.Lvisible:
    # Blue response rises steeply on the approaching, hottest inner arc.
    # A false-color film curve, not a calibrated black-body temperature.
    movss xmm2, xmm1
    mulss xmm2, [rip+inv_rad]
    mulss xmm2, [rip+three]
    movss xmm3, xmm2
    mulss xmm3, xmm2
    mulss xmm3, xmm3
    mulss xmm8, xmm1
    mulss xmm8, xmm1
    movss xmm0, xmm8
    addss xmm0, [rip+red]
    movss [rip+red], xmm0
    mulss xmm8, xmm1
    movss xmm0, xmm2
    mulss xmm0, [rip+half]
    addss xmm0, [rip+purple]
    mulss xmm0, [rip+warm]
    movss xmm4, xmm3
    mulss xmm4, xmm3
    mulss xmm4, [rip+pale]
    addss xmm0, xmm4
    mulss xmm0, xmm8
    addss xmm0, [rip+green]
    movss [rip+green], xmm0
    mulss xmm8, xmm1
    mulss xmm3, [rip+ice]
    addss xmm3, [rip+pale]
    mulss xmm8, xmm3
    addss xmm8, [rip+blue]
    movss [rip+blue], xmm8
.Lsilent:
    ret
.Lcolor:
    # Red to white to cyan frequency field. Neutral is g = 1.
    subss xmm1, [rip+one]
    mulss xmm1, [rip+three]
    movss xmm2, xmm1
    mulss xmm2, [rip+negative]
    movss xmm3, xmm2
    maxss xmm3, xmm1
    addss xmm2, [rip+half]
    addss xmm1, [rip+half]
    maxss xmm2, [rip+zero]
    maxss xmm1, [rip+zero]
    mulss xmm8, [rip+quarter]
    sqrtss xmm8, xmm8
    addss xmm8, [rip+one]
    mulss xmm2, xmm8
    mulss xmm1, xmm8
    movss xmm0, [rip+one]
    addss xmm0, xmm3
    divss xmm8, xmm0
    mulss xmm8, [rip+half]
    movss xmm0, xmm1
    mulss xmm0, [rip+quarter]
    addss xmm8, xmm0
    addss xmm2, [rip+red]
    addss xmm8, [rip+green]
    addss xmm1, [rip+blue]
    movss [rip+red], xmm2
    movss [rip+green], xmm8
    movss [rip+blue], xmm1
    ret

# Evaluate a single generation of disk structure at normalized age xmm0.
strata:
    mulss xmm0, [rip+lifetime]
    mulss xmm0, [rip+orb_rate]
    mulss xmm0, [rip+speed]
    movss xmm1, [rip+radius]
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
    mulss xmm7, [rip+three]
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
    ret

# -------------------------------------------------------------------------
# Distant field. The direction of escape determines the sky sample.
.section .rodata
sixteen:    .float 16
lane:       .float 0.32
mist:       .float 2.45
dustscale:  .float 66
smudge:     .float 0.051
sky_size:   .float 6.6
nebula:     .float 0.029
sky_floor:  .float 0.021
star_zoom:  .float 132
star_zoom2: .float 297
star_size:  .float 0.0062
star_soft:  .float 0.0105
starglow:   .float 0.105
spectral:   .float 0.43
stardust:   .float 0.68
.text
sky:
    call sincos
    movss xmm6, xmm0
    movss xmm7, xmm0
    mulss xmm6, [rip+dir_x]
    mulss xmm7, [rip+dir_y]
    # Convert the local escape vector into the sky's fixed frame.
    movss xmm2, xmm7
    mulss xmm2, [rip+cos_e]
    movss xmm3, xmm1
    mulss xmm3, [rip+sin_e]
    addss xmm2, xmm3
    mulss xmm7, [rip+sin_e]
    mulss xmm1, [rip+cos_e]
    subss xmm1, xmm7
    movss xmm7, xmm2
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
    # A narrow galactic dust lane, built in the same coordinates as stars.
    movss xmm0, xmm6
    mulss xmm0, [rip+sixteen]
    movss xmm1, xmm7
    mulss xmm1, [rip+sixteen]
    call noise
    movss xmm2, xmm7
    movss xmm3, xmm6
    mulss xmm3, [rip+black]
    addss xmm2, xmm3
    addss xmm2, [rip+lane]
    mulss xmm0, [rip+smudge]
    addss xmm2, xmm0
    mulss xmm2, xmm2
    mulss xmm2, [rip+dustscale]
    addss xmm2, [rip+one]
    movss xmm0, [rip+mist]
    divss xmm0, xmm2
    mulss xmm8, xmm0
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
jitter: .float 0.00155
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
    cmp eax, 0x6f000000
    jl .Lempty
    subss xmm0, xmm2
    subss xmm1, xmm3
    subss xmm0, [rip+black]
    subss xmm1, [rip+black]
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
    subss xmm1, [rip+starglow]
    maxss xmm1, [rip+zero]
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
    mov eax, [rip+probe_layer]
    xorps xmm1, xmm1
    cmp eax, 0
    jne .Lfilm
    movss xmm0, [rip+probe_b]
    subss xmm0, [rip+ring]
    mulss xmm0, xmm0
    addss xmm0, [rip+glare_min]
    movss xmm1, [rip+glare]
    divss xmm1, xmm0
.Lfilm:
    # Halation is strongest on the advancing limb and is attenuated
    # when the foreground disk crosses between the camera and the ring.
    movss xmm3, [rip+transmission]
    mulss xmm3, [rip+remnant]
    addss xmm3, [rip+black]
    mulss xmm1, xmm3
    movss xmm3, [rip+dir_x]
    mulss xmm3, [rip+cos_e]
    mulss xmm3, [rip+half]
    movss xmm4, [rip+one]
    subss xmm4, xmm3
    mulss xmm1, xmm4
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
