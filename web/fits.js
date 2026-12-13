/* One uncompressed Kepler or TESS SPOC light curve. All work stays local. */
const Fits = (() => {
  const maxBytes = 128 * 1024 * 1024;
  const block = 2880;
  const pad = n => Math.ceil(n / block) * block;
  const fail = message => { throw new Error(message); };

  // FITS cards are 80 ASCII bytes. A slash inside quotes belongs to the string.
  function header(bytes, start) {
    const h = Object.create(null);
    const limit = Math.min(bytes.length, start + 64*block);
    for (let i = start; i + 80 <= limit; i += 80) {
      const card = String.fromCharCode(...bytes.subarray(i, i+80));
      if (/[^ -~]/.test(card)) fail('Expected a plain FITS header.');
      const key = card.slice(0, 8).trim();
      if (key === 'END' && !card.slice(8).trim()) return [h, pad(i+80)];
      if (card.slice(8, 10) !== '= ') continue;
      if (key in h) fail('Duplicate FITS header keyword.');
      const value = card.slice(10).trimStart();
      if (value.startsWith("'")) {
        const match = /^'((?:[^']|'')*)'\s*(?:\/|$)/.exec(value);
        if (!match) fail('Malformed string in the FITS header.');
        h[key] = match[1].replace(/''/g, "'").trim();
      } else {
        h[key] = value.split('/', 1)[0].trim();
      }
    }
    fail('Missing END card or oversized FITS header.');
  }

  function integer(h, key, max) {
    const value = h[key];
    if (!/^\+?\d+$/.test(value) || +value > max) fail('Invalid or missing FITS field ' + key + '.');
    return +value;
  }

  function number(value) {
    return /^[+-]?(?:\d+\.?\d*|\.\d+)(?:[ED][+-]?\d+)?$/i.test(value)
      ? Number(value.replace(/[Dd]/, 'E')) : NaN;
  }

  function columns(h, width) {
    const sizes = {L:1, B:1, A:1, I:2, J:4, K:8, E:4, D:8, C:8, M:16};
    const get = {E:'getFloat32', D:'getFloat64', B:'getUint8', I:'getInt16', J:'getInt32'};
    const wanted = {TIME:'ED', PDCSAP_FLUX:'ED', QUALITY:'BIJ', SAP_QUALITY:'BIJ'};
    const fields = Object.create(null);
    let offset = 0;
    const count = integer(h, 'TFIELDS', 128);
    for (let i=1; i<=count; i++) {
      const form = /^(\d*)([LXBIJKAEDCM])$/.exec(h['TFORM'+i]);
      if (!form) fail('Only fixed-width FITS columns are supported.');
      const n = Number(form[1] || '1'), type = form[2];
      const name = (h['TTYPE'+i] || '').toUpperCase();
      if (Object.hasOwn(wanted, name)) {
        if (fields[name] || n !== 1 || !wanted[name].includes(type)) {
          fail('Expected one scalar ' + name + ' column.');
        }
        if (number(h['TSCAL'+i] ?? '1') !== 1 || number(h['TZERO'+i] ?? '0') !== 0 ||
            number(h['TNULL'+i] ?? '-1') === 0) {
          fail('Scaled or zero-null photometry columns are unsupported.');
        }
        fields[name] = {offset, method:get[type], unit:h['TUNIT'+i]};
      }
      offset += type === 'X' ? Math.ceil(n/8) : n*sizes[type];
    }
    if (offset !== width) fail('Column widths disagree with the FITS row length.');
    if (!fields.TIME || !fields.PDCSAP_FLUX || !(fields.SAP_QUALITY || fields.QUALITY)) {
      fail('Choose a Kepler or TESS light curve with TIME, PDCSAP_FLUX and quality flags.');
    }
    if (fields.SAP_QUALITY && fields.QUALITY) fail('Ambiguous quality columns.');
    return fields;
  }

  function read(buffer, {twoMinute=false}={}) {
    if (!(buffer instanceof ArrayBuffer)) fail('Expected a FITS file as an ArrayBuffer.');
    if (buffer.byteLength > maxBytes) fail('The FITS file exceeds 128 MiB.');
    const bytes = new Uint8Array(buffer), view = new DataView(buffer);
    if (bytes[0] === 31 && bytes[1] === 139) fail('Unzip this file first, then choose the .fits file.');
    if (String.fromCharCode(...bytes.subarray(0, 8)) !== 'SIMPLE  ') fail('Choose an uncompressed .fits light curve.');
    if (bytes.length % block) fail('Truncated FITS file. Check the download.');
    const [primary, next] = header(bytes, 0);
    if (primary.SIMPLE !== 'T' || primary.NAXIS !== '0' || primary.BITPIX !== '8') {
      fail('Expected a light curve with an empty primary FITS image.');
    }
    const [h, start] = header(bytes, next);
    if (h.XTENSION !== 'BINTABLE' || h.EXTNAME !== 'LIGHTCURVE' || h.BITPIX !== '8' ||
        h.NAXIS !== '2' || h.PCOUNT !== '0' || h.GCOUNT !== '1') {
      fail('The first extension must be a fixed-width LIGHTCURVE table. Choose a Kepler or TESS light curve.');
    }
    const width = integer(h, 'NAXIS1', 65536);
    const raw = integer(h, 'NAXIS2', 1000000);
    if (!width || !raw || start + pad(width*raw) > bytes.length) fail('Empty or incomplete FITS table.');
    const fields = columns(h, width);
    const telescope = (primary.MISSION || primary.TELESCOP || h.TELESCOP || '').toUpperCase();
    if (telescope !== 'KEPLER' && telescope !== 'TESS') fail('Only Kepler and TESS light curves are supported.');
    const tess = telescope === 'TESS', mission = tess ? 'TESS' : 'Kepler';
    const tag = tess ? 'TIC' : 'KIC', idKey = tess ? 'TICID' : 'KEPLERID';
    const id = primary[idKey] || h[idKey] || (primary.OBJECT || h.OBJECT || '').replace(/^(TIC|KIC)\s*/i,'');
    const target = /^\d{1,16}$/.test(id) ? tag + ' ' + id : mission + ' target';
    const segment = tess ? 'SECTOR' : 'QUARTER';
    const quarter = /^\d{1,4}$/.test(primary[segment] ?? h[segment]) ? +(primary[segment] ?? h[segment]) : '?';
    const bjdRef = tess ? 2457000 : 2454833;
    const unit = (fields.TIME.unit || 'd').toUpperCase().replace(/\s/g,'').replace(/,DAYS?$/,'');
    if (!/^D(AY)?S?$/i.test(h.TIMEUNIT || 'd') ||
        !['D','DAY','DAYS', tess ? 'BTJD' : 'BKJD', 'BJD-'+bjdRef, 'BJD-'+bjdRef+'.0'].includes(unit) ||
        (h.TIMESYS || 'TDB') !== 'TDB' || number(h.TIMEZERO ?? '0') !== 0 ||
        number(h.BJDREFI ?? String(bjdRef)) + number(h.BJDREFF ?? '0') !== bjdRef) {
      fail('Expected unshifted Kepler or TESS barycentric times in days.');
    }

    // DataView uses FITS big-endian order by default. Keep native row indices
    // for binning so rejecting a bad cadence never shifts all subsequent bins.
    const getter = col => i => view[col.method](start + i*width + col.offset);
    const time = getter(fields.TIME), flux = getter(fields.PDCSAP_FLUX);
    const quality = getter(fields.SAP_QUALITY || fields.QUALITY);
    const cadence = number(h.TIMEDEL ?? '0');
    if (!Number.isFinite(cadence) || cadence < 0 || (h.TIMEDEL && !cadence)) fail('Invalid cadence in the FITS header.');
    if (twoMinute) {
      if (!tess || !fields.QUALITY || !/^spoc-/i.test(primary.PROCVER || h.PROCVER || '')) {
        fail('Choose a TESS SPOC light curve with two-minute exposures.');
      }
      if (Math.abs(cadence*86400-120) > 0.1) fail('Expected a two-minute TESS cadence (120 s).');
      if (raw > 32768) fail('Choose a single sector with at most 32,768 raw samples.');
    }
    const bin = twoMinute ? 1 : Math.min(raw, Math.max(1, Math.ceil(raw/8192), cadence ? Math.round(5/1440/cadence) : 1));
    const all = new Float64Array(raw), rows = [];
    let valid = 0, last = -Infinity, firstGood;
    for (let a=0; a<raw; a+=bin) {
      let n=0, sumT=0, sumF=0, previous=a, gap=false;
      for (let i=a; i<Math.min(a+bin,raw); i++) {
        const t=time(i), f=flux(i);
        if (quality(i) !== 0 || !Number.isFinite(t) || !Number.isFinite(f) || f<=0) continue;
        if (t <= last) fail('Usable FITS times must be strictly increasing.');
        if (n && cadence && t-last > (i-previous+0.5)*cadence) gap=true;
        if (!valid) firstGood=t;
        all[valid++]=f;
        last=t; previous=i;
        n++; sumT+=t; sumF+=f;
      }
      if (!gap && n > bin/2) rows.push([sumT/n, sumF/n]);
    }
    if (twoMinute) {
      // One row per good sample, bounded by the raw count. Gaps are allowed.
      if (valid < 32) fail('Need at least 32 good two-minute samples.');
      let shortest = Infinity;
      for (let i=1; i<valid; i++) shortest = Math.min(shortest, (rows[i][0]-rows[i-1][0])*86400);
      // Barycentric correction shifts the observed cadence slightly.
      if (shortest < 119.9) fail('Two-minute samples overlap. Check the time stamps.');
      if (shortest > 120.1) fail('No adjacent two-minute samples after quality filtering.');
    }
    if (!rows.length) fail('No usable bins after filtering quality flags and nonpositive or missing flux.');
    const sorted = all.subarray(0,valid).sort();
    const mid = valid >> 1;
    const median = valid%2 ? sorted[mid] : sorted[mid-1]/2 + sorted[mid]/2;
    const origin = rows[0][0];
    for (const row of rows) {
      row[0] -= origin;
      row[1] /= median;
      if (!Number.isFinite(row[0]) || !Number.isFinite(row[1]) || row[1] <= 0) fail('Invalid time or flux range.');
      if (twoMinute && row[1] > 1000) fail('Flux exceeds 1,000 times the median.');
    }
    return {rows,origin,firstGood,target,mission,quarter,raw,valid,bin,median,bjdRef,cadence};
  }
  return {read,maxBytes};
})();
