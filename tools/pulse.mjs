// UMBRA / two-minute TESS SPOC light curves. One JSON record per sector.
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {closeSync, constants, fstatSync, openSync, readFileSync, readSync} from 'node:fs';
import {compileFunction} from 'node:vm';

function instrument() {
  const load = name => readFileSync(new URL('../'+name,import.meta.url));
  const {Fits,Pulse} = compileFunction(
    load('web/fits.js')+'\n'+load('web/pulse.js')+'\nreturn {Fits,Pulse}'
  )();
  return {Fits,Pulse,engine:Pulse.create(load('build/pulse.wasm'))};
}

function readFits(file,limit) {
  const fd = openSync(file,constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) throw Error('Expected a regular FITS file.');
    if (stat.size > limit) throw Error('The FITS file exceeds 128 MiB.');
    const bytes = new Uint8Array(stat.size);
    for (let i=0; i<bytes.length;) {
      const n = readSync(fd,bytes,i,bytes.length-i,null);
      if (!n) throw Error('Input ended early.');
      i += n;
    }
    return bytes;
  } finally { closeSync(fd); }
}

function analyze(file,reversed,{Fits,Pulse,engine}) {
  const bytes = readFits(file,Fits.maxBytes);
  const {target,quarter,raw,valid,origin,rows} = Fits.read(bytes.buffer,{twoMinute:true});
  const {peaks,vote,total,sum} = engine.scan(reversed ? Pulse.flip(rows) : rows);
  return {
    file, sha256:createHash('sha256').update(bytes).digest('hex'),
    target, sector:quarter, raw, valid, time_origin_btjd:origin, span_days:rows.at(-1)[0],
    reversed, candidates:total, forward_votes:vote, delta_sum:sum,
    // Preserve the actual observation date even if scanning backward.
    peaks:peaks.map(p=>({
      btjd:origin+rows[reversed ? rows.length-1-p.i : p.i][0],
      scan_days:p.t, peak_percent:p.peak, pairs:p.pairs.length,
      forward_gain:p.gain[0], reverse_gain:p.gain[1], delta:p.delta
    }))
  };
}

async function main(args) {
  const reversed = args.includes('--reverse');
  const files = args.filter(a=>a!=='--reverse');
  if (!files.length || files.some(a=>a.startsWith('--'))) {
    console.error('Run make wasm, then node tools/pulse.mjs [--reverse] sector.fits [more.fits ...]');
    return args.includes('--help') ? 0 : 2;
  }
  let api;
  try { api = instrument(); }
  catch (error) {
    console.error('Cannot load UMBRA. Run make wasm first.\n'+error.message);
    return 2;
  }
  let status = 0;
  for (const file of files) {
    let result;
    try { result = analyze(file,reversed,api); }
    catch (error) { result = {file,error:error.message}; status = 1; }
    if (!process.stdout.write(JSON.stringify(result)+'\n')) await once(process.stdout,'drain');
  }
  return status;
}
process.exitCode = await main(process.argv.slice(2));
