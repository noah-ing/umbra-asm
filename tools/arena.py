"""Assemble the transit, Isolation Forest, contact, blocks and pulse kernels with the camera lifter.

The caller owns the arena starting at byte zero in linear memory.
The SysV base pointer rdi is implicit. Other inputs use normal registers.
"""
import re
import sys
from pathlib import Path

from lift import I, F, END, iconst, lift, parse, section, uint, vec


def module(source):
    cells, functions = parse(source)
    if cells or len(functions) != 1:
        raise ValueError('expected one arena function without static data')
    name = next(iter(functions))
    entry = name.encode('ascii')
    ints = 'eax ecx edx esi r8d r9d r10d r11d'.split()
    regs = [(k, I) for k in ints] + [(f'xmm{i}', F) for i in range(16)]
    slots = {k: (uint(i), t) for i, (k, t) in enumerate(regs)}

    def memory(operand):
        # The kernel uses only [rdi + index*8 + offset] and [rdi + offset].
        m = re.fullmatch(r'\[rdi\+(?:(rax|r9|r11)\*8\+)?([0-9]+)\]', operand)
        if m is None:
            raise ValueError('unsupported arena address')
        addr = iconst(0)
        if m[1]:
            reg = 'eax' if m[1] == 'rax' else m[1] + 'd'
            addr = b'\x23' + slots[reg][0] + iconst(3) + b'\x74'
        return addr, b'\x02' + uint(int(m[2]))  # four-byte alignment

    inputs = {'transit': ['esi', 'edx', 'ecx', 'r8d', 'xmm0'],
              'forest': ['esi'], 'pulse': ['esi'], 'contact': ['esi'], 'blocks': ['esi']}[name]
    signature = b'\x60' + vec([slots[k][1] for k in inputs]) + vec([])
    body = b'\x00' + b''.join(b'\x20' + uint(i) + b'\x24' + slots[k][0]
                              for i, k in enumerate(inputs))
    body += lift(*functions[name], slots, {}, memory) + END
    return (
        b'\0asm\x01\0\0\0' +
        section(1, vec([signature])) +
        section(3, vec([uint(0)])) +
        section(5, b'\x01\x00\x01') +
        section(6, vec([t + b'\x01' + (iconst(0) if t == I else b'\x43\0\0\0\0')
                        + END for _, t in regs])) +
        section(7, vec([b'\x06memory\x02\x00', uint(len(entry)) + entry + b'\x00\x00'])) +
        section(10, vec([uint(len(body)) + body]))
    )


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('usage: arena.py input.s output.wasm')
    target = Path(sys.argv[2])
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(module(Path(sys.argv[1]).read_text(encoding='utf-8')))
