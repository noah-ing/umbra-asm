// Whole-pipeline check. The native executable parses its own CSV, builds
// its own grid, selects peaks, fits windows and emits one line of JSON.
import assert from 'node:assert/strict';
import {execFileSync, spawnSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {runInThisContext} from 'node:vm';

const survey = './build/survey';
const read = file => readFileSync(file, 'utf8');
const Transit = runInThisContext(read('web/transit.js') + '\nTransit');
const scan = Transit.create(readFileSync('build/transit.wasm'));
const parse = csv => csv.trim().split(/\r?\n/).filter(line => line !== 'time_days,flux')
  .map(line => line.split(',').map(Number));
let matches = 0, rejects = 0;

function check(input) {
  const rows = parse(input);
  const fit = scan(rows);
  const out = JSON.parse(execFileSync(survey, [], {input}));
  assert.equal(out.samples, rows.length);
  assert.equal(out.in_box, fit.count);
  for (const key of ['events','trials','boxes']) assert.equal(out[key], fit[key]);
  const close = (field, value, tolerance) => assert.ok(
    Math.abs(out[field]-value) <= tolerance, field+' '+out[field]+' vs '+value);
  close('period_days', fit.period, 5.01e-11);
  close('duration_hours', fit.duration*24, 5.01e-10);
  close('baseline', fit.baseline, 5.01e-13);
  close('depth_ppm', fit.depth*1e6, 5.01e-4);
  close('power', fit.power, 5.01e-10);
  // A large absolute start time can lose low bits in the JS epoch.
  const phase = (fit.epoch - rows[0][0])/fit.period;
  assert.equal(out.phase, Math.round(phase*4096)/4096);
  matches++;
  return out;
}

for (const star of ['hat-p-7', 'kepler-10']) check(read('data/'+star+'.csv'));

// Offset clock, irregular cadence, a dimming that wraps across phase zero,
// CRLF line endings, no final newline and no CSV header.
const injection = Array.from({length:600}, (_,i) => {
  const t = i*.012 + .001*Math.sin(i);
  const p = (t+.01)/1.732;
  const y = 1+.0003*Math.sin(11*i) - (Math.abs(p-Math.round(p))<.035 ? .004:0);
  return (2454833+t).toFixed(8)+','+y.toFixed(10);
}).join('\r\n');
const recovered = check(injection);
assert.ok(Math.abs(recovered.period_days-1.732)<.004);
assert.ok(recovered.phase>.9 && recovered.events>=4);

// Small and large records. The last two exercise the frequency-grid cap
// and a span so short that only one separated candidate can be refined.
const series = (n,dt) => Array.from({length:n}, (_,i) =>
  (i*dt).toFixed(8)+','+(i%4 ? '1':'0.999')).join('\n');
const small = series(32, .25);
check('time_days,flux\r\n'+small.replaceAll('\n','\r\n')+'\r\n');
check(series(32, 3650/31));
check(series(32768, 1.01/32767));

function reject(input, args = []) {
  const p = spawnSync(survey, args, {input});
  assert.equal(p.error, undefined);
  assert.equal(p.signal, null);
  assert.equal(p.status, 2);
  assert.equal(p.stdout.length, 0);
  assert.ok(p.stderr.length > 0);
  rejects++;
}
reject('', ['extra']);
for (const prefix of ['', 't', 'time_days,flux', 'time_days,flux\n']) reject(prefix);
for (const first of ['other,header','-1,1','0,0','0,1001','0,1,1','0','0,.5','0,1.',
  '0,1.0.1','0, 1','0,NaN','0,1e0','0,1\0','0,0000000000000001','0,1\r\r','0,1\n']) {
  reject(first+small.slice(small.indexOf('\n')));
}
reject(small+'\r');
reject(small+'\n1,1');
reject(small+'\n7.75,1');
reject(small.replaceAll('0.999','1'));
reject(series(31,.25));
reject(series(32,1/31));
reject(series(32,.03));
reject(series(32,120));
reject(series(32769,.01));
// A valid CSV can still fail the sampling cuts. At two cycles per day
// all measurements land in the same phase bin.
reject(series(31,1e-8)+'\n1.000000001,1');
reject(Buffer.alloc(2097153));
console.log('Native survey matched all 11 fields on '+matches+' records, rejected '+rejects+' invalid inputs');
