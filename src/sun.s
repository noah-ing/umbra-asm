# UMBRA / a stellar photosphere for Two Predictions
# Linux x86-64, GNU as, Intel syntax, SSE2. Writes a single binary P6 plate.
#
# Illuminate a sphere with granular convection. Sample the visible hemisphere
# on a Lambert azimuthal equal-area map. A low-frequency cellular field carries
# bright filaments. A second, much finer field separates hot gas from the
# cooler lanes where it sinks. Colors and spatial scales are illustrative.

.intel_syntax noprefix
.ifdef PREVIEW
.equ side, 1024
.else
.equ side, 3072
.endif
.equ pitch, 1025
.section .rodata
header:
.ifdef PREVIEW
    .ascii "P6\n1024 1024\n255\n"
.else
    .ascii "P6\n3072 3072\n255\n"
.endif
.equ nhead, . - header

.macro pair name, x, y
    .balign 16
    \name: .float \x, \y, 0, 0
.endm
.macro literal name, x
    .balign 16
    \name: .float \x, \x, \x, \x
.endm
.ifdef PREVIEW
literal pixelstep, 3.0
literal pixelbase, -1534.5
.else
literal pixelstep, 1.0
literal pixelbase, -1535.5
.endif
literal one, 1.0
literal two, 2.0
literal three, 3.0
literal half, 0.5
literal floor_bias, 4096.0
literal huge, 99999.0
literal unit_signed, 4.656612873077393e-10
literal jitter, 0.446
literal radius, 1360.0
literal radius2, 1849600.0
literal limit, 1512.0
literal color_max, 255.0
pair decorrelate, 130.2, 241.3
pair cell_shift, 110.3, -75.8
literal s330, 0.003030303
literal s155, 0.006451613
literal s64, 0.015625
literal s40, 0.025
literal s31, 0.032258065
literal s19, 0.05263158
literal s7, 0.142857
literal s4, 0.25
literal s2, 0.5
literal s1p3, 0.76923077
literal warp_coarse, 37.0
literal warp_medium, 10.5
literal warp_fine, 3.2
literal shear, 1.14
literal limb_level, 87.0
literal center_gain, 114.0
literal cloud_gain, 12.0
literal curl_gain, 11.0
literal fleck_gain, 6.0
literal dot_gain, 7.0
literal fine_gain, 5.0
literal network_rate, 22.0
literal network_gain, 34.0
literal network_depth, 4.1
literal cell_rate, 7.0
literal cell_shade, 52.0
literal cell_temp, 10.0
literal cell_lift, 20.0
literal activity, 0.43
literal rim_level, 66.0
literal rim_base, 30.0
literal corona_rate, 0.028
literal halo_rate, 0.235
literal fade_rate, 0.00657894737

# Control points for a continuous 256-color transfer ramp, black to ivory.
palette:
    .byte   0,  0,  0,  41,  6,  2,  76, 14,  3, 110, 23,  3
    .byte 144, 34,  4, 179, 47,  5, 207, 63,  6, 229, 81,  8
    .byte 241,100, 12, 248,120, 17, 252,141, 23, 255,163, 34
    .byte 255,183, 51, 255,203, 76, 255,221,112, 255,237,159
    .byte 255,252,225

.section .bss
.balign 64
white:  .skip 4*pitch*pitch
colors: .skip 4*256
row:    .skip 3*side+1

.section .text
.global _start
_start:
    lea r14, [rip+white]
    lea r15, [rip+colors]
    call init
    lea rsi, [rip+header]
    mov edx, nhead
    call write_all
    xor r13d, r13d
.Ly:
    lea rdi, [rip+row]
    xor r12d, r12d
.Lx:
    movd xmm15, r12d
    movd xmm0, r13d
    punpckldq xmm15, xmm0
    cvtdq2ps xmm15, xmm15
    mulps xmm15, [rip+pixelstep]
    addps xmm15, [rip+pixelbase]
.ifdef FAST
    call photosphere
.else
    # Four subpixel samples. Average the radiance before mapping to RGB.
    lea r11, [rip+offsets]
    mov ebx, 4
    mov ebp, 2
.Lsample:
    addps xmm15, [r11]
    call photosphere
    add ebp, eax
    add r11, 16
    dec ebx
    jne .Lsample
    mov eax, ebp
    shr eax, 2
