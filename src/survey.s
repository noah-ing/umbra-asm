# UMBRA / survey     Linux x86-64, SSE2, stdin -> stdout
#
# Read a time_days,flux CSV and search it without a catalog or runtime.
# All grid choices and tie breaks follow web/transit.js. The single-trial
# kernel in transit.s is identical to that used by the web instrument.
#
# r12 = transit arena, r15d = number of observations
.intel_syntax noprefix
.equ ROWS,    32768
.equ BYTES,   2097152
.equ STEPS,   24576
.equ DATA,    32832

.section .rodata
header: .ascii "time_days,flux"
.set HEADER_LEN, .-header
.balign 8
one:        .double 1
two:        .double 2
cap:        .double 3650
maxflux:    .double 1000
minimum:    .double 0.05
drift:      .double 256
spacing:    .double 0.2
fine:       .double 0.125
finest:     .double 0.015625
to_hours:   .double 0.01171875        # 24 / 2048
billion:    .double 1000000000
ten_b:      .double 10000000000
trillion:   .double 1000000000000
bins:       .float 2048
unset:      .float -1

.bss
.balign 16
arena:      .skip DATA + 8*ROWS
input:      .skip BYTES + 16          # room for a final LF and header lookahead
raw:        .skip 16*ROWS             # binary64 (time, flux) pairs
grid:       .skip 8*(STEPS+1)         # binary32 (frequency, power) pairs
grid_end:   .skip 8
peaks:      .skip 32                  # up to four refined pairs
top:        .skip 8
winner:     .skip 24                  # frequency + five kernel outputs
span:       .skip 8
mean:       .skip 8
sigma:      .skip 8
low:        .skip 8
df:         .skip 8
center:     .skip 8
stride:     .skip 8
period:     .skip 8
depth:      .skip 8
trials:     .skip 4
frequency:  .skip 4
boxes:      .skip 4
report:     .skip 512

.text
.globl _start
_start:
    cmp qword ptr [rsp], 1
    jne .Lusage
    lea r12, [rip+arena]
    lea rsi, [rip+input]
    mov edx, BYTES+1
.Lread:
    xor eax, eax
    xor edi, edi
    syscall
    cmp rax, -4                       # EINTR
    je .Lread
    test rax, rax
    js .Lfail
    jz .Leof
    add rsi, rax
    sub rdx, rax
    jnz .Lread
    jmp .Lsize

.Leof:
    mov r14, rsi                      # end is an address, never a NUL sentinel
    lea rsi, [rip+input]
    cmp rsi, r14
    je .Lcount
    cmp byte ptr [r14-1], 10
    je .Lhead
    cmp byte ptr [r14-1], 13
    je .Lbad
    mov byte ptr [r14], 10
    inc r14
.Lhead:
    cmp byte ptr [rsi], 't'
    jne .Lrows
    lea rdi, [rip+header]
    mov ecx, HEADER_LEN
    repe cmpsb
    jne .Lbad
    call .Leol
.Lrows:
    xor r15d, r15d
    lea rbx, [rip+raw]
    mov r13, rbx
    xorps xmm7, xmm7
.Lrow:
    cmp rsi, r14
    je .Lprepare
    cmp r15d, ROWS
    jae .Lcount
    call .Ldecimal
    test r15d, r15d
    jz .Lfirst
    ucomisd xmm0, [r13-16]
    jbe .Ltimes
.Lfirst:
    movsd [r13], xmm0
    lodsb
    cmp al, ','
    jne .Lbad
    call .Ldecimal
    xorps xmm1, xmm1
    ucomisd xmm0, xmm1
    jbe .Lflux
    ucomisd xmm0, [rip+maxflux]
    ja .Lflux
    movsd [r13+8], xmm0
    subsd xmm0, [rbx+8]               # sum the deviations from the first flux
    addsd xmm7, xmm0
    call .Leol
    inc r15d
    add r13, 16
    jmp .Lrow

.Leol:
    lodsb
    cmp al, 13
    jne .Llf
    lodsb
.Llf:
    cmp al, 10
    jne .Lbad
    ret

# Unsigned decimal. At most 15 digits, so both the coefficient and the
# power of ten are exact in binary64. Only the final division rounds.
.Ldecimal:
    xor eax, eax                      # coefficient
    xor ecx, ecx                      # digit count
    xor r8d, r8d                      # zero until decimal point
.Ldigit:
    movzx edx, byte ptr [rsi]
    sub edx, '0'
    cmp edx, 9
    ja .Lseparator
    inc ecx
    cmp ecx, 15
    ja .Lbad
    imul rax, rax, 10
    add rax, rdx
    imul r8, r8, 10
    inc rsi
    jmp .Ldigit
