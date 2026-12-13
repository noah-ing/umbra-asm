#!/usr/bin/env python3
"""Lift the scalar instructions used by optics.s directly into Wasm 1.0.

This is a build tool for one program. Each low register lane and each named
32-bit data cell has its own Wasm global. Only the output buffer uses memory.
The flags of cmp/ucomiss must be consumed by the very next instruction.
Conventions: finite floats, signed conversions in range, no signed-zero
dependency in min/max, forward branches and single-back-edge loops.
"""
import re
import struct
import sys
from pathlib import Path

I, F = b'\x7f', b'\x7d'  # i32, f32
END = b'\x0b'


def uint(n):
    if n < 0:
        raise ValueError("negative index")
    return bytes([n]) if n < 128 else bytes([128 | (n & 127)]) + uint(n >> 7)


def iconst(n):
    # Signed LEB128, including unsigned literals such as 0xff000000.
    n = ((n + 2**31) % 2**32) - 2**31
    out = bytearray([0x41])
    while not -64 <= n < 64:
        out.append(128 | (n & 127))
        n >>= 7
    out.append(n & 127)
    return bytes(out)


def vec(items):
    return uint(len(items)) + b''.join(items)


def section(tag, data):
    return bytes([tag]) + uint(len(data)) + data


def parse(src):
    cells = {}
    functions = {}
    area = name = func = None
    for lineno, raw in enumerate(src.splitlines(), 1):
        line = raw.partition('#')[0].strip()
        if not line:
            continue
        if ':' in line:
            label, line = map(str.strip, line.split(':', 1))
            if area != '.text':
                name = label
            elif label.startswith('.L'):
                labels[label] = len(code)
            else:
                func = label
                code, labels = [], {}
                functions[func] = code, labels
            if not line:
                continue
        op, *rest = line.split(None, 1)
        arg = rest[0] if rest else ''
        if op == '.section':
            area = arg.split(',')[0]
        elif op in ('.text', '.rodata', '.data', '.bss'):
            area = op
        elif op in ('.float', '.long', '.zero', '.space'):
            blank = op in ('.zero', '.space')
            if not name or name in cells or (blank and arg != '4'):
                raise ValueError(f'line {lineno}: expected one named 32-bit cell')
            if op == '.float':
                cells[name] = F, b'\x43' + struct.pack('<f', float(arg))
            else:
                cells[name] = I, iconst(0 if blank else int(arg, 0))
            name = None
        elif not op.startswith('.'):
            if area != '.text' or not func:
                raise ValueError(f'line {lineno}: instruction outside function')
            code.append((lineno, op, [s.strip() for s in arg.split(',')] if arg else []))
    return cells, functions


# Wasm instructions in evaluation order. Leave an empty suffix for copies.
INTEGER = dict(mov=b'', add=b'\x6a', sub=b'\x6b', imul=b'\x6c', shl=b'\x74',
               sar=b'\x75', shr=b'\x76', **{'and': b'\x71', 'or': b'\x72', 'xor': b'\x73'})
FLOAT = dict(movss=b'', sqrtss=b'\x91', addss=b'\x92', subss=b'\x93', mulss=b'\x94',
             divss=b'\x95', minss=b'\x96', maxss=b'\x97')
COND = {
    'cmp': dict(je=0x46, jne=0x47, jl=0x48, jb=0x49, jg=0x4a, ja=0x4b,
                jle=0x4c, jbe=0x4d, jge=0x4e, jae=0x4f),
    'ucomiss': dict(je=0x5b, jne=0x5c, jb=0x5d, ja=0x5e, jbe=0x5f, jae=0x60)
}


