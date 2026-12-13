# Freestanding Linux x86-64 comparison driver for the raw transit kernel.
# stdin  = u32 sample count, n pairs of f32 (days, standardized flux),
#          any number of (u32 bins, u32 min width, u32 max width, f32 freq)
#          and a final all-zero trial. All fields little-endian.
# stdout = 5 raw f32 values per trial. Only the test suite uses this format.
.intel_syntax noprefix
.bss
.balign 16
arena:   .skip 32832+32768*8
request: .skip 16

.text
.globl _start
_start:
    lea r12, [rip+arena]
    lea r13, [rip+request]
    mov rsi, r13
    mov edx, 4
    call .Lread
    mov r14d, [r13]
    cmp r14d, 32
    jb .Lerror
    cmp r14d, 32768
    ja .Lerror
    lea rsi, [r12+32832]
    lea edx, [r14*8]
    call .Lread
.Lrequest:
    mov rsi, r13
    mov edx, 16
    call .Lread
    mov edx, [r13]
    test edx, edx
    jz .Ldone
    cmp edx, 2048
    ja .Lerror
    lea eax, [rdx-1]
    test eax, edx
    jnz .Lerror
    mov ecx, [r13+4]
    mov r8d, [r13+8]
    test ecx, ecx
    jz .Lerror
    cmp ecx, r8d
    ja .Lerror
    cmp r8d, edx
    jae .Lerror
    movss xmm0, [r13+12]
    mov rdi, r12
    mov esi, r14d
    call transit
    mov rsi, r12
    mov edx, 20
    mov edi, 1
    call .Ltransfer
    jmp .Lrequest

# For stdin/stdout, descriptor and system call numbers are both 0/1.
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
    jmp .Lexit
.Ldone:
    xor edi, edi
.Lexit:
    mov eax, 60
    syscall
.section .note.GNU-stack,"",@progbits
