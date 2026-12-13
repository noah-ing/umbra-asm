# UMBRA  /  Bisect one eclipse at a given brightness.
# void contact(void *arena, int n), Linux x86-64 SysV.
# +0 level, +4 maximum edge gap (s), +8 scale (0.5).
# +12 status (0 rejected, 1 accepted), +16,20,24 ingress, egress, center.
# +32 onwards n pairs of (seconds from a local anchor, normalized flux).
# Host supplies finite, ordered samples from a single event. Requires
# three samples below level, with both exterior neighbors present.
.intel_syntax noprefix
.text
.globl contact
contact:
    xor eax, eax
    mov [rdi+12], eax
    cmp esi, 5
    jl .Ldone
    movss xmm0, [rdi+0]
    movss xmm1, [rdi+4]
    xor ecx, ecx
    xor r9d, r9d
    xor r11d, r11d

    # Count points and remember both ends of the outermost chord.
.Lscan:
    movss xmm2, [rdi+rax*8+36]
    ucomiss xmm2, xmm0
    jae .Lnext
    cmp ecx, 0
    jne .Lright
    mov r9d, eax
.Lright:
    mov r11d, eax
    add ecx, 1
.Lnext:
    add eax, 1
    cmp eax, esi
    jl .Lscan
    cmp ecx, 3
    jl .Ldone
    cmp r9d, 0
    je .Ldone
    add r11d, 1
    cmp r11d, esi
    jge .Ldone

    # r9 points just inside the dip. r11 points just outside it.
    # The two 2-minute exposure intervals must be intact.
    movss xmm2, [rdi+r9*8+24]
    movss xmm3, [rdi+r9*8+32]
    subss xmm3, xmm2
    movss xmm4, [rdi+r11*8+32]
    movss xmm5, xmm4
    subss xmm5, [rdi+r11*8+24]
    xorps xmm6, xmm6
    ucomiss xmm3, xmm6
    jbe .Ldone
    ucomiss xmm5, xmm6
    jbe .Ldone
    ucomiss xmm3, xmm1
    ja .Ldone
    ucomiss xmm5, xmm1
    ja .Ldone

    # Each interpolation starts outside and moves inward.
    # Denominators are positive by the strict comparison above.
    movss xmm6, [rdi+r9*8+28]
    movss xmm7, xmm6
    subss xmm6, xmm0
    subss xmm7, [rdi+r9*8+36]
    divss xmm6, xmm7
    mulss xmm6, xmm3
    addss xmm2, xmm6

    movss xmm8, [rdi+r11*8+36]
    movss xmm9, xmm8
    subss xmm8, xmm0
    subss xmm9, [rdi+r11*8+28]
    divss xmm8, xmm9
    mulss xmm8, xmm5
    subss xmm4, xmm8

    movss [rdi+16], xmm2
    movss [rdi+20], xmm4
    addss xmm2, xmm4
    mulss xmm2, [rdi+8]
    movss [rdi+24], xmm2
    mov eax, 1
    mov [rdi+12], eax
.Ldone:
    ret
.section .note.GNU-stack,"",@progbits