.endif
    mov eax, [r15+rax*4]
    mov [rdi], eax
    add rdi, 3
    inc r12d
    cmp r12d, side
    jb .Lx
    lea rsi, [rip+row]
    mov edx, 3*side
    call write_all
    inc r13d
    cmp r13d, side
    jb .Ly
    xor edi, edi
    mov eax, 60
    syscall

write_all:
    mov edi, 1
.Lretry:
    mov eax, 1
    syscall
    cmp rax, -4
    je .Lretry
    test rax, rax
    jle .Lerror
    add rsi, rax
    sub rdx, rax
    jne .Lretry
    ret
.Lerror:
    mov edi, 1
    mov eax, 60
    syscall

init:
    # Tile a seeded lattice of signed variates, with duplicate edges.
    mov eax, 0x110462
    mov rdi, r14
    mov edx, 1024
.Ltile:
    mov esi, 1024
.Ldraw:
    mov ecx, eax
    shl ecx, 13
    xor eax, ecx
    mov ecx, eax
    shr ecx, 17
    xor eax, ecx
    mov ecx, eax
    shl ecx, 5
    xor eax, ecx
    cvtsi2ss xmm0, eax
    mulss xmm0, [rip+unit_signed]
    movss [rdi], xmm0
    add rdi, 4
    dec esi
    jne .Ldraw
    mov ecx, [rdi-4096]
    mov [rdi], ecx
    add rdi, 4
    dec edx
    jne .Ltile
    mov rsi, r14
    mov ecx, pitch
    rep movsd

    # Independent piecewise-linear interpolation of each RGB channel.
    lea rsi, [rip+palette]
    xor r8d, r8d
.Lpalette:
    mov r9d, r8d
    shr r9d, 4
    lea r9d, [r9+r9*2]
    mov ecx, r8d
    and ecx, 15
    xor edi, edi
.Lchannel:
    movzx eax, byte ptr [rsi+r9]
    movzx edx, byte ptr [rsi+r9+3]
    sub edx, eax
    imul edx, ecx
    shl eax, 4
    lea eax, [rax+rdx+8]
    shr eax, 4
    lea r10, [r15+r8*4]
    mov [r10+rdi], al
    inc r9d
    inc edi
    cmp edi, 3
    jb .Lchannel
    inc r8d
    cmp r8d, 256
    jb .Lpalette
    ret

# Smooth lattice noise. Input (u,v) in xmm0, output scalar xmm0.
# Uses xmm0..3, eax and edx. The bias keeps both coordinates positive
# for truncation. It is an integer multiple of the texture period.
noise:
    addps xmm0, [rip+floor_bias]
    cvttps2dq xmm1, xmm0
    movd eax, xmm1
    pshufd xmm2, xmm1, 0x55
    movd edx, xmm2
    and eax, 1023
    and edx, 1023
    imul edx, edx, pitch
    add eax, edx
    cvtdq2ps xmm1, xmm1
    subps xmm0, xmm1
    movaps xmm1, [rip+three]
    subps xmm1, xmm0
    subps xmm1, xmm0
    mulps xmm0, xmm0
    mulps xmm0, xmm1
    movq xmm1, [r14+rax*4]
    movhps xmm1, [r14+rax*4+4*pitch]
    movaps xmm2, xmm1
    shufps xmm2, xmm2, 0xb1
    subps xmm2, xmm1
    movaps xmm3, xmm0
    shufps xmm3, xmm3, 0
    mulps xmm2, xmm3
    addps xmm1, xmm2
    movhlps xmm2, xmm1
    subss xmm2, xmm1
    shufps xmm0, xmm0, 0x55
    mulss xmm0, xmm2
    addss xmm0, xmm1
    ret

# Distance contrast of a jittered 3 by 3 neighborhood of convective sites.
# The nearest sites have squared distances f1 and f2. Return f2-f1, which
# vanishes at a lane, plus the nearest site's temperature offset in xmm5.
cells:
    addps xmm0, [rip+floor_bias]
    cvttps2dq xmm2, xmm0
    cvtdq2ps xmm1, xmm2
    subps xmm0, xmm1
    addps xmm0, [rip+half]
    movaps xmm1, xmm0
    movd r8d, xmm2
    pshufd xmm2, xmm2, 0x55
    movd r9d, xmm2
    dec r8d
    dec r9d
    movss xmm3, [rip+huge]
    movss xmm4, xmm3
    mov esi, 3
