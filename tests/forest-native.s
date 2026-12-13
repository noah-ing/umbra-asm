# Native test driver. The test suite validates the tree layout before use.
# Input is three little-endian u32 values (slots, trees, rows), followed
# by the packed forest and five f32 values per candidate. Return one f32
# sum of corrected path lengths per row. No JS inference in this path.
.intel_syntax noprefix
.bss
.balign 16
arena:   .skip 65536*8
samples: .skip 32768*20
scores:  .skip 32768*4
header:  .skip 12

.text
.globl _start
_start:
    lea r12, [rip+arena]
    lea r13, [rip+samples]
    lea r14, [rip+scores]
    lea rsi, [rip+header]
    mov edx, 12
    call .Lread
    mov r15d, [rip+header+4]
    mov ebp, [rip+header+8]
    mov edx, [rip+header]
    test r15d, r15d
    jz .Lerror
    cmp r15d, 128
    ja .Lerror
    lea eax, [r15*2+r15+6]
    cmp edx, eax
    jb .Lerror
    cmp edx, 65536
    ja .Lerror
    test ebp, ebp
    jz .Lerror
    cmp ebp, 32768
    ja .Lerror
    mov rsi, r12
    shl edx, 3
    call .Lread
    mov rsi, r13
    imul edx, ebp, 20
    call .Lread
.Lsample:
    mov eax, [r13]
    mov [r12], eax
    mov eax, [r13+4]
    mov [r12+8], eax
    mov eax, [r13+8]
    mov [r12+16], eax
    mov eax, [r13+12]
    mov [r12+24], eax
    mov eax, [r13+16]
    mov [r12+32], eax
    mov esi, r15d
    mov rdi, r12
    call forest
    mov eax, [r12+40]
    mov [r14], eax
    add r13, 20
    add r14, 4
    dec ebp
    jnz .Lsample
    lea rsi, [rip+scores]
    mov rdx, r14
    sub rdx, rsi
    mov edi, 1
    call .Ltransfer
    xor edi, edi
    jmp .Lexit

# Exact-length read/write including partial I/O and EINTR.
.Lread:
    xor edi, edi
.Ltransfer:
    mov eax, edi
    syscall
    cmp rax, -4
    je .Ltransfer
    test rax, rax
    jle .Lerror
    add rsi, rax
    sub rdx, rax
    jne .Ltransfer
    ret
.Lerror:
    mov edi, 1
.Lexit:
    mov eax, 60
    syscall
.section .note.GNU-stack,"",@progbits
