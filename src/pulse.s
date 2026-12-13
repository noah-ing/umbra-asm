# Two nonnegative least-squares fits in one pass. The templates are
# time reversals of each other. They have exactly the same mean and norm
# because the caller supplies only pairs equidistant from the peak.
#
# SysV AMD64: void pulse(void *record, int pairs)       1 <= pairs <= 12
# 0: y_peak, x_peak (1). From 8: y_left,y_right,x_left,x_right repeated.
# 200: forward and reversed amplitudes, mean y, mean x, two reductions in
# residual sum of squares, centered total sum of squares. All values f32.
.intel_syntax noprefix
.text
.globl pulse
pulse:
    movss xmm1, [rdi+4]
    movss xmm2, [rdi+0]
    movss xmm3, xmm1
    mulss xmm3, xmm1
    movss xmm4, xmm2
    mulss xmm4, xmm2
    movss xmm5, xmm1
    mulss xmm5, xmm2
    movss xmm6, xmm5
    xor eax, eax
    add esi, esi
.Lpair:
    movss xmm7,  [rdi+rax*8+8]
    movss xmm8,  [rdi+rax*8+12]
    movss xmm9,  [rdi+rax*8+16]
    movss xmm10, [rdi+rax*8+20]

    # Accumulate symmetric quantities in pairs, so reversing the input
    # exchanges the output channels without changing a rounding decision.
    movss xmm11, xmm9
    addss xmm11, xmm10
    addss xmm1, xmm11
    movss xmm11, xmm7
    addss xmm11, xmm8
    addss xmm2, xmm11

    movss xmm11, xmm7
    mulss xmm11, xmm9
    movss xmm12, xmm8
    mulss xmm12, xmm10
    addss xmm11, xmm12
    addss xmm5, xmm11

    movss xmm11, xmm7
    mulss xmm11, xmm10
    movss xmm12, xmm8
    mulss xmm12, xmm9
    addss xmm11, xmm12
    addss xmm6, xmm11

    mulss xmm7, xmm7
    mulss xmm8, xmm8
    addss xmm7, xmm8
    addss xmm4, xmm7
    mulss xmm9, xmm9
    mulss xmm10, xmm10
    addss xmm9, xmm10
    addss xmm3, xmm9
    add eax, 2
    cmp eax, esi
    jl .Lpair

    # Fit a free constant in both directions. Remove each column mean.
    add eax, 1
    cvtsi2ss xmm0, eax
    movss xmm7, xmm1
    divss xmm7, xmm0
    movss xmm8, xmm2
    divss xmm8, xmm0
    movss [rdi+208], xmm8
    movss [rdi+212], xmm7
    mulss xmm1, xmm7
    subss xmm3, xmm1
    mulss xmm8, xmm2
    subss xmm4, xmm8
    mulss xmm2, xmm7
    subss xmm5, xmm2
    subss xmm6, xmm2

    # A downward excursion cannot be fitted as a positive flare.
    xorps xmm0, xmm0
    maxss xmm5, xmm0
    maxss xmm6, xmm0
    maxss xmm4, xmm0
    movss xmm1, xmm5
    divss xmm1, xmm3
    movss xmm2, xmm6
    divss xmm2, xmm3
    movss [rdi+200], xmm1
    movss [rdi+204], xmm2
    mulss xmm1, xmm5
    mulss xmm2, xmm6
    movss [rdi+216], xmm1
    movss [rdi+220], xmm2
    movss [rdi+224], xmm4
    ret
.section .note.GNU-stack,"",@progbits
