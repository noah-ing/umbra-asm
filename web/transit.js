/* UMBRA / find periodic dips in [time in days, relative flux] pairs.
   Each fit is made by src/transit.s. No ephemeris or target ID is supplied. */
const Transit = (() => {
  const DATA = 32832;
  const f32 = Math.fround;

  function create(binary) {
    const k = new WebAssembly.Instance(new WebAssembly.Module(binary)).exports;

    function prepare(rows) {
      const n = rows.length;
      if (n < 32 || n > 32768) throw new RangeError('Expected 32 to 32768 rows');
      const extra = DATA + 8*n - k.memory.buffer.byteLength;
      if (extra > 0) k.memory.grow(Math.ceil(extra / 65536));
      const data = new Float32Array(k.memory.buffer, DATA, 2*n);
      const out = new Float32Array(k.memory.buffer, 0, 5);
      const [origin,zero] = rows[0];
      let last = -Infinity, offset = 0, ss = 0;
      for (const [t, y] of rows) {
        if (!Number.isFinite(t) || !Number.isFinite(y) || t <= last) {
          throw new RangeError('Expected finite data with strictly increasing times');
        }
        last = t;
        offset += y-zero;
      }
      const span = last - origin, mean = zero + offset/n;
      if (span <= 1 || span > 3650) throw new RangeError('Expected a span of 1–3650 days');
      for (const [, y] of rows) ss += (y-mean)**2;
      const sd = Math.sqrt(ss/n);
      if (!Number.isFinite(sd) || !(sd > 0)) throw new RangeError('Flux must vary');
      for (let i = 0; i < n; i++) {
        data[i*2] = rows[i][0] - origin;
        data[i*2+1] = (rows[i][1] - mean) / sd;
      }
      return {n,origin,span,mean,sd,data,out,trials:0,boxes:0};
    }

    function trial(ctx, freq, bins) {
      ctx.trials++;
      ctx.boxes += bins * (17*bins/128 + 1);
      k.transit(ctx.n,bins,bins/128,18*bins/128,freq);
      const [power,start,end,count,sum] = ctx.out;
      return {power,start,end,count,sum,bins,freq:f32(freq)};
    }

    function describe(ctx, model) {
      const {n,origin,mean,sd,data} = ctx;
      const {power,start,end,count,sum,bins,freq} = model;
      if (!count) throw new RangeError('No adequately sampled transit window');
      const period = 1/freq, phase = ((start+end)/(2*bins))%1;
      const duration = (end-start)*period/bins;
      const epoch = origin + phase*period;
      const baseline = mean - sd*sum/(n-count);
      const depth = -sd*sum*n/(count*(n-count));
      const observed = new Map();
      for (let i = 0; i < n; i++) {
        // Assign each member of the winning phase window to its own orbit.
        const p = f32(data[2*i]*freq);
        const index = Math.floor(p*bins);
        if (((index-start)&(bins-1)) >= end-start) continue;
        const cycle = Math.round(p-phase);
        const event = observed.get(cycle) || {n:0, sum:0};
        event.n++;
        event.sum += data[2*i+1];
        observed.set(cycle, event);
      }
      const centers = [];
      for (const [cycle,event] of observed) {
        if (event.n >= 2 && mean + sd*event.sum/event.n < baseline) {
          centers.push(epoch + cycle*period);
        }
      }
      return {period,epoch,duration,baseline,depth,power,centers,events:centers.length,count};
    }

    function scan(rows) {
      const ctx = prepare(rows), {span,n,out} = ctx;
      // At least two cycles. No more than 1/256 of a cycle of drift
      // between adjacent frequencies, until the browser work cap binds.
      const low = Math.max(1/20, 2/span), high = 2;
      const size = Math.min(24576, Math.ceil((high-low)*span*256)) + 1;
      const df = (high-low)/(size-1);
      const periods = new Float64Array(size), powers = new Float64Array(size);
      ctx.trials = size;
      ctx.boxes = size*128*18;
      for (let j = 0; j < size; j++) {
        const freq = f32(high - df*j);
        k.transit(n,128,1,18,freq);
        periods[j] = 1/freq;
        powers[j] = out[0];
      }

      // Refit separated peaks on a finer grid. This keeps aliases visible.
      const peaks = [];
      for (let k = 0; k < 4; k++) {
        let best = -1;
        for (let j = 0; j < size; j++) {
          if (best >= 0 && powers[j] <= powers[best]) continue;
          if (peaks.some(p => Math.abs(p.freq - 1/periods[j])*span < .2)) continue;
          best = j;
        }
        if (best < 0) break;
        const center = 1/periods[best];
        let candidate = trial(ctx,center,512);
        for (let i = -24; i <= 24; i++) {
          const f = center + i*df/8;
          if (!i || f < low || f > high) continue;
          const m = trial(ctx,f,512);
          if (m.power > candidate.power) candidate = m;
        }
        peaks.push(candidate);
      }
      peaks.sort((a,b) => b.power-a.power);
      const center = peaks[0].freq;
      let model = trial(ctx,center,2048);
      for (let i = -8; i <= 8; i++) {
        const f = center + i*df/64;
        if (!i || f < low || f > high) continue;
        const m = trial(ctx,f,2048);
        if (m.power > model.power) model = m;
      }
      const result = describe(ctx,model);
      result.trials = ctx.trials;
      result.boxes = ctx.boxes;
      result.periods = periods;
      result.powers = powers;
      result.alternatives = peaks.slice(1).map(p => ({period:1/p.freq, power:p.power}));
      return result;
    }

    scan.fit = (rows, period) => {
      const ctx = prepare(rows);
      if (!Number.isFinite(period) || period < .1 || period > ctx.span) {
        throw new RangeError('Period must be between 0.1 days and the observation span');
      }
      return describe(ctx,trial(ctx,1/period,2048));
    };
    // Freeze the model on the first 70% of samples, then evaluate its
    // predictions on the untouched last 30%. No refitting or peak choice.
    scan.holdout = rows => {
      const split = Math.floor(7*rows.length/10);
      const train = scan(rows.slice(0,split));
      const {period,epoch,duration} = train;
      const groups = new Map();
      let inSum=0, outSum=0, count=0, outside=0;
      for (let i=split; i<rows.length; i++) {
        const [t,y] = rows[i];
        if (!Number.isFinite(t) || !Number.isFinite(y) || t<=rows[i-1][0]) {
          throw new RangeError('Invalid held-out observation');
        }
        const cycle = Math.round((t-epoch)/period);
        const center = epoch + cycle*period;
        if (Math.abs(t-center) < duration/2) {
          const group = groups.get(center) || {n:0,sum:0};
          group.n++;
          group.sum += y;
          groups.set(center,group);
          inSum += y;
          count++;
        } else {
          outSum += y;
          outside++;
        }
      }
      const centers = Array.from(groups.keys());
      const valid = outside>0 && count>0;
      const depth = valid ? outSum/outside - inSum/count : null;
      let dimmer=0;
      for (const {n,sum} of groups.values()) {
        if (valid && sum/n < outSum/outside) dimmer++;
      }
      return {train,split,windows:groups.size,dimmer,depth,centers,count};
    };
    return scan;
  }

  // Seeded Fisher–Yates permutation. A control for time ordering, not a
  // statistical false-alarm probability. No times or fluxes are invented.
  function shuffle(rows, seed=1) {
    let state = seed >>> 0 || 1;
    const copy = rows.map(([t,y]) => [t,y]);
    for (let i = rows.length-1; i > 0; i--) {
      state ^= state << 13; state ^= state >>> 17; state ^= state << 5;
      const j = Math.floor((state >>> 0) * (i+1) / 4294967296);
      [copy[i][1],copy[j][1]] = [copy[j][1],copy[i][1]];
    }
    return copy;
  }
  return {create,shuffle};
})();
