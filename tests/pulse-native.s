# Freestanding Linux x86-64 test driver. Each record starts with a little-
# endian u32 pair count, then 228 bytes in the layout used by src/pulse.s.
# Output the seven f32 results in the order they occupy the arena.
.intel_syntax noprefix
.bss
.balign 16
record: .skip 232

.text
.globl _start
_start:
    lea r12, [rip+record]
.Lrecord:
    mov rsi, r12
    mov edx, 232
    xor edi, edi
.Lread:
    xor eax, eax
    syscall
    cmp rax, -4                       # EINTR
    je .Lread
    test rax, rax
    js .Lerror
    jz .Leof
    add rsi, rax
    sub rdx, rax
    jnz .Lread
    mov esi, [r12]
    test esi, esi
    jz .Lerror
    cmp esi, 12
    ja .Lerror
    lea rdi, [r12+4]
    call pulse

    lea rsi, [r12+4+200]
    mov edx, 28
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
    jmp .Lrecord
.Leof:
    cmp edx, 232                      # reject truncated final record
    jne .Lerror
    xor edi, edi
    jmp .Lexit
.Lerror:
    mov edi, 1
.Lexit:
    mov eax, 60
    syscall
.section .note.GNU-stack,"",@progbits
