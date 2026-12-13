# UMBRA  /  Circular block bootstrap of eclipse lags.
# void blocks(void *arena, int reps), x86-64 SysV. Rejected calls write nothing.
# +0,+4 counts before and after the gap, +8 xorshift32 seed, +12 block length.
# +16 f32 total count. +32 holds 128 pairs of finite f32 lags in seconds,
# ordered within each segment. Unused rows in either column are ignored.
# +1056 holds reps pairs (f32 mean in seconds, zero). The host allocates
# 1056 + 8 * reps bytes. Even 8000 trials fit in a single Wasm page.
.intel_syntax noprefix
.text
.globl blocks
blocks:
    cmp esi, 1
    jl .Ldone
    cmp esi, 8000
    jg .Ldone
    mov eax, [rdi+0]
    cmp eax, 1
    jb .Ldone
    cmp eax, 128
    ja .Ldone
    mov edx, [rdi+4]
    cmp edx, 1
    jb .Ldone
    cmp edx, 128
    ja .Ldone
    mov r8d, [rdi+8]
    cmp r8d, 0
    je .Ldone
    mov ecx, [rdi+12]
    cmp ecx, 1
    jb .Ldone
    cmp ecx, 128
    ja .Ldone
    # Every valid total is exactly representable. Compare its bits.
    add eax, edx
    cvtsi2ss xmm0, eax
    movd eax, xmm0
    cmp eax, [rdi+16]
    jne .Ldone

    xor r9d, r9d
.Ltrial:
    xorps xmm0, xmm0
    xor r10d, r10d                    # column
    mov r11d, [rdi+0]                 # circumference of this segment
.Lsegment:
    mov edx, r11d                     # samples still needed
.Lblock:
    mov ecx, [rdi+12]
    cmp ecx, edx
    jbe .Ltake
    mov ecx, edx                      # trim the last block
.Ltake:
    sub edx, ecx

    # Keep one stream through both segments and all replicates.
    # Draw a fresh seven-bit index whenever a start is out of range.
.Ldraw:
    mov eax, r8d
    shl eax, 13
    xor r8d, eax
    mov eax, r8d
    shr eax, 17
    xor r8d, eax
    mov eax, r8d
    shl eax, 5
    xor r8d, eax
    mov eax, r8d
    shr eax, 25
    cmp eax, r11d
    jae .Ldraw

    # Wrap inside this column, preserving the order of the additions.
.Lsample:
    cmp r10d, 0
    jne .Lafter
    addss xmm0, [rdi+rax*8+32]
    jmp .Lnext
.Lafter:
    addss xmm0, [rdi+rax*8+36]
.Lnext:
    add eax, 1
    cmp eax, r11d
    jb .Linside
    xor eax, eax
.Linside:
    sub ecx, 1
    cmp ecx, 0
    jne .Lsample
    cmp edx, 0
    jne .Lblock

    mov r11d, [rdi+4]
    add r10d, 1
    cmp r10d, 2
    jb .Lsegment
    divss xmm0, [rdi+16]
    movss [rdi+r9*8+1056], xmm0
    mov [rdi+r9*8+1060], ecx          # block counter is now zero
    add r9d, 1
    cmp r9d, esi
    jl .Ltrial
.Ldone:
    ret
.section .note.GNU-stack,"",@progbits