.Lseparator:
    test ecx, ecx
    jz .Lbad
    cmp byte ptr [rsi], '.'
    jne .Lvalue
    test r8, r8
    jnz .Lbad
    inc r8
    inc rsi
    jmp .Ldigit
.Lvalue:
    cvtsi2sd xmm0, rax
    test r8, r8
    jz .Lwhole
    cmp r8, 1
    je .Lbad
    cvtsi2sd xmm1, r8
    divsd xmm0, xmm1
.Lwhole:
    ret

# Keep all centering and scaling in binary64 until writing the kernel's
# binary32 arrays. Subtract the first timestamp before reducing precision.
.Lprepare:
    cmp r15d, 32
    jb .Lcount
    movsd xmm4, [r13-16]
    subsd xmm4, [rbx]
    ucomisd xmm4, [rip+one]
    jbe .Ltimes
    ucomisd xmm4, [rip+cap]
    ja .Ltimes
    movsd [rip+span], xmm4
    cvtsi2sd xmm3, r15d
    divsd xmm7, xmm3
    addsd xmm7, [rbx+8]
    movsd [rip+mean], xmm7
    xorps xmm5, xmm5
    mov rsi, rbx
.Lvariance:
    movsd xmm0, [rsi+8]
    subsd xmm0, xmm7
    mulsd xmm0, xmm0
    addsd xmm5, xmm0
    add rsi, 16
    cmp rsi, r13
    jb .Lvariance
    xorps xmm2, xmm2
    ucomisd xmm5, xmm2
    jbe .Lflux
    divsd xmm5, xmm3
    sqrtsd xmm5, xmm5
    movsd [rip+sigma], xmm5
    mov rsi, rbx
    lea rdi, [r12+DATA]
.Lscale:
    movsd xmm0, [rsi]
    subsd xmm0, [rbx]
    cvtsd2ss xmm0, xmm0
    movss [rdi], xmm0
    movsd xmm0, [rsi+8]
    subsd xmm0, xmm7
    divsd xmm0, xmm5
    cvtsd2ss xmm0, xmm0
    movss [rdi+4], xmm0
    add rdi, 8
    add rsi, 16
    cmp rsi, r13
    jb .Lscale

# Scan from two cycles/day down to max(1/20,2/span). The grid spacing
# gives <= 1/256 cycle drift across the record until the work cap binds.
    movsd xmm0, [rip+two]
    movapd xmm1, xmm0
    divsd xmm1, xmm4
    maxsd xmm1, [rip+minimum]
    movsd [rip+low], xmm1
    subsd xmm0, xmm1
    movapd xmm1, xmm0
    mulsd xmm1, xmm4
    mulsd xmm1, [rip+drift]
    cvttsd2si r14d, xmm1
    cvtsi2sd xmm2, r14d
    ucomisd xmm2, xmm1
    adc r14d, 0                       # ceil
    mov eax, STEPS
    cmp r14d, eax
    cmova r14d, eax
    cvtsi2sd xmm2, r14d
    divsd xmm0, xmm2
    movsd [rip+df], xmm0
    xor r13d, r13d
    lea rbx, [rip+grid]
.Lcoarse:
    cvtsi2sd xmm1, r13d
    mulsd xmm1, [rip+df]
    movsd xmm0, [rip+two]
    subsd xmm0, xmm1
    cvtsd2ss xmm0, xmm0
    movss [rbx], xmm0
    mov edx, 128
    call .Ltrial
    mov eax, [r12]
    mov [rbx+4], eax
    add rbx, 8
    inc r13d
    cmp r13d, r14d
    jbe .Lcoarse
    mov [rip+grid_end], rbx

# Refit the four strongest separated peaks. Each exclusion zone is centered
# on the refined frequency of a previous peak. Keep ties in scan order.
    lea r13, [rip+peaks]
    mov eax, [rip+unset]
    mov [rip+top+4], eax
.Lpick:
    lea rbx, [rip+grid]
    movss xmm4, [rip+unset]
.Lcandidate:
    movss xmm0, [rbx+4]
    ucomiss xmm0, xmm4
    jbe .Lnext
    cvtss2sd xmm1, [rbx]
    movsd xmm2, [rip+one]             # match 1 / periods[j] in transit.js
    movapd xmm3, xmm2
    divsd xmm2, xmm1
    divsd xmm3, xmm2
    lea rdi, [rip+peaks]
.Lexclude:
    cmp rdi, r13
    je .Laccept
    cvtss2sd xmm1, [rdi]
    subsd xmm1, xmm3
    psllq xmm1, 1                     # absolute value
    psrlq xmm1, 1
    mulsd xmm1, [rip+span]
    ucomisd xmm1, [rip+spacing]
    jb .Lnext
    add rdi, 8
    jmp .Lexclude