def branches(code, labels):
    """Plan structured Wasm blocks. Put each forward target at the end
    of a block opened in its enclosing loop, or at function entry."""
    loops, targets = {}, set()
    for pc, (_, op, args) in enumerate(code):
        if op.startswith('j'):
            dest = labels[args[0]]
            if dest > pc:
                targets.add(dest)
            elif dest in loops:
                raise ValueError('multiple back edges to ' + args[0])
            else:
                loops[dest] = pc
    blocks = {k: [] for k in [None, *loops]}
    for dest in sorted(targets, reverse=True):
        owner = max((k for k, end in loops.items() if k < dest <= end), default=None)
        blocks[owner].append(dest)
    return loops, blocks, targets


def lift(code, labels, slots, funcs, memory=None):
    def address(arg):
        ref = re.fullmatch(r'(?:dword\s+ptr\s*)?\[\s*rip\s*\+\s*([.\w]+)\s*\]', arg, re.I)
        return slots[ref[1] if ref else arg]

    def cast(src, dst):
        if src == dst:
            return b''
        return b'\xbc' if dst == I else b'\xbe'

    def load(arg, kind):
        if kind == I and re.match(r'[+\-]?\d', arg):
            return iconst(int(arg, 0))
        if memory and arg.startswith('[rdi+'):
            index, offset = memory(arg)
            return index + (b'\x2a' if kind == F else b'\x28') + offset
        idx, typ = address(arg)
        return b'\x23' + idx + cast(typ, kind)

    def store(arg, kind):
        idx, typ = address(arg)
        return cast(kind, typ) + b'\x24' + idx

    loops, blocks, targets = branches(code, labels)
    stack = list(blocks[None])
    body = bytearray(b'\x02\x40' * len(stack))
    flags = None
    for pc, (line, op, args) in enumerate(code):
        try:
            if pc in targets:
                if stack.pop() != pc:
                    raise ValueError('jump into loop')
                body += END
            if pc in loops:
                stack.extend([pc, *blocks[pc]])
                body += b'\x03\x40' + b'\x02\x40' * len(blocks[pc])
            if flags and not (op.startswith('j') and op != 'jmp'):
                raise ValueError('expected conditional jump')
            if op in COND:
                flags = op
                kind = I if op == 'cmp' else F
                body += load(args[0], kind) + load(args[1], kind)
                continue
            if op.startswith('j'):
                target = labels[args[0]]
                depth = uint(stack[::-1].index(target))
                if op == 'jmp':
                    body += b'\x0c' + depth
                else:
                    body += bytes([COND[flags][op], 0x0d]) + depth
                    flags = None
                if target <= pc:
                    if stack.pop() != target:
                        raise ValueError('crossing loops')
                    body += END
            elif op == 'ret':
                body += b'\x0f'
            elif op == 'call':
                body += b'\x10' + funcs[args[0]]
            else:
                dst, src = args
                if op == 'xorps' and dst == src:
                    body += b'\x43\0\0\0\0' + store(dst, F)
                elif op == 'cvttss2si':
                    body += load(src, F) + b'\xa8' + store(dst, I)
                elif op == 'cvtsi2ss':
                    body += load(src, I) + b'\xb2' + store(dst, F)
                elif op == 'movd':
                    body += load(src, I) + store(dst, I)
                elif memory and op in ('movss', 'mov') and dst.startswith('[rdi+'):
                    index, offset = memory(dst)
                    kind = F if op == 'movss' else I
                    body += index + load(src, kind)
                    body += (b'\x38' if kind == F else b'\x36') + offset
                elif op in INTEGER or op in FLOAT:
                    kind, table = (I, INTEGER) if op in INTEGER else (F, FLOAT)
                    if op not in ('mov', 'movss', 'sqrtss'):
                        body += load(dst, kind)
                    body += load(src, kind) + table[op] + store(dst, kind)
                else:
                    raise ValueError('unsupported instruction')
        except (KeyError, ValueError, IndexError) as err:
            raise ValueError(f"line {line}: {op} {', '.join(args)}: {err}") from err
    if flags or stack:
        raise ValueError('unclosed branch or unused comparison')
    return bytes(body)