.Lcell_y:
    mov ecx, 3
    mov edx, r8d
    movaps xmm6, xmm1
.Lcell_x:
    imul eax, r9d, 0x6585
    add eax, edx
    imul eax, 0x7f4a7c15
    and eax, 0xfffff
    movq xmm0, [r14+rax*4]
    mulps xmm0, [rip+jitter]
    subps xmm0, xmm6
    mulps xmm0, xmm0
    movaps xmm2, xmm0
    shufps xmm2, xmm2, 0x55
    addss xmm0, xmm2
    ucomiss xmm0, xmm3
    jae .Lfar
    movss xmm4, xmm3
    movss xmm3, xmm0
    movss xmm5, [r14+rax*4+8]
    jmp .Lcell_step
.Lfar:
    minss xmm4, xmm0
.Lcell_step:
    subss xmm6, [rip+one]
    inc edx
    dec ecx
    jne .Lcell_x
    subps xmm1, [rip+y_step]
    inc r9d
    dec esi
    jne .Lcell_y
    subss xmm4, xmm3
    movss xmm0, xmm4
    ret
.section .rodata
pair y_step, 0, 1
.balign 16
offsets:
    .float -0.25,-0.25,0,0,    0.5,0,0,0
    .float  0.0,  0.5,0,0,   -0.5,0,0,0
.section .text

.macro sample pos, scale
    movaps xmm0, \pos
    mulps xmm0, [rip+\scale]
    call noise
.endm

.macro warp pos, scale, amplitude
    sample \pos, \scale
    movss xmm4, xmm0
    movaps xmm0, \pos
    mulps xmm0, [rip+\scale]
    addps xmm0, [rip+decorrelate]
    call noise
    unpcklps xmm4, xmm0
    mulps xmm4, [rip+\amplitude]
    addps \pos, xmm4
.endm

.macro modulate pos, scale, gain
    sample \pos, \scale
    mulss xmm0, [rip+\gain]
    addss xmm10, xmm0
.endm

# Internal pixel convention
# xmm15  sky-plane position at pixel centers
# xmm14  projected distance from center
# xmm13  cosine of the angle between the normal and the sightline
# xmm12  position on the equal-area texture
# xmm11  advected position
# xmm10  scalar intensity before the color ramp
photosphere:
    movaps xmm0, xmm15
    mulps xmm0, xmm0
    movaps xmm1, xmm0
    shufps xmm1, xmm1, 0x55
    addss xmm0, xmm1
    sqrtss xmm14, xmm0
    ucomiss xmm14, [rip+limit]
    jae .Lsky
    ucomiss xmm14, [rip+radius]
    jae atmosphere
    divss xmm0, [rip+radius2]
    movss xmm13, [rip+one]
    subss xmm13, xmm0
    sqrtss xmm13, xmm13
    movss xmm1, xmm13
    addss xmm1, [rip+one]
    movss xmm0, [rip+two]
    divss xmm0, xmm1
    sqrtss xmm0, xmm0
    shufps xmm0, xmm0, 0
    movaps xmm12, xmm15
    mulps xmm12, xmm0
    movaps xmm11, xmm12
    warp xmm11, s155, warp_coarse
    warp xmm11, s31, warp_medium
    warp xmm11, s7, warp_fine
    warp xmm11, s2, shear
    movss xmm10, xmm13
    mulss xmm10, [rip+center_gain]
    addss xmm10, [rip+limb_level]
    modulate xmm11, s330, cloud_gain
    modulate xmm11, s64, curl_gain
    modulate xmm11, s19, fleck_gain
    modulate xmm11, s4, dot_gain
    modulate xmm12, s1p3, fine_gain

    # A web of faculae. Activity is stronger in some regions than others.
    movaps xmm0, xmm11
    mulps xmm0, [rip+s40]
    call cells
    mulss xmm0, [rip+network_rate]
    addss xmm0, [rip+one]
    movss xmm7, [rip+network_gain]
    divss xmm7, xmm0
    subss xmm7, [rip+network_depth]
    sample xmm12, s155
    addss xmm0, [rip+activity]
    maxss xmm0, [rip+activity]
    mulss xmm7, xmm0
    addss xmm10, xmm7

    # High-frequency granulation. Give the filaments breathing room by
    # letting the smaller cells follow a gentler displacement.
    warp xmm12, s4, shear
    movaps xmm0, xmm12
    mulps xmm0, [rip+s4]
    addps xmm0, [rip+cell_shift]
    call cells
    mulss xmm0, [rip+cell_rate]
    addss xmm0, [rip+one]
    movss xmm1, [rip+cell_shade]
    divss xmm1, xmm0
    subss xmm10, xmm1
    addss xmm10, [rip+cell_lift]
    mulss xmm5, [rip+cell_temp]
    addss xmm10, xmm5
    call spots
    jmp expose

