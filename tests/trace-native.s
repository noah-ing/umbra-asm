# Linux x86-64 driver for the instrumented pulse kernel. Input records
# match pulse-native.s. Output is seven f32s, one u32 count of 8-byte
# slots and that many slots of trace data. Each snapshot uses eight slots.
.intel_syntax noprefix
.bss
.balign 64
       .skip 60
pairs: .skip 4
arena: .skip 65536

.text
.globl _start
_start:
    lea r12, [rip+arena]
.Lrecord:
    lea rsi, [rip+pairs]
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

    mov esi, [rip+pairs]
    test esi, esi
    jz .Lerror
    cmp esi, 12
    ja .Lerror
    mov dword ptr [r12+232], 0        # start a fresh trace on every call
    mov rdi, r12
    call pulse

    mov r13d, [r12+232]
    cmp r13d, 8
    jb .Lerror
    cmp r13d, 4096
    ja .Lerror
    test r13d, 7
    jnz .Lerror
    mov [r12+228], r13d               # append the count to the seven results
    lea rsi, [r12+200]
    mov edx, 32
    call .Lwrite
    lea rsi, [r12+256]
    lea edx, [r13*8]
    call .Lwrite
    jmp .Lrecord

.Lwrite:
    mov edi, 1
    mov eax, 1
    syscall
    cmp rax, -4
    je .Lwrite
    test rax, rax
    jle .Lerror
    add rsi, rax
    sub rdx, rax
    jnz .Lwrite
    ret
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
