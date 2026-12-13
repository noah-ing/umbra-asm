"""Insert a register recorder into the pulse kernel for the interactive listing.

The input .s and the calculator builds are untouched. The same instrumented
source is assembled on Linux and lifted for the browser. No debugger needed.
"""
from pathlib import Path
import re
import subprocess
import sys

import arena
from lift import parse

SOURCE = Path('src/pulse.s')


def instructions():
    code = parse(SOURCE.read_text(encoding='utf8'))[1]['pulse'][0]
    return [(line, op, ', '.join(args)) for line, op, args in code]


def listing(obj):
    # Only the native test/build step needs objdump. Store the 359 bytes
    # split at real instruction boundaries for use on non-x86 machines.
    dump = subprocess.check_output(['objdump','-dw',str(obj)], text=True)
    current = 0
    words = []
    for line in dump.splitlines():
        f = line.strip().split('\t')
        if len(f)<3 or not re.fullmatch(r'[0-9a-f]+:',f[0]):
            continue
        if int(f[0][:-1],16)!=current:
            raise ValueError('expected contiguous instructions')
        sequence = bytes.fromhex(f[1])
        current += len(sequence)
        words.append(sequence.hex())
    if len(words)!=len(instructions()) or current!=359:
        raise ValueError('update the listing and trace checks for this kernel')
    return '\n'.join(words)+'\n'


def annotated():
    words=Path('data/pulse.hex').read_text().split()
    code=instructions()
    if len(words)!=len(code):
        raise ValueError('listing length mismatch')
    pc=0
    result=[]
    for (line,op,operands),word in zip(code,words):
        result.append([line,pc,word,op,operands])
        pc+=len(bytes.fromhex(word))
    return result


def instrument():
    # Snapshots live outside the input and output record. One eight-byte
    # slot index in r9d, using r11d to write the source instruction index.
    # Clear dead input lanes first, so a trace never depends on old state.
    text=SOURCE.read_text(encoding='utf8')
    if re.search(r'\b(?:r9d?|r11d?|xmm1[345])\b',text):
        raise ValueError('the recorder needs its own scratch registers')
    code=instructions()
    if [k for k,(_,op,_) in enumerate(code) if op in ('cmp','jl','ret')]!=[42,43,74]:
        raise ValueError('the pulse loop changed')
    output=[]
    def emit(s):
        output.append('    '+s)
    def snapshot(index):
        for k in range(13):
            emit(f'movss [rdi+r9*8+{256+4*k}], xmm{k}')
        emit('mov [rdi+r9*8+308], eax')
        emit('mov [rdi+r9*8+312], esi')
        emit(f'mov r11d, {index}')
        emit('mov [rdi+r9*8+316], r11d')
        emit('add r9d, 8')

    positions={n:(idx,op) for idx,(n,op,_) in enumerate(code)}
    for n,line in enumerate(text.splitlines(),1):
        if n not in positions:
            output.append(line)
            continue
        index,op=positions[n]
        if index==0:
            emit('xor r9d, r9d')
            emit('xor eax, eax')
            for k in range(13):
                emit(f'xorps xmm{k}, xmm{k}')
        # Only recorded lanes are shown. Neither cmp nor jl modifies them.
        # Record before both so nothing intervenes between setting and
        # consuming the flags. ret is recorded before returning to caller.
        if op=='cmp':
            snapshot(index)
            snapshot(index+1)
        if op=='ret':
            snapshot(index)
            emit('mov [rdi+232], r9d')
        output.append(line)
        if op not in ('cmp','jl','ret'):
            snapshot(index)
    return '\n'.join(output)+'\n'


if __name__=='__main__':
    mode=sys.argv[1]
    if mode=='listing':
        sys.stdout.write(listing(sys.argv[2]))
    elif mode=='assembly':
        sys.stdout.write(instrument())
    elif mode=='wasm':
        Path(sys.argv[2]).write_bytes(arena.module(instrument()))
    else:
        sys.exit('Expected listing, assembly or wasm.')
