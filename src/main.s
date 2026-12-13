# UMBRA | Linux x86-64 PPM driver.  Only write(2) and exit(2) are needed.
.intel_syntax noprefix

.section .rodata
.Lusage:
    .ascii "Usage: umbra [WIDTH HEIGHT [TIME [TILT [ROLL [ZOOM [X [Y]]]]]]] > frame.ppm\n"
    .ascii "  WIDTH, HEIGHT  1..8192 pixels (default 1440 900)\n"
    .ascii "  TIME           0..3600 seconds (0)\n"
    .ascii "  TILT           1..89 degrees (12)\n"
    .ascii "  ROLL           -180..180 degrees (-9)\n"
    .ascii "  ZOOM           0.2..5 (1)\n"
    .ascii "  X, Y           image center offset in half-heights, -4..4 (0, 0)\n"
    .ascii "Use plain decimals with up to 14 digits. Dimensions must be integers.\n"
.set usage_size, . - .Lusage
.Lioerror:
    .ascii "umbra: write failed\n"
.set error_size, . - .Lioerror
.balign 4
.Lhalf: .float 0.5
# Inclusive bounds in tenths, so we can validate before rounding to f32.
.Llimits:
    .long 10,81920, 10,81920, 0,36000, 10,890, -1800,1800, 2,50, -40,40, -40,40

.data
.Lparams:
    .long 1440,900
    .float 0,12,-9,1,0,0
    .space 12                        # space for "P6\n8192 8192"
.Ltail:
    .ascii "\n255\n"
.Lend:

.bss
.balign 16
.Lrow: .space 8192*3 + 1            # overlapping RGBA stores, omit last alpha
.balign 4
.Lwidth_half:  .space 4
.Lheight_half: .space 4
.Lheight:      .space 4
.Lv:           .space 4

.text
.globl _start
_start:
    lea r14, [rip + .Lparams]
    lea r15, [rip + .Llimits]
    mov r13, [rsp]
    dec r13                          # number of arguments after program name
    jz .Lbegin
    cmp r13, 8
    ja .Linvalid
    cmp r13, 2
    jb .Linvalid
    xor r12d, r12d
.Larg:
    mov rsi, [rsp + 16 + r12*8]
    call .Lparse                     # signed numerator rax, denominator rdx
    imul rdi, rax, 10
    movsxd rcx, dword ptr [r15 + r12*8]
    imul rcx, rdx
    cmp rdi, rcx
    jl .Linvalid
    movsxd rcx, dword ptr [r15 + r12*8 + 4]
    imul rcx, rdx
    cmp rdi, rcx
    jg .Linvalid
    cmp r12d, 2
    jb .Lstore
    cvtsi2sd xmm0, rax
    cvtsi2sd xmm1, rdx
    divsd xmm0, xmm1
    cvtsd2ss xmm0, xmm0
    movd eax, xmm0
.Lstore:
    mov [r14 + r12*4], eax
    inc r12d
    cmp r12d, r13d
    jb .Larg

.Lbegin:
    mov r12d, [r14]
    mov r13d, [r14 + 4]
    movss xmm0, [r14 + 8]
    movss xmm1, [r14 + 12]
    movss xmm2, [r14 + 16]
    movss xmm3, [r14 + 20]
    call setup

    # Construct the variable-length header backwards from its fixed tail.
    lea rsi, [rip + .Ltail]
    mov eax, r13d
    call .Lprepend
    dec rsi
    mov byte ptr [rsi], ' '
    mov eax, r12d
    call .Lprepend
    sub rsi, 3
    mov word ptr [rsi], 0x3650       # P6
    mov byte ptr [rsi + 2], 10
    lea rdx, [rip + .Lend]
    sub rdx, rsi
    mov edi, 1
    call .Lwrite

    cvtsi2ss xmm0, r12d
    cvtsi2ss xmm1, r13d
    movss [rip + .Lheight], xmm1
    mulss xmm0, [rip + .Lhalf]
    mulss xmm1, [rip + .Lhalf]
    movss [rip + .Lwidth_half], xmm0
    movss [rip + .Lheight_half], xmm1
    lea rbx, [rip + .Lrow]
    xor r14d, r14d                   # y
.Lscanline:
    cvtsi2ss xmm0, r14d
    addss xmm0, [rip + .Lhalf]
    movss xmm1, [rip + .Lheight_half]
    subss xmm1, xmm0
    addss xmm1, xmm1
    divss xmm1, [rip + .Lheight]
    subss xmm1, [rip + .Lparams + 28]
    movss [rip + .Lv], xmm1
    mov rbp, rbx
    xor r15d, r15d                   # x
.Lsample:
    cvtsi2ss xmm0, r15d
    addss xmm0, [rip + .Lhalf]
    subss xmm0, [rip + .Lwidth_half]
    addss xmm0, xmm0
    divss xmm0, [rip + .Lheight]
    subss xmm0, [rip + .Lparams + 24]
    movss xmm1, [rip + .Lv]
    call pixel
    mov [rbp], eax
    add rbp, 3
    inc r15d
    cmp r15d, r12d
    jb .Lsample
    mov edi, 1
    mov rsi, rbx
    lea edx, [r12 + 2*r12]
    call .Lwrite
    inc r14d
    cmp r14d, r13d
    jb .Lscanline
    xor edi, edi
    jmp .Lexit

# Parse sign and digits with at most one point. 14 digits keep the
# numerator, denominator and integer range checks within signed 64 bits.
.Lparse:
    xor eax, eax
    xor edx, edx                     # zero until decimal point
    xor ecx, ecx
    xor r8d, r8d
    cmp byte ptr [rsi], '-'
    sete r8b
    je .Lsign
    cmp byte ptr [rsi], '+'
    jne .Lnext
.Lsign:
    inc rsi
.Lnext:
    movzx edi, byte ptr [rsi]
    inc rsi
    test edi, edi
    jz .Ldone
    cmp edi, '.'
    jne .Ldigit
    test rdx, rdx
    jnz .Linvalid
    cmp r12d, 2
    jb .Linvalid
    inc edx
    jmp .Lnext
.Ldigit:
    sub edi, '0'
    cmp edi, 9
    ja .Linvalid
    inc ecx
    cmp ecx, 14
    ja .Linvalid
    imul rax, rax, 10
    add rax, rdi
    imul rdx, rdx, 10
    jmp .Lnext
.Ldone:
    test ecx, ecx
    jz .Linvalid
    test rdx, rdx
    jnz .Lsigned
    inc edx
.Lsigned:
    test r8d, r8d
    jz .Lreturn
    neg rax
.Lreturn:
    ret

.Lprepend:
    mov ecx, 10
.Ldigits:
    xor edx, edx
    div ecx
    add dl, '0'
    dec rsi
    mov [rsi], dl
    test eax, eax
    jnz .Ldigits
    ret

# Write the whole buffer, including on pipes and interrupted calls.
.Lwrite:
    mov eax, 1
    syscall
    cmp rax, -4                      # -EINTR
    je .Lwrite
    test rax, rax
    jle .Lfailed
    add rsi, rax
    sub rdx, rax
    jnz .Lwrite
    ret

.Lfailed:
    cmp edi, 2
    je .Lioexit
    mov edi, 2
    lea rsi, [rip + .Lioerror]
    mov edx, error_size
    call .Lwrite
.Lioexit:
    mov edi, 1
    jmp .Lexit
.Linvalid:
    mov edi, 2
    lea rsi, [rip + .Lusage]
    mov edx, usage_size
    call .Lwrite
    mov edi, 2
.Lexit:
    mov eax, 60
    syscall

.section .note.GNU-stack,"",@progbits