.Laccept:
    movaps xmm4, xmm0
    movsd [rip+center], xmm3
.Lnext:
    add rbx, 8
    cmp rbx, [rip+grid_end]
    jb .Lcandidate
    ucomiss xmm4, [rip+unset]
    je .Lfinal
    mov eax, 512
    mov ebp, 24
    movsd xmm0, [rip+fine]
    call .Lrefine
    mov rax, [rip+winner]
    mov [r13], rax
    movss xmm0, [r13+4]
    ucomiss xmm0, [rip+top+4]
    jbe .Lmore
    mov [rip+top], rax
.Lmore:
    add r13, 8
    lea rax, [rip+peaks+32]
    cmp r13, rax
    jb .Lpick
.Lfinal:
    cvtss2sd xmm1, [rip+top]
    movsd [rip+center], xmm1
    mov eax, 2048
    mov ebp, 8
    movsd xmm0, [rip+finest]
    call .Lrefine
    jmp .Ldescribe

# First measure the center itself, then try offsets [-ebp,+ebp] except 0.
.Lrefine:
    push rbx
    mov r14d, eax
    mulsd xmm0, [rip+df]
    movsd [rip+stride], xmm0
    mov eax, [rip+unset]
    mov [rip+winner+4], eax
    cvtsd2ss xmm0, [rip+center]
    mov ebx, ebp
    neg ebx
    dec ebx
    jmp .Lmeasure
.Loffset:
    test ebx, ebx
    jz .Lstep
    cvtsi2sd xmm0, ebx
    mulsd xmm0, [rip+stride]
    addsd xmm0, [rip+center]
    ucomisd xmm0, [rip+low]
    jb .Lstep
    ucomisd xmm0, [rip+two]
    ja .Lstep
    cvtsd2ss xmm0, xmm0
.Lmeasure:
    movss [rip+frequency], xmm0
    mov edx, r14d
    call .Ltrial
    movss xmm0, [r12]
    ucomiss xmm0, [rip+winner+4]
    jbe .Lstep
    mov eax, [rip+frequency]
    mov [rip+winner], eax
    movups xmm0, [r12]
    movups [rip+winner+4], xmm0
    mov eax, [r12+16]
    mov [rip+winner+20], eax
.Lstep:
    inc ebx
    cmp ebx, ebp
    jle .Loffset
    pop rbx
    ret

.Ltrial:
    inc dword ptr [rip+trials]
    mov rdi, r12
    mov esi, r15d
    mov ecx, edx
    shr ecx, 7
    imul r8d, ecx, 18
    mov eax, r8d
    sub eax, ecx
    inc eax
    imul eax, edx                     # all bins x all widths, before cuts
    add [rip+boxes], eax
    jmp transit

.Ldescribe:
    lea rbx, [rip+winner]
    cmp dword ptr [rbx+16], 0
    je .Lempty
    cvtss2sd xmm0, [rbx]
    movsd xmm1, [rip+one]
    divsd xmm1, xmm0
    movsd [rip+period], xmm1
    movsd xmm3, [rip+sigma]
    movsd xmm4, [rip+mean]
    movapd xmm5, xmm4
    cvtsi2sd xmm6, r15d
    cvtss2sd xmm1, [rbx+16]           # m points in the box
    cvtss2sd xmm2, [rbx+20]
    mulsd xmm2, xmm3                  # sum S in centered flux units
    movapd xmm7, xmm6
    subsd xmm7, xmm1
    movapd xmm0, xmm2
    divsd xmm0, xmm7
    subsd xmm5, xmm0                  # baseline = mean - S/(n-m)
    mulsd xmm1, xmm7
    xorps xmm0, xmm0
    subsd xmm0, xmm2
    mulsd xmm0, xmm6
    divsd xmm0, xmm1                  # depth = -S*n/[m*(n-m)]
    movsd [rip+depth], xmm0

# Count cycles with >=2 observations in the fitted window and mean flux
# below baseline. The signed bin index groups a phase-zero wrap correctly.
    cvttss2si edx, [rbx+8]
    cvttss2si r8d, [rbx+12]
    sub r8d, edx
    movss xmm1, [rbx]
    mulss xmm1, [rip+bins]
    xor ebp, ebp
    xor esi, esi
    xor r9d, r9d
    mov ecx, -2
.Lsample:
    movss xmm0, [r12+rsi*8+DATA]
    mulss xmm0, xmm1
    cvttss2si eax, xmm0
    sub eax, edx
    mov edi, eax
    and edi, 2047
    cmp edi, r8d
    jae .Ladvance
    sar eax, 11
    cmp eax, ecx
    je .Laccumulate
    call .Lflush
    mov ecx, eax
    xor r9d, r9d
    xorps xmm2, xmm2
