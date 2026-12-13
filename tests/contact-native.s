# Linux comparison harness. Input records contain u32 n + 288-byte arena.
# Output is a status word and three f32 offsets. Zero unused outputs first.
.intel_syntax noprefix
.bss
.balign 16
record: .skip 292

.text
.globl _start
_start:
    lea r12, [rip+record]
.Lrecord:
    mov rsi, r12
    mov edx, 292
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
    cmp esi, 32
    ja .Lerror
    lea rdi, [r12+4]
    mov qword ptr [rdi+16], 0
    mov dword ptr [rdi+24], 0
    call contact

    lea rsi, [r12+4+12]
    mov edx, 16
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
    cmp edx, 292                      # reject truncated final record
    jne .Lerror
    xor edi, edi
    jmp .Lexit
.Lerror:
    mov edi, 1
.Lexit:
    mov eax, 60
    syscall
.section .note.GNU-stack,"",@progbits