atmosphere:
    movss xmm7, xmm14
    subss xmm7, [rip+radius]
    movss xmm0, [rip+radius]
    divss xmm0, xmm14
    shufps xmm0, xmm0, 0
    movaps xmm12, xmm15
    mulps xmm12, xmm0
    sample xmm12, s40
    mulss xmm0, [rip+cell_temp]
    addss xmm0, [rip+rim_base]
    movss xmm10, xmm0
    movss xmm0, xmm7
    mulss xmm0, [rip+corona_rate]
    addss xmm0, [rip+one]
    mulss xmm0, xmm0
    divss xmm10, xmm0
    # Thin outward spicules receive slightly different heights.
    movss xmm0, xmm7
    shufps xmm0, xmm0, 0
    mulps xmm0, [rip+rising]
    addps xmm0, xmm12
    movaps xmm8, xmm0
    warp xmm8, s7, shear
    sample xmm8, s1p3
    movss xmm5, xmm0
    sample xmm8, s4
    addss xmm0, xmm5
    movss xmm4, xmm0
    sample xmm12, s19
    mulss xmm0, [rip+half]
    addss xmm4, xmm0
    movss xmm0, xmm4
    mulss xmm4, [rip+plume_gain]
    movss xmm3, [rip+one]
    subss xmm3, xmm4
    mulss xmm0, [rip+rim_base]
    addss xmm0, [rip+rim_level]
    movss xmm1, xmm7
    mulss xmm1, xmm3
    mulss xmm1, [rip+halo_rate]
    addss xmm1, [rip+one]
    mulss xmm1, xmm1
    divss xmm0, xmm1
    addss xmm10, xmm0
    call prominences
    movss xmm1, xmm7
    mulss xmm1, [rip+fade_rate]
    movss xmm0, [rip+one]
    subss xmm0, xmm1
    mulss xmm10, xmm0
expose:
    maxss xmm10, [rip+black]
    minss xmm10, [rip+color_max]
    cvtss2si eax, xmm10
    ret
.Lsky:
    xor eax, eax
    ret
.section .rodata
literal black, 0
.section .rodata
# A few groups on the equal-area map. The third entry of each triplet is
# 1 / penumbra radius squared. These are invented active regions.
spot_groups:
    .float -570,-336, 0.00073046019   # 37
    .float -547,-330, 0.0016          # 25
    .float -524,-343, 0.0069444444    # 12
    .float -491,-360, 0.00390625      # 16
    .float -464,-359, 0.012345679     #  9
    .float -453,-386, 0.027777778     #  6
    .float -606,-357, 0.015625        #  8
    .float  470, 506, 0.00147929      # 26
    .float  497, 509, 0.0082644628    # 11
    .float  518, 520, 0.015625        #  8
    .float  441, 527, 0.027777778     #  6
    .float -1135, 374, 0.003460208     # 17
    .float -1108, 357, 0.015625        #  8
    .float 1128,-640, 0.00308641975   # 18
    .float 1109,-638, 0.0082644628    # 11
    .float 1170,-643, 0.04            #  5
