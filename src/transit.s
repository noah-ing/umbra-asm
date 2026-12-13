# UMBRA  /  binned box least squares for a single trial frequency
#
# void transit(float *arena, int n, int bins, int first, int last, float freq)
# SysV AMD64, scalar SSE. Native x86 and WebAssembly share this source.
#   rdi      base of arena (0 in Wasm)
#   esi      number of observations
#   edx      power-of-two phase bins, up to 2048
#   ecx,r8d  minimum and maximum box widths in bins (1 <= first <= last < bins)
#   xmm0     trial frequency in cycles per day
#
# Arena byte offsets
#   +0     output [power, first bin, past-last bin, in count, in flux sum]
#   +24    zero prefix, followed by (sum,count) pairs for up to 4096 bins
#   +32832 observations as (elapsed days, standardized flux) pairs
#
# Caller validates counts, dimensions and buffer size. No weights or error
# bars are assumed. Require at least six samples in transit, more outside
# than inside, and a negative in-transit sum. Reject brightening events.

.intel_syntax noprefix
.text
.globl transit
transit:
    xorps xmm14, xmm14
    mov eax, 1
    cvtsi2ss xmm13, eax
    mov eax, 6
    cvtsi2ss xmm12, eax
    cvtsi2ss xmm15, esi
    cvtsi2ss xmm1, edx
    mulss xmm0, xmm1
    mov r10d, edx
    sub r10d, 1

    movss [rdi+24], xmm14
    movss [rdi+28], xmm14
    xor eax, eax
.Lzero:
    movss [rdi+rax*8+32], xmm14
    movss [rdi+rax*8+36], xmm14
    add eax, 1
    cmp eax, edx
    jl .Lzero

    # Nonnegative times and a power-of-two bin count let an integer
    # bit mask remove the whole number of orbits after truncation.
    xor r9d, r9d
.Lfold:
    movss xmm1, [rdi+r9*8+32832]
    mulss xmm1, xmm0
    cvttss2si eax, xmm1
    and eax, r10d
    movss xmm2, [rdi+rax*8+32]
    movss xmm3, [rdi+rax*8+36]
    addss xmm2, [rdi+r9*8+32836]
    addss xmm3, xmm13
    movss [rdi+rax*8+32], xmm2
    movss [rdi+rax*8+36], xmm3
    add r9d, 1
    cmp r9d, esi
    jl .Lfold

    # One cumulative sum per bin. Copy the leading bins into the next
    # cycle so boxes crossing phase zero need no special case.
    xorps xmm1, xmm1
    xorps xmm2, xmm2
    xor eax, eax
.Lprefix:
    addss xmm1, [rdi+rax*8+32]
    addss xmm2, [rdi+rax*8+36]
    movss [rdi+rax*8+32], xmm1
    movss [rdi+rax*8+36], xmm2
    add eax, 1
    cmp eax, edx
    jl .Lprefix
    xor eax, eax
    mov r9d, edx
.Lwrap:
    movss xmm3, [rdi+rax*8+32]
    movss xmm4, [rdi+rax*8+36]
    addss xmm3, xmm1
    addss xmm4, xmm2
    movss [rdi+r9*8+32], xmm3
    movss [rdi+r9*8+36], xmm4
    add eax, 1
    add r9d, 1
    cmp eax, r8d
    jl .Lwrap

    # For globally standardized flux, total sum of squares is n.
    # A box with m points and sum S explains S^2 / [m (n-m)] of it.
    # Cross-multiply against the winner to skip most divisions.
    xorps xmm8, xmm8
    xorps xmm9, xmm9
    xorps xmm10, xmm10
    xorps xmm11, xmm11
    xorps xmm0, xmm0
    xor eax, eax
    mov r9d, ecx
    mov r10d, r8d
.Lstart:
    movss xmm1, [rdi+rax*8+24]
    movss xmm2, [rdi+rax*8+28]
    mov r11d, r9d
.Lbox:
    movss xmm3, [rdi+r11*8+24]
    subss xmm3, xmm1
    ucomiss xmm3, xmm14
    jae .Lskip
    movss xmm4, [rdi+r11*8+28]
    subss xmm4, xmm2
    ucomiss xmm4, xmm12
    jb .Lskip
    movss xmm5, xmm15
    subss xmm5, xmm4
    ucomiss xmm5, xmm4
    jbe .Lskip
    mulss xmm5, xmm4
    movss xmm6, xmm3
    mulss xmm6, xmm6
    movss xmm7, xmm8
    mulss xmm7, xmm5
    ucomiss xmm6, xmm7
    jbe .Lskip
    divss xmm6, xmm5
    movss xmm8, xmm6
    cvtsi2ss xmm9, eax
    cvtsi2ss xmm10, r11d
    movss xmm11, xmm4
    movss xmm0, xmm3
.Lskip:
    add r11d, 1
    cmp r11d, r10d
    jle .Lbox
    add r9d, 1
    add r10d, 1
    add eax, 1
    cmp eax, edx
    jl .Lstart

    movss [rdi+0], xmm8
    movss [rdi+4], xmm9
    movss [rdi+8], xmm10
    movss [rdi+12], xmm11
    movss [rdi+16], xmm0
    ret
.section .note.GNU-stack,"",@progbits
