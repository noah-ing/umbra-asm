# Read one 1056-byte arena prefix from stdin, with u32 reps at +20.
# Write only the (mean, zero) pairs. Reject incomplete or invalid input.
.intel_syntax noprefix
.bss
.balign 16
arena: .skip 1056 + 8000*8

.text
.globl _start
_start:
    lea r12, [rip+arena]
    mov rsi, r12
    mov edx, 1056
    xor edi, edi
.Lread:
    xor eax, eax
    syscall
    cmp rax, -4                       # EINTR
    je .Lread
    test rax, rax
    jle .Lerror
    add rsi, rax
    sub rdx, rax
    jnz .Lread

    mov esi, [r12+20]
    cmp esi, 1
    jb .Lerror
    cmp esi, 8000
    ja .Lerror
    mov rdi, r12
    mov dword ptr [r12+1060], -1      # only accepted calls clear this word
    call blocks
    cmp dword ptr [r12+1060], 0
    jne .Lerror

    lea rsi, [r12+1056]
    mov edx, [r12+20]
    shl edx, 3
    mov edi, 1
.Lwrite:
    mov eax, 1
    syscall
    cmp rax, -4
    je .Lwrite
    test rax, rax
    jle .Lerror
    add rsi, rax
    sub rdx, rax
    jnz .Lwrite
    xor edi, edi
    jmp .Lexit
.Lerror:
    mov edi, 1
.Lexit:
    mov eax, 60
    syscall
.section .note.GNU-stack,"",@progbits
