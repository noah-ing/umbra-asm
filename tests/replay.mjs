// Run from the repository root after rendering both 48-second scores.
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {createHash} from 'node:crypto';
import {mkdtempSync, readFileSync, rmSync, writeFileSync} from 'node:fs';
import {resolve} from 'node:path';
import {runInNewContext} from 'node:vm';

const read = path => readFileSync(path, 'utf8');
const score = readFileSync('build/replay.s16le');
const digest = data => createHash('sha256').update(data).digest('hex');
assert.equal(digest(readFileSync('build/score.s16le')),
  'f123581bc64b389c8cca3b66d35f73c9b07ff9347f8a659da6079c881a1f7229');
assert.equal(digest(score), '67744255428b32afd7b530e5ecdf298d13033836f84795cfd1e89e74bb854d61');
assert.equal(score.length, 48 * 48000 * 4);
assert.equal(score.readUInt32LE(0), 0);
assert.equal(score.readUInt32LE(score.length - 4), 0);

// Check that the score uses the five fixed-window depths in screen order.
const part = read('src/replay.inc');
const Clock = runInNewContext(read('web/clock.js') + '\nClock');
const [a,b,c] = [...part.matchAll(/^\.equ epoch_[abc],\s*(\d+)/gm)].map(m => +m[1]/1e10);
const turns = Math.round((c-a)/(c-b));
assert.equal(turns, 10);
const model = {epoch:a, period:(c-a)/turns, width:5/24};
const hz = 2**28/(86400 * model.period);
assert.ok(Math.abs(hz - 68.6012612288) < 1e-9);
const measured = ['kepler-10', 'kepler-10-q6', 'kepler-10-q2'].flatMap(name => {
  const origin = JSON.parse(read('data/' + name + '.json')).time_origin_bkjd;
  const rows = read('data/' + name + '.csv').trim().split('\n').slice(1)
    .map(line => line.split(',').map(Number));
  return Array.from(Clock.predict(model, {origin,rows}), w => Math.round(w.depth*1e6));
});
const strikes = /^([ \t]+strike\s+(\d+),\s*\w+,\s*)(\d+),/gm;
const hits = [...part.matchAll(strikes)];
assert.deepEqual(hits.map(m => +m[2]), [7,14,16,34,38]);
assert.deepEqual(hits.map(m => +m[3]), measured);

// Set one held-out depth at a time to zero. Every earlier sample must
// match exactly. The waveform must change within 5 ms.
const tmp = mkdtempSync('build/score-');
try {
  for (const second of [34,38]) {
    const edited = part.replace(strikes, (line,prefix,t) => +t===second ? prefix+'0,' : line);
    writeFileSync(tmp+'/replay.inc', edited);
    execFileSync(process.env.AS || 'as', ['--64','--defsym','REPLAY=1','-I','.',
      '-o','replay.o',resolve('src/score.s')], {cwd:tmp});
    execFileSync(process.env.LD || 'ld', ['-s','-z','noexecstack','-o','replay','replay.o'], {cwd:tmp});
    const muted = execFileSync(resolve(tmp,'replay'), {maxBuffer:score.length+4096});
    assert.equal(muted.length, score.length);
    const start = second*48000*4;
    assert.ok(score.subarray(0,start).equals(muted.subarray(0,start)));
    assert.ok(!score.subarray(start,start+960).equals(muted.subarray(start,start+960)));
  }
} finally {
  rmSync(tmp, {recursive:true,force:true});
}
console.log('Both tracks match. Five amplitudes match the data. Q2 changes first affect the mix at 34 s and 38 s.');