.equ group_size, (. - spot_groups)/12
literal sunspot_warp, 4.5
literal sunspot_fine, 0.83
literal penumbra_scale, 14.0
literal filament_scale, 33.0
literal filament_energy, 30.0
literal filament_displace, 0.095
literal fan, 0.06
literal mask_speed, 4.5
literal penumbra_limit, 1.1
literal penumbra_depth, 64.0
literal umbra_limit, 0.52
literal umbra_speed, 7.0
literal umbra_floor, 28.0
literal umbra_var, 0.16
literal facula_boost, 1.65
literal nearby, 25.0
literal nearby_inv, 0.04
literal edge_safety, 0.001

.section .text
spots:
    # Perturb the texture coordinates before searching for a spot. Cull
    # distant regions before spending work on fine penumbral detail.
    movaps xmm8, xmm12
    warp xmm8, s19, sunspot_warp
    warp xmm8, s4, sunspot_fine
    movss xmm9, [rip+huge]
    lea rsi, [rip+spot_groups]
    mov ecx, group_size
.Lspot:
    movq xmm0, [rsi]
    movaps xmm1, xmm8
    subps xmm1, xmm0
    movaps xmm2, xmm1
    mulps xmm2, xmm2
    movaps xmm3, xmm2
    shufps xmm3, xmm3, 0x55
    addss xmm2, xmm3
    mulss xmm2, [rsi+8]
    ucomiss xmm2, xmm9
    jae .Lnext_spot
    movss xmm9, xmm2
    movaps xmm6, xmm1
.Lnext_spot:
    add rsi, 12
    dec ecx
    jne .Lspot
    ucomiss xmm9, [rip+nearby]
    jae .Lclear
    movss xmm1, xmm9
    mulss xmm1, [rip+nearby_inv]
    subss xmm1, [rip+one]
    mulss xmm1, xmm1
    movss xmm2, xmm7
    mulss xmm2, [rip+facula_boost]
    addss xmm2, [rip+cloud_gain]
    mulss xmm2, xmm1
    addss xmm10, xmm2

    ucomiss xmm9, [rip+two]
    jae .Lclear
    sqrtss xmm9, xmm9
    # Sample noise on two concentric circles around the nearest spot.
    # The resulting filaments follow the radius instead of a grid axis.
    movaps xmm0, xmm6
    mulps xmm0, xmm0
    movaps xmm1, xmm0
    shufps xmm1, xmm1, 0x55
    addss xmm0, xmm1
    maxss xmm0, [rip+edge_safety]
    sqrtss xmm0, xmm0
    shufps xmm0, xmm0, 0
    movaps xmm1, xmm6
    divps xmm6, xmm0
    mulps xmm1, [rip+fan]
    movaps xmm0, xmm6
    mulps xmm0, [rip+penumbra_scale]
    addps xmm0, xmm1
    call noise
    movss xmm4, xmm0
    sample xmm6, filament_scale
    mulss xmm0, [rip+half]
    addss xmm4, xmm0
    movss xmm0, xmm4
    mulss xmm0, [rip+filament_displace]
    addss xmm9, xmm0

    movss xmm0, [rip+penumbra_limit]
    subss xmm0, xmm9
    mulss xmm0, [rip+mask_speed]
    maxss xmm0, [rip+black]
    minss xmm0, [rip+one]
    mulss xmm4, [rip+filament_energy]
    addss xmm4, [rip+penumbra_depth]
    mulss xmm4, xmm0
    subss xmm10, xmm4

    movss xmm0, [rip+umbra_limit]
    subss xmm0, xmm9
    mulss xmm0, [rip+umbra_speed]
    maxss xmm0, [rip+black]
    minss xmm0, [rip+one]
    movss xmm1, xmm10
    mulss xmm1, [rip+umbra_var]
    addss xmm1, [rip+umbra_floor]
    subss xmm1, xmm10
    mulss xmm1, xmm0
    addss xmm10, xmm1
.Lclear:
    ret

# A few coronal prominences. Each field is an inclined family of arches.
# Rows contain unit tangent, unit normal, horizontal scale, vertical scale,
# shear and relative brightness. All geometry refers to the projected limb.
.section .rodata
.balign 16
arches:
    .float  0.954,  0.300,  0.300, -0.954,  1.00, 1.33, -0.43, 1.00
    .float  0.276, -0.961, -0.961, -0.276,  1.57, 2.48,  0.51, 0.63
    .float -0.370,  0.929,  0.929,  0.370,  0.84, 1.87,  0.65, 0.85
    .float -0.777, -0.630, -0.630,  0.777,  1.60, 2.23, -0.35, 0.72
