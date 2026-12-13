// UMBRA / local light-curve batch, Node 18+. One JSON record per path.
import {createHash} from 'node:crypto';
import {once} from 'node:events';
import {closeSync, constants, fstatSync, openSync, readFileSync, readSync} from 'node:fs';
import {compileFunction} from 'node:vm';

function instrument() {
  // Load only these trusted scripts beside the runner. The paths supplied
  // on the command line are used solely for reading binary or CSV data.
  const read = path => readFileSync(new URL('../'+path, import.meta.url));
  const code = ['fits','transit','forest','reduction']
    .map(name => read('web/'+name+'.js').toString('utf8')).join('\n');
  const api = compileFunction(code+'\nreturn {Fits,fromCSV,checkSampling,reduceLight}')();
  return {...api,transit:read('build/transit.wasm'),forest:read('build/forest.wasm')};
}

// Bound memory before reading. Use a dedicated ArrayBuffer for Fits.read.
function bytesOf(path, limit) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NONBLOCK);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile()) throw Error('Expected a regular file.');
    if (stat.size > limit) throw Error('File exceeds '+limit/1048576+' MiB.');
    const bytes = new Uint8Array(stat.size);
    for (let i=0; i<bytes.length;) {
      const n = readSync(fd,bytes,i,bytes.length-i,null);
      if (!n) throw Error('Input ended early.');
      i += n;
    }
    return bytes;
  } finally { closeSync(fd); }
}

function analyze(file, {Fits,fromCSV,checkSampling,reduceLight,transit,forest}) {
  const fits = /\.fits?$/i.test(file);
  if (!fits && !/\.csv$/i.test(file)) throw Error('Expected .csv or uncompressed .fit or .fits.');
  const bytes = bytesOf(file, fits ? Fits.maxBytes : 2*1024*1024);
  const data = fits ? Fits.read(bytes.buffer) : fromCSV(new TextDecoder('utf-8',{fatal:true}).decode(bytes));
  const {rows,mission,target,origin,bjdRef,quarter,raw,valid,bin} = data;
  checkSampling(rows);
  const {fit,nullFit,validation:v,anomalies} = reduceLight({rows,transit,forest});
  // Keep the viewer's time and flux conventions. Omit the dense spectra.
  const summary = m => ({
    period_days:m.period, epoch_days:m.epoch, duration_days:m.duration,
    depth:m.depth, baseline:m.baseline, explained:m.power, supported_events:m.events
  });
  return {
    file, sha256:createHash('sha256').update(bytes).digest('hex'), mission, target,
    [mission==='TESS'?'sector':'quarter']:quarter, raw, valid, bin,
    time_origin_days:origin, bjd_reference:bjdRef ?? null,
    samples:rows.length, span_days:rows.at(-1)[0],
    search:{...summary(fit), trials:fit.trials, boxes:fit.boxes, alternatives:fit.alternatives},
    shuffled:{seed:1, period_days:nullFit.period, explained:nullFit.power},
    test:v && {train:summary(v.train), split:v.split, windows:v.windows,
               dimmer:v.dimmer, count:v.count, depth:v.depth},
    forest:{seed:2026, ...anomalies}
  };
}

async function main(paths) {
  if (!paths.length || paths[0]==='--help') {
    console.error('Run make wasm, then node tools/batch.mjs star.csv [lightcurve.fits ...]');
    return paths.length ? 0 : 2;
  }
  let api;
  try { api = instrument(); }
  catch (error) {
    console.error('Cannot load UMBRA. Run make wasm first.\n'+error.message);
    return 2;
  }
  let status = 0;
  for (const file of paths) {
    let record;
    try { record = analyze(file,api); }
    catch (error) { record = {file,error:error.message}; status = 1; }
    if (!process.stdout.write(JSON.stringify(record)+'\n')) await once(process.stdout,'drain');
  }
  return status;
}

process.exitCode = await main(process.argv.slice(2));
