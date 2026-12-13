# UMBRA / Isolation Forest inference for a single candidate interval.
# SysV AMD64  void forest(void *arena, int tree_count)
#
# rdi points to an array of 8-byte slots, implicit in WebAssembly.
# Slots 0..4 hold the candidate's features in the low f32 word.
# Slot 5 receives the sum of corrected path lengths (f32).
# Slots 6..5+tree_count hold absolute root slot indices (u32).
# Other slots are node pairs [feature i32, split f32], [right index, 0].
# The left subtree starts immediately after the pair. At a leaf, the
# feature is -1 and the second word holds depth + c(leaf population).
# Only trees built by the local trainer in web/forest.js are passed in.

.intel_syntax noprefix
.text
.globl forest
forest:
    xorps xmm0, xmm0
    xor r9d, r9d
.Ltree:
    mov eax, [rdi+r9*8+48]
.Lnode:
    mov r11d, [rdi+rax*8+0]
    cmp r11d, -1
    je .Lleaf
    movss xmm1, [rdi+r11*8+0]
    ucomiss xmm1, [rdi+rax*8+4]
    jb .Lleft
    mov eax, [rdi+rax*8+8]
    jmp .Lnext
.Lleft:
    add eax, 2
.Lnext:
    jmp .Lnode
.Lleaf:
    addss xmm0, [rdi+rax*8+4]
    add r9d, 1
    cmp r9d, esi
    jl .Ltree
    movss [rdi+40], xmm0
    ret

.section .note.GNU-stack,"",@progbits