.equ arch_count, (. - arches)/32
literal nearby_limb, 1340.0
literal inner_loop, 68.0
literal loop_width, 0.063
literal base_offset, 13.0
literal local_warp, 3.45
literal curl_grain, 1.06
literal plasma_gain, 68.0
literal plasma_bias, 0.42
literal peak_bias, 0.58
literal plume_gain, 0.29
pair ray_scale, 0.41, 0.049
pair ray_fine, 0.87, 0.112
pair second_shear, -0.245, 0.24
pair third_shear, 0.41, -0.25
pair second_size, 0.81, 1.24
pair third_size, 1.2, 1.52
pair offset2, 5,9
pair offset3, 14,-11
literal arch_var, 0.56
literal arch2_gain, 0.65
literal arch3_gain, 0.62
pair rising, 0.061, -0.127
.section .text
prominences:
    lea rsi, [rip+arches]
    mov ecx, arch_count
.Larch:
    movq xmm0, [rsi+8]
    mulps xmm0, xmm12
    movaps xmm1, xmm0
    shufps xmm1, xmm1, 0x55
    addss xmm0, xmm1
    ucomiss xmm0, [rip+nearby_limb]
    jae .Lnear_arch
    add rsi, 32
    dec ecx
    jne .Larch
    ret
.Lnear_arch:
    movq xmm0, [rsi]
    mulps xmm0, xmm12
    movaps xmm1, xmm0
    shufps xmm1, xmm1, 0x55
    addss xmm0, xmm1
    movss xmm1, [rsi+24]
    mulss xmm1, xmm7
    addss xmm0, xmm1
    movss xmm1, xmm7
    addss xmm1, [rip+base_offset]
    unpcklps xmm0, xmm1
    movq xmm1, [rsi+16]
    mulps xmm0, xmm1
    movaps xmm11, xmm0
    movaps xmm8, xmm0
    movss xmm13, [rip+one]
    call strand
    movaps xmm8, xmm11
    mulps xmm8, [rip+second_size]
    movss xmm0, xmm7
    shufps xmm0, xmm0, 0
    mulps xmm0, [rip+second_shear]
    addps xmm8, xmm0
    addps xmm8, [rip+offset2]
    movss xmm13, [rip+arch2_gain]
    call strand
    movaps xmm8, xmm11
    mulps xmm8, [rip+third_size]
    movss xmm0, xmm7
    shufps xmm0, xmm0, 0
    mulps xmm0, [rip+third_shear]
    addps xmm8, xmm0
    addps xmm8, [rip+offset3]
    movss xmm13, [rip+arch3_gain]
    # fall through
strand:
    warp xmm8, s19, local_warp
    warp xmm8, s4, curl_grain
    movaps xmm0, xmm8
    mulps xmm0, xmm0
    movaps xmm1, xmm0
    shufps xmm1, xmm1, 0x55
    addss xmm0, xmm1
    sqrtss xmm0, xmm0
    subss xmm0, [rip+inner_loop]
    movss xmm1, xmm0
    mulss xmm1, [rip+loop_width]
    mulss xmm1, xmm1
    addss xmm1, [rip+one]
    movss xmm9, [rip+plasma_gain]
    divss xmm9, xmm1
    # High radial frequency, slow variation along an arch.
    unpcklps xmm0, xmm8
    movaps xmm6, xmm0
    addps xmm6, xmm12
    sample xmm6, ray_scale
    addss xmm0, [rip+plasma_bias]
    movss xmm5, xmm0
    sample xmm6, ray_fine
    mulss xmm0, [rip+peak_bias]
    addss xmm5, xmm0
    maxss xmm5, [rip+edge_safety]
    mulss xmm9, xmm5
    addps xmm8, xmm12
    sample xmm8, s31
    mulss xmm0, [rip+arch_var]
    addss xmm0, [rip+one]
    mulss xmm9, xmm0
    mulss xmm9, xmm13
    mulss xmm9, [rsi+28]
    addss xmm10, xmm9
    ret

.section .note.GNU-stack,"",@progbits
