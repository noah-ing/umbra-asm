/* Keep both load segments contiguous on disk, a page apart in memory.
   Linux/x86-64, 4 KiB pages. Code stays read-only. */
ENTRY(_start)
PHDRS {
  code PT_LOAD FILEHDR PHDRS FLAGS(5);
  data PT_LOAD FLAGS(6);
  stack PT_GNU_STACK FLAGS(6);
}
SECTIONS {
  . = 0x400000 + SIZEOF_HEADERS;
  .text : { *(.text) *(.rodata) } :code
  . += 0x1000;
  .data : { *(.data) } :data
  .bss : { *(.bss) *(COMMON) } :data
}