.Laccumulate:
    cvtss2sd xmm0, [r12+rsi*8+DATA+4]
    addsd xmm2, xmm0
    inc r9d
.Ladvance:
    inc esi
    cmp esi, r15d
    jb .Lsample
    call .Lflush
    jmp .Lprint
.Lflush:
    cmp r9d, 2
    jb .Ldone
    cvtsi2sd xmm0, r9d
    mulsd xmm2, xmm3
    divsd xmm2, xmm0
    addsd xmm2, xmm4
    ucomisd xmm2, xmm5
    adc ebp, 0
.Ldone:
    ret

# Decimal JSON output. All quantitative fields are nonnegative. Keep the
# printed precision high enough to compare with an independent fit.
.macro field label, digits
    .pushsection .rodata
.Lkey\@:
    .ascii "\label"
    .set .Llen\@, .-.Lkey\@
    .popsection
    lea rsi, [rip+.Lkey\@]
    mov ecx, .Llen\@
    rep movsb
    mov ecx, \digits
    call .Lnumber
.endm
.Lprint:
    lea rdi, [rip+report]
    movsd xmm0, [rip+period]
    mulsd xmm0, [rip+ten_b]
    cvtsd2si rax, xmm0
    field "{\"period_days\":", 10
    cvtsi2sd xmm0, r8d
    mulsd xmm0, [rip+period]
    mulsd xmm0, [rip+to_hours]
    mulsd xmm0, [rip+billion]
    cvtsd2si rax, xmm0
    field ",\"duration_hours\":", 9
    cvttss2si eax, [rbx+8]
    cvttss2si edx, [rbx+12]
    add eax, edx
    and eax, 4095                     # center phase = (start+end)/4096 mod 1
    imul rax, rax, 244140625          # 10^12 / 4096, exact
    field ",\"phase\":", 12
    mulsd xmm5, [rip+trillion]
    cvtsd2si rax, xmm5
    field ",\"baseline\":", 12
    movsd xmm0, [rip+depth]
    mulsd xmm0, [rip+billion]
    cvtsd2si rax, xmm0
    field ",\"depth_ppm\":", 3
    cvtss2sd xmm0, [rbx+4]
    mulsd xmm0, [rip+billion]
    cvtsd2si rax, xmm0
    field ",\"power\":", 9
    mov eax, r15d
    field ",\"samples\":", 0
    cvttss2si eax, [rbx+16]
    field ",\"in_box\":", 0
    mov eax, ebp
    field ",\"events\":", 0
    mov eax, [rip+trials]
    field ",\"trials\":", 0
    mov eax, [rip+boxes]
    field ",\"boxes\":", 0
    mov ax, 0x0a7d
    stosw
    lea rsi, [rip+report]
    mov rdx, rdi
    sub rdx, rsi
    mov edi, 1
    xor ebp, ebp
    jmp .Lwrite

# Format rax with ecx fractional digits in the red zone, append to rdi.
.Lnumber:
    mov rsi, rsp
    mov r10d, 10
.Ldivide:
    xor edx, edx
    div r10
    add dl, '0'
    dec rsi
    mov [rsi], dl
    dec ecx
    jg .Ldivide
    jl .Lcheck
    dec rsi
    mov byte ptr [rsi], '.'
    jmp .Ldivide
.Lcheck:
    test rax, rax
    jnz .Ldivide
    mov rcx, rsp
    sub rcx, rsi
    rep movsb
    ret
.macro reject message
    .pushsection .rodata
.Lmsg\@:
    .ascii "\message\n"
    .set .Lbytes\@, .-.Lmsg\@
    .popsection
    lea rsi, [rip+.Lmsg\@]
    mov edx, .Lbytes\@
    jmp .Lerror
.endm
.Lusage: reject "Usage  survey < light.csv"
.Lbad:   reject "Expected time_days,flux rows with unsigned decimals of up to 15 digits."
.Lsize:  reject "The input exceeds 2 MiB."
.Lcount: reject "Supply 32 through 32768 measurements."
.Ltimes: reject "Times must increase and span more than 1 day, up to 3650 days."
.Lflux:  reject "Flux must vary and stay above 0 and at or below 1000."
.Lempty: reject "No adequately sampled dimming window."
.Lerror:
    mov edi, 2
    mov ebp, 2
.Lwrite:
    mov eax, 1
    syscall
    cmp rax, -4
    je .Lwrite
    test rax, rax
    jle .Lfail
    add rsi, rax
    sub rdx, rax
    jnz .Lwrite
    mov edi, ebp
    jmp .Lexit
.Lfail:
    mov edi, 1
.Lexit:
    mov eax, 60
    syscall
.section .note.GNU-stack,"",@progbits