def module(src):
    data, functions = parse(src)
    cells = {r: (I, iconst(0)) for r in 'eax ebx ecx edx esi edi r8d r9d r10d r11d'.split()}
    cells.update({f'xmm{i}': (F, b'\x43\0\0\0\0') for i in range(16)})
    # Match the two final image offsets in the native PPM driver.
    for name in ('probe_panx', 'probe_pany'):
        data[name] = (F, b'\x43\0\0\0\0')
    cells.update(data)
    slots = {key: (uint(i), typ) for i, (key, (typ, _)) in enumerate(cells.items())}
    funcs = {key: uint(i) for i, key in enumerate(functions)}
    bodies = [b'\x00' + lift(code, labels, slots, funcs) for code, labels in functions.values()]

    def put(i):
        return b'\x24' + slots[f'xmm{i}'][0]

    def wrapper(name, n):
        args = b''.join(b'\x20' + uint(i) + put(i) for i in range(n))
        return b'\x00' + args + b'\x10' + funcs[name]

    bodies.append(wrapper('pixel', 2) + b'\x23' + slots['eax'][0])
    bodies.append(wrapper('setup', 4))

    # render(width, height, y, end). The caller grows memory before rendering.
    # Use one division per coordinate so the native and browser rays agree.
    w, h, y, end, x = [b'\x20' + uint(i) for i in range(5)]  # local.get
    twice = iconst(1) + b'\x74'
    inc = iconst(1) + b'\x6a'
    u = x + twice + inc + w + b'\x6b\xb2' + h + b'\xb2\x95'
    v = h + y + twice + inc + b'\x6b\xb2' + h + b'\xb2\x95'
    u += b'\x23' + slots['probe_panx'][0] + b'\x93'
    v += b'\x23' + slots['probe_pany'][0] + b'\x93'
    offset = y + w + b'\x6c' + x + b'\x6a' + iconst(2) + b'\x74'
    bodies.append(
        b'\x01\x01' + I +                           # one local, x
        y + end + b'\x4e' + w + iconst(0) + b'\x4c\x72\x04\x40\x0f\x0b' +
        b'\x03\x40' + iconst(0) + b'\x21\x04' +     # rows
        b'\x03\x40' + u + put(0) + v + put(1) +     # columns
        b'\x10' + funcs['pixel'] + offset +
        b'\x23' + slots['eax'][0] + b'\x36\x02\x00' +
        x + inc + b'\x22\x04' + w + b'\x48\x0d\x00' + END +
        y + inc + b'\x22\x02' + end + b'\x48\x0d\x00' + END
    )

    signatures = [b'\x60' + vec(args) + vec(out) for args, out in
                  [([], []), ([F]*2, [I]), ([F]*4, []), ([I]*4, [])]]
    exports = [b'\x06memory\x02\x00']
    for i, name in enumerate((b'pixel', b'setup', b'render'), len(funcs)):
        exports.append(uint(len(name)) + name + b'\x00' + uint(i))
    # These are the values left by the last invocation of pixel.
    for key in data:
        if key.startswith('probe_'):
            name = key.encode('ascii')
            exports.append(uint(len(name)) + name + b'\x03' + slots[key][0])
    return (
        b'\0asm\x01\0\0\0' +
        section(1, vec(signatures)) +
        section(3, vec([b'\0'] * len(funcs) + [b'\1', b'\2', b'\3'])) +
        section(5, b'\x01\x00\x01') +
        section(6, vec([typ + b'\x01' + val + END for typ, val in cells.values()])) +
        section(7, vec(exports)) +
        section(10, vec([uint(len(b)+1) + b + END for b in bodies]))
    )


if __name__ == '__main__':
    if len(sys.argv) != 3:
        sys.exit('usage: lift.py input.s output.wasm')
    wasm = module(Path(sys.argv[1]).read_text(encoding='utf-8'))
    target = Path(sys.argv[2])
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_bytes(wasm)
