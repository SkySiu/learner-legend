/* Learner Legend: mended by tools/web_patch.py (docs/api/web.md) */
async function llUnzip(buffer) {
	if (typeof DecompressionStream === 'function') {
		return new Uint8Array(await new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
	}
	return llInflate(new Uint8Array(buffer));
}
// RFC 1952 round RFC 1951
function llInflate(from) {
	const flags = from[3];
	let at = 10;
	if (flags & 4) {
		at += 2 + from[at] + from[at + 1] * 256;
	}
	for (const flag of [8, 16]) {
		if (flags & flag) {
			while (from[at++]) { /* a name, a remark */ }
		}
	}
	if (flags & 2) {
		at += 2;
	}
	const end = from.length;
	const out = new Uint8Array(new DataView(from.buffer, from.byteOffset + end - 4, 4).getUint32(0, true));
	let n = 0, held = 0, bits = 0;
	const take = (want) => {
		while (bits < want) {
			held |= from[at++] << bits;
			bits += 8;
		}
		const got = held & (1 << want) - 1;
		held >>>= want;
		bits -= want;
		return got;
	};
	// a code's table: for the next 15 bits of the stream, its sign * 16 + its length
	const table = (sizes) => {
		const many = new Uint16Array(16), next = new Uint16Array(16);
		sizes.forEach((size) => { many[size]++; });
		many[0] = 0;
		for (let size = 1, code = 0; size < 16; size++) {
			code = code + many[size - 1] << 1;
			next[size] = code;
		}
		const made = new Uint16Array(32768);
		sizes.forEach((size, sign) => {
			if (size) {
				let code = next[size]++, turned = 0;
				for (let i = 0; i < size; i++) {
					turned = turned << 1 | code & 1;
					code >>= 1;
				}
				for (let i = turned; i < 32768; i += 1 << size) {
					made[i] = sign * 16 + size;
				}
			}
		});
		return made;
	};
	const sign = (made) => {
		while (bits < 15 && at < end) {
			held |= from[at++] << bits;
			bits += 8;
		}
		const one = made[held & 32767];
		held >>>= one & 15;
		bits -= one & 15;
		return one >> 4;
	};
	const LONG = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258];
	const LONG_MORE = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
	const BACK = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577];
	for (let last = 0; !last;) {
		last = take(1);
		const kind = take(2);
		if (kind === 0) {
			// (whole bytes of it may be waiting in `held`)
			held >>>= bits & 7;
			bits -= bits & 7;
			let size = take(8) | take(8) << 8;
			take(8);
			take(8);
			for (; size && bits; size--) {
				out[n++] = take(8);
			}
			out.set(from.subarray(at, at + size), n);
			at += size;
			n += size;
			continue;
		}
		let letters, backs;
		if (kind === 1) {
			letters = table([].concat(Array(144).fill(8), Array(112).fill(9), Array(24).fill(7), Array(8).fill(8)));
			backs = table(Array(30).fill(5));
		} else {
			const nl = take(5) + 257, nb = take(5) + 1, nc = take(4) + 4;
			const sizes = Array(19).fill(0);
			for (let i = 0; i < nc; i++) {
				sizes[[16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15][i]] = take(3);
			}
			const code = table(sizes);
			const all = [];
			while (all.length < nl + nb) {
				const one = sign(code);
				if (one < 16) {
					all.push(one);
				} else {
					const what = one === 16 ? all[all.length - 1] : 0;
					for (let i = one === 16 ? 3 + take(2) : one === 17 ? 3 + take(3) : 11 + take(7); i > 0; i--) {
						all.push(what);
					}
				}
			}
			letters = table(all.slice(0, nl));
			backs = table(all.slice(nl));
		}
		for (;;) {
			const one = sign(letters);
			if (one < 256) {
				out[n++] = one;
				continue;
			}
			if (one === 256) {
				break;
			}
			let size = LONG[one - 257] + take(LONG_MORE[one - 257]);
			const far = sign(backs);
			let back = BACK[far];
			const more = far > 3 ? (far >> 1) - 1 : 0;
			back += take(more);
			for (; size; size--, n++) {
				out[n] = out[n - back];
			}
		}
	}
	return out;
}
const llChip = window.llChip = { buffers: 0, pictures: 0, surfaces: 0, screens: 0, sent: 0, waits: 0, most: 0 };
// (what a dot of each kind takes; those the engine uses: drivers/gles3/storage/texture_storage.cpp)
const llDots = { 33321: 1, 33330: 1, 33323: 2, 33325: 2, 33189: 2, 36194: 2, 32849: 3, 35905: 3, 34843: 6, 34842: 8, 33328: 8, 36013: 8, 34837: 12, 34836: 16, 36208: 16, 36226: 16, 36214: 8, 36232: 8, 33339: 8, 33340: 8, 6409: 1, 6406: 1, 6403: 1, 6410: 2, 6407: 3 };
const llBound = { 34962: 34964, 34963: 34965, 35345: 35368, 35982: 35983, 36662: 36662, 36663: 36663, 35051: 35053, 35052: 35055 };
function llCount(one, kind, bytes) {
	const n = Math.round(bytes);
	if (n !== one.llBytes) {
		llChip[kind] += n - (one.llBytes || 0);
		one.llBytes = n;
	}
}
function llGone(one, kind) {
	if (one && one.llBytes) {
		llChip[kind] -= one.llBytes;
		one.llBytes = 0;
	}
}
let llFrame = 0, llAsked = 0, llHears = false;
function llBrake(gl, bytes) {
	if (bytes < 65536) {
		return;
	}
	llChip.sent += bytes;
	llFrame += bytes;
	llChip.most = Math.max(llChip.most, llFrame);
	if (!llHears) {
		llHears = true;
		requestAnimationFrame(() => { llFrame = llAsked = 0; llHears = false; });
	}
	if (llFrame - llAsked > (window.llStops.gentle ? 4e6 : 16e6)) {
		llAsked = llFrame;
		llChip.waits++;
		gl.getError();
	}
}
function llHold(gl, target, size) {
	const one = gl.getParameter(llBound[target]);
	if (one) {
		llCount(one, 'buffers', Math.ceil(size / 16384) * 16384);
		llBrake(gl, size);
	}
}
function llPicture(gl, one, name, a) {
	const flat = name.endsWith('2D'), d = flat ? 1 : a[5], at = a[0] + ':' + a[1];
	let bytes = 0;
	if (name.startsWith('texStorage')) {
		// (all its levels at once, each a quarter of the last)
		for (let i = 0, w = a[3], h = a[4]; i < a[1]; i++, w = Math.max(w >> 1, 1), h = Math.max(h >> 1, 1)) {
			bytes += w * h * d * (llDots[a[2]] || 4);
		}
		bytes *= a[0] === 34067 ? 6 : 1;
		return llCount(one, 'pictures', bytes);
	}
	if (name.startsWith('compressed')) {
		const from = flat ? 6 : 7;
		bytes = typeof a[from] === 'number' ? a[from] : a[from + 2] || a[from].byteLength;
	} else {
		bytes = a[3] * a[4] * d * (llDots[a[2]] || 4);
	}
	// (one side or level after another; mostly there is but one, the same size again)
	const sides = one.llSides || (one.llSides = {});
	if (sides[at] !== bytes) {
		llCount(one, 'pictures', (one.llBytes || 0) + bytes - (sides[at] || 0));
		sides[at] = bytes;
	}
	if (a[a.length - 1] !== null && a[flat ? 8 : 9] !== null) {
		llBrake(gl, bytes);
	}
}
function llSurface(gl, name, a) {
	if (name === 'deleteRenderbuffer') {
		return llGone(a[0], 'surfaces');
	}
	const one = name.startsWith('renderbuffer') && gl.getParameter(gl.RENDERBUFFER_BINDING);
	if (one) {
		const [samples, kind, w, h] = name === 'renderbufferStorage' ? [1, a[1], a[2], a[3]] : [Math.max(a[1], 1), a[2], a[3], a[4]];
		llCount(one, 'surfaces', samples * w * h * (llDots[kind] || 4));
	}
}
// THE BROWSER MAY TAKE THE PICTURE AWAY FROM THE MOMENT IT IS MADE (tools/web/stops.js llLost): it is made early, for the
// drawing programs, and the engine is still on its way then. So the page listens for itself, from the first moment, and once.
function llWatch(canvas) {
	if (!canvas.llWatched) {
		canvas.llWatched = true;
		canvas.addEventListener('webglcontextlost', (event) => {
			event.preventDefault();
			window.llLost(canvas.llSave);
		});
	}
}
function llFirst(gl) {
	// (the picture itself: two shown in turn and one being drawn, and its depth if the engine asks for one)
	const its = gl.getContextAttributes() || {};
	llChip.screens = 3 + (its.depth || its.stencil ? 1 : 0);
	const rule = gl.getExtension('WEBGL_provoking_vertex');
	if (rule) {
		rule.provokingVertexWEBGL(rule.FIRST_VERTEX_CONVENTION_WEBGL);
	}
}
// The texts of a program that is made are taken off it (`all`: and thrown away: nobody else uses them).
function llLoose(gl, program, all) {
	for (const one of gl.getAttachedShaders(program) || []) {
		gl.detachShader(program, one);
		if (all) {
			gl.deleteShader(one);
		}
	}
}
// index.programs.bin: {attrs, lines: [...], texts: [[first line, how many, ...], ...], programs:
// [[the corners' text, the paint's text, [values written out, how] or null, when], ...]}; `when`: under
// which skies it is drawn with, a letter each (tools/web_programs.js RUNS), '' if never.
// With no list (tools/web_programs.js, which writes it): every program is put off, and `rows` says all of them.
function llProgramBook(list, begin) {
	const lines = list ? list.lines : [], texts = list ? list.texts : [];
	// (texts the list does not have, whole: all of them with no list; else, of another browser's or chip's, those
	// with every kind of lamp in them, which are the ones the engine asks for and never draws with)
	const more = [];
	const lamps = (source) => /\n#define BASE_PASS\s/.test(source) && !/\n#define DISABLE_LIGHT_OMNI\s/.test(source);
	const rows = list ? list.programs.map(([corners, paint, out, when]) => ({ corners, paint, out, when, one: null })) : [];
	const key = (corners, paint, out) => corners + '|' + paint + '|' + (out ? out[0].join() + '|' + out[1] : '');
	const by = new Map(rows.map((row) => [key(row.corners, row.paint, row.out), row]));
	// (a text is known again by its length, and then line by line: kept whole beside the engine's own they were 40 MB)
	const upto = [0];
	for (const line of lines) {
		upto.push(upto[upto.length - 1] + line.length + 1);
	}
	const lengths = new Map();
	texts.forEach((runs, i) => {
		let long = -1;
		for (let k = 0; k < runs.length; k += 2) {
			long += upto[runs[k] + runs[k + 1]] - upto[runs[k]];
		}
		lengths.set(long, [...(lengths.get(long) || []), i]);
	});
	const same = (i, text) => {
		if (i >= texts.length) {
			return more[i - texts.length] === text;
		}
		for (let k = 0, at = 0; k < texts[i].length; k += 2) {
			for (let n = texts[i][k], end = n + texts[i][k + 1]; n < end; n++) {
				if (!text.startsWith(lines[n], at)) {
					return false;
				}
				at += lines[n].length + 1;
			}
		}
		return true;
	};
	const text = (i) => {
		if (i >= texts.length) {
			return more[i - texts.length];
		}
		const out = [];
		for (let k = 0; k < texts[i].length; k += 2) {
			out.push(...lines.slice(texts[i][k], texts[i][k] + texts[i][k + 1]));
		}
		return out.join('\n');
	};
	const shaders = new Map();
	const shader = (gl, kind, i) => {
		if (!shaders.has(i)) {
			const one = gl.createShader(kind);
			gl.shaderSource(one, text(i));
			gl.compileShader(one);
			shaders.set(i, one);
		}
		return shaders.get(i);
	};
	const make = (gl, row) => {
		const one = row.one = gl.createProgram();
		gl.attachShader(one, shader(gl, gl.VERTEX_SHADER, row.corners));
		gl.attachShader(one, shader(gl, gl.FRAGMENT_SHADER, row.paint));
		if (row.out) {
			gl.transformFeedbackVaryings(one, row.out[0], row.out[1]);
		}
		gl.linkProgram(one);
		// (nothing is asked here: a question would wait for the answer)
		return one;
	};
	const said = {
		rows, texts: more, taken: 0, others: 0, off: 0, late: 0, strange: false,
		get made() { return rows.filter((row) => row.one || row.gone).length; },
		known(one, source) {
			let i = (lengths.get(source.length) || []).find((k) => same(k, source));
			if (i === undefined && (!list || lamps(source))) {
				i = texts.length + more.push(source) - 1;
				lengths.set(source.length, [...(lengths.get(source.length) || []), i]);
			}
			one.llText = i;
			return one.llKnown = i !== undefined;
		},
		/** The engine asks for a program: the one that is ready, the same one if it is put off, or null (it makes it itself). */
		take(gl, program) {
			const [a, b] = program.llShaders || [];
			if (a && b && a.llText !== undefined && b.llText !== undefined) {
				let row = by.get(key(a.llText, b.llText, program.llOut)) || by.get(key(b.llText, a.llText, program.llOut));
				if (!row && (!list || a.llText >= texts.length && b.llText >= texts.length)) {
					const [corners, paint] = gl.getShaderParameter(a, gl.SHADER_TYPE) === gl.VERTEX_SHADER ? [a, b] : [b, a];
					row = { corners: corners.llText, paint: paint.llText, out: program.llOut || null, when: '', one: null };
					rows.push(row);
					by.set(key(row.corners, row.paint, row.out), row);
				}
				// (one asked for a second time, its paint made anew, is put off as well)
				if (row && (row.gone || !row.when)) {
					said.off++;
					program.llLater = { row, told: false, names: [], blocks: [], bound: [], set: [] };
					return program;
				}
				if (row && begin && begin.gl === gl) {
					const ready = row.one || make(gl, row);      // (the engine is quicker: this one next)
					row.gone = true;
					row.one = null;
					if (gl.getProgramParameter(ready, gl.LINK_STATUS)) {
						said.taken++;
						ready.llTaken = true;
						llLoose(gl, ready, false);              // (others are still made of the same texts)
						return ready;
					}
				}
			}
			said.others++;
			if (!said.taken && said.others === 4) {
				// (none of those made ahead is what the engine asks for here: another browser has other texts.
				// They are let go, some forty that nothing would ever be drawn with, and no more are made)
				said.strange = true;
				for (const row of rows.filter((it) => it.one)) {
					gl.deleteProgram(row.one);
					row.one = null;
				}
			}
			for (const one of [a, b]) {
				if (one && one.llKnown) {
					one.llKnown = false;
					gl.shaderSource(one, text(one.llText));
					gl.compileShader(one);
				}
			}
			return null;
		},
		/** One that was put off is to be drawn with after all. */
		now(GL, gl, program) {
			const { row, names, blocks, bound, set } = program.llLater, number = program.name;
			const one = make(gl, row);
			for (const i of [row.corners, row.paint]) {
				gl.deleteShader(shaders.get(i));          // (the program keeps it)
				shaders.delete(i);
			}
			row.gone = true;
			row.one = null;
			row.drawn = true;
			said.late++;
			if (!gl.getProgramParameter(one, gl.LINK_STATUS)) {
				console.error('Learner Legend: a drawing program cannot be made: ' + gl.getProgramInfoLog(one));
			}
			one.llTaken = true;
			llLoose(gl, one, false);
			gl.useProgram(one);
			one.name = number;
			one.maxUniformLength = one.maxAttributeLength = one.maxUniformBlockNameLength = 0;
			one.uniformIdCounter = names.length + 1;
			one.uniformSizeAndIdsByName = {};
			one.uniformArrayNamesById = {};
			one.uniformLocsById = {};
			names.forEach((name, i) => { one.uniformLocsById[i + 1] = gl.getUniformLocation(one, name); });
			for (const [i, place] of bound) {
				const at = gl.getUniformBlockIndex(one, blocks[i]);
				if (at !== gl.INVALID_INDEX) {
					gl.uniformBlockBinding(one, at, place);
				}
			}
			for (const [i, values] of set) {
				gl.uniform1iv(one.uniformLocsById[i], values);
			}
			gl.deleteProgram(program);
			return GL.programs[number] = one;
		},
	};
	if (begin) {
		// Those of the title and of the sky that is coming, one after another, in the order the engine will ask
		// for them, each when the browser's drawing process has taken in the last. All at once they filled its
		// letter box, and the page's one thread stood still for seconds before it with the engine's own file on
		// the line and the first picture not yet shown.
		const gl = begin.gl;
		let sky = begin.sky, busy = false;
		const next = () => {
			const row = ['t', ...sky].reduce((found, letter) => found || rows.find((it) => !it.one && !it.gone && it.when.includes(letter)), null);
			busy = Boolean(row) && !said.strange && !gl.isContextLost();
			if (!busy) {
				// (one shader serves many programs: let go of here, kept by those that use it)
				for (const one of shaders.values()) {
					gl.deleteShader(one);
				}
				shaders.clear();
				return;
			}
			make(gl, row);
			const taken = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
			gl.flush();
			const look = () => {
				if (!taken || gl.isContextLost() || gl.getSyncParameter(taken, gl.SYNC_STATUS) === gl.SIGNALED) {
					gl.deleteSync(taken);
					next();
				} else {
					setTimeout(look, 4);
				}
			};
			setTimeout(look, 0);
		};
		/** The game says under which sky the next drive will be (flow/loader.gd): letters of RUNS. */
		said.want = (letters) => {
			sky = letters;
			if (!busy) {
				next();
			}
		};
		next();
	}
	return said;
}
function llMakePrograms(canvas) {
	const build = window.llBuild || {};
	if (window.llLearn) {
		window.llPrograms = llProgramBook(null, null);
		return;
	}
	if (!build.programs || !canvas) {
		return;
	}
	// (the sky of the next drive as the game last said it; somebody who comes for the first time gets the sun)
	let sky = 's';
	try { sky = localStorage.getItem('ll-sky') || sky; } catch (err) { /* no storage */ }
	// (after a start that died only the title's are made ahead; the drive's when somebody wants to drive: an iPhone
	// gives the process they live in 300 MB)
	const early = () => !window.llStops.gentle || window.llDrives;
	window.llSky = (letters) => {
		sky = letters || sky;
		try { localStorage.setItem('ll-sky', sky); } catch (err) { /* no storage */ }
		if (window.llPrograms && window.llPrograms.want && early()) {
			window.llPrograms.want(sky);
		}
	};
	window.llGetWhole(build.programs).then(llUnzip).then((plain) => {
		const list = JSON.parse(new TextDecoder().decode(plain));
		// (the engine asks for the page's drawing context with the same wishes, and gets this one)
		if (canvas.llEngine) {
			return;
		}
		const gl = canvas.getContext('webgl2', { ...list.attrs, depth: false });
		if (!gl) {
			return;
		}
		llFirst(gl);
		llWatch(canvas);
		// (as the engine's own layer does: some texts name one of these)
		for (const name of gl.getSupportedExtensions() || []) {
			if (!name.includes('lose_context') && !name.includes('debug')) {
				gl.getExtension(name);
			}
		}
		window.llPrograms = llProgramBook(list, { gl, sky: early() ? sky : '' });
	}).catch((err) => console.warn('Learner Legend: the drawing programs are made as they are asked for (' + err + ')'));
}
// The game's sounds as the page keeps them (docs/api/web_memory.md, "Sounds"; tools/web_patch.py puts this into index.js).
//
// The engine would hand the browser every sound the way the speakers want it: at the sound card's rate, in two channels,
// four bytes a number. The game's sounds are one channel of two-byte numbers, 22,050 a second or 11,025: 11.6 MB of
// them became 159 MB of the page, all held for as long as it is open, and one more copy of each that was playing; and the
// engine kept the 11.6 as well. A phone's browser closes a page for less.
//
// So here a sound stays what it came down the line as (its shelf, tools/web_patch.py SOUNDS), the engine holds
// none of it, and the browser's form is made when it is to be heard, in one channel, by the very sum the
// engine did it with (AudioStreamPlaybackResampled::mix): the same sound to the last bit but one. It is held for as long
// as it plays, and the few last heard a little longer: a click that comes again need not be made again.
//
//   audio/audio.gd:   llTones.put(stream id, "horn", 22050, 8, 0)     true: the page has it and plays it
window.llTones = (() => {
	/** Bytes of ready-made sounds that are kept although nothing plays them. */
	const KEEP = 3 << 20;
	const kept = new Map();                      // a tone -> its AudioBuffer, the last heard at the end
	let audio = null, held = 0;

	/** Every sound's own numbers, straight off the shelf it lies on. */
	const lying = (name) => {
		for (const one of window.llBuild.shelves) {
			const at = one.tones && one.tones[name];
			if (at) { return one.bytes ? new Int16Array(one.bytes.buffer, one.bytes.byteOffset + at[0], at[1] / 2) : null; }
		}
		return null;
	};

	const make = (tone, ctx) => {
		const p = tone.pcm, many = p.length, whole = Math.floor(ctx.sampleRate * (many / tone.rate));
		const made = ctx.createBuffer(1, Math.max(whole, 1), ctx.sampleRate), out = made.getChannelData(0);
		// (the engine goes along the sound in steps of a 65,536th, and hears it two samples late: from silence)
		const step = Math.floor(Math.fround(tone.rate) / ctx.sampleRate * 65536), turn = step >> 16, bit = step & 65535;
		const F = Math.fround, from = 1 / 32767;
		let k = 0, part = 0, a = 0, b = 0, c = 0, d = F(p[0] * from);
		for (let i = 0; i < whole; i++) {
			const mu = part / 65536, mu2 = mu * mu, h11 = mu2 * (mu - 1), z = mu2 - h11;
			out[i] = b + (c - b) * (z - h11) + ((c - a) * (mu - z) + (d - b) * h11) * 0.5;
			part += bit;
			let on = turn;
			if (part > 65535) { part -= 65536; on++; }
			for (; on > 0; on--) {
				k++;
				a = b; b = c; c = d; d = k < many ? F(p[k] * from) : 0;
			}
		}
		return made;
	};

	return {
		made: 0, live: () => held,
		/** The engine's own sound layer, as it begins. */
		join(layer) { audio = layer; },
		/** This stream of the engine is that sound. `from` and `to`: where it joins itself, in its own frames (to 0: it does not). */
		put(stream, name, rate, from, to) {
			const pcm = lying(name);
			if (!pcm) { return false; }
			if (audio && audio.ctx) {
				const sample = audio.Sample.create({ id: String(stream), audioBuffer: null },
					{ loopMode: to > from ? 'forward' : 'disabled', numberOfChannels: 1, sampleRate: audio.ctx.sampleRate });
				sample.tone = { name, pcm, rate, loops: to > from };
				if (to > from) { audio.loopHints.set(String(stream), [from / rate, to / rate]); }
			}
			return true;
		},
		/**
		 * The street as it comes into the car: a shut window takes off what is over `hz` (12 dB an octave; audio/audio.gd STREET_IN, DULL). The engine's own
		 * buses have no filters here (its mixer is not used): this one stands between the fourth, "Street", and the one that goes into. As few calls as steps one hears.
		 */
		street(hz) {
			const bus = audio && audio.buses[3], to = bus && bus.getSend();
			if (!to) { return false; }
			if (!bus.llGlass) {
				bus.llGlass = audio.ctx.createBiquadFilter();
				bus.llGlass.type = 'lowpass';
				bus.llGlass.Q.value = -3;                // (dB: even, with no hill before it falls)
				bus.llGlass.frequency.value = hz;
				bus.getOutputNode().disconnect();
				bus.getOutputNode().connect(bus.llGlass);
				bus.llGlass.connect(to.getInputNode());
				return true;
			}
			bus.llGlass.frequency.setTargetAtTime(hz, audio.ctx.currentTime, .03);
			return true;
		},
		/** What the browser plays for it. */
		buffer(tone) {
			let one = kept.get(tone) || tone.playing && tone.playing.deref();
			if (!one) {
				one = make(tone, audio.ctx);
				tone.playing = typeof WeakRef === 'function' ? new WeakRef(one) : null;
				this.made++;
			}
			if (tone.loops || one.length * 16 > KEEP) {
				return one;                          // (who plays it holds it)
			}
			if (kept.delete(tone)) { held -= one.length * 4; }
			kept.set(tone, one);
			held += one.length * 4;
			for (const [other, its] of kept) {
				if (held <= KEEP) { break; }
				kept.delete(other);
				held -= its.length * 4;
			}
			return one;
		},
	};
})();
window.llLostCard = "<style>\n/* The browser took the picture away (tools/web/stops.js): a card in the page's own yellow, with one key. */\n#ll-lost { position: absolute; inset: 0; z-index: 20; overflow: hidden; background: #ffc23d; --u: min(var(--ll-w, 100vw) / 1000, var(--ll-h, 100vh) / 560); }\n#ll-lost svg { display: block; overflow: visible; }\n#ll-lost .ll-bands { position: absolute; left: calc(-153 * var(--u)); top: 0; right: 0; bottom: 0;\n\tbackground: repeating-linear-gradient(135deg, #ffce62 0 calc(54 * var(--u)), transparent calc(54 * var(--u)) calc(108 * var(--u))); }\n#ll-lost .ll-box { position: absolute; left: 50%; top: 50%; transform: translate(-50%, -50%); display: flex; flex-direction: column; align-items: center; padding: calc(34 * var(--u)) calc(48 * var(--u));\n\tbackground: #fffdf6; border: calc(5 * var(--u)) solid #1c1a23; border-radius: calc(30 * var(--u)); box-shadow: 0 calc(8 * var(--u)) 0 #1c1a23; animation: ll-pop .35s cubic-bezier(.3, 1.5, .5, 1) both; }\n#ll-lost button { margin-top: calc(28 * var(--u)); min-width: calc(300 * var(--u)); min-height: max(64px, calc(84 * var(--u))); display: flex; align-items: center; justify-content: center; background: #6ad35b;\n\tborder: calc(5 * var(--u)) solid #1c1a23; border-radius: calc(26 * var(--u)); box-shadow: 0 calc(7 * var(--u)) 0 #1c1a23; touch-action: manipulation; outline: none; }\n#ll-lost button:active { transform: translateY(calc(5 * var(--u))); box-shadow: 0 calc(2 * var(--u)) 0 #1c1a23; }\n@keyframes ll-pop { from { transform: translate(-50%, -50%) scale(.6); opacity: 0; } }\n</style><div id=\"ll-lost\" class=\"ll-words\" role=\"alertdialog\"><svg style=\"position:absolute;width:0;height:0\" aria-hidden=\"true\"><defs><path id=\"ll-2c\" d=\"M12 -14.8Q12.6 -16.4 20.5 -16.4Q28.4 -16.4 28.4 -14.3L28.2 -5.8L22.4 7.8Q21.1 10.7 14.4 10.7Q7.6 10.7 5.8 8.5Q5.4 8 5.4 7.6Q5.4 7.1 5.5 6.7L11.6 -5.7Z\"/><path id=\"ll-2e\" d=\"M20.9 0.3Q20.9 1 11.5 1Q2 1 2 0.4V-17.6Q2 -18.5 11.5 -18.5Q20.9 -18.5 20.9 -18Z\"/><path id=\"ll-61\" d=\"M10.8 -36.3Q8 -41.3 8 -44.5Q8 -47.6 9.7 -48.5Q15.4 -51 25.4 -51Q35.3 -51 39.4 -46.4Q43.5 -41.7 43.5 -32.6V-16.8H46.9Q48.6 -16.8 49.5 -14.8Q50.5 -12.8 50.5 -9.3Q50.5 -5.8 48.8 -2.4Q47 1 44 1Q38.6 1 35.3 -1.9Q33.8 -3.1 33 -4.8Q28.4 1 18.7 1Q11.4 1 6.4 -4.2Q1.4 -9.4 1.4 -16.5Q1.4 -32.8 20.9 -32.8H26.4V-33.8Q26.4 -36.4 25.6 -37.1Q24.7 -37.9 21.6 -37.9Q17.8 -37.9 10.8 -36.3ZM18.8 -17.9Q18.8 -15.7 20 -14.6Q21.2 -13.4 23.1 -13.4Q24.9 -13.4 26.4 -14.9V-22.6H23.6Q18.8 -22.6 18.8 -17.9Z\"/><path id=\"ll-62\" d=\"M5 -69.7Q5 -70.9 13.7 -70.9Q22.3 -70.9 22.3 -69.6V-50.2Q26.6 -51 28.4 -51Q49.4 -51 49.4 -26.9Q49.4 -13.5 43 -6.2Q36.5 1 24.6 1Q12.8 1 5 -4.3ZM25.6 -35.4Q23.9 -35.4 22.3 -34.3V-15.2Q23.7 -14.6 25.2 -14.6Q26.8 -14.6 28.4 -15.8Q31.2 -17.8 31.2 -25.1Q31.2 -35.4 25.6 -35.4Z\"/><path id=\"ll-63\" d=\"M20.9 -24.8Q20.9 -15 28.3 -15Q33.1 -15 36.3 -16.9Q37.8 -16.9 38.8 -11.8Q39.7 -6.6 39.7 -4.8Q39.7 -2.9 39.2 -2.3Q33.9 1 24.7 1Q15.5 1 9.1 -5.9Q2.6 -12.7 2.6 -24.6Q2.6 -36.4 9 -43.7Q15.3 -51 25.9 -51Q36.4 -51 40.5 -45.9Q41.4 -44.8 41.4 -42.7Q41.4 -40.5 40.6 -37.4Q38.8 -31 35.9 -30Q35.5 -29.9 34.8 -29.9Q34 -29.9 32.9 -31.1Q29 -35 26.6 -35Q24.3 -35 22.6 -32.6Q20.9 -30.2 20.9 -24.8Z\"/><path id=\"ll-64\" d=\"M29.8 -69.4Q29.8 -70.9 37.7 -70.9Q40.4 -70.9 44 -70.6Q47.5 -70.2 47.5 -69.6V-16.9H51Q53.5 -16.9 54.3 -12.4Q54.5 -11.1 54.5 -8.9Q54.5 -6.6 53.1 -3.4Q51.1 1 46.7 1Q43.4 1 40.9 -0.3Q38.3 -1.6 37.4 -3L36.5 -4.3Q31 1 22.7 1Q14.4 1 8.5 -5.9Q2.6 -12.8 2.6 -25.1Q2.6 -37.5 8.8 -44.2Q15 -51 24.3 -51Q27 -51 29.8 -50.4ZM26.5 -35Q20.9 -35 20.9 -24.9Q20.9 -19.8 22.5 -17.6Q24.1 -15.3 26.1 -15.3Q28 -15.3 29.8 -17V-34Q28.1 -35 26.5 -35Z\"/><path id=\"ll-65\" d=\"M42.3 -2.7Q36 1 26.1 1Q16.2 1 9.4 -5.8Q2.6 -12.5 2.6 -24.4Q2.6 -36.4 9.2 -43.7Q15.7 -51 25.7 -51Q35.7 -51 41.2 -45.9Q46.6 -40.8 46.6 -33.5Q46.6 -17.3 28 -17.3H21.1Q21.1 -14.3 22.8 -13.2Q24.4 -12 27.6 -12Q34.6 -12 40.9 -15.2Q41 -15.3 41.8 -13.8Q44.2 -9.5 44.2 -6.5Q44.2 -3.6 42.3 -2.7ZM29.8 -31.6Q29.8 -35.8 25.7 -35.8Q23.8 -35.8 22.5 -34.7Q21.1 -33.5 21.1 -31.3V-28.2H26.5Q29.8 -28.2 29.8 -31.6Z\"/><path id=\"ll-66\" d=\"M8.4 -36.7H3.5Q2 -36.7 2 -43.4Q2 -50 3.5 -50H8.4V-52.2Q8.4 -62.8 12.9 -66.9Q17.3 -70.9 25.3 -70.9Q33.3 -70.9 39.4 -68Q40.2 -67.7 40.2 -65.8Q40.2 -64 38.5 -59.9Q36.8 -55.8 35.6 -55.2Q32.2 -57.3 28.6 -57.3Q24.7 -57.3 24.7 -52.1V-50H33Q34.8 -50 34.8 -43.6Q34.8 -36.6 32.5 -36.6H26.1V-1.2Q26.1 0 17.2 0Q8.4 0 8.4 -1.2Z\"/><path id=\"ll-67\" d=\"M22.9 0Q13.2 0 7.9 -6.2Q2.6 -12.5 2.6 -24.8Q2.6 -37 9.6 -44Q16.5 -50.9 28.1 -50.9Q39.6 -50.9 47.1 -45.8V4Q47.1 11.4 41.1 15.4Q35.1 19.3 25.7 19.3Q16.3 19.3 8.9 16.9Q7.9 14.5 7.9 12.6Q7.9 6.2 10 3.2Q16.7 6.1 24.3 6.1Q29.8 6.1 29.8 2.2V-0.8Q25.5 0 22.9 0ZM27.5 -34.6Q20.8 -34.6 20.8 -24.5Q20.8 -18.2 23.4 -16.3Q25.1 -15 26.8 -15Q28.5 -15 29.8 -15.3V-34.3Q28.6 -34.6 27.5 -34.6Z\"/><path id=\"ll-68\" d=\"M21.2 -0.7Q21.2 0.2 12.9 0.2Q4.5 0.2 4.5 -1.2V-69.7Q4.5 -70.4 7.6 -70.7Q10.7 -71 12.8 -71Q21.2 -71 21.2 -69.2V-49.2Q26.8 -50.9 29.7 -50.9Q37.3 -50.9 41.7 -46.9Q46.1 -42.8 46.1 -31.8V-0.8Q46.1 0.1 38.3 0.1Q29.5 -0.2 29.5 -0.9V-30.3Q29.5 -35.2 26.3 -35.2Q24.1 -35.2 21.2 -33.1Z\"/><path id=\"ll-69\" d=\"M22.8 -0.6Q22.8 0.2 13.7 0.2Q4.5 0.2 4.5 -0.5V-49.6Q4.5 -50.3 13.7 -50.3Q22.8 -50.3 22.8 -49.7ZM22.8 -55.6Q22.8 -54.9 13.7 -54.9Q4.5 -54.9 4.5 -55.5V-69.9Q4.5 -70.9 13.7 -70.9Q22.8 -70.9 22.8 -70.3Z\"/><path id=\"ll-6b\" d=\"M4.5 -69.2Q4.5 -70.8 13.6 -70.8Q22.1 -70.5 22.1 -69.5V-31.1L32 -49.4Q32.7 -50.9 40.5 -50.9Q48.3 -50.9 50.5 -49.9L37.5 -28.7L52.5 -0.6Q52.7 -0.2 48.8 0.1Q44.8 0.3 42.2 0.3Q32.6 0.3 31.9 -0.6L22 -22.8V-0.7Q22 0.6 13.2 0.6Q4.5 0.6 4.5 -0.6Z\"/><path id=\"ll-6d\" d=\"M49.8 -0.5Q49.8 0.2 41.2 0.2Q32.7 0.2 32.7 -0.7V-29.8Q32.7 -34.8 29.4 -34.8Q27.7 -34.8 24.9 -32.6V-0.6Q24.9 0.4 16.4 0.4Q7.8 0.4 7.8 -0.7V-33.4H5.3Q2 -33.4 2 -40.3Q2 -43.4 3.2 -46.6Q4.8 -51 8.4 -51Q12 -51 15.3 -49.1Q18.7 -47.2 19.4 -45.5Q25.6 -51 33.2 -51Q40.7 -51 45.3 -46.3Q50.7 -51 58.3 -51Q74.8 -51 74.8 -30.9V-0.5Q74.8 0.2 66.2 0.2Q57.7 0.2 57.7 -0.7V-29.8Q57.7 -34.8 54.4 -34.8Q52.6 -34.8 49.8 -32.6Z\"/><path id=\"ll-6e\" d=\"M25.4 -0.6Q25.4 0.1 18.2 0.1Q8.2 -0.2 8.2 -1V-33.4H5.6Q3 -33.4 2.2 -37.8Q2 -39.1 2 -40.4Q2 -43.5 3.2 -46.6Q5 -51 8.8 -51Q12.6 -51 15.6 -49.2Q18.6 -47.4 19.6 -45.6Q25.9 -51 34.6 -51Q43.3 -51 47.2 -46.3Q51.1 -41.6 51.1 -30.9V-0.9Q51.1 0.3 42.5 0.3Q34 0.3 34 -0.9V-29.8Q34 -34.8 30.5 -34.8Q29.5 -34.8 27.7 -34Q25.9 -33.1 25.4 -32.7Z\"/><path id=\"ll-6f\" d=\"M8.9 -5.9Q2.6 -12.8 2.6 -25Q2.6 -37.2 8.9 -44.1Q15.1 -51 25.7 -51Q36.3 -51 42.5 -44.1Q48.7 -37.2 48.7 -25Q48.7 -12.8 42.5 -5.9Q36.3 1 25.7 1Q15.1 1 8.9 -5.9ZM25.8 -34.3Q20.1 -34.3 20.1 -25.1Q20.1 -15.9 25.8 -15.9Q31.4 -15.9 31.4 -25.1Q31.4 -34.3 25.8 -34.3Z\"/><path id=\"ll-70\" d=\"M26 18.2Q26 18.9 17.4 18.9Q8.9 18.9 8.9 18.2V-33.3H5.5Q3.1 -33.3 2.2 -37.7Q1.9 -39.1 1.9 -41.3Q1.9 -43.5 3.3 -46.5Q5.3 -50.9 9.7 -50.9Q12.6 -50.9 15.1 -49.6Q17.5 -48.2 18.5 -47.1Q19.4 -45.9 19.4 -45.7Q26.1 -50.9 33.9 -50.9Q41.7 -50.9 47.3 -44.9Q52.9 -38.8 52.9 -26.2Q52.9 -13.5 47.3 -6.5Q41.7 0.4 33.1 0.4Q29.2 0.4 26 0ZM30.1 -33.4Q28.4 -33.4 26.8 -32.3V-14.6Q28.5 -14.4 29.6 -14.4Q30.6 -14.4 31.2 -14.4Q35.3 -14.8 35.3 -24.9Q35.3 -33.4 30.1 -33.4Z\"/><path id=\"ll-72\" d=\"M26.4 -0.1Q26.4 0.6 17.3 0.6Q8.2 0.4 8.2 -0.2V-33.4H5.5Q3.9 -33.4 3 -35.4Q2 -37.3 2 -40.2Q2 -51 8.4 -51Q12.9 -51 15.9 -48.2Q18.9 -45.5 18.9 -42Q21 -46.1 24.6 -48.5Q28.1 -51 31.8 -51Q37.6 -51 38.8 -48Q39.1 -47.2 39.1 -45.7Q39.1 -44.1 38.2 -40.1Q37.2 -36.1 36.2 -34.3Q35.2 -32.5 35 -32.5Q34.8 -32.5 33.2 -33.2Q31.5 -34 30.2 -34Q26.4 -34 26.4 -28Z\"/><path id=\"ll-73\" d=\"M6.6 -18Q14.7 -13.1 19.4 -13.1Q22.4 -13.1 22.4 -15.2Q22.4 -16.7 17.2 -19.1Q4.7 -24.2 4.7 -35.8Q4.7 -43.2 10.1 -47.1Q15.5 -51 23.1 -51Q30.6 -51 35.9 -49.4Q41.1 -47.8 41.1 -45.2Q41.1 -43 39 -39.4Q36.8 -35.8 36 -35.5Q31.7 -37.9 26.7 -37.9Q24 -37.9 24 -36Q24 -34.8 25.1 -34Q26.1 -33.1 28.9 -31.9Q31.7 -30.6 33.5 -29.6Q35.4 -28.6 37.7 -26.8Q42.5 -23 42.5 -16.9Q42.5 -8.9 37.2 -4Q31.9 1 21.2 1Q14.1 1 8.3 -1.4Q2.5 -3.8 2.5 -8Q2.5 -10.8 3.9 -13.9Q5.2 -17 6.6 -18Z\"/><path id=\"ll-74\" d=\"M27.5 -0.6Q27.5 0.6 19.1 0.6Q9.1 0.2 9.1 -0.7V-36.1H4Q2 -36.1 2 -43Q2 -44.8 2.4 -47.4Q2.7 -50 3.8 -50H9.1V-58.8Q9.1 -60.8 17.6 -60.8Q26 -60.8 26 -59.2V-52.8L26.1 -50H34.6Q36.3 -50 36.3 -43Q36.3 -36 34.6 -36H27.5Z\"/><path id=\"ll-75\" d=\"M4 -49.4Q4 -50.5 12.6 -50.5Q21.2 -50.5 21.2 -49.4V-20.2Q21.2 -15.2 24.4 -15.2Q26.8 -15.2 29.8 -17.3V-49.4Q29.8 -50.4 38.3 -50.4Q46.8 -50.4 46.8 -49.4V-16.6H49.4Q52.8 -16.6 52.8 -10.1Q52.8 -6.8 51.4 -3.4Q49.4 1 46 1Q39.3 1 36.1 -4.5L36 -4.4Q29.9 1 22.9 1Q13.2 1 8.6 -3.9Q4 -8.7 4 -19.9Z\"/><path id=\"ll-76\" d=\"M0.6 -49.7Q0.3 -50.5 10 -50.5Q19.6 -50.5 19.6 -50L26.8 -16L32.2 -49.5Q32.5 -50.4 42.1 -50.4Q51.8 -50.4 51.5 -49.6L37.4 -0.7Q36.7 0.3 25.5 0.3Q14.3 0.3 13.5 -1.2Z\"/><path id=\"ll-77\" d=\"M56.4 -49.5Q56.4 -50.4 61.9 -50.4Q74.3 -50.4 74.1 -49.6L64.3 -1Q64 0.6 53.2 0.6Q42.4 0.6 42.1 -1L38 -23.4L32.9 -1Q32.6 0.5 21.5 0.5Q10.3 0.5 10 -1.3L1.1 -50Q0.8 -50.6 9.7 -50.6Q18.5 -50.5 18.5 -50.2L23.1 -16.4L31.4 -49.8Q31.6 -50.4 38 -50.4Q44.4 -50.4 44.6 -49.8L52.8 -16.8Z\"/><path id=\"ll-79\" d=\"M1 -49.5Q1 -50.6 10.2 -50.6Q19.3 -50.6 19.6 -49.6L26.8 -26L33.7 -49.8Q34.1 -50.6 39.9 -50.6Q53.2 -50.6 52.6 -49.3L29.1 17.6Q29 18.2 23.6 18.2Q18.3 18.2 13.7 17.9Q9.1 17.5 9.3 17L18 -4Z\"/><path id=\"ll-3002\" d=\"M39.1 -24.1Q34.7 -28.6 34.7 -35.1Q34.7 -41.4 39.2 -45.8Q43.8 -50.3 50.3 -50.3Q56.4 -50.3 60.8 -45.7Q65.3 -41.1 65.3 -35Q65.3 -28.4 60.7 -24Q56.2 -19.6 50 -19.6Q43.5 -19.6 39.1 -24.1ZM56.4 -29.1Q58.9 -31.7 58.9 -35.1Q58.9 -38.7 56.2 -41.2Q53.4 -43.8 49.8 -43.8Q46 -43.8 43.5 -40.9Q41.1 -38.3 41.1 -35Q41.1 -31 43.8 -28.6Q46.6 -26.1 50 -26.1Q53.6 -26.1 56.4 -29.1Z\"/><path id=\"ll-4e86\" d=\"M29.2 3.8Q29.2 -0.4 34.6 -0.4H40.9Q45.8 -0.4 45.7 -5.2V-43.8Q45.7 -47.4 47.2 -49Q48.4 -50.6 55.3 -53.9L57.9 -55.2Q67 -59.8 68.8 -60.7L73 -63.3Q74.1 -64 74.1 -64.6Q74.1 -65.1 73.7 -65.5Q73.3 -65.8 72.8 -65.8H14.3Q11.7 -65.8 10.5 -66.7Q9.4 -67.7 9.4 -69.6Q9.4 -71.6 10.5 -72.5Q11.7 -73.4 14.3 -73.4H83.2Q86.8 -73.4 88.5 -72.3Q90.2 -71.1 90.2 -68.6Q90.2 -67.6 87.5 -65.3Q84.8 -63.1 79.8 -60Q67.6 -52.2 58.5 -47.9Q53.7 -45.6 53.7 -42.5V-2.7Q54.1 3.2 51.5 5.9Q48.8 8.6 43.1 8.1H34.6Q29.2 8.1 29.2 3.8Z\"/><path id=\"ll-5132\" d=\"M60.5 -1V-27.1Q55.3 -22.7 53.9 -22.7Q50.6 -22.7 50.6 -25.9Q50.6 -27.5 53 -29.4Q60.6 -35 67.9 -43.1H56.9Q53 -43.1 53 -46.3Q53 -49.5 56.9 -49.5H65.1V-61.1H59Q55 -61.1 55 -64.3Q55 -67.5 59 -67.5H65.1V-76Q65.1 -79.6 68.6 -79.6Q72 -79.6 72 -76V-67.5H77Q80.7 -67.5 80.7 -64.3Q80.7 -61.1 77 -61.1H72V-49.5H73.1Q80.6 -59 85.4 -69.4Q86.8 -72.7 89.2 -72.7Q92.7 -72.7 92.7 -69.4Q92.7 -66 80.6 -49.5H90.9Q94.6 -49.5 94.6 -46.3Q94.6 -43.1 90.9 -43.1H75.7L68.5 -34.9H81.8Q89.8 -34.9 89.8 -27.1V-1.2Q89.8 6.6 82 6.6H68.5Q60.5 6.6 60.5 -1ZM28.5 -1.2V-15.5Q28.5 -22.7 35.6 -22.7H45.4Q52.5 -22.7 52.5 -15.5V-1.2Q52.5 5.9 45.4 5.9H35.6Q28.5 5.9 28.5 -1.2ZM45.7 -3.3V-13.4Q45.7 -15.9 43.3 -15.9H37.8Q35.5 -15.9 35.4 -13.4V-3.3Q35.4 -0.8 37.8 -0.8H43.3Q45.5 -0.8 45.7 -3.3ZM15.6 5.2V-38.4Q10.6 -27.7 8.7 -27.7Q5.4 -27.7 5.4 -32Q5.4 -33.3 7.4 -36.8Q15.3 -50.7 20.8 -75.3Q21.3 -77.5 22.3 -78.6Q23.2 -79.6 24.9 -79.6Q28.9 -79.6 28.9 -76.2Q28.9 -72.6 22.8 -55.6V5.2Q22.8 9.6 19.1 9.6Q15.6 9.6 15.6 5.2ZM29 -32.2Q29 -35.7 32.7 -35.7H48.5Q52.3 -35.7 52.3 -32.2Q52.3 -28.8 48.5 -28.8H32.7Q29 -28.8 29 -32.2ZM82.8 -2.1V-11.2H67.6V-2.1Q67.6 0 69.8 0.2H80.6Q82.6 0.2 82.8 -2.1ZM29 -45.1Q29 -48.6 32.7 -48.6H48.5Q52.3 -48.6 52.3 -45.1Q52.3 -43.5 51.4 -42.5Q50.4 -41.6 48.5 -41.6H32.7Q29 -41.6 29 -45.1ZM82.8 -17.5V-26.1Q82.8 -28.2 80.6 -28.4H69.3Q67.6 -28.4 67.6 -26.6V-17.5ZM26.7 -58.3Q26.7 -62 30.6 -62H50.4Q54.3 -62 54.3 -58.3Q54.3 -54.6 50.4 -54.6H30.6Q26.7 -54.6 26.7 -58.3ZM29.6 -71.6Q29.6 -75.3 33.5 -75.3H48.8Q52.8 -75.3 52.8 -71.6Q52.8 -67.9 48.8 -67.9H33.5Q29.6 -67.9 29.6 -71.6Z\"/><path id=\"ll-51fa\" d=\"M12 2.1Q9.4 -0.5 9.4 -5.8V-26.6Q9.4 -31.5 13.4 -31.5Q17.5 -31.5 17.5 -26.7V-7.6Q17.5 -3.3 21.9 -3.3H78.4Q82.5 -3.3 82.7 -7.6V-26.7Q82.7 -31.6 86.8 -31.6Q90.8 -31.6 90.8 -26.6V-5.8Q90.8 -0.5 88.3 2.1Q85.6 4.8 80.4 4.7H19.8Q14.6 4.7 12 2.1ZM45.6 -40.7H53.9V1.2H45.6ZM13.7 -47.7V-66.8Q13.7 -71.7 17.8 -71.7Q19.7 -71.7 20.8 -70.5Q21.8 -69.3 21.8 -67.1V-50.4Q21.8 -46.1 26 -46.1H74.2Q78.5 -46.1 78.5 -50.4V-67Q78.5 -71.7 82.5 -71.7Q86.6 -71.7 86.6 -66.7V-47.7Q87.3 -37.4 77 -38.1H23.3Q18.1 -38.1 15.7 -40.3Q13.3 -42.6 13.7 -47.7ZM49.8 -79.6Q53.9 -79.6 53.9 -74.2V-45.4H45.6V-74.2Q45.6 -79.6 49.8 -79.6Z\"/><path id=\"ll-5668\" d=\"M5.9 -22.1Q5.9 -23.3 6.7 -24.2Q7.5 -25.1 9.5 -25.5Q35.9 -31.5 45 -49.9Q46.3 -52.3 48.8 -52.3Q50.6 -52.3 51.8 -51.4Q52.9 -50.4 52.9 -48.7Q52.9 -47.7 52.5 -46.8Q50.6 -41.3 45.8 -36.3Q41 -31.2 35.4 -27.7Q29.9 -24.1 25.6 -22.7L21.7 -21.3Q16.7 -19.5 14 -18.8Q11.3 -18 9.7 -18Q5.9 -18 5.9 -22.1ZM12.9 -0.1V-13.6Q12.9 -17.1 14.8 -19Q16.7 -20.9 20.2 -20.9H38.8Q42.3 -20.9 44.2 -19Q46.1 -17.1 46.1 -13.6V-0.1Q46.1 3.4 44.2 5.3Q42.3 7.2 38.8 7.2H20.2Q16.7 7.2 14.8 5.3Q12.9 3.4 12.9 -0.1ZM38.7 -2.3V-12.2Q38.7 -14.3 36.6 -14.3H23.2Q20.3 -14.3 20.3 -11.3V-2.3Q20.3 0.6 23.2 0.6H35.6Q38.7 0.6 38.7 -2.3ZM53.9 -0.1V-13.6Q53.9 -17.1 55.8 -19Q57.7 -20.9 61.2 -20.9H79.8Q83.3 -20.9 85.2 -19Q87.1 -17.1 87.1 -13.6V-0.1Q87.1 3.4 85.2 5.3Q83.3 7.2 79.8 7.2H61.2Q57.7 7.2 55.8 5.3Q53.9 3.4 53.9 -0.1ZM79.7 -2.3V-12.2Q79.7 -14.3 77.6 -14.3H64.3Q61.3 -14.3 61.3 -11.3V-2.3Q61.3 0.6 64.3 0.6H76.7Q79.7 0.6 79.7 -2.3ZM6.1 -38.2Q6.1 -41.7 10.3 -41.7H89.6Q91.8 -41.7 92.9 -40.8Q94 -39.8 94 -38.2Q94 -36.5 92.9 -35.6Q91.8 -34.7 89.6 -34.7H10.3Q6.1 -34.7 6.1 -38.2ZM11.5 -57.5V-67.8Q11.5 -76.2 19.7 -75.8H37.5Q41.7 -75.8 43.7 -73.8Q45.7 -71.9 45.5 -67.8V-57.5Q45.5 -53.2 43.6 -51.3Q41.6 -49.3 37.5 -49.5H19.7Q15.5 -49.5 13.5 -51.5Q11.5 -53.4 11.5 -57.5ZM38 -59.2V-66.2Q38 -67.6 37.2 -68.4Q36.4 -69.1 35.1 -69.1H22.2Q20.8 -69.1 20 -68.4Q19.2 -67.6 19.2 -66.2V-59.2Q19.2 -56.2 22.2 -56.2H35.1Q38 -56.2 38 -59.2ZM54.5 -35.8 57.8 -39.9Q64.9 -34.6 73.7 -30.6Q82.4 -26.7 90.6 -25.9Q94.2 -25.5 94.2 -22.3Q94.2 -18.5 90.4 -18.5Q81.3 -18.5 71.5 -23.7Q61.6 -28.9 54.5 -35.8ZM78.2 -36.6Q76.6 -36.6 74.4 -38.8L69.8 -43.8Q68.7 -45.1 68.7 -46.3Q68.7 -47.6 69.8 -48.4Q70.7 -49 71.9 -49Q73.3 -49 74.6 -48.1Q77 -46.4 78.6 -44.5Q80.3 -42.6 81 -41.4Q81.5 -40.4 81.5 -39.5Q81.5 -37.9 79.7 -37Q78.7 -36.6 78.2 -36.6ZM54.1 -57.9V-67.8Q54.1 -72 56.1 -74Q58 -76 62.1 -75.8H79.9Q84.1 -75.8 86.1 -73.8Q88.1 -71.9 87.9 -67.8V-57.9Q87.9 -53.6 85.9 -51.7Q84 -49.7 79.9 -49.9H62.1Q57.9 -49.9 56 -51.8Q54.1 -53.7 54.1 -57.9ZM80.4 -59.6V-66.2Q80.4 -67.6 79.6 -68.4Q78.8 -69.1 77.4 -69.1H64.6Q63.2 -69.1 62.4 -68.4Q61.6 -67.6 61.6 -66.2V-59.6Q61.6 -56.5 64.6 -56.5H77.4Q80.4 -56.5 80.4 -59.6Z\"/><path id=\"ll-56de\" d=\"M8.9 -4.3V-63.4Q8.9 -69.4 11.6 -72.2Q14.3 -74.9 20.4 -74.9H79.6Q85.6 -74.9 88.4 -72.2Q91.1 -69.5 91.1 -63.4V-4.3Q91.1 1.8 88.4 4.5Q85.7 7.2 79.6 7.2H20.4Q14.4 7.2 11.6 4.5Q8.9 1.9 8.9 -4.3ZM82.9 -6.6V-61.1Q82.9 -66.9 77.1 -66.9H22.9Q17.1 -66.9 17.1 -61.1V-6.6Q17.1 -0.9 22.9 -0.9H77.1Q82.9 -0.9 82.9 -6.6ZM28.5 -23.7V-45Q28.5 -50.3 30.9 -52.8Q33.3 -55.3 38.6 -55H61.1Q66.5 -55 69 -52.6Q71.5 -50.2 71.2 -45V-23.3Q71.2 -13.3 61.1 -13.8H38.6Q33.2 -13.8 30.7 -16.2Q28.2 -18.6 28.5 -23.7ZM63.4 -25.8V-43Q63.4 -47.4 59 -47.4H40.8Q36.4 -47.4 36.4 -43V-25.8Q36.4 -21.4 40.8 -21.4H59Q63.4 -21.4 63.4 -25.8Z\"/><path id=\"ll-5728\" d=\"M5.4 -19.8Q5.4 -20.7 5.9 -21.5Q6.4 -22.4 7.6 -23.5Q16.2 -32 21.3 -39.7Q25 -45.5 27.3 -49.8L31.5 -59.4H11Q6.2 -59.4 6.2 -63.3Q6.2 -67.2 11 -67.2H34.4L36.6 -75.6Q37.7 -79.8 41 -79.8Q45.2 -79.8 45.2 -76.3Q45.2 -74.6 42.9 -68.2L42.6 -67.2H89.1Q93.9 -67.2 93.9 -63.3Q93.9 -59.4 89.1 -59.4H39.6Q35.4 -48.2 28.3 -37.1L23.1 -29.4Q12.5 -15.6 9.3 -15.6Q7.3 -15.6 6.3 -16.7Q5.4 -17.7 5.4 -19.8ZM21.3 4.3V-29.5L29.2 -41V4.3Q29.2 6.8 28.2 8Q27.2 9.2 25.2 9.2Q23.2 9.2 22.3 8Q21.3 6.8 21.3 4.3ZM33.3 2.2Q33.3 -1.6 37.8 -1.6H60.9V-26.4H42.7Q38 -26.4 38 -30.2Q38 -33.9 42.7 -33.9H60.9V-49.4Q60.9 -54.2 64.9 -54.2Q68.9 -54.2 68.9 -49.4V-33.9H86Q90.8 -33.9 90.8 -30.2Q90.8 -26.4 86 -26.4H68.9V-1.6H89.8Q94.5 -1.6 94.5 2.2Q94.5 6.1 89.8 6.1H37.8Q33.3 6.1 33.3 2.2Z\"/><path id=\"ll-58de\" d=\"M35.5 5.8Q35.5 3.8 36.9 2.9Q37.9 2.3 42.7 1.4L47 0.5V-9Q32.5 -1.4 28.6 -1.4Q25.4 -1.4 25.4 -5.2Q25.4 -7.5 32 -9.8Q48.6 -15.2 59.4 -23.8Q61.1 -25.2 62.3 -25.2Q66.1 -25.2 66.1 -22.9Q66.1 -22.1 65.1 -21.1Q67.8 -15.1 73 -10.4Q77.4 -14.2 81.3 -18.3Q83.4 -20.5 85.2 -20.5Q87.2 -20.5 88.2 -19.6Q89.2 -18.7 89.2 -16.7Q89.2 -14.5 78.5 -7.2L77.8 -6.8Q84.2 -2.6 90.5 -0.6Q94.6 0.8 94.6 3.3Q94.6 7.4 90.8 7.4Q85.6 7.4 76.1 0.4Q66 -6.9 60.9 -17.2L60.8 -17.5L53.6 -12.7V-1L65.9 -4.3L66.7 -4.4Q69.6 -4.8 69.6 -1.2Q69.6 1.4 66.1 2.3L62.3 3.4L59.6 4.2Q49.1 7.1 44.9 8.2Q40.7 9.3 39 9.3Q35.5 9.3 35.5 5.8ZM5.4 -11.6Q5.4 -14.8 10.8 -16.1L17.5 -17.7V-48.9H10.5Q5.9 -48.9 5.9 -52.7Q5.9 -56.5 10.5 -56.5H17.5V-74.7Q17.5 -79.1 21.3 -79.1Q25.2 -79.1 25.2 -74.7V-56.5H29.9Q34.6 -56.5 34.6 -52.7Q34.6 -48.9 29.9 -48.9H25.2V-19.8L28.9 -21Q31.2 -21.7 31.6 -21.7Q35.1 -21.7 35.1 -17.8Q35.1 -15.4 32.6 -14.3L27.1 -12.5Q11 -7.3 9.5 -7.3Q5.4 -7.3 5.4 -11.6ZM35.1 -25.1Q35.1 -26.6 36 -27.3Q36.9 -28.1 38.6 -28.1H52.2Q53.9 -28.1 54.8 -27.3Q55.8 -26.6 55.8 -25.1Q55.8 -23.6 54.8 -22.9Q53.9 -22.1 52.2 -22.1H38.6Q36.9 -22.1 36 -22.9Q35.1 -23.6 35.1 -25.1ZM35.1 -34.6Q35.1 -36 36 -36.8Q36.9 -37.6 38.6 -37.6H52.2Q53.9 -37.6 54.8 -36.8Q55.8 -36 55.8 -34.6Q55.8 -33.1 54.8 -32.3Q53.9 -31.5 52.2 -31.5H38.6Q36.9 -31.5 36 -32.3Q35.1 -33.1 35.1 -34.6ZM59.1 -28.4V-36.7Q59.1 -39.7 62.5 -39.7Q65.9 -39.7 65.9 -36.7V-28.4Q65.9 -25.5 62.5 -25.5Q60.7 -25.5 59.9 -26.2Q59.1 -26.9 59.1 -28.4ZM52 -47.2V-56H45.9Q44.7 -56 44.2 -55.4Q43.8 -54.9 43.7 -53.6V-49.5Q43.7 -48.3 44.2 -47.8Q44.7 -47.3 45.9 -47.2ZM69.3 -25.1Q69.3 -28.1 72.6 -28.1H88.6Q92 -28.1 92 -25.1Q92 -22.1 88.6 -22.1H72.6Q69.3 -22.1 69.3 -25.1ZM67.4 -47.2V-56H58.9V-47.2ZM36.2 -48.5V-54.5Q36.2 -61.9 44.1 -61.9H83.3Q87 -61.9 89 -60.1Q91 -58.3 91 -54.7V-48.5Q91 -44.9 89.1 -43.1Q87.1 -41.2 83.3 -41.2H44.1Q36.2 -41.2 36.2 -48.5ZM69.3 -34.6Q69.3 -37.6 72.6 -37.6H88.6Q92 -37.6 92 -34.6Q92 -31.5 88.6 -31.5H72.6Q69.3 -31.5 69.3 -34.6ZM83.5 -49.5V-53.6Q83.5 -55.9 81.2 -56H74.3V-47.2H81.2Q83.5 -47.2 83.5 -49.5ZM31.6 -68.7Q31.6 -72 35.5 -72H58.7V-76.4Q58.7 -79.7 62.7 -79.7Q66.6 -79.7 66.6 -76.4V-72H90.8Q94.6 -72 94.6 -68.7Q94.6 -65.4 90.8 -65.4H35.5Q31.6 -65.4 31.6 -68.7Z\"/><path id=\"ll-59cb\" d=\"M5.7 3Q5.7 1 9.4 -1.3Q17.5 -6.4 22 -13.1Q17.3 -16.8 14.6 -19Q12 -21.2 10.6 -22.8Q9.4 -24.1 9.4 -26.6Q9.4 -28.2 10 -30.9Q11.9 -38.6 13.8 -51.6H9.2Q5.4 -51.6 5.4 -55.4Q5.4 -59.2 9.9 -59.2H14.9L16.7 -75.5Q16.9 -77.3 18 -78.4Q19 -79.4 20.7 -79.4Q24.5 -79.4 24.5 -75.5L22.6 -59.5H31.1Q38.4 -59.5 38.4 -52.1Q38.4 -44.9 37 -35.3Q35.4 -23.2 31.2 -14.6Q40.4 -6.3 40.4 -3.3Q40.4 0.9 36.2 0.9Q34.3 0.9 29.9 -4.8L27.1 -7.9Q22.7 -1.5 17.5 2.8Q12.2 7.2 9.3 7.2Q5.7 7.2 5.7 3ZM30.8 -43.4 31.2 -49.3Q31.3 -52 28 -52H21.3Q19.8 -41.8 18.5 -35.4L17.1 -29.1Q17 -28.7 17 -27.9Q17 -26.8 17.8 -26Q20.2 -23.7 21.3 -22.9L25.5 -19.5Q29.8 -29.9 30.8 -43.4ZM44.4 -3.2V-23.5Q44.4 -28.7 46.7 -31.1Q48.9 -33.4 53.9 -33H79.6Q89.8 -33.7 89.1 -23.5V-3.2Q89.7 6.9 79.6 6.2H53.9Q43.8 6.9 44.4 -3.2ZM81.1 -5.5V-21.3Q81.1 -25.5 76.9 -25.5H56.6Q52.3 -25.5 52.4 -21.3V-5.5Q52.4 -3.3 53.5 -2.3Q54.5 -1.3 56.6 -1.3H76.9Q81.1 -1.3 81.1 -5.5ZM85.4 -43.1 84.5 -44.8Q59.1 -41.7 43.8 -39.9Q41.7 -39.7 40.6 -40.9Q39.6 -42 39.6 -44Q39.6 -47.9 47.9 -48Q51.8 -58.8 54.8 -72.2Q56 -77.4 56.9 -78.4Q58 -79.5 59.9 -79.5Q64.5 -79.5 64.5 -75.9Q64.5 -74.6 62.8 -69.1L55.8 -48.6L58.3 -48.8Q73.9 -50.4 80.6 -51.2L75.4 -59.6Q75.2 -60 74.4 -61.1Q73.6 -62.3 73.6 -63.1Q73.6 -66.5 77.3 -66.5Q80.2 -66.5 87.3 -55.8Q91.1 -50.1 92.9 -47Q94.6 -43.8 94.6 -42.7Q94.6 -38.7 90.4 -38.7Q87.9 -38.7 85.4 -43.1Z\"/><path id=\"ll-5b58\" d=\"M21.4 4.8V-27.8Q12.3 -15.7 9.3 -15.7Q5.4 -15.7 5.4 -19.8Q5.4 -21.3 9.9 -26Q15.4 -31.6 21.4 -41V-46.1Q21.4 -51 25.3 -51L26.9 -50.7Q29.7 -56.2 31.2 -60H11Q6.2 -60 6.2 -63.8Q6.2 -67.6 11 -67.6H33.8L35.8 -75.3Q36.4 -77.5 37.5 -78.6Q38.6 -79.6 40.3 -79.6Q44.8 -79.6 44.8 -76.3Q44.8 -74.5 42.5 -68.2L42.2 -67.6H89.1Q93.8 -67.6 93.8 -63.8Q93.8 -60 89.1 -60H39.5Q35.4 -49.7 29.3 -39.7V4.8Q29.3 9.6 25.3 9.6Q21.4 9.6 21.4 4.8ZM33.9 -20.3Q33.9 -24.1 38.4 -24.1H62.8V-16.6H38.4Q33.9 -16.6 33.9 -20.3ZM48.5 5.1Q48.5 0.9 53.4 0.9H57.6Q59.4 0.9 60.3 -0.1Q61.2 -1.1 61.3 -2.8V-28.8Q61.3 -31.7 62.3 -33.6Q63.1 -35 67.3 -37.4L73.9 -41.5Q76.1 -42.9 76.1 -43.2Q76.1 -43.5 75.7 -43.5H44.5Q40.4 -43.5 40.4 -47.2Q40.4 -50.8 44.5 -50.8H81.8Q89 -50.8 89 -46Q89 -43.8 74.9 -34.8L69.6 -31.2Q69.1 -31.1 69.1 -29V-0.6Q69.1 4.7 66.8 7.1Q64.5 9.6 59.4 9.2H53.4Q48.5 9.2 48.5 5.1ZM67.7 -24.1H90Q94.5 -24.1 94.5 -20.3Q94.5 -16.6 90 -16.6H67.7Z\"/><path id=\"ll-5df2\" d=\"M21.9 6.2Q17.6 5.8 15.6 3.5Q13.6 1.3 13.6 -3.3V-52.6Q13.6 -57.2 17.7 -57.2Q19.7 -57.2 20.7 -56.2Q21.7 -55.1 21.7 -52.6V-6.1Q21.7 -1.7 26.2 -1.3Q29.9 -1 37.2 -0.7Q44.4 -0.5 52.1 -0.5Q63.6 -0.5 72 -1Q80.4 -1.5 82.2 -2.4Q84.7 -3.8 85.3 -11.7Q85.6 -17.8 89.5 -17.8Q93.8 -17.8 93.8 -12.4Q93.8 -5.4 92.3 -1.3Q90.8 2.8 87.7 4.4Q84.5 6 76 6.5Q67.6 7.1 55 7.1H49.4Q29.7 7 21.9 6.2ZM18.6 -42.4H70.9Q76.6 -42.4 76.6 -48V-61.6Q76.6 -67.3 70.9 -67.3H16.1Q13.7 -67.3 12.5 -68.3Q11.3 -69.2 11.3 -71.2Q11.3 -75 16.1 -75H73.9Q79.7 -75.4 82.4 -72.8Q85.1 -70.1 84.7 -64.2V-45.5Q85.1 -39.6 82.4 -37Q79.7 -34.4 73.9 -34.7H18.6Z\"/><path id=\"ll-61b6\" d=\"M36.9 -25.6V-37.6Q36.9 -41.5 38.8 -43.4Q40.6 -45.3 44.4 -45.3H80.3Q88.1 -45.3 88.1 -37.7V-25.7Q88.1 -18 80.3 -18H44.4Q36.9 -18 36.9 -25.6ZM30.4 2.1Q30.4 1.3 31.2 -0.5Q34 -6.1 35.1 -11.5Q35.6 -14.6 38.3 -14.6Q40 -14.6 41 -13.8Q41.9 -13 41.9 -11.4Q41.9 -9.9 41.3 -7Q40.6 -4.2 39.5 -1Q37 5.3 34.3 5.3Q30.4 5.3 30.4 2.1ZM18.2 5.4V-75.4Q18.2 -79.3 22 -79.3Q25.8 -79.3 25.8 -75.4V5.4Q25.8 7.4 24.9 8.4Q23.9 9.4 22 9.4Q20 9.4 19.1 8.4Q18.2 7.4 18.2 5.4ZM5.8 -35.9Q8 -50.8 8 -62.6Q8 -64.2 8.9 -65.1Q9.8 -66 11.4 -66Q13 -66 13.8 -65Q14.6 -64 14.6 -62.1Q14.8 -46.2 12.9 -35.4Q12.6 -33.6 11.7 -32.6Q10.7 -31.5 9.3 -31.5Q7.4 -31.5 6.5 -32.8Q5.6 -34.1 5.8 -35.9ZM62.4 8.8Q56 8.8 52.8 8.5Q49.6 8.2 47.7 6.8Q45.7 5.4 45.7 2.2V-11.7Q45.7 -15.9 49.6 -15.9Q53.3 -15.9 53.3 -11.7L53.4 -1.5Q53.4 0.1 54.1 0.8Q54.7 1.6 56.6 1.9Q58.6 2.1 62.9 2.1Q68.3 2.1 70.3 1.8Q72.3 1.4 72.9 0.2Q73.4 -1 73.5 -4.2Q73.6 -5.8 74.6 -6.6Q75.6 -7.5 77.2 -7.5Q78.9 -7.5 79.8 -6.5Q80.7 -5.5 80.7 -3.7Q80.8 5.6 76.5 7.3Q72.9 8.8 64.5 8.8ZM60.6 -8.2Q59.4 -9.9 58.8 -10.9Q58.3 -12 58.3 -13Q58.3 -13.9 59.1 -14.6Q59.9 -15.4 60.9 -15.4Q62.5 -15.4 63.6 -14.6Q64.7 -13.8 66.4 -11.9Q68.1 -10.1 68.9 -8.9Q70.2 -7.3 70 -5.5Q69.9 -4.5 69.1 -3.8Q68.3 -3 67 -3Q65.4 -3 64.1 -4.2Q62.7 -5.5 60.6 -8.2ZM80.3 -26.5V-28.8H44.7V-26.5Q44.7 -24.2 47.1 -24H77.8Q80.3 -24 80.3 -26.5ZM86.4 0.2Q85.6 -1.8 82.7 -7.8Q82.3 -8.7 82 -9.4Q81.6 -10.1 81.4 -10.5Q81.2 -11.3 81.2 -11.9Q81.2 -13.2 82.1 -14Q83.1 -14.8 84.5 -14.8Q85.6 -14.8 86.7 -13.9Q87.8 -12.9 89.4 -10.3Q91 -7.4 92.6 -3.8Q94.2 -0.2 94.2 0.8Q94.2 2.3 93.3 3.2Q92.4 4.1 90.8 4.1Q89.3 4.1 88.3 3.2Q87.3 2.2 86.4 0.2ZM29.2 -61.7 27.9 -64.2Q27.8 -64.5 27.3 -65.4Q26.9 -66.4 26.9 -67.3Q26.9 -68.3 27.5 -69Q28.2 -69.8 29.3 -69.8Q31.1 -69.8 32.6 -67.8Q33.9 -66.1 35.2 -63.8Q36.5 -61.4 37 -60.1Q37.2 -59.5 37.2 -59.2Q37.2 -57.7 35.9 -56.7Q35.1 -56.2 34 -56.2Q32.8 -56.2 32.2 -56.7Q31.2 -57.7 30.4 -59.5Q29.5 -61.2 29.2 -61.7ZM80.3 -34.7V-36.8Q80.3 -39.1 77.8 -39.3H47.1Q44.7 -39.3 44.7 -36.8V-34.7ZM70.2 -55 72.5 -64.1H52.3L55.4 -55ZM32.3 -51.9Q32.3 -53.3 33.3 -54.2Q34.2 -55 35.8 -55H48L45.3 -64.1H39.7Q36.2 -64.1 36.2 -67.2Q36.2 -70.3 39.7 -70.3H86.8Q90.5 -70.3 90.5 -67.2Q90.5 -64.1 86.8 -64.1H80.2L77.3 -55H90.7Q94.2 -55 94.2 -51.9Q94.2 -48.7 90.7 -48.7H35.8Q32.3 -48.7 32.3 -51.9ZM62.9 -79.3Q66.8 -79.3 66.8 -75.7V-66.9H58.8V-75.7Q58.8 -79.3 62.9 -79.3Z\"/><path id=\"ll-6232\" d=\"M5.4 4.4Q5.4 3.5 6.1 1.5Q9.5 -8.9 10.1 -33.6V-55.6Q10.1 -63.2 17.6 -63.2H26.8V-76.4Q26.8 -79.6 30.4 -79.6Q34.1 -79.6 34.1 -76.4V-74H50.3Q53.6 -74 53.6 -71.1Q53.6 -68.2 50.3 -68.2H34.1V-63.2H49Q53.1 -63.2 55 -61.3Q56.9 -59.4 56.7 -55.4V-50.9Q56.7 -47.9 53.3 -47.9Q49.9 -47.9 49.9 -50.9V-54.3Q49.9 -56.8 47.1 -57H19.8Q17.2 -57 17.2 -53.4Q17.2 -37.8 17.1 -30Q16.8 -13.4 14.6 -2.2Q13.6 2.8 12.2 5.4Q10.7 8 9.2 8Q5.4 8 5.4 4.4ZM25.5 -3.8Q25.1 -5.7 25.2 -6.5Q25.3 -7.3 26.1 -7.9Q27 -8.4 28.3 -8.4Q31.4 -8.4 33.1 1.7L26.8 2.1Q26.2 -1.1 25.5 -3.8ZM16.3 3.7Q16.3 0.9 21.4 0.3L28 -0.5L36.1 -1.6L49.1 -3.3L51.2 -3.6Q52.5 -3.8 53.2 -3Q53.9 -2.2 53.9 -0.8Q53.9 -0.1 53.3 1.3L52.1 2Q48.7 3.1 23.6 6.6Q23.1 6.7 21.9 6.9Q20.6 7.1 19.5 7.1Q16.3 7.1 16.3 3.7ZM40.9 -4.8Q41.7 -8.7 44.1 -8.7Q45.7 -8.7 46.5 -7.9Q47.4 -7.1 47.2 -6Q47 -4.9 46.6 -3.5Q46.2 -2.1 45.9 -1.1L40.1 -0.4ZM19 -14.6V-19.4Q19 -22.2 20.9 -23.6Q22.8 -25.1 26.2 -25H47.3Q54.4 -25 54.4 -19.4V-14.6Q54.4 -8.9 47.3 -9.1H26.2Q22.8 -9.1 20.9 -10.5Q19.1 -11.9 19 -14.6ZM47.9 -17.1V-17.4Q47.9 -18.6 47.4 -19Q47 -19.4 46 -19.4H27.4Q26.6 -19.4 26.1 -18.9Q25.7 -18.5 25.6 -17.1V-16.8Q25.6 -14.6 27.4 -14.6H46Q46.9 -14.6 47.3 -15.2Q47.8 -15.7 47.9 -17.1ZM15.6 -33.9H54.8Q56.3 -33.9 57.2 -33.2Q58.1 -32.4 58.1 -31.1Q58.1 -28.2 54.8 -28.2H15.6ZM32.4 -36.9Q27 -37.2 27 -43.6V-46.2Q25 -46 24.2 -46L21 -45.7Q19.5 -45.6 18.8 -46.3Q18.1 -47.1 18.1 -48.3Q18.1 -49.8 18.8 -50.4Q19.6 -51.1 21.2 -51.2Q21.9 -51.2 22.6 -51.3Q23.3 -51.4 24.1 -51.4L27 -51.7V-58.8H33.5V-52.1L45.2 -53Q46.7 -53.1 47.5 -52.4Q48.2 -51.8 48.2 -50.4Q48.2 -49 47.5 -48.4Q46.7 -47.8 45.1 -47.6Q43.4 -47.4 39.3 -47.2Q37 -47.1 33.5 -46.7V-45.2Q33.5 -44 33.9 -43.3Q34.4 -42.5 35.1 -42.4L37.3 -42.3L41 -42.4Q47.2 -42.6 47.9 -42.9Q48.6 -43.2 49.4 -44.8Q49.9 -45.8 50.6 -46.2Q51.4 -46.7 52.4 -46.7Q54.1 -46.7 55 -45.9Q55.9 -45.1 55.9 -43.6Q55.9 -39.7 52.5 -38.2Q49.2 -36.6 41.7 -36.6Q37.9 -36.6 32.4 -36.9ZM80.4 4.4Q76.5 -0.7 73.9 -6.9Q68.3 -0.7 62.7 3.7Q56.8 8.2 54.3 8.2Q51 8.2 51 4.6Q51 2.2 53.1 1Q64.1 -5.6 71.3 -14.3Q67.7 -25.8 66.7 -45.1Q66.1 -45.1 64.7 -44.9Q62.2 -44.7 61 -44.7Q57.8 -44.7 57.8 -48.4Q57.8 -50.2 58.7 -51.1Q59.7 -52.1 61.2 -52.2L66.4 -52.6Q66 -67.3 66 -74.3Q66 -79.3 69.7 -79.3Q73.5 -79.3 73.5 -74.9Q73.5 -66.9 73.6 -63.1L73.7 -53.4Q79.4 -54 82.2 -54.2L90.6 -55Q92.4 -55.2 93.3 -54.2Q94.2 -53.2 94.2 -51.3Q94.2 -47.9 89.9 -47.5L73.9 -45.9Q74.7 -30.1 76.4 -21.8Q80.4 -28.2 83.1 -36.2Q84.3 -39.6 86.9 -39.6Q90.9 -39.6 90.9 -36.3Q90.9 -33.6 87.4 -26.9Q83.9 -20.1 78.8 -13.1Q80.9 -7.6 83.2 -3.8Q85.4 -0.3 86.2 -0.3Q87.4 -0.3 88.1 -10.1Q88.4 -13.9 91.2 -13.9Q94.6 -13.9 94.6 -10.3L94.4 -6.5Q94 1 92.2 4.9Q90.3 8.8 87.3 8.8Q83.9 8.8 80.4 4.4ZM82 -61.3Q80 -64.6 78.5 -66Q76.7 -67.9 76.7 -69.2Q76.7 -72.4 80.2 -72.4Q81.9 -72.4 85.8 -68.2Q89.6 -64.1 89.6 -62.3Q89.6 -58.6 85.8 -58.6Q85 -58.6 83.9 -59.3Q82.9 -60 82 -61.3Z\"/><path id=\"ll-6536\" d=\"M38.3 4.4Q38.3 1.8 42.6 0.1Q55.2 -4.7 62.4 -11Q58 -16.6 55.1 -26.1Q52.1 -35.5 50.9 -47.7Q47.2 -40 45.7 -38.5Q44.1 -36.7 42.6 -36.7Q38.4 -36.7 38.4 -40.6Q38.4 -41.6 39.9 -43.6Q48 -54.3 53.5 -74.7Q54.7 -79.5 58 -79.5Q62.8 -79.5 62.8 -76.2Q62.8 -72.8 56.9 -60.5H90.6Q94.3 -60.5 94.3 -56.5Q94.3 -52.5 90.6 -52.5H85.8Q84.8 -39.8 83.1 -31.9Q80.8 -20 72.9 -10.7Q78.8 -5.8 86.8 -2.2Q94.3 1 94.3 3.7Q94.3 5.5 93 7.1Q91.8 8.5 90 8.5Q87 8.5 79.6 3.8Q71.9 -1.1 67.6 -5.2Q60.8 0.6 53.5 4.6Q45.7 8.9 42.2 8.9Q38.3 8.9 38.3 4.4ZM28.7 4.8V-16.3Q11.1 -9.8 9 -9.8Q5.3 -9.8 5.3 -14.2Q5.3 -17.5 10.8 -18.8V-64.8Q10.8 -69.7 14.6 -69.7Q18.5 -69.7 18.5 -64.8V-20.8L28.7 -24.2V-74.8Q28.7 -79.6 32.6 -79.6Q36.4 -79.6 36.4 -74.8V4.8Q36.4 9.6 32.6 9.6Q28.7 9.6 28.7 4.8ZM77.7 -52.5H58Q59.3 -27.4 67.5 -16.5Q76.7 -28.2 77.7 -52.5Z\"/><path id=\"ll-65b0\" d=\"M76.4 4.6V-39.9H63.4L63.2 -33.1Q62.6 -12.5 57.5 -2.1Q52.5 8 48.6 8Q44.4 8 44.4 3.7Q44.4 2.2 47.6 -1.5Q50.9 -5.4 52.7 -10.9Q54.8 -17.1 55.5 -24.8Q56.2 -32.7 56.3 -45.5L56.2 -64.1Q56.2 -68.3 57.9 -70.4Q59.6 -72.5 65.6 -73.5Q72.3 -74.7 76.1 -75.7Q78.9 -76.4 79.3 -76.5Q78.6 -76.4 83.5 -77.5Q86.1 -78.3 86.6 -78.3Q91 -78.3 91 -73.6Q91 -71.2 87.4 -70.3Q75 -67.3 67.9 -66.2Q63.6 -65.6 63.6 -59.5V-47.7H90.9Q94.5 -47.7 94.5 -43.8Q94.5 -39.9 90.9 -39.9H84.4V4.6Q84.4 9.4 80.4 9.4Q76.4 9.4 76.4 4.6ZM25.8 5V-16.3Q22.2 -9.5 16.4 -3.7Q10.7 2 8.9 2Q5.4 2 5.4 -2.2Q5.4 -3.3 6.4 -4.5Q7.4 -5.8 9.7 -7.5Q20.4 -16 24.7 -24.4H11Q6.6 -24.4 6.6 -28Q6.6 -31.5 11 -31.5H25.8V-40.7H9.8Q7.5 -40.7 6.5 -41.6Q5.5 -42.4 5.5 -44.2Q5.5 -47.9 9.8 -47.9H16Q15.5 -53 13.7 -61.2L13.6 -62H10.2Q6.6 -62 6.6 -65.6Q6.6 -69.1 10.2 -69.1H25.5V-74.7Q25.5 -79.7 29.6 -79.7Q33.7 -79.7 33.7 -74.7V-69.1H48.9Q52.3 -69.1 52.3 -65.6Q52.3 -62 48.9 -62H44.5L41.8 -47.9H49.3Q53.6 -47.9 53.6 -44.2Q53.6 -42.4 52.6 -41.6Q51.6 -40.7 49.3 -40.7H33.4V-31.5H48Q52.4 -31.5 52.4 -27.9Q52.4 -24.4 48 -24.4H33.4V-17.3Q34.5 -19.2 36.8 -19.2Q38.5 -19.2 43.4 -15.5Q48.2 -11.8 48.2 -9.9Q48.2 -6.2 44.7 -6.2Q43.3 -6.2 40.9 -8.3L33.4 -14.8V5Q33.4 9.6 29.6 9.6Q25.8 9.6 25.8 5ZM35 -47.9 37.5 -61.5V-62H20.4Q21.6 -57.1 22.9 -48V-47.9Z\"/><path id=\"ll-6709\" d=\"M25.4 4.2V-38.8L25.1 -38.9Q13.5 -23.2 9.4 -23.2Q5.6 -23.2 5.6 -27.5Q5.6 -29.7 8.3 -32.1Q23.3 -45.4 30.5 -63L32.4 -67.9L34.4 -75Q35.5 -79.5 38.8 -79.5Q43.4 -79.5 43.4 -75.7Q43.4 -74 42.8 -72.4Q42.2 -70.7 40.4 -66.9L33.3 -51.7H73Q78.2 -51.7 80.6 -49.4Q82.9 -47.2 82.6 -42.1V-1.5Q83.4 9.5 72.5 8.9H64Q59.4 8.9 59.4 4.8Q59.4 0.6 64 0.6H70.1Q72.4 0.6 73.5 -0.6Q74.7 -1.9 74.7 -4.3V-11.3H33.4V4.2Q33.4 9 29.4 9Q25.4 9 25.4 4.2ZM74.7 -18.6V-27.9H33.4V-18.6ZM6.8 -65.5Q6.8 -69.2 11.5 -69.2H34.3L31.3 -61.7H11.5Q6.8 -61.7 6.8 -65.5ZM74.7 -35.2V-40.1Q74.7 -42.1 73.6 -43.2Q72.6 -44.3 70.5 -44.3H35.8Q33.4 -44.3 33.4 -41.8V-35.2ZM39.9 -69.2H89.6Q94.3 -69.2 94.3 -65.4Q94.3 -61.7 89.6 -61.7H36.8Z\"/><path id=\"ll-6c92\" d=\"M25.2 4.1Q25.2 2.2 26.5 1.6Q28.6 0.5 32.3 -0.2Q43.5 -2.3 51.9 -6.9Q47.2 -10.6 43.5 -16Q39.6 -21.7 39.6 -23.9Q39.6 -25.3 40.6 -25.9Q41.7 -26.6 44 -26.6Q46.4 -26.6 47.6 -24.1Q51.6 -16.2 58.7 -11.1Q63.7 -14.4 69.6 -20.6Q75.4 -26.7 75.4 -27.8Q75.4 -29 73.8 -29H35.6Q31.2 -29 31.2 -32.6Q31.2 -34.5 32.2 -35.4Q33.3 -36.2 35.6 -36.2H78.5Q82.2 -36.2 84 -35Q85.7 -33.8 85.7 -31.2Q85.7 -28.4 80 -21.2Q73.6 -13.2 66.1 -7.1Q71.7 -4.5 77.1 -2.9Q82.5 -1.3 89.4 -0.4Q94.5 0.2 94.5 3.8Q94.5 8.5 90 8.5Q86 8.5 76.1 5.3Q65.6 1.9 58.6 -2.1Q47.1 4.9 35.1 7.6L32.3 8.3Q29.4 8.9 29.2 8.9Q25.2 8.9 25.2 4.1ZM7.5 3.5Q7.5 2.4 8.5 0.2Q13.5 -10.8 17.7 -23.5Q18.5 -25.8 19.5 -26.9Q20.5 -27.9 22.1 -27.9Q26.2 -27.9 26.2 -24.3Q26.2 -22.2 21.8 -9.9Q17.9 1.3 15.7 5.1Q14.3 7.5 12 7.5Q7.5 7.5 7.5 3.5ZM16.9 -41.4 14.2 -42.7Q10.6 -44.3 9 -45.7Q7.4 -47 7.4 -48.2Q7.4 -52.4 11.7 -52.4Q13.7 -52.4 21 -48.9Q25.2 -47 25.2 -44.1Q25.2 -39.7 21.2 -39.7Q19.9 -39.7 16.9 -41.4ZM20.9 -66.1 18.3 -67.5Q12.2 -70.6 12.2 -73.1Q12.2 -77.2 16.4 -77.2Q18.6 -77.2 24 -74.2Q29.4 -71.2 29.4 -68.6Q29.4 -64.2 25.2 -64.2Q24 -64.2 20.9 -66.1ZM59.7 -43.5Q59.7 -47.4 63.3 -47.4H68.1Q73.7 -47.4 75.1 -50.5Q76.5 -53.7 77.5 -60.4Q77.7 -61.7 76.7 -62.5Q75.7 -63.3 73.9 -63.3H50Q46.7 -55.7 41.5 -48.5Q36.5 -41.6 33.8 -41.6Q29.6 -41.6 29.6 -45.7Q29.6 -47.2 31.4 -49.3Q40.1 -59 45.1 -74.7Q46.6 -79.5 49.8 -79.5Q54.1 -79.5 54.1 -76.1Q54.1 -74.7 53.5 -73L52.5 -70.4H77.5Q85.8 -70.4 85.8 -63.8Q85.8 -59.4 84.4 -51.8Q82.9 -44.3 78.8 -41.9Q74.5 -39.4 64.4 -39.4Q59.7 -39.4 59.7 -43.5Z\"/><path id=\"ll-700f\" d=\"M72.3 5.1Q72.3 1.3 76.6 1.3H80.4Q84.1 1.3 84.2 -2.5V-74.6Q84.2 -78.6 87.8 -78.6Q91.4 -78.6 91.4 -74.6V-0.6Q91.4 4.5 89.1 6.8Q86.8 9.2 81.9 8.9H76.6Q72.3 8.9 72.3 5.1ZM7.3 3.4Q7.3 2 9.7 -3.3Q11.5 -7.5 15.2 -19.7Q16.9 -25.4 17.9 -26.6Q18.8 -27.6 20.4 -27.6Q23.8 -27.6 23.8 -24Q23.8 -23.2 22.7 -18.7Q21.6 -14.2 19.2 -7.2Q17.4 -1.7 16.2 1.6Q15 4.9 14.6 5.9Q13.4 7.8 11.5 7.8Q7.3 7.8 7.3 3.4ZM29.9 -3.9Q29.6 -4.5 29 -5.9Q28.4 -7.2 28.4 -8Q28.4 -9 29.5 -9.8Q30.7 -10.6 32 -10.6Q33.1 -10.6 33.9 -10Q34.8 -9.4 35.6 -8Q37.7 -4.9 37.7 -3Q37.7 0.1 34.1 0.1Q31.7 0.1 29.9 -3.9ZM23.4 5.3Q23.4 2.1 28.3 2Q32.7 1.9 44.6 0.9Q48.9 0.5 51.1 0.4Q55.6 0 63.6 -0.6L64.6 -0.7Q67.4 -1 67.4 2.2Q67.4 5.1 63.4 5.4L26.7 8.4Q25.1 8.5 24.3 7.7Q23.4 6.8 23.4 5.3ZM42.2 -11.6H29.5Q26 -11.6 26 -14.7Q26 -17.9 29.5 -17.9H42.2V-22.8H35.9Q34.3 -22.8 33.3 -23.6Q32.4 -24.4 32.4 -26Q32.4 -29.1 35.9 -29.1H56.4Q59.9 -29.1 59.9 -26Q59.9 -22.8 56.4 -22.8H49.3V-17.9H62Q63.6 -17.9 64.5 -17Q65.4 -16.2 65.4 -14.7Q65.4 -13.3 64.5 -12.5Q63.6 -11.6 62 -11.6H49.3V2.5L42.2 2.9ZM11.6 -43.6Q7.1 -45.6 7.1 -47.9Q7.1 -51.9 11.2 -51.9Q13.4 -51.9 17.5 -50.1Q21.4 -48.4 21.4 -45.4Q21.4 -41.4 17.5 -41.4Q16.4 -41.4 11.6 -43.6ZM53.9 -4.1Q53.9 -5.2 55.4 -7.8Q57 -10.7 59 -10.7Q62.5 -10.7 62.5 -7.5Q62.5 -6.4 60.9 -3.7Q59.4 -1.1 57.3 -1.1Q53.9 -1.1 53.9 -4.1ZM23.8 -29.1Q23.8 -31 25.9 -32.2Q34.4 -37.3 39.8 -43.7Q43 -47.3 44.8 -46.7H46.6Q48.6 -45.4 48.6 -43.9Q48.6 -43.6 48.2 -42.8Q66.5 -34.7 66.5 -30.9Q66.5 -29.1 65.6 -28.1Q64.6 -27.1 62.8 -27.1Q61.7 -27.1 59.6 -28.6Q51.7 -34.1 44.4 -37.9Q40 -33.2 35 -29.4Q29.6 -25.3 27.2 -25.3Q23.8 -25.3 23.8 -29.1ZM14.4 -68.5Q9.4 -70.9 9.4 -73.2Q9.4 -75.5 11.5 -76.6Q11.6 -76.7 12.3 -77Q12.9 -77.2 13.3 -77.1Q16.3 -76.7 19.9 -74.7Q22 -73.6 22.9 -72.5Q23.9 -71.4 23.9 -70.1Q23.9 -68.3 22.6 -66.9Q21.6 -65.9 20.3 -65.9Q19.4 -65.9 14.4 -68.5ZM22.6 -46.5Q22.6 -49 26.2 -50.8V-68.4Q26.2 -72.7 32.1 -74.9L35.5 -76.4L37.9 -77.3Q41.1 -78.8 41.7 -78.8Q45.2 -78.8 45.2 -75.4Q45.2 -73.4 42.4 -72.1L39.6 -70.8L34.7 -68.8Q32.7 -67.9 32.7 -66.1V-54.1L39 -58L37.1 -62Q36.6 -63.2 36.6 -63.8Q36.6 -65 37.4 -65.7Q38.1 -66.4 39.5 -66.4Q40.4 -66.4 41.6 -65.1Q42.8 -63.8 43.9 -61.2Q47 -54.8 47 -53.7Q47 -50.7 43.8 -50.7Q42.1 -50.7 40.9 -52.8L35.9 -48.8Q28.4 -42.8 25.8 -42.8Q24.2 -42.8 23.4 -43.8Q22.6 -44.7 22.6 -46.5ZM52.1 -46.2Q52.1 -49.4 56.2 -49.6Q59.4 -49.8 59.7 -52.9Q60.3 -59.6 60.3 -65.8Q60.3 -67.8 58.2 -67.8H56.2Q55.9 -49.3 46.8 -45L44.8 -45.5Q43.3 -46.8 43.3 -48Q43.3 -49.4 44.9 -51.1Q49.7 -55.9 50.2 -67.8H47.6Q45.9 -67.8 45 -68.6Q44.1 -69.4 44.1 -71Q44.1 -74.3 47.6 -74.3H59.8Q63.2 -74.3 65 -72.7Q66.8 -71.1 66.8 -68.1Q66.8 -67 66.5 -60L66.4 -57.4Q65.9 -49.2 64.7 -47.1Q62.3 -42.7 56 -42.7Q54.1 -42.7 53.1 -43.6Q52.1 -44.5 52.1 -46.2ZM69.6 -13.5V-67.5Q69.6 -71.4 73.1 -71.4Q76.7 -71.4 76.7 -67.5V-13.5Q76.7 -9.7 73.1 -9.7Q69.6 -9.7 69.6 -13.5Z\"/><path id=\"ll-756b\" d=\"M15.3 -52.9Q15.3 -55.5 18.5 -55.5H73.3Q75.6 -55.5 75.6 -57.6V-59.8H8.7Q5.4 -59.8 5.4 -62.4Q5.4 -65 8.7 -65H75.6V-66.9Q75.6 -68.9 73.3 -69.1H18.5Q15.1 -69.1 15.1 -71.8Q15.1 -74.4 18.5 -74.4H76.2Q83.3 -74.4 83.3 -68.2V-65H91.3Q94.6 -65 94.6 -62.4Q94.6 -59.8 91.3 -59.8H83.3V-56.9Q83.3 -50.5 76.2 -50.5H18.5Q15.3 -50.5 15.3 -52.9ZM45.1 -8V-13.1H22.3V-10.6Q22.3 -8.2 25 -8ZM5.4 4Q5.4 1.3 8.8 1.3H91.2Q94.6 1.3 94.6 4Q94.6 6.7 91.2 6.7H8.8Q5.4 6.7 5.4 4ZM45.1 -18V-22.7H25Q22.5 -22.7 22.3 -20V-18ZM14.4 -10.2V-20.5Q14.4 -27.8 21.8 -27.8H78.3Q85.5 -27.8 85.5 -20.5V-10.2Q85.5 -2.8 78.3 -2.8H21.8Q14.4 -2.8 14.4 -10.2ZM77.6 -10.6V-13.1H52.9V-8H75Q77.4 -8 77.6 -10.6ZM5.5 -34.4Q5.5 -37 8.7 -37H91.3Q94.6 -37 94.6 -34.4Q94.6 -31.7 91.3 -31.7H8.7Q7 -31.7 6.2 -32.4Q5.5 -33 5.5 -34.4ZM77.6 -18V-20Q77.6 -22.5 75 -22.7H52.9V-18ZM12.6 -43.8Q12.6 -46.4 15.7 -46.4H84.1Q87.2 -46.4 87.2 -43.8Q87.2 -41.4 84.1 -41.4H15.7Q12.6 -41.4 12.6 -43.8ZM48.8 -79.9Q52.8 -79.9 52.8 -76.2V-34.2H44.8V-76.2Q44.8 -79.9 48.8 -79.9Z\"/><path id=\"ll-7684\" d=\"M62.9 4.9Q62.9 0.9 67.4 0.9Q73.4 0.9 75.9 0.6Q78.3 0.4 79.6 -0.5Q80.9 -1.4 81.6 -3.6Q83 -7.6 83.8 -23.1Q84.6 -38.7 84.6 -52.6Q84.6 -56.3 80.3 -56.3H58.5Q56.8 -51.2 52.5 -44.4Q51.2 -42.2 49.1 -42.2Q48.1 -42.2 47.1 -42.8Q45.1 -43.8 45.1 -45.8Q45.1 -47.1 45.9 -48.4Q50 -56.2 52 -61.4Q54.4 -67.9 56.5 -75.9Q57 -77.5 58.1 -78.5Q59.1 -79.4 60.5 -79.4Q60.9 -79.4 61.9 -79.2Q64.8 -78.5 64.8 -75.7Q64.8 -74.7 64.6 -73.5Q63.9 -70.7 62.9 -67.9Q61.9 -65.1 61 -63.6H84.5Q93.1 -63.6 93.1 -56.3Q93.1 -38 92.1 -20.9Q91.1 -3.9 88.8 1.9Q87 6 83.4 7.5Q79.8 9.1 72.5 9.1Q69.5 9.1 68 9Q65.2 8.9 64.1 7.9Q62.9 6.9 62.9 4.9ZM35.1 -3.2V-25.9H16.2V-3.2Q16.2 0 19.4 0H31.8Q35.1 0 35.1 -3.2ZM8.2 -0.1V-55.7Q8.2 -59.4 10.1 -61.3Q11.9 -63.3 15.5 -63.3H20.5Q21.3 -67.7 22.4 -75.7Q22.6 -77.4 23.6 -78.3Q24.7 -79.2 26.5 -79.2Q31.3 -79.2 30.7 -74.2Q29.9 -68.8 28.1 -63.3H35.5Q43 -63.3 43 -55.7L43.1 -0.1Q43.1 7.4 35.5 7.4H15.7Q12 7.4 10.1 5.5Q8.2 3.6 8.2 -0.1ZM35.1 -33.1V-52.6Q35.1 -55.9 31.8 -55.9H19.4Q16.2 -55.9 16.2 -52.6V-33.1ZM62.2 -21.2Q60.4 -24.5 56.7 -30.1L55.4 -32.2Q54.9 -32.9 54.5 -33.9Q54.2 -34.9 54.2 -35.5Q54.2 -37.2 55.2 -38.1Q56.2 -39.1 57.7 -39.1Q59.3 -39.1 61 -37.3Q62.8 -35.5 65.5 -31.5Q71.2 -23 71.2 -20.3Q71.2 -18.7 70.2 -17.7Q69.1 -16.7 67.3 -16.7Q65.7 -16.7 64.6 -17.8Q63.4 -18.9 62.2 -21.2Z\"/><path id=\"ll-7d93\" d=\"M34.2 -33.2 9 -30.4Q7 -30.2 6 -31.2Q5 -32.3 5 -34.3Q5 -37.4 8.7 -37.7L13 -38L19.8 -47.9Q14.1 -53.4 9.3 -56.8Q7.6 -58 6.9 -58.9Q6.2 -59.8 6.2 -60.6Q6.2 -64.4 9.9 -64.4Q11 -64.4 13 -62.9L13.2 -63Q17.4 -70.4 19.5 -75.5Q21.3 -79.5 24 -79.5Q28 -79.5 28 -75.9Q28 -74 25.8 -70.2Q23.5 -66.4 18.4 -59L23.7 -54.3L29.3 -64Q30.4 -65.7 31.3 -66.5Q32.3 -67.3 33.6 -67.3Q37.5 -67.3 37.5 -63.7Q37.5 -62.7 36.1 -60.4Q34.8 -58.1 31.4 -53.1Q24.9 -43.3 20.7 -38.1L32.2 -38.9L31.2 -42.8L31 -44.2Q30.8 -45.6 31.5 -46.3Q32.3 -47.1 33.8 -47.1Q35.7 -47.1 38.5 -40.3Q41.1 -34.1 41.1 -32.1Q41.1 -30.5 40.3 -29.6Q39.6 -28.8 37.7 -28.8Q35.4 -28.8 34.2 -33.2ZM5 -3.1Q5 -4.5 5.9 -6.6Q8.5 -13.3 8.8 -22.6Q8.9 -27.1 12.3 -27.1Q15.7 -27.1 15.7 -23.2Q15.7 -18.1 14 -9Q12.2 0.3 8.7 0.3Q5 0.3 5 -3.1ZM20.2 5.6V-33.8L27.4 -34.5V5.6Q27.4 9.6 23.8 9.6Q20.2 9.6 20.2 5.6ZM32.7 -9.9 30.7 -24.3Q30.5 -25.7 31.3 -26.5Q32.2 -27.2 33.9 -27.2Q35.4 -27.2 36.5 -25.9Q36.8 -25.5 37.5 -22.7Q38.2 -19.9 39.2 -15.3L39.6 -13.3L40.8 -6.1Q41.1 -4.4 40 -3.5Q39 -2.5 37 -2.5Q35.2 -2.5 34 -4.4Q32.9 -6.3 32.7 -9.9ZM37.2 2.5Q37.2 -1 41.6 -1H62.8V-17.4H46.9Q44.6 -17.4 43.5 -18.3Q42.3 -19.2 42.3 -21Q42.3 -22.8 43.5 -23.7Q44.6 -24.6 46.9 -24.6H87.2Q91.7 -24.6 91.7 -21Q91.7 -17.4 87.2 -17.4H70.4V-1H90Q92.4 -1 93.5 -0.1Q94.5 0.8 94.5 2.6Q94.5 6.2 90 6.2H41.6Q39.4 6.2 38.3 5.3Q37.2 4.4 37.2 2.5ZM47.5 -31.8Q45.5 -36.8 43.6 -40.1Q41 -44.5 41 -46.1Q41 -47.5 43.2 -52.5L46.3 -61.5Q47.7 -65.3 50.4 -65.3Q54.1 -65.3 54.1 -61.9Q54.1 -60 51.2 -54.2Q49.8 -51.5 49 -49.4Q48.2 -47.3 48.2 -46.3Q48.2 -45.1 52.1 -39.1Q56.1 -33 56.1 -31.5Q56.1 -27.8 52.1 -27.8Q49 -27.8 47.5 -31.8ZM64.8 -31.7Q62.9 -36.2 60.8 -40Q58.3 -44.8 58.3 -46.1Q58.3 -47.4 60.4 -52.5L63.4 -61.3Q64.1 -63.2 65.1 -64.3Q66.2 -65.3 67.6 -65.3Q71.4 -65.3 71.4 -61.8Q71.4 -60.4 68.5 -54.3Q65.5 -48.2 65.5 -46.4Q65.5 -45.8 66.6 -43.8Q67.6 -41.7 69.3 -39Q73.2 -32.7 73.2 -31.3Q73.2 -27.8 69.3 -27.8Q67.8 -27.8 66.7 -28.8Q65.7 -29.7 64.8 -31.7ZM81 -34 77.1 -41.5Q75.3 -44.9 75.3 -46.5Q75.3 -47.4 76.7 -50.9Q78.6 -56 80.3 -60.8Q81.1 -63.1 82.1 -64.2Q83.1 -65.3 84.6 -65.3Q88.4 -65.3 88.4 -61.9Q88.4 -60.3 85.4 -54.3Q82.5 -48.2 82.5 -46.5Q82.5 -45.4 84.7 -42.1Q90.5 -33.2 90.5 -31.6Q90.5 -27.7 86.4 -27.7Q83.8 -27.7 81 -34ZM39.9 -70.6Q39.9 -72.5 41 -73.3Q42.1 -74.2 44.3 -74.2H88.8Q93.3 -74.2 93.3 -70.6Q93.3 -67 88.8 -67H44.3Q39.9 -67 39.9 -70.6Z\"/><path id=\"ll-8981\" d=\"M76.6 6.3Q69.1 3 58.3 -0.6L56.6 -1.2H56.5Q44.1 7.1 18.8 8.5L13.3 8.7Q9.1 8.8 9.1 4.7Q9.1 3.8 9.4 3.3Q9.8 2.7 10.4 2.2Q11.8 1.3 18.7 1.2Q38.4 0.6 47.8 -3.7Q40.3 -5.4 32.7 -6.5Q24.4 -7.7 24.4 -11.3Q24.4 -13.5 28.1 -17.8L30.4 -20.8H9.4Q5.5 -20.8 5.5 -24.3Q5.5 -27.7 9.4 -27.7H35L40.3 -36.8H48.4L47 -33.8L43.5 -27.7H90.4Q94.5 -27.7 94.5 -24.3Q94.5 -20.8 90.4 -20.8H72Q67.9 -11.8 63 -6.5Q71.7 -4 79.8 -1.1Q84.5 0.6 86.7 2.1Q89 3.6 89 5.2Q89 9.4 85.2 9.4Q83.3 9.4 76.6 6.3ZM63.5 -20.8H39.2L35.5 -15.8Q34.6 -14.5 34.6 -13.4Q34.6 -12.6 36.8 -12L55.1 -8.6H55.2Q60.1 -13 63.5 -20.8ZM34.8 -41.9V-53.9H23.9Q22.2 -53.9 21.2 -53Q20.3 -52.1 20.2 -50.5V-45.3Q20.2 -43.8 21.2 -42.9Q22.2 -42 23.9 -41.9ZM56.5 -41.9V-53.9H42V-41.9ZM12.5 -43.5V-52.1Q12.5 -60.5 21 -60.3H34.8V-68.1H11.1Q6.7 -68.1 6.7 -71.7Q6.7 -75.2 11.1 -75.2H88.8Q93.1 -75.2 93.1 -71.6Q93.1 -68.1 88.8 -68.1H63.7V-60.3H78.8Q83.2 -60.3 85.3 -58.3Q87.4 -56.2 87.4 -52.1V-43.7Q87.4 -35.3 78.8 -35.5H21Q12.5 -35.5 12.5 -43.5ZM56.5 -60.3V-68.1H42V-60.3ZM79.6 -45.3V-50.5Q79.6 -53.8 76 -53.9H63.7V-41.9H76Q79.4 -41.9 79.6 -45.3Z\"/><path id=\"ll-89bd\" d=\"M16.5 -13.5V-29.3Q15.7 -37.5 24.8 -36.9H75.3Q79.8 -36.9 81.8 -35.1Q83.8 -33.3 83.4 -29.3V-13.5Q84.2 -5.4 75.3 -6H24.8Q20.2 -6 18.2 -7.7Q16.1 -9.5 16.5 -13.5ZM5.7 5.3Q5.7 2.3 12 2.2Q34 1.8 36 -6.5L43.4 -6.8Q38.8 8.8 9.8 8.8Q5.7 8.8 5.7 5.3ZM76 -13.5V-15H23.9V-13.5Q23.9 -11 26.4 -11H73.5Q76 -11 76 -13.5ZM26.3 -45.6V-50.8H14.6V-47.7Q14.6 -45.6 16.6 -45.6ZM76 -19.7V-23.4H23.9V-19.7ZM54.3 1.8V-7.1H61.3V-1.6Q61.3 0.5 62.7 1Q64.4 1.6 71.8 1.6Q81.9 1.6 84.7 0.7Q86.8 0.1 86.7 -3.6Q86.6 -6.1 87.5 -7.1Q88.5 -8.1 90.5 -8.1Q94.3 -8.1 94.3 -4.6Q94.3 3.8 90.2 5.8Q86.2 7.6 72.6 7.6L62 7.3Q54.8 7.2 54.3 1.8ZM76 -28.2V-29.2Q76 -31.8 73.5 -31.8H26.4Q25.2 -31.8 24.6 -31.2Q23.9 -30.5 23.9 -29.2V-28.2ZM38.8 -58.9Q38.8 -61 36.7 -61H14.6V-56.1H36.7Q38.8 -56.1 38.8 -58.9ZM7.9 -47.3V-69.8Q7.9 -77 15.2 -77H44.7Q46.4 -77 47.2 -76.3Q47.9 -75.6 47.9 -74.1Q47.9 -71.3 44.7 -71.3H32.6V-66.4H38.6Q45.2 -66.4 45.3 -60.5V-56.6Q45.3 -50.5 38.6 -50.8H32.6V-45.6H44.6Q47.9 -45.6 47.9 -42.9Q47.9 -40 44.6 -40H15Q7.9 -40 7.9 -47.3ZM26.3 -66.4V-71.3H16.6Q14.6 -71.3 14.6 -69.3V-66.4ZM61.3 -44.6V-51.8H57.2Q55 -51.8 55 -49.9V-46.5Q55 -44.8 57.2 -44.6ZM49.2 -44.8V-51.2Q49.2 -56.5 55.5 -56.5H85.5Q91.8 -56.5 91.9 -51.5V-45.1Q91.9 -39.8 85.7 -39.8H55.7Q49.4 -39.8 49.2 -44.8ZM73.5 -44.6V-51.8H67V-44.6ZM86 -46.5V-49.9Q86 -51.6 83.8 -51.8H79.2V-44.6H83.8Q86 -44.6 86 -46.5ZM53.6 -62.7Q53.6 -65.3 56.5 -65.3H87.5Q88.9 -65.3 89.6 -64.6Q90.4 -64 90.4 -62.7Q90.4 -60.1 87.5 -60.1H56.5Q53.6 -60.1 53.6 -62.7ZM45 -64Q45 -65.5 47.4 -67.9Q50 -70.5 51.4 -72.5L52.5 -74.2Q53.6 -75.6 54.7 -77.2Q56.3 -79.8 58.4 -79.8Q62 -79.8 62 -77.1Q62 -76.5 60.8 -74.5H91Q94.2 -74.5 94.2 -71.7Q94.2 -68.8 91 -68.8H56.7Q50.6 -60.6 48.1 -60.6Q45 -60.6 45 -64Z\"/><path id=\"ll-8a18\" d=\"M55 5.8Q48.1 4.9 48.1 -2.1V-35.3Q48.1 -40.2 50.3 -42.5Q52.5 -44.8 57.3 -44.6H76.4Q80.3 -44.6 80.2 -48.3V-62.5Q80.2 -66.5 76.4 -66.3H49.8Q44.8 -66.3 44.8 -70.2Q44.8 -74.2 49.8 -74.2H79.1Q84.1 -74.2 86.4 -72.1Q88.7 -70 88.3 -65.3V-45.9Q88.3 -40.9 86.1 -38.6Q84 -36.3 79.2 -36.6H59.8Q56.3 -36.6 56.3 -33.2V-5.9Q56.3 -2.1 61.1 -1.8L73.7 -1.6Q82.1 -1.5 84.1 -3.5Q85.1 -4.6 85.6 -10Q86.2 -15 90.1 -15Q94.6 -15 94.6 -9.8Q94.6 -0.3 90.6 3.4Q87.5 6.4 71.5 6.4Q60.2 6.4 55 5.8ZM9.3 -2.1V-15.7Q9.3 -23.5 17.1 -23.5H31.6Q39.6 -23.5 39.6 -15.7V-2.1Q39.6 5.8 31.6 5.8H17.1Q9.3 5.8 9.3 -2.1ZM32 -3.8V-14Q32 -16.4 29.5 -16.5H19.2Q16.8 -16.5 16.7 -14V-3.8Q16.7 -1.5 19.2 -1.3H29.5Q31.8 -1.3 32 -3.8ZM9.1 -32.8Q9.1 -36.4 13 -36.4H35.7Q39.7 -36.4 39.7 -32.8Q39.7 -29.2 35.7 -29.2H13Q9.1 -29.2 9.1 -32.8ZM9.1 -45.8Q9.1 -49.4 13 -49.4H35.7Q39.7 -49.4 39.7 -45.8Q39.7 -42.2 35.7 -42.2H13Q9.1 -42.2 9.1 -45.8ZM5.2 -58.8Q5.2 -62.5 9.3 -62.5H39.5Q43.6 -62.5 43.6 -58.8Q43.6 -55.1 39.5 -55.1H9.3Q5.2 -55.1 5.2 -58.8ZM8.8 -71.9Q8.8 -75.6 12.8 -75.6H35.8Q40 -75.6 40 -71.9Q40 -68.2 35.8 -68.2H12.8Q8.8 -68.2 8.8 -71.9Z\"/><path id=\"ll-904a\" d=\"M33.9 4.6Q26.8 2.6 22 -2.1L21.8 -2.1Q12.3 6.1 9.4 6.1Q5.6 6.1 5.6 1.6Q5.6 -1.6 10 -3.3Q12.3 -4.2 17.7 -7.3V-25.4Q17.7 -28.4 14.6 -28.4H9.4Q7.4 -28.4 6.5 -29.3Q5.6 -30.2 5.6 -32Q5.6 -33.9 6.5 -34.7Q7.4 -35.5 9.4 -35.5H17Q21.2 -35.5 23.1 -33.7Q25.1 -31.9 24.9 -28V-8.2L27.6 -5.7Q34 -0.6 56.1 -0.6L90.7 -1Q94.4 -1 94.4 2.6Q94.4 6.6 88.8 6.6L58.6 6.5Q41.1 6.5 33.9 4.6ZM18.2 -46.9 10.1 -50.5Q8.5 -51.2 7.8 -52.1Q7 -52.9 7 -54.3Q7 -58 10.8 -58Q11.7 -58 13.9 -57.2Q16 -56.4 18.9 -55.3Q25.3 -52.6 25.3 -49.6Q25.3 -45.6 21.5 -45.6Q20.3 -45.6 18.2 -46.9ZM38.2 -8.7Q38.2 -12.1 42.4 -12.1L45.3 -12Q47.5 -11.9 48.2 -13.5Q49.4 -16 50 -26.1L50.5 -37.9Q50.6 -40.5 47.9 -40.5H41.9Q41.4 -31.9 40.1 -26Q38.9 -20 35.7 -14.3Q32.7 -8.5 29.9 -8.5Q26.5 -8.5 26.5 -12.1Q26.5 -13.1 27.7 -14.9Q35.6 -26.1 35.9 -52.3V-58H31.1Q27.1 -58 27.1 -61.5Q27.1 -65.1 31.1 -65.1H40.1V-75.6Q40.1 -79.7 43.9 -79.7Q47.7 -79.7 47.7 -75.6V-65.1H54Q58 -65.1 58 -61.5Q58 -58 54 -58H42.6L42.7 -55.4L42.4 -47.3H51Q57.6 -47.3 57.6 -41.7L57.3 -35.3Q56.7 -23.1 56 -16.8Q55.2 -10.5 53.7 -8.7Q50.6 -4.7 43 -4.7Q38.2 -4.7 38.2 -8.7ZM21.5 -66.4 15 -69.7Q11.6 -71.5 11.6 -73.8Q11.6 -77.6 15.3 -77.6Q16.6 -77.6 23 -74.8Q26.1 -73.4 27.6 -71.9Q29.2 -70.4 29.2 -68.8Q29.2 -64.7 25.4 -64.7Q24.8 -64.7 23.3 -65.5Q21.8 -66.2 21.5 -66.4ZM62.8 -7.1Q62.8 -10.8 66.7 -10.8H70Q73.1 -10.8 73.2 -14.1V-24.7H63.4Q59.6 -24.7 59.6 -28.1Q59.6 -31.5 63.4 -31.5H73.2V-35.3Q73.2 -39.6 77.1 -42.2L83.5 -46.5H65.4Q62.2 -46.5 62.2 -49.7Q62.2 -52.9 65.4 -52.9H86.9Q93.3 -52.9 93.3 -49.1Q93.3 -47.5 90.3 -45.2L82.6 -39.2Q80.3 -37.3 80.3 -35.2V-31.5H90.7Q94.6 -31.5 94.6 -28.1Q94.6 -24.7 90.7 -24.7H80.3V-12.6Q80.3 -7.7 78.1 -5.5Q76 -3.2 71.2 -3.6H66.8Q62.8 -3.6 62.8 -7.1ZM54.2 -51.1Q54.2 -51.9 55.1 -53.3Q60.8 -62 65.4 -76.2Q66.6 -79.6 69.3 -79.6Q72.9 -79.6 72.9 -76.2Q72.9 -74.2 70.1 -67.7H90.6Q94.6 -67.7 94.6 -64.1Q94.6 -60.5 90.6 -60.5H66.9Q60.9 -47.6 57.6 -47.6Q54.2 -47.6 54.2 -51.1Z\"/><path id=\"ll-9084\" d=\"M35.7 4.9Q27.4 2.9 22.4 -2.4H22.2Q12.3 6.1 9.4 6.1Q5.6 6.1 5.6 1.6Q5.6 -1.6 10 -3.3Q12.2 -4.3 17.8 -7.4V-25.7Q17.8 -27.1 17 -27.9Q16.2 -28.7 14.7 -28.8H9.4Q7.4 -28.8 6.5 -29.6Q5.6 -30.5 5.6 -32.2Q5.6 -34.1 6.5 -35Q7.4 -35.8 9.4 -35.8H17.1Q21.3 -35.8 23.2 -34.1Q25.1 -32.3 25 -28.3V-9.1Q27.4 -6.1 30.2 -4.5Q36.8 -0.6 54.8 -0.6L90.7 -1Q94.4 -1 94.4 2.6Q94.4 6.6 88.8 6.6L63.1 6.5Q42.8 6.5 35.7 4.9ZM39.6 -2.4Q37.8 -2.4 37.1 -3.3Q36.3 -4.1 36.3 -5.8Q36.3 -8.2 39.7 -8.8L62.6 -12.2Q64.5 -12.4 65.4 -11.5Q66.3 -10.6 66.3 -9Q66.3 -6.9 63.6 -6.3Q56.7 -4.8 41.1 -2.5Q40.5 -2.4 39.6 -2.4ZM32.2 -10.9Q30.1 -10.9 29.3 -13Q29 -13.8 29 -14.4Q29 -16.3 31.5 -17.2Q39 -19.5 45.3 -22.9Q51.7 -26.4 55.3 -29.6L59.9 -25.3Q56 -21.5 48.7 -17.5Q41.5 -13.6 34 -11.2Q33.1 -10.9 32.2 -10.9ZM47.1 -21.1 54.2 -24V-8L47.1 -7ZM17.1 -48.3Q13.4 -50.4 9.8 -51.5Q8.4 -51.9 7.7 -52.9Q7 -53.9 7 -55.2Q7 -59 10.8 -59Q12.4 -59 18.9 -56.2Q25.3 -53.5 25.3 -50.6Q25.3 -46.6 21.5 -46.6Q20.3 -46.6 17.1 -48.3ZM62.4 -16.9Q60.6 -17.7 60.6 -19.5Q60.6 -21 61.5 -21.7Q62.3 -22.5 63.5 -22.5Q64.4 -22.5 65 -22.2Q69.4 -20.3 73.4 -18.4L75.4 -17.5Q76.2 -17.1 80.7 -15Q85.2 -12.9 88.9 -10.3Q91.1 -8.8 91.1 -7Q91.1 -6.2 90.5 -5.2Q89.3 -3.1 87.4 -3.1Q86.4 -3.1 85.2 -3.9Q74.9 -10.6 62.4 -16.9ZM20.3 -67 15.2 -69.6Q11.6 -71.5 11.6 -73.8Q11.6 -77.6 15.3 -77.6Q16.6 -77.6 23 -74.8Q26.1 -73.4 27.6 -71.9Q29.2 -70.4 29.2 -68.8Q29.2 -64.7 25.4 -64.7Q24.3 -64.7 20.3 -67ZM34.7 -31.8V-36.3Q34.7 -43.3 41.6 -43H80.4Q83.9 -43 85.6 -41.4Q87.3 -39.8 87.3 -36.5V-31.8Q87.3 -28.3 85.6 -26.8Q83.9 -25.2 80.4 -25.2H41.6Q38.1 -25.2 36.4 -26.8Q34.7 -28.4 34.7 -31.8ZM80 -34.1Q80 -35.9 79.4 -36.5Q78.9 -37.1 77.3 -37.1H44.4Q42.9 -37.1 42.3 -36.5Q41.8 -35.9 41.8 -34.1Q41.8 -32.2 42.3 -31.6Q42.9 -31.1 44.4 -31.1H77.3Q78.9 -31.1 79.4 -31.6Q80 -32.2 80 -34.1ZM83.1 -24Q84.2 -24.9 85.4 -24.9Q86.8 -24.9 87.8 -23.7Q88.7 -22.8 88.7 -21.7Q88.7 -20.2 87.4 -19.2Q84.6 -17.1 78.4 -14.2Q78.1 -14 76.6 -13.2L73.3 -16.8Q78.5 -20.3 83.1 -24ZM27.8 -50.2Q27.8 -53.3 31.2 -53.3H90.8Q94.2 -53.3 94.2 -50.1Q94.2 -47 90.8 -47H31.2Q29.5 -47 28.7 -47.8Q27.8 -48.5 27.8 -50.2ZM49.7 -63.5V-71.2H42.2Q41 -71.2 40.3 -70.5Q39.6 -69.8 39.6 -68.7V-66Q39.6 -64.7 40.3 -64.1Q41 -63.5 42.2 -63.5ZM32.5 -64.3V-70.3Q32.5 -77 39.2 -77H82.9Q89.6 -77 89.6 -70.3V-64.3Q89.6 -57.6 82.9 -57.6H39.2Q32.5 -57.6 32.5 -64.3ZM66.1 -63.5V-71.2H56.2V-63.5ZM82.1 -66V-68.7Q82.1 -71.2 79.6 -71.2H72.6V-63.5H79.6Q82.1 -63.5 82.1 -66Z\"/><path id=\"ll-90fd\" d=\"M15.5 -2.6V-27.1Q10.2 -24 8.4 -24Q5.3 -24 5.3 -27.7Q5.3 -30.1 9.3 -31.9Q19.4 -36.7 28 -44.3H10.1Q5.9 -44.3 5.9 -47.9Q5.9 -51.5 10.1 -51.5H24.7V-61.7H13.5Q9.4 -61.7 9.4 -65.3Q9.4 -68.9 13.5 -68.9H24.7V-75Q24.7 -79.7 28.4 -79.7Q30.5 -79.7 31.4 -78.5Q32.3 -77.3 32.3 -75V-68.9H39.7Q43.8 -68.9 43.8 -65.3Q43.8 -61.7 39.7 -61.7H32.3V-51.5H35.2Q43 -60 48.3 -69.6Q50.2 -72.9 52.5 -72.9Q56.3 -72.9 56.3 -69.1Q56.3 -65.9 44 -51.5H53.9Q57.8 -51.5 57.8 -47.9Q57.8 -46.1 56.8 -45.2Q55.9 -44.3 53.9 -44.3H37.3Q31.1 -38.5 27.7 -35.8H44.5Q52.5 -35.8 52.5 -27.9V-2.6Q52.5 5.4 44.5 5.4H23.3Q15.5 5.4 15.5 -2.6ZM45 -4.5V-12.5H22.8V-4.5Q22.8 -3 23.4 -2.3Q24.1 -1.7 25.6 -1.6H42.1Q43.6 -1.6 44.2 -2.3Q44.9 -3 45 -4.5ZM45 -19V-26.1Q45 -28.9 42.1 -29H25Q22.8 -29 22.8 -26.8V-19ZM60.3 4.8V-66.3Q60.3 -71.1 62.4 -73.2Q64.6 -75.4 69.1 -75.1H85Q93.8 -75.1 93.8 -68.9Q93.8 -66.9 90.6 -60Q86.6 -51 85.1 -48Q84 -46 83.3 -44.4Q82.5 -42.8 82.5 -42.1Q82.5 -40.8 85.2 -38.5Q87.8 -36.1 90.8 -31.2Q93.9 -25.9 93.8 -16.1Q93.5 -1.3 77.7 -1.3Q73.5 -1.3 73.5 -5.4Q73.5 -7 74.7 -8.1Q75.8 -9.1 78.1 -9.2Q82.4 -9.3 84.1 -11.1Q85.8 -12.9 85.8 -16.7Q85.8 -20.2 85.1 -24Q84.4 -27.7 82.7 -30.1Q81.1 -32.2 76.8 -36.8Q74.5 -39.1 74.5 -41.1Q74.5 -42.6 76.8 -47.3Q79.4 -52.5 81.6 -57.9Q84.3 -64.3 84.3 -66Q84.3 -67.4 82.1 -67.4H72.1Q68.2 -67.4 68.3 -63.7V4.8Q68.3 9.6 64.3 9.6Q60.3 9.6 60.3 4.8Z\"/><path id=\"ll-91cd\" d=\"M5.4 3.8Q5.4 0.5 9.3 0.5H45.7V-6.1H14.7Q11.2 -6.1 11.2 -9.3Q11.2 -12.4 14.7 -12.4H45.7V-18.6H22.8Q18.5 -18.6 16.5 -20.5Q14.6 -22.4 14.7 -26.5V-42Q14.7 -46.2 16.7 -48.1Q18.7 -50.1 22.8 -50H45.7V-55.5H9.7Q6 -55.5 6 -58.8Q6 -62.1 9.7 -62.1H45.7V-68.6L15 -67.6Q12.9 -67.5 11.8 -68.5Q10.7 -69.4 10.7 -71.3Q10.7 -74.9 15.4 -74.9L22.2 -74.8Q30.5 -74.7 49.8 -75.8Q68 -76.9 75.4 -78.2L80.2 -78.7Q82.5 -78.9 83.8 -77.8Q85.1 -76.7 85.1 -74.4Q85.1 -71.9 79.6 -71.1Q67 -69.4 55.8 -69L53.4 -68.8V-62.1H90.1Q93.9 -62.1 93.9 -58.8Q93.9 -55.5 90.1 -55.5H53.4V-50H77.2Q81.5 -50 83.5 -48Q85.4 -46.1 85.3 -42V-26.5Q85.3 -22.3 83.3 -20.3Q81.3 -18.4 77.2 -18.6H53.4V-12.4H85.2Q88.8 -12.4 88.8 -9.2Q88.8 -6.1 85.2 -6.1H53.4V0.5H90.7Q94.6 0.5 94.6 3.8Q94.6 7.2 90.7 7.2H9.3Q5.4 7.2 5.4 3.8ZM45.7 -24.7V-31.3H22.5V-27.7Q22.5 -24.9 25.5 -24.7ZM45.7 -37.5V-43.8H25.5Q22.7 -43.8 22.5 -40.7V-37.5ZM77.5 -27.7V-31.3H53.4V-24.7H74.5Q77.4 -24.7 77.5 -27.7ZM77.5 -37.5V-40.7Q77.5 -43.7 74.5 -43.8H53.4V-37.5Z\"/><path id=\"ll-958b\" d=\"M71.6 5.3Q71.6 1.2 75.6 1.2H79.7Q81.7 1.2 82.9 0.1Q84 -1 84 -3V-44.6H62.1Q57.8 -44.6 55.9 -46.5Q53.9 -48.4 54.1 -52.6V-68.4Q54.1 -72.6 56.1 -74.5Q58 -76.5 62.1 -76.4H82.7Q87.4 -76.4 89.5 -74.3Q91.6 -72.2 91.5 -67.6V-1.2Q91.5 4.5 89.1 7.1Q86.6 9.7 81.4 9.3H75.8Q71.6 9.3 71.6 5.3ZM9.5 5.5V-67.6Q9.5 -72.3 11.6 -74.4Q13.7 -76.6 18.3 -76.4H37.7Q41.9 -76.4 43.8 -74.4Q45.8 -72.5 45.6 -68.4V-52.6Q45.6 -48.3 43.7 -46.4Q41.8 -44.4 37.7 -44.6H17V5.5Q17 9.5 13.2 9.5Q9.5 9.5 9.5 5.5ZM56.9 3.5V-14.6H43Q41.9 -4.4 36.6 1.2Q31.2 6.9 25.8 6.9Q22.2 6.9 22.2 3.2Q22.2 1 26.1 -0.7Q34.9 -4.3 35.8 -14.6H25.5Q21.7 -14.6 21.7 -18.1Q21.7 -21.4 25.5 -21.4H36.3L36.4 -29.1L36.3 -32.1H28.7Q24.9 -32.1 24.9 -35.4Q24.9 -38.8 28.7 -38.8H72.2Q76 -38.8 76 -35.4Q76 -32.1 72.2 -32.1H64.2V-21.4H75.6Q79.4 -21.4 79.4 -18Q79.4 -14.6 75.6 -14.6H64.2V3.5Q64.2 7.5 60.5 7.5Q56.9 7.5 56.9 3.5ZM56.9 -21.4V-32.1H43.5L43.6 -27.3L43.4 -21.4ZM38.5 -54.1V-57.6H17V-51H35.4Q38.3 -51 38.5 -54.1ZM38.5 -63.7V-66.9Q38.5 -69.8 35.4 -69.9H20.2Q17.2 -69.9 17 -66.8V-63.7ZM84 -51V-57.6H61.2V-54.1Q61.2 -51.2 64.3 -51ZM84 -63.7V-66.8Q84 -69.7 80.8 -69.9H64.3Q61.2 -69.9 61.2 -66.9V-63.7Z\"/><path id=\"ll-9762\" d=\"M9.7 -2.6V-44.4Q9.7 -49.6 12 -52.1Q14.3 -54.5 19.3 -54.1H36.6L41.5 -68.5H51.3L45.3 -54.1H80.6Q85.8 -54.1 88.2 -51.8Q90.6 -49.5 90.2 -44.4V-2.6Q90.2 2.6 87.9 5Q85.6 7.4 80.6 7H19.3Q14.2 7 11.8 4.8Q9.5 2.5 9.7 -2.6ZM32 -0.3V-46.8H22Q19.8 -46.8 18.8 -45.8Q17.9 -44.7 17.9 -42.7V-4.4Q17.9 -2.2 18.8 -1.3Q19.8 -0.3 22 -0.3ZM58.9 -0.3V-12H39.8V-0.3ZM58.9 -18.9V-29.7H39.8V-18.9ZM58.9 -36.7V-46.8H39.8V-36.7ZM82 -4.4V-42.8Q82 -46.8 78 -46.8H66.6V-0.3H78Q80.1 -0.3 81.1 -1.3Q82 -2.3 82 -4.4ZM5.6 -70.2Q5.6 -74 10.2 -74H89.7Q94.4 -74 94.4 -70.2Q94.4 -66.4 89.7 -66.4H10.2Q5.6 -66.4 5.6 -70.2Z\"/><path id=\"ll-9a30\" d=\"M35.3 -34Q35.3 -35 36 -35.9Q36.7 -36.9 38 -37.7Q44 -41.3 48.5 -47.9H39.6Q36 -47.9 36 -51Q36 -54 39.6 -54H52.1L54.7 -59.9H42.2Q38.8 -59.9 38.8 -62.9Q38.8 -65.9 42.2 -65.9H56.7Q58 -70.3 58.9 -75.9Q59.5 -79.8 62.9 -79.8Q66.7 -79.8 66.7 -76.7Q66.7 -74.1 63.9 -65.9H86.7Q90.3 -65.9 90.3 -62.9Q90.3 -59.9 86.7 -59.9H73.8Q75.1 -56.2 76.3 -54H90Q93.7 -54 93.7 -51Q93.7 -47.9 90 -47.9H80.1Q84.7 -42 91.2 -38.4Q92.9 -37.5 93.8 -36.4Q94.6 -35.4 94.6 -34.4Q94.6 -30.8 91.1 -30.8Q88 -30.8 77.2 -41.3L72.9 -47.9H55.4L50.9 -41.5L45.5 -35.9Q42.8 -33.1 41.1 -31.8Q39.5 -30.5 38.6 -30.5Q35.3 -30.5 35.3 -34ZM37.5 3 40.3 -5.8Q40.8 -7.4 41.7 -8.2Q42.5 -9 43.8 -9Q47 -9 47 -6Q47 -4.1 45.4 0L44.3 2.8Q43.7 4.6 42.9 5.4Q42.1 6.2 40.9 6.2Q37.5 6.2 37.5 3ZM19.4 5.2Q19.4 1.8 23 1.8H24.9Q27.3 1.8 27.5 -0.9V-24.3H18.3Q17.9 -9.8 15 -1.4Q12.1 7.5 9.5 7.5Q5.4 7.5 5.4 3.5Q5.4 2.1 6.3 -0.3Q9.4 -7.3 10.5 -15.9Q11.7 -24.1 11.7 -45.3L11.5 -67.9Q11.5 -76.1 18.8 -76.1H27.5Q34.9 -76.1 34.7 -67.6V-0.1Q34.7 4.3 32.7 6.4Q30.8 8.6 26.7 8.7H23.1Q19.4 8.7 19.4 5.2ZM51.3 -1.3 51.1 -3.7 50.8 -5.8Q50.7 -7 51.5 -7.7Q52.2 -8.3 53.7 -8.3Q57.9 -8.3 57.9 1.9Q57.9 5.3 54.7 5.3Q51.9 5.3 51.3 -1.3ZM27.5 -31.2V-46.7H18.4V-31.2ZM62.3 -1.8 61.5 -4 61.1 -6.2Q60.9 -7.3 61.7 -8Q62.5 -8.7 64 -8.7Q66.1 -8.7 67.7 -4.4Q69.3 0 69.3 1.4Q69.3 4.3 66.2 4.3Q63.7 4.3 62.3 -1.8ZM62.2 -16.2V-20H49.7V-18.4Q49.7 -17.3 50.2 -16.8Q50.8 -16.3 52 -16.2ZM72.2 -4.1Q71.3 -6.6 71.3 -6.9Q71.3 -9.4 74.1 -9.4Q74.9 -9.4 75.7 -8.6Q76.5 -7.8 77.6 -6Q79.3 -3.3 79.3 -1.3Q79.3 1.5 76.2 1.5Q74.1 1.5 72.2 -4.1ZM62.2 -25.2V-28.7H49.7V-25.2ZM72.3 6Q72.3 2.2 77.4 2.2Q81.9 2.2 83 0Q84 -2.1 84 -8Q84 -9.3 83.4 -9.8Q82.9 -10.3 81.7 -10.3H50.1Q43.3 -10.3 43.3 -17.1V-36.3Q43.3 -39.6 45 -41.4Q46.8 -43.1 50 -43.1H78L83.6 -37.2H68.6V-33.8H82.9Q86 -33.8 86 -31.2Q86 -28.7 82.9 -28.7H68.6V-25.2H82.9Q86 -25.2 86 -22.7Q86 -20 82.9 -20H68.6V-16.2H84.2Q87.6 -16.2 89.5 -14.6Q91.3 -12.9 91.3 -9.7Q91.3 1.4 88.6 5.7Q85.8 9.8 76.8 9.8Q72.3 9.8 72.3 6ZM27.5 -53.5V-66.4Q27.5 -68.8 24.8 -69H20.5Q18.6 -69 18.5 -66.4L18.4 -53.5ZM62.2 -33.8V-37.2H51.2Q50.5 -37.2 50.1 -36.9Q49.8 -36.5 49.7 -35.7V-33.8ZM42.5 -69.7Q39.8 -73.8 39.8 -74.4Q39.8 -77.5 43.8 -77.5Q45.8 -77.5 48 -74.8Q50.5 -71.8 50.5 -70Q50.5 -66.9 46.6 -66.9Q45.3 -66.9 44.4 -67.6Q43.5 -68.3 42.5 -69.7ZM69.8 -54 67.8 -59.7 67.7 -59.9H61.7L59.1 -54ZM75.2 -70Q75.2 -70.8 76.9 -73.2Q77.4 -74.1 77.7 -74.5Q78 -74.9 78.1 -75Q79.7 -77.6 81.9 -77.6Q86 -77.6 86 -74.4Q86 -73 83.7 -69.9Q81.2 -66.8 79.1 -66.8Q75.2 -66.8 75.2 -70Z\"/><path id=\"ll-9ad4\" d=\"M46.6 -47.7V-63.5Q46.6 -67.8 48.4 -69.7Q50.3 -71.7 54.4 -71.4H59.5V-76.3Q59.5 -77.9 60.2 -78.7Q60.9 -79.4 62.4 -79.4Q65.4 -79.4 65.4 -76.3V-71.4H72V-76.3Q72 -79.4 75 -79.4Q77.9 -79.4 77.9 -76.3V-71.4H83.6Q87.9 -71.4 89.8 -69.5Q91.7 -67.7 91.5 -63.5V-47.7Q91.5 -43.5 89.6 -41.5Q87.7 -39.6 83.6 -39.8H54.4Q50.1 -39.8 48.2 -41.7Q46.3 -43.6 46.6 -47.7ZM13.1 5.6V-31.7Q13.1 -38.7 20.2 -38.7H32.5Q39.6 -38.7 39.6 -31.7V0.8Q39.6 5 37.6 7.1Q35.6 9.2 31.5 9.2H28.2Q26.5 9.2 25.6 8.3Q24.7 7.5 24.7 5.8Q24.7 2.2 28.1 2.2H29.8Q31.2 2.2 31.9 1.5Q32.7 0.7 32.7 -0.8V-7.3H20.1V5.6Q20.1 9.5 16.6 9.5Q14.9 9.5 14 8.5Q13.1 7.5 13.1 5.6ZM32.7 -13.6V-19.6H20.1V-13.6ZM32.7 -25.9V-29.7Q32.7 -32.2 30.2 -32.2H22.7Q20.1 -32.2 20.1 -29.7V-25.9ZM74.3 1.4 75.7 -5.9V-6.2H61.4L63 0.7L63.1 1.4ZM41.7 4.6Q41.7 1.4 44.9 1.4H56.4L54.7 -6.2Q51.3 -6.2 49.4 -7.7Q47.6 -9.2 47.6 -12.1V-18.4Q47.6 -21.4 49.3 -23Q51 -24.6 54.3 -24.6H82.9Q89.7 -24.6 89.7 -18.6V-12.4Q89.7 -6.2 82.6 -6.2L81 1.4H91.4Q94.6 1.4 94.6 4.6Q94.6 7.8 91.4 7.8H44.9Q41.7 7.8 41.7 4.6ZM6.2 -35.9V-44.4Q6.2 -47.3 7.4 -48.8Q8.6 -50.4 10.9 -50.6V-69.1Q10.9 -76.4 18.3 -76.4H33.5Q40.8 -76.4 40.8 -69.1V-50.6Q43.1 -50.4 44.4 -48.8Q45.7 -47.3 45.8 -44.4V-37.6Q45.8 -33.7 42.6 -33.7Q39.4 -33.7 39.4 -37.6V-41.4Q39.4 -43.8 36.9 -43.8H15.1Q12.7 -43.8 12.6 -41.4V-35.9Q12.6 -32.1 9.4 -32.1Q6.2 -32.1 6.2 -35.9ZM82.5 -14.2V-16.6Q82.5 -18.8 80.4 -18.8H56.9Q54.8 -18.8 54.8 -16.6V-14.2Q54.8 -12.1 56.9 -11.9H80.4Q82.3 -11.9 82.5 -14.2ZM34.7 -50.7V-57.5H31Q28.6 -57.5 28.6 -55.3V-50.7ZM22.4 -50.7V-57.7Q22.4 -63.7 28.2 -63.7H34.7V-66.9Q34.7 -69.3 32.1 -69.4H19.8Q17.4 -69.4 17.2 -66.8V-50.7ZM45.2 -32.1Q45.2 -35.4 48.6 -35.4H91.5Q94.6 -35.4 94.6 -32.1Q94.6 -29 91.5 -29H48.6Q47 -29 46.1 -29.8Q45.2 -30.7 45.2 -32.1ZM59.6 -46V-52.9H53.3V-48.2Q53.3 -46.1 55.6 -46ZM72.1 -46V-52.9H65.3V-46ZM59.6 -58.5V-65.1H55.6Q53.5 -65.1 53.3 -62.9V-58.5ZM72.1 -58.5V-65.1H65.3V-58.5ZM84.7 -48.2V-52.9H77.8V-46H82.4Q84.7 -46 84.7 -48.2ZM84.7 -58.5V-62.9Q84.7 -65.1 82.4 -65.1H77.8V-58.5Z\"/><path id=\"ll-ff0c\" d=\"M43.1 -20.2Q43.1 -21.4 44.9 -22.8Q52.6 -28.3 52.6 -31.8Q52.6 -32.7 52.1 -32.7Q51.9 -32.7 51.4 -32.6Q51 -32.5 50.6 -32.5Q41.9 -32.5 41.9 -40.7Q41.9 -44.6 44.4 -46.9Q46.9 -49.1 51.1 -49.1Q60.4 -49.1 60.4 -38Q60.4 -30.3 54.8 -23.4Q49.7 -17.2 45.9 -17.2Q44.4 -17.2 43.8 -17.9Q43.1 -18.6 43.1 -20.2Z\"/></defs></svg><div class=\"ll-bands\"></div><div class=\"ll-box\"><span data-lang=\"en\"><svg viewBox=\"0 0 387.58 102.96\" style=\"width:calc(387.58*var(--u));height:calc(102.96*var(--u));\" aria-hidden=\"true\"><use href=\"#ll-74\" transform=\"translate(5.8 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-68\" transform=\"translate(15.4 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-65\" transform=\"translate(28.4 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-62\" transform=\"translate(46.0 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-72\" transform=\"translate(59.5 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6f\" transform=\"translate(69.8 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-77\" transform=\"translate(83.1 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-73\" transform=\"translate(102.7 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-65\" transform=\"translate(114.4 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-72\" transform=\"translate(127.0 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-74\" transform=\"translate(142.2 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6f\" transform=\"translate(151.8 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6f\" transform=\"translate(165.1 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6b\" transform=\"translate(178.4 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-74\" transform=\"translate(197.1 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-68\" transform=\"translate(206.7 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-65\" transform=\"translate(219.7 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-70\" transform=\"translate(237.2 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-69\" transform=\"translate(251.7 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-63\" transform=\"translate(258.8 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-74\" transform=\"translate(269.8 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-75\" transform=\"translate(279.4 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-72\" transform=\"translate(293.5 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-65\" transform=\"translate(303.8 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-61\" transform=\"translate(321.3 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-77\" transform=\"translate(334.8 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-61\" transform=\"translate(354.3 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-79\" transform=\"translate(367.8 25.5) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-74\" transform=\"translate(1.0 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6f\" transform=\"translate(10.6 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-73\" transform=\"translate(28.8 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-61\" transform=\"translate(40.5 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-76\" transform=\"translate(53.9 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-65\" transform=\"translate(67.5 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6d\" transform=\"translate(85.0 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-65\" transform=\"translate(105.5 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6d\" transform=\"translate(118.1 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6f\" transform=\"translate(138.6 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-72\" transform=\"translate(152.0 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-79\" transform=\"translate(162.3 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-2e\" transform=\"translate(176.2 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6e\" transform=\"translate(187.1 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6f\" transform=\"translate(201.4 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-74\" transform=\"translate(214.7 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-68\" transform=\"translate(224.3 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-69\" transform=\"translate(237.3 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6e\" transform=\"translate(244.4 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-67\" transform=\"translate(258.7 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-69\" transform=\"translate(277.0 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-73\" transform=\"translate(284.1 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-62\" transform=\"translate(300.7 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-72\" transform=\"translate(314.2 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6f\" transform=\"translate(324.5 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6b\" transform=\"translate(337.9 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-65\" transform=\"translate(351.7 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6e\" transform=\"translate(364.3 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-2c\" transform=\"translate(378.6 59.8) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-61\" transform=\"translate(41.1 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-6e\" transform=\"translate(54.5 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-64\" transform=\"translate(68.8 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-77\" transform=\"translate(88.4 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-68\" transform=\"translate(108.0 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-61\" transform=\"translate(121.0 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-74\" transform=\"translate(134.4 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-77\" transform=\"translate(148.9 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-61\" transform=\"translate(168.4 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-73\" transform=\"translate(181.9 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-73\" transform=\"translate(198.5 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-61\" transform=\"translate(210.2 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-76\" transform=\"translate(223.6 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-65\" transform=\"translate(237.1 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-64\" transform=\"translate(249.8 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-69\" transform=\"translate(269.4 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-73\" transform=\"translate(276.5 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-73\" transform=\"translate(293.0 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-61\" transform=\"translate(304.7 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-66\" transform=\"translate(318.2 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-65\" transform=\"translate(327.9 94.1) scale(0.260)\" fill=\"#1c1a23\"/><use href=\"#ll-2e\" transform=\"translate(340.6 94.1) scale(0.260)\" fill=\"#1c1a23\"/></svg></span><span data-lang=\"zh\"><svg viewBox=\"0 0 418 68.64\" style=\"width:calc(418*var(--u));height:calc(68.64*var(--u));\" aria-hidden=\"true\"><use href=\"#ll-700f\" transform=\"translate(1.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-89bd\" transform=\"translate(27.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-5668\" transform=\"translate(53.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-8981\" transform=\"translate(79.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-9a30\" transform=\"translate(105.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-51fa\" transform=\"translate(131.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-8a18\" transform=\"translate(157.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-61b6\" transform=\"translate(183.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-9ad4\" transform=\"translate(209.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-ff0c\" transform=\"translate(235.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-6536\" transform=\"translate(261.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-56de\" transform=\"translate(287.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-4e86\" transform=\"translate(313.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-756b\" transform=\"translate(339.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-9762\" transform=\"translate(365.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-3002\" transform=\"translate(391.0 23.9) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-904a\" transform=\"translate(14.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-6232\" transform=\"translate(40.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-6c92\" transform=\"translate(66.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-6709\" transform=\"translate(92.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-58de\" transform=\"translate(118.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-ff0c\" transform=\"translate(144.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-5df2\" transform=\"translate(170.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-7d93\" transform=\"translate(196.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-5132\" transform=\"translate(222.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-5b58\" transform=\"translate(248.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-7684\" transform=\"translate(274.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-90fd\" transform=\"translate(300.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-9084\" transform=\"translate(326.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-5728\" transform=\"translate(352.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-3002\" transform=\"translate(378.0 58.2) scale(0.260)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"3\" stroke-linejoin=\"round\"/></svg></span><button type=\"button\"><span data-lang=\"en\"><svg viewBox=\"0 0 159.152 46.24\" style=\"width:calc(159.152*var(--u));height:calc(46.24*var(--u));\" aria-hidden=\"true\"><use href=\"#ll-73\" transform=\"translate(5.0 33.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-74\" transform=\"translate(19.4 33.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-61\" transform=\"translate(31.2 33.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-72\" transform=\"translate(47.7 33.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-74\" transform=\"translate(60.4 33.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-61\" transform=\"translate(78.2 33.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-67\" transform=\"translate(94.7 33.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-61\" transform=\"translate(111.2 33.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-69\" transform=\"translate(127.8 33.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-6e\" transform=\"translate(136.5 33.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-73\" transform=\"translate(5.0 33.4) scale(0.320)\" fill=\"#fffdf6\"/><use href=\"#ll-74\" transform=\"translate(19.4 33.4) scale(0.320)\" fill=\"#fffdf6\"/><use href=\"#ll-61\" transform=\"translate(31.2 33.4) scale(0.320)\" fill=\"#fffdf6\"/><use href=\"#ll-72\" transform=\"translate(47.7 33.4) scale(0.320)\" fill=\"#fffdf6\"/><use href=\"#ll-74\" transform=\"translate(60.4 33.4) scale(0.320)\" fill=\"#fffdf6\"/><use href=\"#ll-61\" transform=\"translate(78.2 33.4) scale(0.320)\" fill=\"#fffdf6\"/><use href=\"#ll-67\" transform=\"translate(94.7 33.4) scale(0.320)\" fill=\"#fffdf6\"/><use href=\"#ll-61\" transform=\"translate(111.2 33.4) scale(0.320)\" fill=\"#fffdf6\"/><use href=\"#ll-69\" transform=\"translate(127.8 33.4) scale(0.320)\" fill=\"#fffdf6\"/><use href=\"#ll-6e\" transform=\"translate(136.5 33.4) scale(0.320)\" fill=\"#fffdf6\"/></svg></span><span data-lang=\"zh\"><svg viewBox=\"0 0 138 46.24\" style=\"width:calc(138*var(--u));height:calc(46.24*var(--u));\" aria-hidden=\"true\"><use href=\"#ll-91cd\" transform=\"translate(5.0 31.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-65b0\" transform=\"translate(37.0 31.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-958b\" transform=\"translate(69.0 31.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-59cb\" transform=\"translate(101.0 31.4) scale(0.320)\" fill=\"#1c1a23\" stroke=\"#1c1a23\" stroke-width=\"25.0\" stroke-linejoin=\"round\"/><use href=\"#ll-91cd\" transform=\"translate(5.0 31.4) scale(0.320)\" fill=\"#fffdf6\" stroke=\"#fffdf6\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-65b0\" transform=\"translate(37.0 31.4) scale(0.320)\" fill=\"#fffdf6\" stroke=\"#fffdf6\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-958b\" transform=\"translate(69.0 31.4) scale(0.320)\" fill=\"#fffdf6\" stroke=\"#fffdf6\" stroke-width=\"3\" stroke-linejoin=\"round\"/><use href=\"#ll-59cb\" transform=\"translate(101.0 31.4) scale(0.320)\" fill=\"#fffdf6\" stroke=\"#fffdf6\" stroke-width=\"3\" stroke-linejoin=\"round\"/></svg></span></button></div></div>";
var Godot=(()=>{var _scriptName=globalThis.document?.currentScript?.src;return async function(moduleArg={}){var moduleRtn;var Module=moduleArg;var ENVIRONMENT_IS_WEB=!!globalThis.window;var ENVIRONMENT_IS_WORKER=!!globalThis.WorkerGlobalScope;var ENVIRONMENT_IS_NODE=globalThis.process?.versions?.node&&globalThis.process?.type!="renderer";var arguments_=[];var thisProgram="./this.program";var quit_=(status,toThrow)=>{throw toThrow};if(ENVIRONMENT_IS_WORKER){_scriptName=self.location.href}var scriptDirectory="";function locateFile(path){if(Module["locateFile"]){return Module["locateFile"](path,scriptDirectory)}return scriptDirectory+path}var readAsync,readBinary;if(ENVIRONMENT_IS_WEB||ENVIRONMENT_IS_WORKER){try{scriptDirectory=new URL(".",_scriptName).href}catch{}{if(ENVIRONMENT_IS_WORKER){readBinary=url=>{var xhr=new XMLHttpRequest;xhr.open("GET",url,false);xhr.responseType="arraybuffer";xhr.send(null);return new Uint8Array(xhr.response)}}readAsync=async url=>{var response=await fetch(url,{credentials:"same-origin"});if(response.ok){return response.arrayBuffer()}throw new Error(response.status+" : "+response.url)}}}else{}var out=console.log.bind(console);var err=console.error.bind(console);var wasmBinary;var ABORT=false;var EXITSTATUS;var readyPromiseResolve,readyPromiseReject;var HEAP8,HEAPU8,HEAP16,HEAPU16,HEAP32,HEAPU32,HEAPF32,HEAPF64;var HEAP64,HEAPU64;var runtimeInitialized=false;var runtimeExited=false;function updateMemoryViews(){var b=wasmMemory.buffer;window.llHeap=b;Module["HEAP8"]=HEAP8=new Int8Array(b);Module["HEAP16"]=HEAP16=new Int16Array(b);Module["HEAPU8"]=HEAPU8=new Uint8Array(b);Module["HEAPU16"]=HEAPU16=new Uint16Array(b);Module["HEAP32"]=HEAP32=new Int32Array(b);Module["HEAPU32"]=HEAPU32=new Uint32Array(b);Module["HEAPF32"]=HEAPF32=new Float32Array(b);Module["HEAPF64"]=HEAPF64=new Float64Array(b);Module["HEAP64"]=HEAP64=new BigInt64Array(b);Module["HEAPU64"]=HEAPU64=new BigUint64Array(b)}function preRun(){if(Module["preRun"]){if(typeof Module["preRun"]=="function")Module["preRun"]=[Module["preRun"]];while(Module["preRun"].length){addOnPreRun(Module["preRun"].shift())}}callRuntimeCallbacks(onPreRuns)}function initRuntime(){runtimeInitialized=true;if(!Module["noFSInit"]&&!FS.initialized)FS.init();TTY.init();wasmExports["ye"]();FS.ignorePermissions=false}function preMain(){}function exitRuntime(){___funcs_on_exit();FS.quit();TTY.shutdown();IDBFS.quit();runtimeExited=true}function postRun(){if(Module["postRun"]){if(typeof Module["postRun"]=="function")Module["postRun"]=[Module["postRun"]];while(Module["postRun"].length){addOnPostRun(Module["postRun"].shift())}}callRuntimeCallbacks(onPostRuns)}function abort(what){Module["onAbort"]?.(what);what="Aborted("+what+")";err(what);ABORT=true;what+=". Build with -sASSERTIONS for more info.";var e=new WebAssembly.RuntimeError(what);readyPromiseReject?.(e);throw e}var wasmBinaryFile;function findWasmBinary(){return locateFile("godot.web.template_release.wasm32.nothreads.wasm")}function getBinarySync(file){if(file==wasmBinaryFile&&wasmBinary){return new Uint8Array(wasmBinary)}if(readBinary){return readBinary(file)}throw"both async and sync fetching of the wasm failed"}async function getWasmBinary(binaryFile){if(!wasmBinary){try{var response=await readAsync(binaryFile);return new Uint8Array(response)}catch{}}return getBinarySync(binaryFile)}async function instantiateArrayBuffer(binaryFile,imports){try{var binary=await getWasmBinary(binaryFile);var instance=await WebAssembly.instantiate(binary,imports);return instance}catch(reason){err(`failed to asynchronously prepare wasm: ${reason}`);abort(reason)}}async function instantiateAsync(binary,binaryFile,imports){if(!binary){try{var response=fetch(binaryFile,{credentials:"same-origin"});var instantiationResult=await WebAssembly.instantiateStreaming(response,imports);return instantiationResult}catch(reason){err(`wasm streaming compile failed: ${reason}`);err("falling back to ArrayBuffer instantiation")}}return instantiateArrayBuffer(binaryFile,imports)}function getWasmImports(){var imports={a:wasmImports};return imports}async function createWasm(){function receiveInstance(instance,module){wasmExports=instance.exports;assignWasmExports(wasmExports);updateMemoryViews();return wasmExports}function receiveInstantiationResult(result){return receiveInstance(result["instance"])}var info=getWasmImports();if(Module["instantiateWasm"]){return new Promise((resolve,reject)=>{Module["instantiateWasm"](info,(inst,mod)=>{resolve(receiveInstance(inst,mod))})})}wasmBinaryFile??=findWasmBinary();var result=await instantiateAsync(wasmBinary,wasmBinaryFile,info);var exports=receiveInstantiationResult(result);return exports}class ExitStatus{name="ExitStatus";constructor(status){this.message=`Program terminated with exit(${status})`;this.status=status}}var callRuntimeCallbacks=callbacks=>{while(callbacks.length>0){callbacks.shift()(Module)}};var onPostRuns=[];var addOnPostRun=cb=>onPostRuns.push(cb);var onPreRuns=[];var addOnPreRun=cb=>onPreRuns.push(cb);function getValue(ptr,type="i8"){if(type.endsWith("*"))type="*";switch(type){case"i1":return HEAP8[ptr];case"i8":return HEAP8[ptr];case"i16":return HEAP16[ptr>>1];case"i32":return HEAP32[ptr>>2];case"i64":return HEAP64[ptr>>3];case"float":return HEAPF32[ptr>>2];case"double":return HEAPF64[ptr>>3];case"*":return HEAPU32[ptr>>2];default:abort(`invalid type for getValue: ${type}`)}}var noExitRuntime=false;function setValue(ptr,value,type="i8"){if(type.endsWith("*"))type="*";switch(type){case"i1":HEAP8[ptr]=value;break;case"i8":HEAP8[ptr]=value;break;case"i16":HEAP16[ptr>>1]=value;break;case"i32":HEAP32[ptr>>2]=value;break;case"i64":HEAP64[ptr>>3]=BigInt(value);break;case"float":HEAPF32[ptr>>2]=value;break;case"double":HEAPF64[ptr>>3]=value;break;case"*":HEAPU32[ptr>>2]=value;break;default:abort(`invalid type for setValue: ${type}`)}}var getWasmTableEntry=funcPtr=>wasmTable.get(funcPtr);var ___call_sighandler=(fp,sig)=>getWasmTableEntry(fp)(sig);var PATH={isAbs:path=>path.charAt(0)==="/",splitPath:filename=>{var splitPathRe=/^(\/?|)([\s\S]*?)((?:\.{1,2}|[^\/]+?|)(\.[^.\/]*|))(?:[\/]*)$/;return splitPathRe.exec(filename).slice(1)},normalizeArray:(parts,allowAboveRoot)=>{var up=0;for(var i=parts.length-1;i>=0;i--){var last=parts[i];if(last==="."){parts.splice(i,1)}else if(last===".."){parts.splice(i,1);up++}else if(up){parts.splice(i,1);up--}}if(allowAboveRoot){for(;up;up--){parts.unshift("..")}}return parts},normalize:path=>{var isAbsolute=PATH.isAbs(path),trailingSlash=path.slice(-1)==="/";path=PATH.normalizeArray(path.split("/").filter(p=>!!p),!isAbsolute).join("/");if(!path&&!isAbsolute){path="."}if(path&&trailingSlash){path+="/"}return(isAbsolute?"/":"")+path},dirname:path=>{var result=PATH.splitPath(path),root=result[0],dir=result[1];if(!root&&!dir){return"."}if(dir){dir=dir.slice(0,-1)}return root+dir},basename:path=>path&&path.match(/([^\/]+|\/)\/*$/)[1],join:(...paths)=>PATH.normalize(paths.join("/")),join2:(l,r)=>PATH.normalize(l+"/"+r)};var initRandomFill=()=>view=>crypto.getRandomValues(view);var randomFill=view=>{(randomFill=initRandomFill())(view)};var PATH_FS={resolve:(...args)=>{var resolvedPath="",resolvedAbsolute=false;for(var i=args.length-1;i>=-1&&!resolvedAbsolute;i--){var path=i>=0?args[i]:FS.cwd();if(typeof path!="string"){throw new TypeError("Arguments to path.resolve must be strings")}else if(!path){return""}resolvedPath=path+"/"+resolvedPath;resolvedAbsolute=PATH.isAbs(path)}resolvedPath=PATH.normalizeArray(resolvedPath.split("/").filter(p=>!!p),!resolvedAbsolute).join("/");return(resolvedAbsolute?"/":"")+resolvedPath||"."},relative:(from,to)=>{from=PATH_FS.resolve(from).slice(1);to=PATH_FS.resolve(to).slice(1);function trim(arr){var start=0;for(;start<arr.length;start++){if(arr[start]!=="")break}var end=arr.length-1;for(;end>=0;end--){if(arr[end]!=="")break}if(start>end)return[];return arr.slice(start,end-start+1)}var fromParts=trim(from.split("/"));var toParts=trim(to.split("/"));var length=Math.min(fromParts.length,toParts.length);var samePartsLength=length;for(var i=0;i<length;i++){if(fromParts[i]!==toParts[i]){samePartsLength=i;break}}var outputParts=[];for(var i=samePartsLength;i<fromParts.length;i++){outputParts.push("..")}outputParts=outputParts.concat(toParts.slice(samePartsLength));return outputParts.join("/")}};var UTF8Decoder=globalThis.TextDecoder&&new TextDecoder;var findStringEnd=(heapOrArray,idx,maxBytesToRead,ignoreNul)=>{var maxIdx=idx+maxBytesToRead;if(ignoreNul)return maxIdx;while(heapOrArray[idx]&&!(idx>=maxIdx))++idx;return idx};var UTF8ArrayToString=(heapOrArray,idx=0,maxBytesToRead,ignoreNul)=>{var endPtr=findStringEnd(heapOrArray,idx,maxBytesToRead,ignoreNul);if(endPtr-idx>16&&heapOrArray.buffer&&UTF8Decoder){return UTF8Decoder.decode(heapOrArray.subarray(idx,endPtr))}var str="";while(idx<endPtr){var u0=heapOrArray[idx++];if(!(u0&128)){str+=String.fromCharCode(u0);continue}var u1=heapOrArray[idx++]&63;if((u0&224)==192){str+=String.fromCharCode((u0&31)<<6|u1);continue}var u2=heapOrArray[idx++]&63;if((u0&240)==224){u0=(u0&15)<<12|u1<<6|u2}else{u0=(u0&7)<<18|u1<<12|u2<<6|heapOrArray[idx++]&63}if(u0<65536){str+=String.fromCharCode(u0)}else{var ch=u0-65536;str+=String.fromCharCode(55296|ch>>10,56320|ch&1023)}}return str};var FS_stdin_getChar_buffer=[];var lengthBytesUTF8=str=>{var len=0;for(var i=0;i<str.length;++i){var c=str.charCodeAt(i);if(c<=127){len++}else if(c<=2047){len+=2}else if(c>=55296&&c<=57343){len+=4;++i}else{len+=3}}return len};var stringToUTF8Array=(str,heap,outIdx,maxBytesToWrite)=>{if(!(maxBytesToWrite>0))return 0;var startIdx=outIdx;var endIdx=outIdx+maxBytesToWrite-1;for(var i=0;i<str.length;++i){var u=str.codePointAt(i);if(u<=127){if(outIdx>=endIdx)break;heap[outIdx++]=u}else if(u<=2047){if(outIdx+1>=endIdx)break;heap[outIdx++]=192|u>>6;heap[outIdx++]=128|u&63}else if(u<=65535){if(outIdx+2>=endIdx)break;heap[outIdx++]=224|u>>12;heap[outIdx++]=128|u>>6&63;heap[outIdx++]=128|u&63}else{if(outIdx+3>=endIdx)break;heap[outIdx++]=240|u>>18;heap[outIdx++]=128|u>>12&63;heap[outIdx++]=128|u>>6&63;heap[outIdx++]=128|u&63;i++}}heap[outIdx]=0;return outIdx-startIdx};var intArrayFromString=(stringy,dontAddNull,length)=>{var len=length>0?length:lengthBytesUTF8(stringy)+1;var u8array=new Array(len);var numBytesWritten=stringToUTF8Array(stringy,u8array,0,u8array.length);if(dontAddNull)u8array.length=numBytesWritten;return u8array};var FS_stdin_getChar=()=>{if(!FS_stdin_getChar_buffer.length){var result=null;if(globalThis.window?.prompt){result=window.prompt("Input: ");if(result!==null){result+="\n"}}else{}if(!result){return null}FS_stdin_getChar_buffer=intArrayFromString(result,true)}return FS_stdin_getChar_buffer.shift()};var TTY={ttys:[],init(){},shutdown(){},register(dev,ops){TTY.ttys[dev]={input:[],output:[],ops};FS.registerDevice(dev,TTY.stream_ops)},stream_ops:{open(stream){var tty=TTY.ttys[stream.node.rdev];if(!tty){throw new FS.ErrnoError(43)}stream.tty=tty;stream.seekable=false},close(stream){stream.tty.ops.fsync(stream.tty)},fsync(stream){stream.tty.ops.fsync(stream.tty)},read(stream,buffer,offset,length,pos){if(!stream.tty||!stream.tty.ops.get_char){throw new FS.ErrnoError(60)}var bytesRead=0;for(var i=0;i<length;i++){var result;try{result=stream.tty.ops.get_char(stream.tty)}catch(e){throw new FS.ErrnoError(29)}if(result===undefined&&bytesRead===0){throw new FS.ErrnoError(6)}if(result===null||result===undefined)break;bytesRead++;buffer[offset+i]=result}if(bytesRead){stream.node.atime=Date.now()}return bytesRead},write(stream,buffer,offset,length,pos){if(!stream.tty||!stream.tty.ops.put_char){throw new FS.ErrnoError(60)}try{for(var i=0;i<length;i++){stream.tty.ops.put_char(stream.tty,buffer[offset+i])}}catch(e){throw new FS.ErrnoError(29)}if(length){stream.node.mtime=stream.node.ctime=Date.now()}return i}},default_tty_ops:{get_char(tty){return FS_stdin_getChar()},put_char(tty,val){if(val===null||val===10){out(UTF8ArrayToString(tty.output));tty.output=[]}else{if(val!=0)tty.output.push(val)}},fsync(tty){if(tty.output?.length>0){out(UTF8ArrayToString(tty.output));tty.output=[]}},ioctl_tcgets(tty){return{c_iflag:25856,c_oflag:5,c_cflag:191,c_lflag:35387,c_cc:[3,28,127,21,4,0,1,0,17,19,26,0,18,15,23,22,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0]}},ioctl_tcsets(tty,optional_actions,data){return 0},ioctl_tiocgwinsz(tty){return[24,80]}},default_tty1_ops:{put_char(tty,val){if(val===null||val===10){err(UTF8ArrayToString(tty.output));tty.output=[]}else{if(val!=0)tty.output.push(val)}},fsync(tty){if(tty.output?.length>0){err(UTF8ArrayToString(tty.output));tty.output=[]}}}};var mmapAlloc=size=>{abort()};var MEMFS={ops_table:null,mount(mount){return MEMFS.createNode(null,"/",16895,0)},createNode(parent,name,mode,dev){if(FS.isBlkdev(mode)||FS.isFIFO(mode)){throw new FS.ErrnoError(63)}MEMFS.ops_table||={dir:{node:{getattr:MEMFS.node_ops.getattr,setattr:MEMFS.node_ops.setattr,lookup:MEMFS.node_ops.lookup,mknod:MEMFS.node_ops.mknod,rename:MEMFS.node_ops.rename,unlink:MEMFS.node_ops.unlink,rmdir:MEMFS.node_ops.rmdir,readdir:MEMFS.node_ops.readdir,symlink:MEMFS.node_ops.symlink},stream:{llseek:MEMFS.stream_ops.llseek}},file:{node:{getattr:MEMFS.node_ops.getattr,setattr:MEMFS.node_ops.setattr},stream:{llseek:MEMFS.stream_ops.llseek,read:MEMFS.stream_ops.read,write:MEMFS.stream_ops.write,mmap:MEMFS.stream_ops.mmap,msync:MEMFS.stream_ops.msync}},link:{node:{getattr:MEMFS.node_ops.getattr,setattr:MEMFS.node_ops.setattr,readlink:MEMFS.node_ops.readlink},stream:{}},chrdev:{node:{getattr:MEMFS.node_ops.getattr,setattr:MEMFS.node_ops.setattr},stream:FS.chrdev_stream_ops}};var node=FS.createNode(parent,name,mode,dev);if(FS.isDir(node.mode)){node.node_ops=MEMFS.ops_table.dir.node;node.stream_ops=MEMFS.ops_table.dir.stream;node.contents={}}else if(FS.isFile(node.mode)){node.node_ops=MEMFS.ops_table.file.node;node.stream_ops=MEMFS.ops_table.file.stream;node.usedBytes=0;node.contents=null}else if(FS.isLink(node.mode)){node.node_ops=MEMFS.ops_table.link.node;node.stream_ops=MEMFS.ops_table.link.stream}else if(FS.isChrdev(node.mode)){node.node_ops=MEMFS.ops_table.chrdev.node;node.stream_ops=MEMFS.ops_table.chrdev.stream}node.atime=node.mtime=node.ctime=Date.now();if(parent){parent.contents[name]=node;parent.atime=parent.mtime=parent.ctime=node.atime}return node},getFileDataAsTypedArray(node){if(!node.contents)return new Uint8Array(0);if(node.contents.subarray)return node.contents.subarray(0,node.usedBytes);return new Uint8Array(node.contents)},expandFileStorage(node,newCapacity){var prevCapacity=node.contents?node.contents.length:0;if(prevCapacity>=newCapacity)return;var CAPACITY_DOUBLING_MAX=1024*1024;newCapacity=Math.max(newCapacity,prevCapacity*(prevCapacity<CAPACITY_DOUBLING_MAX?2:1.125)>>>0);if(prevCapacity!=0)newCapacity=Math.max(newCapacity,256);var oldContents=node.contents;node.contents=new Uint8Array(newCapacity);if(node.usedBytes>0)node.contents.set(oldContents.subarray(0,node.usedBytes),0)},resizeFileStorage(node,newSize){if(node.usedBytes==newSize)return;if(newSize==0){node.contents=null;node.usedBytes=0}else{var oldContents=node.contents;node.contents=new Uint8Array(newSize);if(oldContents){node.contents.set(oldContents.subarray(0,Math.min(newSize,node.usedBytes)))}node.usedBytes=newSize}},node_ops:{getattr(node){var attr={};attr.dev=FS.isChrdev(node.mode)?node.id:1;attr.ino=node.id;attr.mode=node.mode;attr.nlink=1;attr.uid=0;attr.gid=0;attr.rdev=node.rdev;if(FS.isDir(node.mode)){attr.size=4096}else if(FS.isFile(node.mode)){attr.size=node.usedBytes}else if(FS.isLink(node.mode)){attr.size=node.link.length}else{attr.size=0}attr.atime=new Date(node.atime);attr.mtime=new Date(node.mtime);attr.ctime=new Date(node.ctime);attr.blksize=4096;attr.blocks=Math.ceil(attr.size/attr.blksize);return attr},setattr(node,attr){for(const key of["mode","atime","mtime","ctime"]){if(attr[key]!=null){node[key]=attr[key]}}if(attr.size!==undefined){MEMFS.resizeFileStorage(node,attr.size)}},lookup(parent,name){if(!MEMFS.doesNotExistError){MEMFS.doesNotExistError=new FS.ErrnoError(44);MEMFS.doesNotExistError.stack="<generic error, no stack>"}throw MEMFS.doesNotExistError},mknod(parent,name,mode,dev){return MEMFS.createNode(parent,name,mode,dev)},rename(old_node,new_dir,new_name){var new_node;try{new_node=FS.lookupNode(new_dir,new_name)}catch(e){}if(new_node){if(FS.isDir(old_node.mode)){for(var i in new_node.contents){throw new FS.ErrnoError(55)}}FS.hashRemoveNode(new_node)}delete old_node.parent.contents[old_node.name];new_dir.contents[new_name]=old_node;old_node.name=new_name;new_dir.ctime=new_dir.mtime=old_node.parent.ctime=old_node.parent.mtime=Date.now()},unlink(parent,name){delete parent.contents[name];parent.ctime=parent.mtime=Date.now()},rmdir(parent,name){var node=FS.lookupNode(parent,name);for(var i in node.contents){throw new FS.ErrnoError(55)}delete parent.contents[name];parent.ctime=parent.mtime=Date.now()},readdir(node){return[".","..",...Object.keys(node.contents)]},symlink(parent,newname,oldpath){var node=MEMFS.createNode(parent,newname,511|40960,0);node.link=oldpath;return node},readlink(node){if(!FS.isLink(node.mode)){throw new FS.ErrnoError(28)}return node.link}},stream_ops:{read(stream,buffer,offset,length,position){var contents=stream.node.contents;if(position>=stream.node.usedBytes)return 0;var size=Math.min(stream.node.usedBytes-position,length);if(size>8&&contents.subarray){buffer.set(contents.subarray(position,position+size),offset)}else{for(var i=0;i<size;i++)buffer[offset+i]=contents[position+i]}return size},write(stream,buffer,offset,length,position,canOwn){if(buffer.buffer===HEAP8.buffer){canOwn=false}if(!length)return 0;var node=stream.node;node.mtime=node.ctime=Date.now();if(buffer.subarray&&(!node.contents||node.contents.subarray)){if(canOwn){node.contents=buffer.subarray(offset,offset+length);node.usedBytes=length;return length}else if(node.usedBytes===0&&position===0){node.contents=buffer.slice(offset,offset+length);node.usedBytes=length;return length}else if(position+length<=node.usedBytes){node.contents.set(buffer.subarray(offset,offset+length),position);return length}}MEMFS.expandFileStorage(node,position+length);if(node.contents.subarray&&buffer.subarray){node.contents.set(buffer.subarray(offset,offset+length),position)}else{for(var i=0;i<length;i++){node.contents[position+i]=buffer[offset+i]}}node.usedBytes=Math.max(node.usedBytes,position+length);return length},llseek(stream,offset,whence){var position=offset;if(whence===1){position+=stream.position}else if(whence===2){if(FS.isFile(stream.node.mode)){position+=stream.node.usedBytes}}if(position<0){throw new FS.ErrnoError(28)}return position},mmap(stream,length,position,prot,flags){if(!FS.isFile(stream.node.mode)){throw new FS.ErrnoError(43)}var ptr;var allocated;var contents=stream.node.contents;if(!(flags&2)&&contents&&contents.buffer===HEAP8.buffer){allocated=false;ptr=contents.byteOffset}else{allocated=true;ptr=mmapAlloc(length);if(!ptr){throw new FS.ErrnoError(48)}if(contents){if(position>0||position+length<contents.length){if(contents.subarray){contents=contents.subarray(position,position+length)}else{contents=Array.prototype.slice.call(contents,position,position+length)}}HEAP8.set(contents,ptr)}}return{ptr,allocated}},msync(stream,buffer,offset,length,mmapFlags){MEMFS.stream_ops.write(stream,buffer,0,length,offset,false);return 0}}};var FS_modeStringToFlags=str=>{var flagModes={r:0,"r+":2,w:512|64|1,"w+":512|64|2,a:1024|64|1,"a+":1024|64|2};var flags=flagModes[str];if(typeof flags=="undefined"){throw new Error(`Unknown file open mode: ${str}`)}return flags};var FS_getMode=(canRead,canWrite)=>{var mode=0;if(canRead)mode|=292|73;if(canWrite)mode|=146;return mode};var IDBFS={dbs:{},indexedDB:()=>indexedDB,DB_VERSION:21,DB_STORE_NAME:"FILE_DATA",queuePersist:mount=>{function onPersistComplete(){if(mount.idbPersistState==="again")startPersist();else mount.idbPersistState=0}function startPersist(){mount.idbPersistState="idb";IDBFS.syncfs(mount,false,onPersistComplete)}if(!mount.idbPersistState){mount.idbPersistState=setTimeout(startPersist,0)}else if(mount.idbPersistState==="idb"){mount.idbPersistState="again"}},mount:mount=>{var mnt=MEMFS.mount(mount);if(mount?.opts?.autoPersist){mount.idbPersistState=0;var memfs_node_ops=mnt.node_ops;mnt.node_ops={...mnt.node_ops};mnt.node_ops.mknod=(parent,name,mode,dev)=>{var node=memfs_node_ops.mknod(parent,name,mode,dev);node.node_ops=mnt.node_ops;node.idbfs_mount=mnt.mount;node.memfs_stream_ops=node.stream_ops;node.stream_ops={...node.stream_ops};node.stream_ops.write=(stream,buffer,offset,length,position,canOwn)=>{stream.node.isModified=true;return node.memfs_stream_ops.write(stream,buffer,offset,length,position,canOwn)};node.stream_ops.close=stream=>{var n=stream.node;if(n.isModified){IDBFS.queuePersist(n.idbfs_mount);n.isModified=false}if(n.memfs_stream_ops.close)return n.memfs_stream_ops.close(stream)};IDBFS.queuePersist(mnt.mount);return node};mnt.node_ops.rmdir=(...args)=>(IDBFS.queuePersist(mnt.mount),memfs_node_ops.rmdir(...args));mnt.node_ops.symlink=(...args)=>(IDBFS.queuePersist(mnt.mount),memfs_node_ops.symlink(...args));mnt.node_ops.unlink=(...args)=>(IDBFS.queuePersist(mnt.mount),memfs_node_ops.unlink(...args));mnt.node_ops.rename=(...args)=>(IDBFS.queuePersist(mnt.mount),memfs_node_ops.rename(...args))}return mnt},syncfs:(mount,populate,callback)=>{IDBFS.getLocalSet(mount,(err,local)=>{if(err)return callback(err);IDBFS.getRemoteSet(mount,(err,remote)=>{if(err)return callback(err);var src=populate?remote:local;var dst=populate?local:remote;IDBFS.reconcile(src,dst,callback)})})},quit:()=>{for(var value of Object.values(IDBFS.dbs)){value.close()}IDBFS.dbs={}},getDB:(name,callback)=>{var db=IDBFS.dbs[name];if(db){return callback(null,db)}var req;try{req=IDBFS.indexedDB().open(name,IDBFS.DB_VERSION)}catch(e){return callback(e)}if(!req){return callback("Unable to connect to IndexedDB")}req.onupgradeneeded=e=>{var db=e.target.result;var transaction=e.target.transaction;var fileStore;if(db.objectStoreNames.contains(IDBFS.DB_STORE_NAME)){fileStore=transaction.objectStore(IDBFS.DB_STORE_NAME)}else{fileStore=db.createObjectStore(IDBFS.DB_STORE_NAME)}if(!fileStore.indexNames.contains("timestamp")){fileStore.createIndex("timestamp","timestamp",{unique:false})}};req.onsuccess=()=>{db=req.result;IDBFS.dbs[name]=db;callback(null,db)};req.onerror=e=>{callback(e.target.error);e.preventDefault()}},getLocalSet:(mount,callback)=>{var entries={};function isRealDir(p){return p!=="."&&p!==".."}function toAbsolute(root){return p=>PATH.join2(root,p)}var check=FS.readdir(mount.mountpoint).filter(isRealDir).map(toAbsolute(mount.mountpoint));while(check.length){var path=check.pop();var stat;try{stat=FS.stat(path)}catch(e){return callback(e)}if(FS.isDir(stat.mode)){check.push(...FS.readdir(path).filter(isRealDir).map(toAbsolute(path)))}entries[path]={timestamp:stat.mtime}}return callback(null,{type:"local",entries})},getRemoteSet:(mount,callback)=>{var entries={};IDBFS.getDB(mount.mountpoint,(err,db)=>{if(err)return callback(err);try{var transaction=db.transaction([IDBFS.DB_STORE_NAME],"readonly");transaction.onerror=e=>{callback(e.target.error);e.preventDefault()};var store=transaction.objectStore(IDBFS.DB_STORE_NAME);var index=store.index("timestamp");index.openKeyCursor().onsuccess=event=>{var cursor=event.target.result;if(!cursor){return callback(null,{type:"remote",db,entries})}entries[cursor.primaryKey]={timestamp:cursor.key};cursor.continue()}}catch(e){return callback(e)}})},loadLocalEntry:(path,callback)=>{var stat,node;try{var lookup=FS.lookupPath(path);node=lookup.node;stat=FS.stat(path)}catch(e){return callback(e)}if(FS.isDir(stat.mode)){return callback(null,{timestamp:stat.mtime,mode:stat.mode})}else if(FS.isFile(stat.mode)){node.contents=MEMFS.getFileDataAsTypedArray(node);return callback(null,{timestamp:stat.mtime,mode:stat.mode,contents:node.contents})}else{return callback(new Error("node type not supported"))}},storeLocalEntry:(path,entry,callback)=>{try{if(FS.isDir(entry["mode"])){FS.mkdirTree(path,entry["mode"])}else if(FS.isFile(entry["mode"])){FS.writeFile(path,entry["contents"],{canOwn:true})}else{return callback(new Error("node type not supported"))}FS.chmod(path,entry["mode"]);FS.utime(path,entry["timestamp"],entry["timestamp"])}catch(e){return callback(e)}callback(null)},removeLocalEntry:(path,callback)=>{try{var stat=FS.stat(path);if(FS.isDir(stat.mode)){FS.rmdir(path)}else if(FS.isFile(stat.mode)){FS.unlink(path)}}catch(e){return callback(e)}callback(null)},loadRemoteEntry:(store,path,callback)=>{var req=store.get(path);req.onsuccess=event=>callback(null,event.target.result);req.onerror=e=>{callback(e.target.error);e.preventDefault()}},storeRemoteEntry:(store,path,entry,callback)=>{try{var req=store.put(entry,path)}catch(e){callback(e);return}req.onsuccess=event=>callback();req.onerror=e=>{callback(e.target.error);e.preventDefault()}},removeRemoteEntry:(store,path,callback)=>{var req=store.delete(path);req.onsuccess=event=>callback();req.onerror=e=>{callback(e.target.error);e.preventDefault()}},reconcile:(src,dst,callback)=>{var total=0;var create=[];for(var[key,e]of Object.entries(src.entries)){var e2=dst.entries[key];if(!e2||e["timestamp"].getTime()!=e2["timestamp"].getTime()){create.push(key);total++}}var remove=[];for(var key of Object.keys(dst.entries)){if(!src.entries[key]){remove.push(key);total++}}if(!total){return callback(null)}var errored=false;var db=src.type==="remote"?src.db:dst.db;var transaction=db.transaction([IDBFS.DB_STORE_NAME],"readwrite");var store=transaction.objectStore(IDBFS.DB_STORE_NAME);function done(err){if(err&&!errored){errored=true;return callback(err)}}transaction.onerror=transaction.onabort=e=>{done(e.target.error);e.preventDefault()};transaction.oncomplete=e=>{if(!errored){callback(null)}};for(const path of create.sort()){if(dst.type==="local"){IDBFS.loadRemoteEntry(store,path,(err,entry)=>{if(err)return done(err);IDBFS.storeLocalEntry(path,entry,done)})}else{IDBFS.loadLocalEntry(path,(err,entry)=>{if(err)return done(err);IDBFS.storeRemoteEntry(store,path,entry,done)})}}for(var path of remove.sort().reverse()){if(dst.type==="local"){IDBFS.removeLocalEntry(path,done)}else{IDBFS.removeRemoteEntry(store,path,done)}}}};var asyncLoad=async url=>{var arrayBuffer=await readAsync(url);return new Uint8Array(arrayBuffer)};var FS_createDataFile=(...args)=>FS.createDataFile(...args);var getUniqueRunDependency=id=>id;var runDependencies=0;var dependenciesFulfilled=null;var removeRunDependency=id=>{runDependencies--;Module["monitorRunDependencies"]?.(runDependencies);if(runDependencies==0){if(dependenciesFulfilled){var callback=dependenciesFulfilled;dependenciesFulfilled=null;callback()}}};var addRunDependency=id=>{runDependencies++;Module["monitorRunDependencies"]?.(runDependencies)};var preloadPlugins=[];var FS_handledByPreloadPlugin=async(byteArray,fullname)=>{if(typeof Browser!="undefined")Browser.init();for(var plugin of preloadPlugins){if(plugin["canHandle"](fullname)){return plugin["handle"](byteArray,fullname)}}return byteArray};var FS_preloadFile=async(parent,name,url,canRead,canWrite,dontCreateFile,canOwn,preFinish)=>{var fullname=name?PATH_FS.resolve(PATH.join2(parent,name)):parent;var dep=getUniqueRunDependency(`cp ${fullname}`);addRunDependency(dep);try{var byteArray=url;if(typeof url=="string"){byteArray=await asyncLoad(url)}byteArray=await FS_handledByPreloadPlugin(byteArray,fullname);preFinish?.();if(!dontCreateFile){FS_createDataFile(parent,name,byteArray,canRead,canWrite,canOwn)}}finally{removeRunDependency(dep)}};var FS_createPreloadedFile=(parent,name,url,canRead,canWrite,onload,onerror,dontCreateFile,canOwn,preFinish)=>{FS_preloadFile(parent,name,url,canRead,canWrite,dontCreateFile,canOwn,preFinish).then(onload).catch(onerror)};var FS={root:null,mounts:[],devices:{},streams:[],nextInode:1,nameTable:null,currentPath:"/",initialized:false,ignorePermissions:true,filesystems:null,syncFSRequests:0,readFiles:{},ErrnoError:class{name="ErrnoError";constructor(errno){this.errno=errno}},FSStream:class{shared={};get object(){return this.node}set object(val){this.node=val}get isRead(){return(this.flags&2097155)!==1}get isWrite(){return(this.flags&2097155)!==0}get isAppend(){return this.flags&1024}get flags(){return this.shared.flags}set flags(val){this.shared.flags=val}get position(){return this.shared.position}set position(val){this.shared.position=val}},FSNode:class{node_ops={};stream_ops={};readMode=292|73;writeMode=146;mounted=null;constructor(parent,name,mode,rdev){if(!parent){parent=this}this.parent=parent;this.mount=parent.mount;this.id=FS.nextInode++;this.name=name;this.mode=mode;this.rdev=rdev;this.atime=this.mtime=this.ctime=Date.now()}get read(){return(this.mode&this.readMode)===this.readMode}set read(val){val?this.mode|=this.readMode:this.mode&=~this.readMode}get write(){return(this.mode&this.writeMode)===this.writeMode}set write(val){val?this.mode|=this.writeMode:this.mode&=~this.writeMode}get isFolder(){return FS.isDir(this.mode)}get isDevice(){return FS.isChrdev(this.mode)}},lookupPath(path,opts={}){if(!path){throw new FS.ErrnoError(44)}opts.follow_mount??=true;if(!PATH.isAbs(path)){path=FS.cwd()+"/"+path}linkloop:for(var nlinks=0;nlinks<40;nlinks++){var parts=path.split("/").filter(p=>!!p);var current=FS.root;var current_path="/";for(var i=0;i<parts.length;i++){var islast=i===parts.length-1;if(islast&&opts.parent){break}if(parts[i]==="."){continue}if(parts[i]===".."){current_path=PATH.dirname(current_path);if(FS.isRoot(current)){path=current_path+"/"+parts.slice(i+1).join("/");nlinks--;continue linkloop}else{current=current.parent}continue}current_path=PATH.join2(current_path,parts[i]);try{current=FS.lookupNode(current,parts[i])}catch(e){if(e?.errno===44&&islast&&opts.noent_okay){return{path:current_path}}throw e}if(FS.isMountpoint(current)&&(!islast||opts.follow_mount)){current=current.mounted.root}if(FS.isLink(current.mode)&&(!islast||opts.follow)){if(!current.node_ops.readlink){throw new FS.ErrnoError(52)}var link=current.node_ops.readlink(current);if(!PATH.isAbs(link)){link=PATH.dirname(current_path)+"/"+link}path=link+"/"+parts.slice(i+1).join("/");continue linkloop}}return{path:current_path,node:current}}throw new FS.ErrnoError(32)},getPath(node){var path;while(true){if(FS.isRoot(node)){var mount=node.mount.mountpoint;if(!path)return mount;return mount[mount.length-1]!=="/"?`${mount}/${path}`:mount+path}path=path?`${node.name}/${path}`:node.name;node=node.parent}},hashName(parentid,name){var hash=0;for(var i=0;i<name.length;i++){hash=(hash<<5)-hash+name.charCodeAt(i)|0}return(parentid+hash>>>0)%FS.nameTable.length},hashAddNode(node){var hash=FS.hashName(node.parent.id,node.name);node.name_next=FS.nameTable[hash];FS.nameTable[hash]=node},hashRemoveNode(node){var hash=FS.hashName(node.parent.id,node.name);if(FS.nameTable[hash]===node){FS.nameTable[hash]=node.name_next}else{var current=FS.nameTable[hash];while(current){if(current.name_next===node){current.name_next=node.name_next;break}current=current.name_next}}},lookupNode(parent,name){var errCode=FS.mayLookup(parent);if(errCode){throw new FS.ErrnoError(errCode)}var hash=FS.hashName(parent.id,name);for(var node=FS.nameTable[hash];node;node=node.name_next){var nodeName=node.name;if(node.parent.id===parent.id&&nodeName===name){return node}}return FS.lookup(parent,name)},createNode(parent,name,mode,rdev){var node=new FS.FSNode(parent,name,mode,rdev);FS.hashAddNode(node);return node},destroyNode(node){FS.hashRemoveNode(node)},isRoot(node){return node===node.parent},isMountpoint(node){return!!node.mounted},isFile(mode){return(mode&61440)===32768},isDir(mode){return(mode&61440)===16384},isLink(mode){return(mode&61440)===40960},isChrdev(mode){return(mode&61440)===8192},isBlkdev(mode){return(mode&61440)===24576},isFIFO(mode){return(mode&61440)===4096},isSocket(mode){return(mode&49152)===49152},flagsToPermissionString(flag){var perms=["r","w","rw"][flag&3];if(flag&512){perms+="w"}return perms},nodePermissions(node,perms){if(FS.ignorePermissions){return 0}if(perms.includes("r")&&!(node.mode&292)){return 2}else if(perms.includes("w")&&!(node.mode&146)){return 2}else if(perms.includes("x")&&!(node.mode&73)){return 2}return 0},mayLookup(dir){if(!FS.isDir(dir.mode))return 54;var errCode=FS.nodePermissions(dir,"x");if(errCode)return errCode;if(!dir.node_ops.lookup)return 2;return 0},mayCreate(dir,name){if(!FS.isDir(dir.mode)){return 54}try{var node=FS.lookupNode(dir,name);return 20}catch(e){}return FS.nodePermissions(dir,"wx")},mayDelete(dir,name,isdir){var node;try{node=FS.lookupNode(dir,name)}catch(e){return e.errno}var errCode=FS.nodePermissions(dir,"wx");if(errCode){return errCode}if(isdir){if(!FS.isDir(node.mode)){return 54}if(FS.isRoot(node)||FS.getPath(node)===FS.cwd()){return 10}}else{if(FS.isDir(node.mode)){return 31}}return 0},mayOpen(node,flags){if(!node){return 44}if(FS.isLink(node.mode)){return 32}else if(FS.isDir(node.mode)){if(FS.flagsToPermissionString(flags)!=="r"||flags&(512|64)){return 31}}return FS.nodePermissions(node,FS.flagsToPermissionString(flags))},checkOpExists(op,err){if(!op){throw new FS.ErrnoError(err)}return op},MAX_OPEN_FDS:4096,nextfd(){for(var fd=0;fd<=FS.MAX_OPEN_FDS;fd++){if(!FS.streams[fd]){return fd}}throw new FS.ErrnoError(33)},getStreamChecked(fd){var stream=FS.getStream(fd);if(!stream){throw new FS.ErrnoError(8)}return stream},getStream:fd=>FS.streams[fd],createStream(stream,fd=-1){stream=Object.assign(new FS.FSStream,stream);if(fd==-1){fd=FS.nextfd()}stream.fd=fd;FS.streams[fd]=stream;return stream},closeStream(fd){FS.streams[fd]=null},dupStream(origStream,fd=-1){var stream=FS.createStream(origStream,fd);stream.stream_ops?.dup?.(stream);return stream},doSetAttr(stream,node,attr){var setattr=stream?.stream_ops.setattr;var arg=setattr?stream:node;setattr??=node.node_ops.setattr;FS.checkOpExists(setattr,63);setattr(arg,attr)},chrdev_stream_ops:{open(stream){var device=FS.getDevice(stream.node.rdev);stream.stream_ops=device.stream_ops;stream.stream_ops.open?.(stream)},llseek(){throw new FS.ErrnoError(70)}},major:dev=>dev>>8,minor:dev=>dev&255,makedev:(ma,mi)=>ma<<8|mi,registerDevice(dev,ops){FS.devices[dev]={stream_ops:ops}},getDevice:dev=>FS.devices[dev],getMounts(mount){var mounts=[];var check=[mount];while(check.length){var m=check.pop();mounts.push(m);check.push(...m.mounts)}return mounts},syncfs(populate,callback){if(typeof populate=="function"){callback=populate;populate=false}FS.syncFSRequests++;if(FS.syncFSRequests>1){err(`warning: ${FS.syncFSRequests} FS.syncfs operations in flight at once, probably just doing extra work`)}var mounts=FS.getMounts(FS.root.mount);var completed=0;function doCallback(errCode){FS.syncFSRequests--;return callback(errCode)}function done(errCode){if(errCode){if(!done.errored){done.errored=true;return doCallback(errCode)}return}if(++completed>=mounts.length){doCallback(null)}}for(var mount of mounts){if(mount.type.syncfs){mount.type.syncfs(mount,populate,done)}else{done(null)}}},mount(type,opts,mountpoint){var root=mountpoint==="/";var pseudo=!mountpoint;var node;if(root&&FS.root){throw new FS.ErrnoError(10)}else if(!root&&!pseudo){var lookup=FS.lookupPath(mountpoint,{follow_mount:false});mountpoint=lookup.path;node=lookup.node;if(FS.isMountpoint(node)){throw new FS.ErrnoError(10)}if(!FS.isDir(node.mode)){throw new FS.ErrnoError(54)}}var mount={type,opts,mountpoint,mounts:[]};var mountRoot=type.mount(mount);mountRoot.mount=mount;mount.root=mountRoot;if(root){FS.root=mountRoot}else if(node){node.mounted=mount;if(node.mount){node.mount.mounts.push(mount)}}return mountRoot},unmount(mountpoint){var lookup=FS.lookupPath(mountpoint,{follow_mount:false});if(!FS.isMountpoint(lookup.node)){throw new FS.ErrnoError(28)}var node=lookup.node;var mount=node.mounted;var mounts=FS.getMounts(mount);for(var[hash,current]of Object.entries(FS.nameTable)){while(current){var next=current.name_next;if(mounts.includes(current.mount)){FS.destroyNode(current)}current=next}}node.mounted=null;var idx=node.mount.mounts.indexOf(mount);node.mount.mounts.splice(idx,1)},lookup(parent,name){return parent.node_ops.lookup(parent,name)},mknod(path,mode,dev){var lookup=FS.lookupPath(path,{parent:true});var parent=lookup.node;var name=PATH.basename(path);if(!name){throw new FS.ErrnoError(28)}if(name==="."||name===".."){throw new FS.ErrnoError(20)}var errCode=FS.mayCreate(parent,name);if(errCode){throw new FS.ErrnoError(errCode)}if(!parent.node_ops.mknod){throw new FS.ErrnoError(63)}return parent.node_ops.mknod(parent,name,mode,dev)},statfs(path){return FS.statfsNode(FS.lookupPath(path,{follow:true}).node)},statfsStream(stream){return FS.statfsNode(stream.node)},statfsNode(node){var rtn={bsize:4096,frsize:4096,blocks:1e6,bfree:5e5,bavail:5e5,files:FS.nextInode,ffree:FS.nextInode-1,fsid:42,flags:2,namelen:255};if(node.node_ops.statfs){Object.assign(rtn,node.node_ops.statfs(node.mount.opts.root))}return rtn},create(path,mode=438){mode&=4095;mode|=32768;return FS.mknod(path,mode,0)},mkdir(path,mode=511){mode&=511|512;mode|=16384;return FS.mknod(path,mode,0)},mkdirTree(path,mode){var dirs=path.split("/");var d="";for(var dir of dirs){if(!dir)continue;if(d||PATH.isAbs(path))d+="/";d+=dir;try{FS.mkdir(d,mode)}catch(e){if(e.errno!=20)throw e}}},mkdev(path,mode,dev){if(typeof dev=="undefined"){dev=mode;mode=438}mode|=8192;return FS.mknod(path,mode,dev)},symlink(oldpath,newpath){if(!PATH_FS.resolve(oldpath)){throw new FS.ErrnoError(44)}var lookup=FS.lookupPath(newpath,{parent:true});var parent=lookup.node;if(!parent){throw new FS.ErrnoError(44)}var newname=PATH.basename(newpath);var errCode=FS.mayCreate(parent,newname);if(errCode){throw new FS.ErrnoError(errCode)}if(!parent.node_ops.symlink){throw new FS.ErrnoError(63)}return parent.node_ops.symlink(parent,newname,oldpath)},rename(old_path,new_path){var old_dirname=PATH.dirname(old_path);var new_dirname=PATH.dirname(new_path);var old_name=PATH.basename(old_path);var new_name=PATH.basename(new_path);var lookup,old_dir,new_dir;lookup=FS.lookupPath(old_path,{parent:true});old_dir=lookup.node;lookup=FS.lookupPath(new_path,{parent:true});new_dir=lookup.node;if(!old_dir||!new_dir)throw new FS.ErrnoError(44);if(old_dir.mount!==new_dir.mount){throw new FS.ErrnoError(75)}var old_node=FS.lookupNode(old_dir,old_name);var relative=PATH_FS.relative(old_path,new_dirname);if(relative.charAt(0)!=="."){throw new FS.ErrnoError(28)}relative=PATH_FS.relative(new_path,old_dirname);if(relative.charAt(0)!=="."){throw new FS.ErrnoError(55)}var new_node;try{new_node=FS.lookupNode(new_dir,new_name)}catch(e){}if(old_node===new_node){return}var isdir=FS.isDir(old_node.mode);var errCode=FS.mayDelete(old_dir,old_name,isdir);if(errCode){throw new FS.ErrnoError(errCode)}errCode=new_node?FS.mayDelete(new_dir,new_name,isdir):FS.mayCreate(new_dir,new_name);if(errCode){throw new FS.ErrnoError(errCode)}if(!old_dir.node_ops.rename){throw new FS.ErrnoError(63)}if(FS.isMountpoint(old_node)||new_node&&FS.isMountpoint(new_node)){throw new FS.ErrnoError(10)}if(new_dir!==old_dir){errCode=FS.nodePermissions(old_dir,"w");if(errCode){throw new FS.ErrnoError(errCode)}}FS.hashRemoveNode(old_node);try{old_dir.node_ops.rename(old_node,new_dir,new_name);old_node.parent=new_dir}catch(e){throw e}finally{FS.hashAddNode(old_node)}},rmdir(path){var lookup=FS.lookupPath(path,{parent:true});var parent=lookup.node;var name=PATH.basename(path);var node=FS.lookupNode(parent,name);var errCode=FS.mayDelete(parent,name,true);if(errCode){throw new FS.ErrnoError(errCode)}if(!parent.node_ops.rmdir){throw new FS.ErrnoError(63)}if(FS.isMountpoint(node)){throw new FS.ErrnoError(10)}parent.node_ops.rmdir(parent,name);FS.destroyNode(node)},readdir(path){var lookup=FS.lookupPath(path,{follow:true});var node=lookup.node;var readdir=FS.checkOpExists(node.node_ops.readdir,54);return readdir(node)},unlink(path){var lookup=FS.lookupPath(path,{parent:true});var parent=lookup.node;if(!parent){throw new FS.ErrnoError(44)}var name=PATH.basename(path);var node=FS.lookupNode(parent,name);var errCode=FS.mayDelete(parent,name,false);if(errCode){throw new FS.ErrnoError(errCode)}if(!parent.node_ops.unlink){throw new FS.ErrnoError(63)}if(FS.isMountpoint(node)){throw new FS.ErrnoError(10)}parent.node_ops.unlink(parent,name);FS.destroyNode(node)},readlink(path){var lookup=FS.lookupPath(path);var link=lookup.node;if(!link){throw new FS.ErrnoError(44)}if(!link.node_ops.readlink){throw new FS.ErrnoError(28)}return link.node_ops.readlink(link)},stat(path,dontFollow){var lookup=FS.lookupPath(path,{follow:!dontFollow});var node=lookup.node;var getattr=FS.checkOpExists(node.node_ops.getattr,63);return getattr(node)},fstat(fd){var stream=FS.getStreamChecked(fd);var node=stream.node;var getattr=stream.stream_ops.getattr;var arg=getattr?stream:node;getattr??=node.node_ops.getattr;FS.checkOpExists(getattr,63);return getattr(arg)},lstat(path){return FS.stat(path,true)},doChmod(stream,node,mode,dontFollow){FS.doSetAttr(stream,node,{mode:mode&4095|node.mode&~4095,ctime:Date.now(),dontFollow})},chmod(path,mode,dontFollow){var node;if(typeof path=="string"){var lookup=FS.lookupPath(path,{follow:!dontFollow});node=lookup.node}else{node=path}FS.doChmod(null,node,mode,dontFollow)},lchmod(path,mode){FS.chmod(path,mode,true)},fchmod(fd,mode){var stream=FS.getStreamChecked(fd);FS.doChmod(stream,stream.node,mode,false)},doChown(stream,node,dontFollow){FS.doSetAttr(stream,node,{timestamp:Date.now(),dontFollow})},chown(path,uid,gid,dontFollow){var node;if(typeof path=="string"){var lookup=FS.lookupPath(path,{follow:!dontFollow});node=lookup.node}else{node=path}FS.doChown(null,node,dontFollow)},lchown(path,uid,gid){FS.chown(path,uid,gid,true)},fchown(fd,uid,gid){var stream=FS.getStreamChecked(fd);FS.doChown(stream,stream.node,false)},doTruncate(stream,node,len){if(FS.isDir(node.mode)){throw new FS.ErrnoError(31)}if(!FS.isFile(node.mode)){throw new FS.ErrnoError(28)}var errCode=FS.nodePermissions(node,"w");if(errCode){throw new FS.ErrnoError(errCode)}FS.doSetAttr(stream,node,{size:len,timestamp:Date.now()})},truncate(path,len){if(len<0){throw new FS.ErrnoError(28)}var node;if(typeof path=="string"){var lookup=FS.lookupPath(path,{follow:true});node=lookup.node}else{node=path}FS.doTruncate(null,node,len)},ftruncate(fd,len){var stream=FS.getStreamChecked(fd);if(len<0||(stream.flags&2097155)===0){throw new FS.ErrnoError(28)}FS.doTruncate(stream,stream.node,len)},utime(path,atime,mtime){var lookup=FS.lookupPath(path,{follow:true});var node=lookup.node;var setattr=FS.checkOpExists(node.node_ops.setattr,63);setattr(node,{atime,mtime})},open(path,flags,mode=438){if(path===""){throw new FS.ErrnoError(44)}flags=typeof flags=="string"?FS_modeStringToFlags(flags):flags;if(flags&64){mode=mode&4095|32768}else{mode=0}var node;var isDirPath;if(typeof path=="object"){node=path}else{isDirPath=path.endsWith("/");var lookup=FS.lookupPath(path,{follow:!(flags&131072),noent_okay:true});node=lookup.node;path=lookup.path}var created=false;if(flags&64){if(node){if(flags&128){throw new FS.ErrnoError(20)}}else if(isDirPath){throw new FS.ErrnoError(31)}else{node=FS.mknod(path,mode|511,0);created=true}}if(!node){throw new FS.ErrnoError(44)}if(FS.isChrdev(node.mode)){flags&=~512}if(flags&65536&&!FS.isDir(node.mode)){throw new FS.ErrnoError(54)}if(!created){var errCode=FS.mayOpen(node,flags);if(errCode){throw new FS.ErrnoError(errCode)}}if(flags&512&&!created){FS.truncate(node,0)}flags&=~(128|512|131072);var stream=FS.createStream({node,path:FS.getPath(node),flags,seekable:true,position:0,stream_ops:node.stream_ops,ungotten:[],error:false});if(stream.stream_ops.open){stream.stream_ops.open(stream)}if(created){FS.chmod(node,mode&511)}if(Module["logReadFiles"]&&!(flags&1)){if(!(path in FS.readFiles)){FS.readFiles[path]=1}}return stream},close(stream){if(FS.isClosed(stream)){throw new FS.ErrnoError(8)}if(stream.getdents)stream.getdents=null;try{if(stream.stream_ops.close){stream.stream_ops.close(stream)}}catch(e){throw e}finally{FS.closeStream(stream.fd)}stream.fd=null},isClosed(stream){return stream.fd===null},llseek(stream,offset,whence){if(FS.isClosed(stream)){throw new FS.ErrnoError(8)}if(!stream.seekable||!stream.stream_ops.llseek){throw new FS.ErrnoError(70)}if(whence!=0&&whence!=1&&whence!=2){throw new FS.ErrnoError(28)}stream.position=stream.stream_ops.llseek(stream,offset,whence);stream.ungotten=[];return stream.position},read(stream,buffer,offset,length,position){if(length<0||position<0){throw new FS.ErrnoError(28)}if(FS.isClosed(stream)){throw new FS.ErrnoError(8)}if((stream.flags&2097155)===1){throw new FS.ErrnoError(8)}if(FS.isDir(stream.node.mode)){throw new FS.ErrnoError(31)}if(!stream.stream_ops.read){throw new FS.ErrnoError(28)}var seeking=typeof position!="undefined";if(!seeking){position=stream.position}else if(!stream.seekable){throw new FS.ErrnoError(70)}var bytesRead=stream.stream_ops.read(stream,buffer,offset,length,position);if(!seeking)stream.position+=bytesRead;return bytesRead},write(stream,buffer,offset,length,position,canOwn){if(length<0||position<0){throw new FS.ErrnoError(28)}if(FS.isClosed(stream)){throw new FS.ErrnoError(8)}if((stream.flags&2097155)===0){throw new FS.ErrnoError(8)}if(FS.isDir(stream.node.mode)){throw new FS.ErrnoError(31)}if(!stream.stream_ops.write){throw new FS.ErrnoError(28)}if(stream.seekable&&stream.flags&1024){FS.llseek(stream,0,2)}var seeking=typeof position!="undefined";if(!seeking){position=stream.position}else if(!stream.seekable){throw new FS.ErrnoError(70)}var bytesWritten=stream.stream_ops.write(stream,buffer,offset,length,position,canOwn);if(!seeking)stream.position+=bytesWritten;return bytesWritten},mmap(stream,length,position,prot,flags){if((prot&2)!==0&&(flags&2)===0&&(stream.flags&2097155)!==2){throw new FS.ErrnoError(2)}if((stream.flags&2097155)===1){throw new FS.ErrnoError(2)}if(!stream.stream_ops.mmap){throw new FS.ErrnoError(43)}if(!length){throw new FS.ErrnoError(28)}return stream.stream_ops.mmap(stream,length,position,prot,flags)},msync(stream,buffer,offset,length,mmapFlags){if(!stream.stream_ops.msync){return 0}return stream.stream_ops.msync(stream,buffer,offset,length,mmapFlags)},ioctl(stream,cmd,arg){if(!stream.stream_ops.ioctl){throw new FS.ErrnoError(59)}return stream.stream_ops.ioctl(stream,cmd,arg)},readFile(path,opts={}){opts.flags=opts.flags||0;opts.encoding=opts.encoding||"binary";if(opts.encoding!=="utf8"&&opts.encoding!=="binary"){abort(`Invalid encoding type "${opts.encoding}"`)}var stream=FS.open(path,opts.flags);var stat=FS.stat(path);var length=stat.size;var buf=new Uint8Array(length);FS.read(stream,buf,0,length,0);if(opts.encoding==="utf8"){buf=UTF8ArrayToString(buf)}FS.close(stream);return buf},writeFile(path,data,opts={}){opts.flags=opts.flags||577;var stream=FS.open(path,opts.flags,opts.mode);if(typeof data=="string"){data=new Uint8Array(intArrayFromString(data,true))}if(ArrayBuffer.isView(data)){FS.write(stream,data,0,data.byteLength,undefined,opts.canOwn)}else{abort("Unsupported data type")}FS.close(stream)},cwd:()=>FS.currentPath,chdir(path){var lookup=FS.lookupPath(path,{follow:true});if(lookup.node===null){throw new FS.ErrnoError(44)}if(!FS.isDir(lookup.node.mode)){throw new FS.ErrnoError(54)}var errCode=FS.nodePermissions(lookup.node,"x");if(errCode){throw new FS.ErrnoError(errCode)}FS.currentPath=lookup.path},createDefaultDirectories(){FS.mkdir("/tmp");FS.mkdir("/home");FS.mkdir("/home/web_user")},createDefaultDevices(){FS.mkdir("/dev");FS.registerDevice(FS.makedev(1,3),{read:()=>0,write:(stream,buffer,offset,length,pos)=>length,llseek:()=>0});FS.mkdev("/dev/null",FS.makedev(1,3));TTY.register(FS.makedev(5,0),TTY.default_tty_ops);TTY.register(FS.makedev(6,0),TTY.default_tty1_ops);FS.mkdev("/dev/tty",FS.makedev(5,0));FS.mkdev("/dev/tty1",FS.makedev(6,0));var randomBuffer=new Uint8Array(1024),randomLeft=0;var randomByte=()=>{if(randomLeft===0){randomFill(randomBuffer);randomLeft=randomBuffer.byteLength}return randomBuffer[--randomLeft]};FS.createDevice("/dev","random",randomByte);FS.createDevice("/dev","urandom",randomByte);FS.mkdir("/dev/shm");FS.mkdir("/dev/shm/tmp")},createSpecialDirectories(){FS.mkdir("/proc");var proc_self=FS.mkdir("/proc/self");FS.mkdir("/proc/self/fd");FS.mount({mount(){var node=FS.createNode(proc_self,"fd",16895,73);node.stream_ops={llseek:MEMFS.stream_ops.llseek};node.node_ops={lookup(parent,name){var fd=+name;var stream=FS.getStreamChecked(fd);var ret={parent:null,mount:{mountpoint:"fake"},node_ops:{readlink:()=>stream.path},id:fd+1};ret.parent=ret;return ret},readdir(){return Array.from(FS.streams.entries()).filter(([k,v])=>v).map(([k,v])=>k.toString())}};return node}},{},"/proc/self/fd")},createStandardStreams(input,output,error){if(input){FS.createDevice("/dev","stdin",input)}else{FS.symlink("/dev/tty","/dev/stdin")}if(output){FS.createDevice("/dev","stdout",null,output)}else{FS.symlink("/dev/tty","/dev/stdout")}if(error){FS.createDevice("/dev","stderr",null,error)}else{FS.symlink("/dev/tty1","/dev/stderr")}var stdin=FS.open("/dev/stdin",0);var stdout=FS.open("/dev/stdout",1);var stderr=FS.open("/dev/stderr",1)},staticInit(){FS.nameTable=new Array(4096);FS.mount(MEMFS,{},"/");FS.createDefaultDirectories();FS.createDefaultDevices();FS.createSpecialDirectories();FS.filesystems={MEMFS,IDBFS}},init(input,output,error){FS.initialized=true;input??=Module["stdin"];output??=Module["stdout"];error??=Module["stderr"];FS.createStandardStreams(input,output,error)},quit(){FS.initialized=false;_fflush(0);for(var stream of FS.streams){if(stream){FS.close(stream)}}},findObject(path,dontResolveLastLink){var ret=FS.analyzePath(path,dontResolveLastLink);if(!ret.exists){return null}return ret.object},analyzePath(path,dontResolveLastLink){try{var lookup=FS.lookupPath(path,{follow:!dontResolveLastLink});path=lookup.path}catch(e){}var ret={isRoot:false,exists:false,error:0,name:null,path:null,object:null,parentExists:false,parentPath:null,parentObject:null};try{var lookup=FS.lookupPath(path,{parent:true});ret.parentExists=true;ret.parentPath=lookup.path;ret.parentObject=lookup.node;ret.name=PATH.basename(path);lookup=FS.lookupPath(path,{follow:!dontResolveLastLink});ret.exists=true;ret.path=lookup.path;ret.object=lookup.node;ret.name=lookup.node.name;ret.isRoot=lookup.path==="/"}catch(e){ret.error=e.errno}return ret},createPath(parent,path,canRead,canWrite){parent=typeof parent=="string"?parent:FS.getPath(parent);var parts=path.split("/").reverse();while(parts.length){var part=parts.pop();if(!part)continue;var current=PATH.join2(parent,part);try{FS.mkdir(current)}catch(e){if(e.errno!=20)throw e}parent=current}return current},createFile(parent,name,properties,canRead,canWrite){var path=PATH.join2(typeof parent=="string"?parent:FS.getPath(parent),name);var mode=FS_getMode(canRead,canWrite);return FS.create(path,mode)},createDataFile(parent,name,data,canRead,canWrite,canOwn){var path=name;if(parent){parent=typeof parent=="string"?parent:FS.getPath(parent);path=name?PATH.join2(parent,name):parent}var mode=FS_getMode(canRead,canWrite);var node=FS.create(path,mode);if(data){if(typeof data=="string"){var arr=new Array(data.length);for(var i=0,len=data.length;i<len;++i)arr[i]=data.charCodeAt(i);data=arr}FS.chmod(node,mode|146);var stream=FS.open(node,577);FS.write(stream,data,0,data.length,0,canOwn);FS.close(stream);FS.chmod(node,mode)}},createDevice(parent,name,input,output){var path=PATH.join2(typeof parent=="string"?parent:FS.getPath(parent),name);var mode=FS_getMode(!!input,!!output);FS.createDevice.major??=64;var dev=FS.makedev(FS.createDevice.major++,0);FS.registerDevice(dev,{open(stream){stream.seekable=false},close(stream){if(output?.buffer?.length){output(10)}},read(stream,buffer,offset,length,pos){var bytesRead=0;for(var i=0;i<length;i++){var result;try{result=input()}catch(e){throw new FS.ErrnoError(29)}if(result===undefined&&bytesRead===0){throw new FS.ErrnoError(6)}if(result===null||result===undefined)break;bytesRead++;buffer[offset+i]=result}if(bytesRead){stream.node.atime=Date.now()}return bytesRead},write(stream,buffer,offset,length,pos){for(var i=0;i<length;i++){try{output(buffer[offset+i])}catch(e){throw new FS.ErrnoError(29)}}if(length){stream.node.mtime=stream.node.ctime=Date.now()}return i}});return FS.mkdev(path,mode,dev)},forceLoadFile(obj){if(obj.isDevice||obj.isFolder||obj.link||obj.contents)return true;if(globalThis.XMLHttpRequest){abort("Lazy loading should have been performed (contents set) in createLazyFile, but it was not. Lazy loading only works in web workers. Use --embed-file or --preload-file in emcc on the main thread.")}else{try{obj.contents=readBinary(obj.url)}catch(e){throw new FS.ErrnoError(29)}}},createLazyFile(parent,name,url,canRead,canWrite){class LazyUint8Array{lengthKnown=false;chunks=[];get(idx){if(idx>this.length-1||idx<0){return undefined}var chunkOffset=idx%this.chunkSize;var chunkNum=idx/this.chunkSize|0;return this.getter(chunkNum)[chunkOffset]}setDataGetter(getter){this.getter=getter}cacheLength(){var xhr=new XMLHttpRequest;xhr.open("HEAD",url,false);xhr.send(null);if(!(xhr.status>=200&&xhr.status<300||xhr.status===304))abort("Couldn't load "+url+". Status: "+xhr.status);var datalength=Number(xhr.getResponseHeader("Content-length"));var header;var hasByteServing=(header=xhr.getResponseHeader("Accept-Ranges"))&&header==="bytes";var usesGzip=(header=xhr.getResponseHeader("Content-Encoding"))&&header==="gzip";var chunkSize=1024*1024;if(!hasByteServing)chunkSize=datalength;var doXHR=(from,to)=>{if(from>to)abort("invalid range ("+from+", "+to+") or no bytes requested!");if(to>datalength-1)abort("only "+datalength+" bytes available! programmer error!");var xhr=new XMLHttpRequest;xhr.open("GET",url,false);if(datalength!==chunkSize)xhr.setRequestHeader("Range","bytes="+from+"-"+to);xhr.responseType="arraybuffer";if(xhr.overrideMimeType){xhr.overrideMimeType("text/plain; charset=x-user-defined")}xhr.send(null);if(!(xhr.status>=200&&xhr.status<300||xhr.status===304))abort("Couldn't load "+url+". Status: "+xhr.status);if(xhr.response!==undefined){return new Uint8Array(xhr.response||[])}return intArrayFromString(xhr.responseText||"",true)};var lazyArray=this;lazyArray.setDataGetter(chunkNum=>{var start=chunkNum*chunkSize;var end=(chunkNum+1)*chunkSize-1;end=Math.min(end,datalength-1);if(typeof lazyArray.chunks[chunkNum]=="undefined"){lazyArray.chunks[chunkNum]=doXHR(start,end)}if(typeof lazyArray.chunks[chunkNum]=="undefined")abort("doXHR failed!");return lazyArray.chunks[chunkNum]});if(usesGzip||!datalength){chunkSize=datalength=1;datalength=this.getter(0).length;chunkSize=datalength;out("LazyFiles on gzip forces download of the whole file when length is accessed")}this._length=datalength;this._chunkSize=chunkSize;this.lengthKnown=true}get length(){if(!this.lengthKnown){this.cacheLength()}return this._length}get chunkSize(){if(!this.lengthKnown){this.cacheLength()}return this._chunkSize}}if(globalThis.XMLHttpRequest){if(!ENVIRONMENT_IS_WORKER)abort("Cannot do synchronous binary XHRs outside webworkers in modern browsers. Use --embed-file or --preload-file in emcc");var lazyArray=new LazyUint8Array;var properties={isDevice:false,contents:lazyArray}}else{var properties={isDevice:false,url}}var node=FS.createFile(parent,name,properties,canRead,canWrite);if(properties.contents){node.contents=properties.contents}else if(properties.url){node.contents=null;node.url=properties.url}Object.defineProperties(node,{usedBytes:{get:function(){return this.contents.length}}});var stream_ops={};for(const[key,fn]of Object.entries(node.stream_ops)){stream_ops[key]=(...args)=>{FS.forceLoadFile(node);return fn(...args)}}function writeChunks(stream,buffer,offset,length,position){var contents=stream.node.contents;if(position>=contents.length)return 0;var size=Math.min(contents.length-position,length);if(contents.slice){for(var i=0;i<size;i++){buffer[offset+i]=contents[position+i]}}else{for(var i=0;i<size;i++){buffer[offset+i]=contents.get(position+i)}}return size}stream_ops.read=(stream,buffer,offset,length,position)=>{FS.forceLoadFile(node);return writeChunks(stream,buffer,offset,length,position)};stream_ops.mmap=(stream,length,position,prot,flags)=>{FS.forceLoadFile(node);var ptr=mmapAlloc(length);if(!ptr){throw new FS.ErrnoError(48)}writeChunks(stream,HEAP8,ptr,length,position);return{ptr,allocated:true}};node.stream_ops=stream_ops;return node}};var UTF8ToString=(ptr,maxBytesToRead,ignoreNul)=>ptr?UTF8ArrayToString(HEAPU8,ptr,maxBytesToRead,ignoreNul):"";var SYSCALLS={DEFAULT_POLLMASK:5,calculateAt(dirfd,path,allowEmpty){if(PATH.isAbs(path)){return path}var dir;if(dirfd===-100){dir=FS.cwd()}else{var dirstream=SYSCALLS.getStreamFromFD(dirfd);dir=dirstream.path}if(path.length==0){if(!allowEmpty){throw new FS.ErrnoError(44)}return dir}return dir+"/"+path},writeStat(buf,stat){HEAPU32[buf>>2]=stat.dev;HEAPU32[buf+4>>2]=stat.mode;HEAPU32[buf+8>>2]=stat.nlink;HEAPU32[buf+12>>2]=stat.uid;HEAPU32[buf+16>>2]=stat.gid;HEAPU32[buf+20>>2]=stat.rdev;HEAP64[buf+24>>3]=BigInt(stat.size);HEAP32[buf+32>>2]=4096;HEAP32[buf+36>>2]=stat.blocks;var atime=stat.atime.getTime();var mtime=stat.mtime.getTime();var ctime=stat.ctime.getTime();HEAP64[buf+40>>3]=BigInt(Math.floor(atime/1e3));HEAPU32[buf+48>>2]=atime%1e3*1e3*1e3;HEAP64[buf+56>>3]=BigInt(Math.floor(mtime/1e3));HEAPU32[buf+64>>2]=mtime%1e3*1e3*1e3;HEAP64[buf+72>>3]=BigInt(Math.floor(ctime/1e3));HEAPU32[buf+80>>2]=ctime%1e3*1e3*1e3;HEAP64[buf+88>>3]=BigInt(stat.ino);return 0},writeStatFs(buf,stats){HEAPU32[buf+4>>2]=stats.bsize;HEAPU32[buf+60>>2]=stats.bsize;HEAP64[buf+8>>3]=BigInt(stats.blocks);HEAP64[buf+16>>3]=BigInt(stats.bfree);HEAP64[buf+24>>3]=BigInt(stats.bavail);HEAP64[buf+32>>3]=BigInt(stats.files);HEAP64[buf+40>>3]=BigInt(stats.ffree);HEAPU32[buf+48>>2]=stats.fsid;HEAPU32[buf+64>>2]=stats.flags;HEAPU32[buf+56>>2]=stats.namelen},doMsync(addr,stream,len,flags,offset){if(!FS.isFile(stream.node.mode)){throw new FS.ErrnoError(43)}if(flags&2){return 0}var buffer=HEAPU8.slice(addr,addr+len);FS.msync(stream,buffer,offset,len,flags)},getStreamFromFD(fd){var stream=FS.getStreamChecked(fd);return stream},varargs:undefined,getStr(ptr){var ret=UTF8ToString(ptr);return ret}};function ___syscall_chdir(path){try{path=SYSCALLS.getStr(path);FS.chdir(path);return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_chmod(path,mode){try{path=SYSCALLS.getStr(path);FS.chmod(path,mode);return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_faccessat(dirfd,path,amode,flags){try{path=SYSCALLS.getStr(path);path=SYSCALLS.calculateAt(dirfd,path);if(amode&~7){return-28}var lookup=FS.lookupPath(path,{follow:true});var node=lookup.node;if(!node){return-44}var perms="";if(amode&4)perms+="r";if(amode&2)perms+="w";if(amode&1)perms+="x";if(perms&&FS.nodePermissions(node,perms)){return-2}return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_fchmod(fd,mode){try{FS.fchmod(fd,mode);return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}var syscallGetVarargI=()=>{var ret=HEAP32[+SYSCALLS.varargs>>2];SYSCALLS.varargs+=4;return ret};var syscallGetVarargP=syscallGetVarargI;function ___syscall_fcntl64(fd,cmd,varargs){SYSCALLS.varargs=varargs;try{var stream=SYSCALLS.getStreamFromFD(fd);switch(cmd){case 0:{var arg=syscallGetVarargI();if(arg<0){return-28}while(FS.streams[arg]){arg++}var newStream;newStream=FS.dupStream(stream,arg);return newStream.fd}case 1:case 2:return 0;case 3:return stream.flags;case 4:{var arg=syscallGetVarargI();stream.flags|=arg;return 0}case 12:{var arg=syscallGetVarargP();var offset=0;HEAP16[arg+offset>>1]=2;return 0}case 13:case 14:return 0}return-28}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_fstat64(fd,buf){try{return SYSCALLS.writeStat(buf,FS.fstat(fd))}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}var INT53_MAX=9007199254740992;var INT53_MIN=-9007199254740992;var bigintToI53Checked=num=>num<INT53_MIN||num>INT53_MAX?NaN:Number(num);function ___syscall_ftruncate64(fd,length){length=bigintToI53Checked(length);try{if(isNaN(length))return-61;FS.ftruncate(fd,length);return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}var stringToUTF8=(str,outPtr,maxBytesToWrite)=>stringToUTF8Array(str,HEAPU8,outPtr,maxBytesToWrite);function ___syscall_getcwd(buf,size){try{if(size===0)return-28;var cwd=FS.cwd();var cwdLengthInBytes=lengthBytesUTF8(cwd)+1;if(size<cwdLengthInBytes)return-68;stringToUTF8(cwd,buf,size);return cwdLengthInBytes}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_getdents64(fd,dirp,count){try{var stream=SYSCALLS.getStreamFromFD(fd);stream.getdents||=FS.readdir(stream.path);var struct_size=280;var pos=0;var off=FS.llseek(stream,0,1);var startIdx=Math.floor(off/struct_size);var endIdx=Math.min(stream.getdents.length,startIdx+Math.floor(count/struct_size));for(var idx=startIdx;idx<endIdx;idx++){var id;var type;var name=stream.getdents[idx];if(name==="."){id=stream.node.id;type=4}else if(name===".."){var lookup=FS.lookupPath(stream.path,{parent:true});id=lookup.node.id;type=4}else{var child;try{child=FS.lookupNode(stream.node,name)}catch(e){if(e?.errno===28){continue}throw e}id=child.id;type=FS.isChrdev(child.mode)?2:FS.isDir(child.mode)?4:FS.isLink(child.mode)?10:8}HEAP64[dirp+pos>>3]=BigInt(id);HEAP64[dirp+pos+8>>3]=BigInt((idx+1)*struct_size);HEAP16[dirp+pos+16>>1]=280;HEAP8[dirp+pos+18]=type;stringToUTF8(name,dirp+pos+19,256);pos+=struct_size}FS.llseek(stream,idx*struct_size,0);return pos}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_ioctl(fd,op,varargs){SYSCALLS.varargs=varargs;try{var stream=SYSCALLS.getStreamFromFD(fd);switch(op){case 21509:{if(!stream.tty)return-59;return 0}case 21505:{if(!stream.tty)return-59;if(stream.tty.ops.ioctl_tcgets){var termios=stream.tty.ops.ioctl_tcgets(stream);var argp=syscallGetVarargP();HEAP32[argp>>2]=termios.c_iflag||0;HEAP32[argp+4>>2]=termios.c_oflag||0;HEAP32[argp+8>>2]=termios.c_cflag||0;HEAP32[argp+12>>2]=termios.c_lflag||0;for(var i=0;i<32;i++){HEAP8[argp+i+17]=termios.c_cc[i]||0}return 0}return 0}case 21510:case 21511:case 21512:{if(!stream.tty)return-59;return 0}case 21506:case 21507:case 21508:{if(!stream.tty)return-59;if(stream.tty.ops.ioctl_tcsets){var argp=syscallGetVarargP();var c_iflag=HEAP32[argp>>2];var c_oflag=HEAP32[argp+4>>2];var c_cflag=HEAP32[argp+8>>2];var c_lflag=HEAP32[argp+12>>2];var c_cc=[];for(var i=0;i<32;i++){c_cc.push(HEAP8[argp+i+17])}return stream.tty.ops.ioctl_tcsets(stream.tty,op,{c_iflag,c_oflag,c_cflag,c_lflag,c_cc})}return 0}case 21519:{if(!stream.tty)return-59;var argp=syscallGetVarargP();HEAP32[argp>>2]=0;return 0}case 21520:{if(!stream.tty)return-59;return-28}case 21537:case 21531:{var argp=syscallGetVarargP();return FS.ioctl(stream,op,argp)}case 21523:{if(!stream.tty)return-59;if(stream.tty.ops.ioctl_tiocgwinsz){var winsize=stream.tty.ops.ioctl_tiocgwinsz(stream.tty);var argp=syscallGetVarargP();HEAP16[argp>>1]=winsize[0];HEAP16[argp+2>>1]=winsize[1]}return 0}case 21524:{if(!stream.tty)return-59;return 0}case 21515:{if(!stream.tty)return-59;return 0}default:return-28}}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_lstat64(path,buf){try{path=SYSCALLS.getStr(path);return SYSCALLS.writeStat(buf,FS.lstat(path))}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_mkdirat(dirfd,path,mode){try{path=SYSCALLS.getStr(path);path=SYSCALLS.calculateAt(dirfd,path);FS.mkdir(path,mode,0);return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_mknodat(dirfd,path,mode,dev){try{path=SYSCALLS.getStr(path);path=SYSCALLS.calculateAt(dirfd,path);switch(mode&61440){case 32768:case 8192:case 24576:case 4096:case 49152:break;default:return-28}FS.mknod(path,mode,dev);return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_newfstatat(dirfd,path,buf,flags){try{path=SYSCALLS.getStr(path);var nofollow=flags&256;var allowEmpty=flags&4096;flags=flags&~6400;path=SYSCALLS.calculateAt(dirfd,path,allowEmpty);return SYSCALLS.writeStat(buf,nofollow?FS.lstat(path):FS.stat(path))}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_openat(dirfd,path,flags,varargs){SYSCALLS.varargs=varargs;try{path=SYSCALLS.getStr(path);path=SYSCALLS.calculateAt(dirfd,path);var mode=varargs?syscallGetVarargI():0;if(!(flags&64)){const its=llFile(path);if(its===undefined){return-44}path=its||path}return FS.open(path,flags,mode).fd}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_readlinkat(dirfd,path,buf,bufsize){try{path=SYSCALLS.getStr(path);path=SYSCALLS.calculateAt(dirfd,path);if(bufsize<=0)return-28;var ret=FS.readlink(path);var len=Math.min(bufsize,lengthBytesUTF8(ret));var endChar=HEAP8[buf+len];stringToUTF8(ret,buf,bufsize+1);HEAP8[buf+len]=endChar;return len}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_renameat(olddirfd,oldpath,newdirfd,newpath){try{oldpath=SYSCALLS.getStr(oldpath);newpath=SYSCALLS.getStr(newpath);oldpath=SYSCALLS.calculateAt(olddirfd,oldpath);newpath=SYSCALLS.calculateAt(newdirfd,newpath);FS.rename(oldpath,newpath);return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_rmdir(path){try{path=SYSCALLS.getStr(path);FS.rmdir(path);return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function llFile(path){let node=FS.root,from=0;for(;;){while(path.charCodeAt(from)===47){from++}if(from>=path.length){return node}if(node.mounted||!node.contents||!FS.isDir(node.mode)){return null}let to=path.indexOf("/",from);if(to<0){to=path.length}const name=path.slice(from,to);if(name==="."||name===".."){return null}if(!Object.prototype.hasOwnProperty.call(node.contents,name)){return undefined}node=node.contents[name];if(FS.isLink(node.mode)||node.mounted){return null}from=to}}function ___syscall_stat64(path,buf){try{path=SYSCALLS.getStr(path);const its=path?llFile(path):null;if(its===undefined){return-44}return SYSCALLS.writeStat(buf,its?its.node_ops.getattr(its):FS.stat(path))}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_statfs64(path,size,buf){try{SYSCALLS.writeStatFs(buf,FS.statfs(SYSCALLS.getStr(path)));return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_symlinkat(target,dirfd,linkpath){try{target=SYSCALLS.getStr(target);linkpath=SYSCALLS.getStr(linkpath);linkpath=SYSCALLS.calculateAt(dirfd,linkpath);FS.symlink(target,linkpath);return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}function ___syscall_unlinkat(dirfd,path,flags){try{path=SYSCALLS.getStr(path);path=SYSCALLS.calculateAt(dirfd,path);if(!flags){FS.unlink(path)}else if(flags===512){FS.rmdir(path)}else{return-28}return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return-e.errno}}var __abort_js=()=>abort("");var runtimeKeepaliveCounter=0;var __emscripten_runtime_keepalive_clear=()=>{noExitRuntime=false;runtimeKeepaliveCounter=0};function __gmtime_js(time,tmPtr){time=bigintToI53Checked(time);var date=new Date(time*1e3);HEAP32[tmPtr>>2]=date.getUTCSeconds();HEAP32[tmPtr+4>>2]=date.getUTCMinutes();HEAP32[tmPtr+8>>2]=date.getUTCHours();HEAP32[tmPtr+12>>2]=date.getUTCDate();HEAP32[tmPtr+16>>2]=date.getUTCMonth();HEAP32[tmPtr+20>>2]=date.getUTCFullYear()-1900;HEAP32[tmPtr+24>>2]=date.getUTCDay();var start=Date.UTC(date.getUTCFullYear(),0,1,0,0,0,0);var yday=(date.getTime()-start)/(1e3*60*60*24)|0;HEAP32[tmPtr+28>>2]=yday}var isLeapYear=year=>year%4===0&&(year%100!==0||year%400===0);var MONTH_DAYS_LEAP_CUMULATIVE=[0,31,60,91,121,152,182,213,244,274,305,335];var MONTH_DAYS_REGULAR_CUMULATIVE=[0,31,59,90,120,151,181,212,243,273,304,334];var ydayFromDate=date=>{var leap=isLeapYear(date.getFullYear());var monthDaysCumulative=leap?MONTH_DAYS_LEAP_CUMULATIVE:MONTH_DAYS_REGULAR_CUMULATIVE;var yday=monthDaysCumulative[date.getMonth()]+date.getDate()-1;return yday};function __localtime_js(time,tmPtr){time=bigintToI53Checked(time);var date=new Date(time*1e3);HEAP32[tmPtr>>2]=date.getSeconds();HEAP32[tmPtr+4>>2]=date.getMinutes();HEAP32[tmPtr+8>>2]=date.getHours();HEAP32[tmPtr+12>>2]=date.getDate();HEAP32[tmPtr+16>>2]=date.getMonth();HEAP32[tmPtr+20>>2]=date.getFullYear()-1900;HEAP32[tmPtr+24>>2]=date.getDay();var yday=ydayFromDate(date)|0;HEAP32[tmPtr+28>>2]=yday;HEAP32[tmPtr+36>>2]=-(date.getTimezoneOffset()*60);var start=new Date(date.getFullYear(),0,1);var summerOffset=new Date(date.getFullYear(),6,1).getTimezoneOffset();var winterOffset=start.getTimezoneOffset();var dst=(summerOffset!=winterOffset&&date.getTimezoneOffset()==Math.min(winterOffset,summerOffset))|0;HEAP32[tmPtr+32>>2]=dst}var timers={};var handleException=e=>{if(e instanceof ExitStatus||e=="unwind"){return EXITSTATUS}quit_(1,e)};var keepRuntimeAlive=()=>noExitRuntime||runtimeKeepaliveCounter>0;var _proc_exit=code=>{EXITSTATUS=code;if(!keepRuntimeAlive()){Module["onExit"]?.(code);ABORT=true}quit_(code,new ExitStatus(code))};var exitJS=(status,implicit)=>{EXITSTATUS=status;if(!keepRuntimeAlive()){exitRuntime()}_proc_exit(status)};var _exit=exitJS;var maybeExit=()=>{if(runtimeExited){return}if(!keepRuntimeAlive()){try{_exit(EXITSTATUS)}catch(e){handleException(e)}}};var callUserCallback=func=>{if(runtimeExited||ABORT){return}try{func();maybeExit()}catch(e){handleException(e)}};var _emscripten_get_now=()=>performance.now();var __setitimer_js=(which,timeout_ms)=>{if(timers[which]){clearTimeout(timers[which].id);delete timers[which]}if(!timeout_ms)return 0;var id=setTimeout(()=>{delete timers[which];callUserCallback(()=>__emscripten_timeout(which,_emscripten_get_now()))},timeout_ms);timers[which]={id,timeout_ms};return 0};var __tzset_js=(timezone,daylight,std_name,dst_name)=>{var currentYear=(new Date).getFullYear();var winter=new Date(currentYear,0,1);var summer=new Date(currentYear,6,1);var winterOffset=winter.getTimezoneOffset();var summerOffset=summer.getTimezoneOffset();var stdTimezoneOffset=Math.max(winterOffset,summerOffset);HEAPU32[timezone>>2]=stdTimezoneOffset*60;HEAP32[daylight>>2]=Number(winterOffset!=summerOffset);var extractZone=timezoneOffset=>{var sign=timezoneOffset>=0?"-":"+";var absOffset=Math.abs(timezoneOffset);var hours=String(Math.floor(absOffset/60)).padStart(2,"0");var minutes=String(absOffset%60).padStart(2,"0");return`UTC${sign}${hours}${minutes}`};var winterName=extractZone(winterOffset);var summerName=extractZone(summerOffset);if(summerOffset<winterOffset){stringToUTF8(winterName,std_name,17);stringToUTF8(summerName,dst_name,17)}else{stringToUTF8(winterName,dst_name,17);stringToUTF8(summerName,std_name,17)}};var _emscripten_date_now=()=>Date.now();var nowIsMonotonic=1;var checkWasiClock=clock_id=>clock_id>=0&&clock_id<=3;function _clock_time_get(clk_id,ignored_precision,ptime){ignored_precision=bigintToI53Checked(ignored_precision);if(!checkWasiClock(clk_id)){return 28}var now;if(clk_id===0){now=_emscripten_date_now()}else if(nowIsMonotonic){now=_emscripten_get_now()}else{return 52}var nsec=Math.round(now*1e3*1e3);HEAP64[ptime>>3]=BigInt(nsec);return 0}var runtimeKeepalivePush=()=>{runtimeKeepaliveCounter+=1};var _emscripten_set_main_loop_timing=(mode,value)=>{MainLoop.timingMode=mode;MainLoop.timingValue=value;if(!MainLoop.func){return 1}if(!MainLoop.running){runtimeKeepalivePush();MainLoop.running=true}if(mode==0){MainLoop.scheduler=function MainLoop_scheduler_setTimeout(){var timeUntilNextTick=Math.max(0,MainLoop.tickStartTime+value-_emscripten_get_now())|0;setTimeout(MainLoop.runner,timeUntilNextTick)};MainLoop.method="timeout"}else if(mode==1){MainLoop.scheduler=function MainLoop_scheduler_rAF(){MainLoop.requestAnimationFrame(MainLoop.runner)};MainLoop.method="rAF"}else if(mode==2){if(!MainLoop.setImmediate){if(globalThis.setImmediate){MainLoop.setImmediate=setImmediate}else{var setImmediates=[];var emscriptenMainLoopMessageId="setimmediate";var MainLoop_setImmediate_messageHandler=event=>{if(event.data===emscriptenMainLoopMessageId||event.data.target===emscriptenMainLoopMessageId){event.stopPropagation();setImmediates.shift()()}};addEventListener("message",MainLoop_setImmediate_messageHandler,true);MainLoop.setImmediate=func=>{setImmediates.push(func);if(ENVIRONMENT_IS_WORKER){Module["setImmediates"]??=[];Module["setImmediates"].push(func);postMessage({target:emscriptenMainLoopMessageId})}else postMessage(emscriptenMainLoopMessageId,"*")}}}MainLoop.scheduler=function MainLoop_scheduler_setImmediate(){MainLoop.setImmediate(MainLoop.runner)};MainLoop.method="immediate"}return 0};var runtimeKeepalivePop=()=>{runtimeKeepaliveCounter-=1};var setMainLoop=(iterFunc,fps,simulateInfiniteLoop,arg,noSetTiming)=>{MainLoop.func=iterFunc;MainLoop.arg=arg;var thisMainLoopId=MainLoop.currentlyRunningMainloop;function checkIsRunning(){if(thisMainLoopId<MainLoop.currentlyRunningMainloop){runtimeKeepalivePop();maybeExit();return false}return true}MainLoop.running=false;MainLoop.runner=function MainLoop_runner(){if(ABORT)return;if(MainLoop.queue.length>0){var start=Date.now();var blocker=MainLoop.queue.shift();blocker.func(blocker.arg);if(MainLoop.remainingBlockers){var remaining=MainLoop.remainingBlockers;var next=remaining%1==0?remaining-1:Math.floor(remaining);if(blocker.counted){MainLoop.remainingBlockers=next}else{next=next+.5;MainLoop.remainingBlockers=(8*remaining+next)/9}}MainLoop.updateStatus();if(!checkIsRunning())return;setTimeout(MainLoop.runner,0);return}if(!checkIsRunning())return;MainLoop.currentFrameNumber=MainLoop.currentFrameNumber+1|0;if(MainLoop.timingMode==1&&MainLoop.timingValue>1&&MainLoop.currentFrameNumber%MainLoop.timingValue!=0){MainLoop.scheduler();return}else if(MainLoop.timingMode==0){MainLoop.tickStartTime=_emscripten_get_now()}MainLoop.runIter(iterFunc);if(!checkIsRunning())return;MainLoop.scheduler()};if(!noSetTiming){if(fps>0){_emscripten_set_main_loop_timing(0,1e3/fps)}else{_emscripten_set_main_loop_timing(1,1)}MainLoop.scheduler()}if(simulateInfiniteLoop){throw"unwind"}};var MainLoop={running:false,scheduler:null,method:"",currentlyRunningMainloop:0,func:null,arg:0,timingMode:0,timingValue:0,currentFrameNumber:0,queue:[],preMainLoop:[],postMainLoop:[],pause(){MainLoop.scheduler=null;MainLoop.currentlyRunningMainloop++},resume(){MainLoop.currentlyRunningMainloop++;var timingMode=MainLoop.timingMode;var timingValue=MainLoop.timingValue;var func=MainLoop.func;MainLoop.func=null;setMainLoop(func,0,false,MainLoop.arg,true);_emscripten_set_main_loop_timing(timingMode,timingValue);MainLoop.scheduler()},updateStatus(){if(Module["setStatus"]){var message=Module["statusMessage"]||"Please wait...";var remaining=MainLoop.remainingBlockers??0;var expected=MainLoop.expectedBlockers??0;if(remaining){if(remaining<expected){Module["setStatus"](`{message} ({expected - remaining}/{expected})`)}else{Module["setStatus"](message)}}else{Module["setStatus"]("")}}},init(){Module["preMainLoop"]&&MainLoop.preMainLoop.push(Module["preMainLoop"]);Module["postMainLoop"]&&MainLoop.postMainLoop.push(Module["postMainLoop"])},runIter(func){if(ABORT)return;for(var pre of MainLoop.preMainLoop){if(pre()===false){return}}callUserCallback(func);for(var post of MainLoop.postMainLoop){post()}},nextRAF:0,fakeRequestAnimationFrame(func){var now=Date.now();if(MainLoop.nextRAF===0){MainLoop.nextRAF=now+1e3/60}else{while(now+2>=MainLoop.nextRAF){MainLoop.nextRAF+=1e3/60}}var delay=Math.max(MainLoop.nextRAF-now,0);setTimeout(func,delay)},requestAnimationFrame(func){if(globalThis.requestAnimationFrame){requestAnimationFrame(func)}else{MainLoop.fakeRequestAnimationFrame(func)}}};var _emscripten_cancel_main_loop=()=>{MainLoop.pause();MainLoop.func=null};var _emscripten_force_exit=status=>{__emscripten_runtime_keepalive_clear();_exit(status)};var getHeapMax=()=>2147483648;var _emscripten_get_heap_max=()=>getHeapMax();var alignMemory=(size,alignment)=>Math.ceil(size/alignment)*alignment;var growMemory=size=>{var oldHeapSize=wasmMemory.buffer.byteLength;var pages=(size-oldHeapSize+65535)/65536|0;try{wasmMemory.grow(pages);updateMemoryViews();return 1}catch(e){}};var _emscripten_resize_heap=requestedSize=>{var oldSize=HEAPU8.length;requestedSize>>>=0;var maxHeapSize=getHeapMax();if(requestedSize>maxHeapSize){return false}for(var cutDown=1;cutDown<=4;cutDown*=2){var overGrownHeapSize=oldSize+16777216/cutDown;var newSize=Math.min(maxHeapSize,alignMemory(Math.max(requestedSize,overGrownHeapSize),65536));var replacement=growMemory(newSize);if(replacement){return true}}return false};var maybeCStringToJsString=cString=>cString>2?UTF8ToString(cString):cString;var specialHTMLTargets=[0,typeof document!="undefined"?document:0,typeof window!="undefined"?window:0];var findEventTarget=target=>{target=maybeCStringToJsString(target);var domElement=specialHTMLTargets[target]||(typeof document!="undefined"?document.querySelector(target):null);return domElement};var findCanvasEventTarget=findEventTarget;var _emscripten_set_canvas_element_size=(target,width,height)=>{var canvas=findCanvasEventTarget(target);if(!canvas)return-4;canvas.width=width;canvas.height=height;if(canvas.GLctxObject)GL.resizeOffscreenFramebuffer(canvas.GLctxObject);return 0};var _emscripten_set_main_loop=(func,fps,simulateInfiniteLoop)=>{var iterFunc=getWasmTableEntry(func);setMainLoop(iterFunc,fps,simulateInfiniteLoop)};var GLctx;var webgl_enable_ANGLE_instanced_arrays=ctx=>{var ext=ctx.getExtension("ANGLE_instanced_arrays");if(ext){ctx["vertexAttribDivisor"]=(index,divisor)=>ext["vertexAttribDivisorANGLE"](index,divisor);ctx["drawArraysInstanced"]=(mode,first,count,primcount)=>ext["drawArraysInstancedANGLE"](mode,first,count,primcount);ctx["drawElementsInstanced"]=(mode,count,type,indices,primcount)=>ext["drawElementsInstancedANGLE"](mode,count,type,indices,primcount);return 1}};var webgl_enable_OES_vertex_array_object=ctx=>{var ext=ctx.getExtension("OES_vertex_array_object");if(ext){ctx["createVertexArray"]=()=>ext["createVertexArrayOES"]();ctx["deleteVertexArray"]=vao=>ext["deleteVertexArrayOES"](vao);ctx["bindVertexArray"]=vao=>ext["bindVertexArrayOES"](vao);ctx["isVertexArray"]=vao=>ext["isVertexArrayOES"](vao);return 1}};var webgl_enable_WEBGL_draw_buffers=ctx=>{var ext=ctx.getExtension("WEBGL_draw_buffers");if(ext){ctx["drawBuffers"]=(n,bufs)=>ext["drawBuffersWEBGL"](n,bufs);return 1}};var webgl_enable_WEBGL_draw_instanced_base_vertex_base_instance=ctx=>!!(ctx.dibvbi=ctx.getExtension("WEBGL_draw_instanced_base_vertex_base_instance"));var webgl_enable_WEBGL_multi_draw_instanced_base_vertex_base_instance=ctx=>!!(ctx.mdibvbi=ctx.getExtension("WEBGL_multi_draw_instanced_base_vertex_base_instance"));var webgl_enable_EXT_polygon_offset_clamp=ctx=>!!(ctx.extPolygonOffsetClamp=ctx.getExtension("EXT_polygon_offset_clamp"));var webgl_enable_EXT_clip_control=ctx=>!!(ctx.extClipControl=ctx.getExtension("EXT_clip_control"));var webgl_enable_WEBGL_polygon_mode=ctx=>!!(ctx.webglPolygonMode=ctx.getExtension("WEBGL_polygon_mode"));var webgl_enable_WEBGL_multi_draw=ctx=>!!(ctx.multiDrawWebgl=ctx.getExtension("WEBGL_multi_draw"));var getEmscriptenSupportedExtensions=ctx=>{var supportedExtensions=["ANGLE_instanced_arrays","EXT_blend_minmax","EXT_disjoint_timer_query","EXT_frag_depth","EXT_shader_texture_lod","EXT_sRGB","OES_element_index_uint","OES_fbo_render_mipmap","OES_standard_derivatives","OES_texture_float","OES_texture_half_float","OES_texture_half_float_linear","OES_vertex_array_object","WEBGL_color_buffer_float","WEBGL_depth_texture","WEBGL_draw_buffers","EXT_color_buffer_float","EXT_conservative_depth","EXT_disjoint_timer_query_webgl2","EXT_texture_norm16","NV_shader_noperspective_interpolation","WEBGL_clip_cull_distance","EXT_clip_control","EXT_color_buffer_half_float","EXT_depth_clamp","EXT_float_blend","EXT_polygon_offset_clamp","EXT_texture_compression_bptc","EXT_texture_compression_rgtc","EXT_texture_filter_anisotropic","KHR_parallel_shader_compile","OES_texture_float_linear","WEBGL_blend_func_extended","WEBGL_compressed_texture_astc","WEBGL_compressed_texture_etc","WEBGL_compressed_texture_etc1","WEBGL_compressed_texture_s3tc","WEBGL_compressed_texture_s3tc_srgb","WEBGL_debug_renderer_info","WEBGL_debug_shaders","WEBGL_lose_context","WEBGL_multi_draw","WEBGL_polygon_mode"];return(ctx.getSupportedExtensions()||[]).filter(ext=>supportedExtensions.includes(ext))};var GL={counter:1,buffers:[],programs:[],framebuffers:[],renderbuffers:[],textures:[],shaders:[],vaos:[],contexts:[],offscreenCanvases:{},queries:[],samplers:[],transformFeedbacks:[],syncs:[],stringCache:{},stringiCache:{},unpackAlignment:4,unpackRowLength:0,recordError:errorCode=>{if(!GL.lastError){GL.lastError=errorCode}},getNewId:table=>{var ret=GL.counter++;for(var i=table.length;i<ret;i++){table[i]=null}return ret},genObject:(n,buffers,createFunction,objectTable)=>{for(var i=0;i<n;i++){var buffer=GLctx[createFunction]();var id=buffer&&GL.getNewId(objectTable);if(buffer){buffer.name=id;objectTable[id]=buffer}else{GL.recordError(1282)}HEAP32[buffers+i*4>>2]=id}},getSource:(shader,count,string,length)=>{var source="";for(var i=0;i<count;++i){var len=length?HEAPU32[length+i*4>>2]:undefined;source+=UTF8ToString(HEAPU32[string+i*4>>2],len)}return source},createContext:(canvas,webGLContextAttributes)=>{webGLContextAttributes.depth=false;if(webGLContextAttributes.renderViaOffscreenBackBuffer)webGLContextAttributes["preserveDrawingBuffer"]=true;var ctx=webGLContextAttributes.majorVersion>1?canvas.getContext("webgl2",webGLContextAttributes):canvas.getContext("webgl",webGLContextAttributes);if(!ctx)return 0;canvas.llEngine=true;llFirst(ctx);llWatch(canvas);(function(gl){var ok=new WeakSet,seen=new WeakSet,users=new WeakMap,levels=new WeakMap,draw=null,read=null;var bind=gl.bindFramebuffer,check=gl.checkFramebufferStatus,par=gl.texParameteri,parf=gl.texParameterf;gl.bindFramebuffer=function(target,fb){if(target!==36008)draw=fb||null;if(target!==36009)read=fb||null;return bind.call(gl,target,fb)};gl.checkFramebufferStatus=function(target){var fb=target===36008?read:draw;if(fb&&ok.has(fb))return 36053;var s=check.call(gl,target);if(fb&&s===36053&&seen.has(fb))ok.add(fb);return s};var attached=function(target,tex){var fb=target===36008?read:draw;if(!fb)return;seen.add(fb);ok.delete(fb);if(tex){var u=users.get(tex);if(!u){u=new Set;users.set(tex,u)}u.add(fb)}};var ft=gl.framebufferTexture2D,fl=gl.framebufferTextureLayer,fr=gl.framebufferRenderbuffer;gl.framebufferTexture2D=function(t,a,tt,tex,l){attached(t,tex);return ft.call(gl,t,a,tt,tex,l)};gl.framebufferTextureLayer=function(t,a,tex,l,z){attached(t,tex);return fl.call(gl,t,a,tex,l,z)};gl.framebufferRenderbuffer=function(t,a,rt,rb){attached(t,null);return fr.call(gl,t,a,rt,rb)};["copyTexImage2D","renderbufferStorage","renderbufferStorageMultisample","deleteRenderbuffer"].forEach(function(name){var f=gl[name];if(typeof f!=="function")return;gl[name]=function(){ok=new WeakSet;llSurface(gl,name,arguments);return f.apply(gl,arguments)}});var changed=function(tex){var u=tex&&users.get(tex);if(u)u.forEach(function(fb){ok.delete(fb)})};var held={3553:32873,34067:34068,32879:32874,35866:35869};["texImage2D","texImage3D","texStorage2D","texStorage3D","compressedTexImage2D","compressedTexImage3D"].forEach(function(name){var f=gl[name];if(typeof f!=="function")return;gl[name]=function(t){var b=held[t>=34069&&t<=34074?34067:t],tex=b&&gl.getParameter(b);if(b)changed(tex);else ok=new WeakSet;if(tex)llPicture(gl,tex,name,arguments);return f.apply(gl,arguments)}});var dt=gl.deleteTexture,df=gl.deleteFramebuffer;gl.deleteTexture=function(tex){changed(tex);llGone(tex,"pictures");return dt.call(gl,tex)};gl.deleteFramebuffer=function(fb){if(fb)ok.delete(fb);if(fb&&fb===draw)draw=null;if(fb&&fb===read)read=null;return df.call(gl,fb)};var level=function(t,p,v){var tex=gl.getParameter(held[t]),s=tex&&levels.get(tex);if(!tex){ok=new WeakSet;return}if(!s){s={};levels.set(tex,s)}if(s[p]!==v){s[p]=v;var u=users.get(tex);if(u)u.forEach(function(fb){ok.delete(fb)})}};gl.texParameteri=function(t,p,v){if(p===33084||p===33085)level(t,p,v);return par.call(gl,t,p,v)};gl.texParameterf=function(t,p,v){if(p===33084||p===33085)level(t,p,v);return parf.call(gl,t,p,v)}})(ctx);var handle=GL.registerContext(ctx,webGLContextAttributes);return handle},enableOffscreenFramebufferAttributes:webGLContextAttributes=>{webGLContextAttributes.renderViaOffscreenBackBuffer=true;webGLContextAttributes.preserveDrawingBuffer=true},createOffscreenFramebuffer:context=>{var gl=context.GLctx;var fbo=gl.createFramebuffer();gl.bindFramebuffer(36160,fbo);context.defaultFbo=fbo;context.defaultFboForbidBlitFramebuffer=false;if(gl.getContextAttributes().antialias){context.defaultFboForbidBlitFramebuffer=true}context.defaultColorTarget=gl.createTexture();context.defaultDepthTarget=gl.createRenderbuffer();GL.resizeOffscreenFramebuffer(context);gl.bindTexture(3553,context.defaultColorTarget);gl.texParameteri(3553,10241,9728);gl.texParameteri(3553,10240,9728);gl.texParameteri(3553,10242,33071);gl.texParameteri(3553,10243,33071);gl.texImage2D(3553,0,6408,gl.canvas.width,gl.canvas.height,0,6408,5121,null);gl.framebufferTexture2D(36160,36064,3553,context.defaultColorTarget,0);gl.bindTexture(3553,null);var depthTarget=gl.createRenderbuffer();gl.bindRenderbuffer(36161,context.defaultDepthTarget);gl.renderbufferStorage(36161,33189,gl.canvas.width,gl.canvas.height);gl.framebufferRenderbuffer(36160,36096,36161,context.defaultDepthTarget);gl.bindRenderbuffer(36161,null);var vertices=[-1,-1,-1,1,1,-1,1,1];var vb=gl.createBuffer();gl.bindBuffer(34962,vb);gl.bufferData(34962,new Float32Array(vertices),35044);gl.bindBuffer(34962,null);context.blitVB=vb;var vsCode="attribute vec2 pos;"+"varying lowp vec2 tex;"+"void main() { tex = pos * 0.5 + vec2(0.5,0.5); gl_Position = vec4(pos, 0.0, 1.0); }";var vs=gl.createShader(35633);gl.shaderSource(vs,vsCode);gl.compileShader(vs);var fsCode="varying lowp vec2 tex;"+"uniform sampler2D sampler;"+"void main() { gl_FragColor = texture2D(sampler, tex); }";var fs=gl.createShader(35632);gl.shaderSource(fs,fsCode);gl.compileShader(fs);var blitProgram=gl.createProgram();gl.attachShader(blitProgram,vs);gl.attachShader(blitProgram,fs);gl.linkProgram(blitProgram);context.blitProgram=blitProgram;context.blitPosLoc=gl.getAttribLocation(blitProgram,"pos");gl.useProgram(blitProgram);gl.uniform1i(gl.getUniformLocation(blitProgram,"sampler"),0);gl.useProgram(null);if(gl.createVertexArray){context.defaultVao=gl.createVertexArray();gl.bindVertexArray(context.defaultVao);gl.enableVertexAttribArray(context.blitPosLoc);gl.bindVertexArray(null)}},resizeOffscreenFramebuffer:context=>{var gl=context.GLctx;if(context.defaultColorTarget){var prevTextureBinding=gl.getParameter(32873);gl.bindTexture(3553,context.defaultColorTarget);gl.texImage2D(3553,0,6408,gl.drawingBufferWidth,gl.drawingBufferHeight,0,6408,5121,null);gl.bindTexture(3553,prevTextureBinding)}if(context.defaultDepthTarget){var prevRenderBufferBinding=gl.getParameter(36007);gl.bindRenderbuffer(36161,context.defaultDepthTarget);gl.renderbufferStorage(36161,33189,gl.drawingBufferWidth,gl.drawingBufferHeight);gl.bindRenderbuffer(36161,prevRenderBufferBinding)}},blitOffscreenFramebuffer:context=>{var gl=context.GLctx;var prevScissorTest=gl.getParameter(3089);if(prevScissorTest)gl.disable(3089);var prevFbo=gl.getParameter(36006);if(gl.blitFramebuffer&&!context.defaultFboForbidBlitFramebuffer){gl.bindFramebuffer(36008,context.defaultFbo);gl.bindFramebuffer(36009,null);gl.blitFramebuffer(0,0,gl.canvas.width,gl.canvas.height,0,0,gl.canvas.width,gl.canvas.height,16384,9728)}else{gl.bindFramebuffer(36160,null);var prevProgram=gl.getParameter(35725);gl.useProgram(context.blitProgram);if(!gl.isProgram(prevProgram))prevProgram=null;var prevVB=gl.getParameter(34964);gl.bindBuffer(34962,context.blitVB);var prevActiveTexture=gl.getParameter(34016);gl.activeTexture(33984);var prevTextureBinding=gl.getParameter(32873);gl.bindTexture(3553,context.defaultColorTarget);var prevBlend=gl.getParameter(3042);if(prevBlend)gl.disable(3042);var prevCullFace=gl.getParameter(2884);if(prevCullFace)gl.disable(2884);var prevDepthTest=gl.getParameter(2929);if(prevDepthTest)gl.disable(2929);var prevStencilTest=gl.getParameter(2960);if(prevStencilTest)gl.disable(2960);function draw(){gl.vertexAttribPointer(context.blitPosLoc,2,5126,false,0,0);gl.drawArrays(5,0,4)}if(context.defaultVao){var prevVAO=gl.getParameter(34229);gl.bindVertexArray(context.defaultVao);draw();gl.bindVertexArray(prevVAO)}else{var prevVertexAttribPointer={buffer:gl.getVertexAttrib(context.blitPosLoc,34975),size:gl.getVertexAttrib(context.blitPosLoc,34339),stride:gl.getVertexAttrib(context.blitPosLoc,34340),type:gl.getVertexAttrib(context.blitPosLoc,34341),normalized:gl.getVertexAttrib(context.blitPosLoc,34922),pointer:gl.getVertexAttribOffset(context.blitPosLoc,34373)};var maxVertexAttribs=gl.getParameter(34921);var prevVertexAttribEnables=[];for(var i=0;i<maxVertexAttribs;++i){var prevEnabled=gl.getVertexAttrib(i,34338);var wantEnabled=i==context.blitPosLoc;if(prevEnabled&&!wantEnabled){gl.disableVertexAttribArray(i)}if(!prevEnabled&&wantEnabled){gl.enableVertexAttribArray(i)}prevVertexAttribEnables[i]=prevEnabled}draw();for(var i=0;i<maxVertexAttribs;++i){var prevEnabled=prevVertexAttribEnables[i];var nowEnabled=i==context.blitPosLoc;if(prevEnabled&&!nowEnabled){gl.enableVertexAttribArray(i)}if(!prevEnabled&&nowEnabled){gl.disableVertexAttribArray(i)}}gl.bindBuffer(34962,prevVertexAttribPointer.buffer);gl.vertexAttribPointer(context.blitPosLoc,prevVertexAttribPointer.size,prevVertexAttribPointer.type,prevVertexAttribPointer.normalized,prevVertexAttribPointer.stride,prevVertexAttribPointer.offset)}if(prevStencilTest)gl.enable(2960);if(prevDepthTest)gl.enable(2929);if(prevCullFace)gl.enable(2884);if(prevBlend)gl.enable(3042);gl.bindTexture(3553,prevTextureBinding);gl.activeTexture(prevActiveTexture);gl.bindBuffer(34962,prevVB);gl.useProgram(prevProgram)}gl.bindFramebuffer(36160,prevFbo);if(prevScissorTest)gl.enable(3089)},registerContext:(ctx,webGLContextAttributes)=>{var handle=GL.getNewId(GL.contexts);var context={handle,attributes:webGLContextAttributes,version:webGLContextAttributes.majorVersion,GLctx:ctx};if(ctx.canvas)ctx.canvas.GLctxObject=context;GL.contexts[handle]=context;if(typeof webGLContextAttributes.enableExtensionsByDefault=="undefined"||webGLContextAttributes.enableExtensionsByDefault){GL.initExtensions(context)}if(webGLContextAttributes.renderViaOffscreenBackBuffer)GL.createOffscreenFramebuffer(context);return handle},makeContextCurrent:contextHandle=>{GL.currentContext=GL.contexts[contextHandle];Module["ctx"]=GLctx=GL.currentContext?.GLctx;return!(contextHandle&&!GLctx)},getContext:contextHandle=>GL.contexts[contextHandle],deleteContext:contextHandle=>{if(GL.currentContext===GL.contexts[contextHandle]){GL.currentContext=null}if(typeof JSEvents=="object"){JSEvents.removeAllHandlersOnTarget(GL.contexts[contextHandle].GLctx.canvas)}if(GL.contexts[contextHandle]?.GLctx.canvas){GL.contexts[contextHandle].GLctx.canvas.GLctxObject=undefined}GL.contexts[contextHandle]=null},initExtensions:context=>{context||=GL.currentContext;if(context.initExtensionsDone)return;context.initExtensionsDone=true;var GLctx=context.GLctx;webgl_enable_WEBGL_multi_draw(GLctx);webgl_enable_EXT_polygon_offset_clamp(GLctx);webgl_enable_EXT_clip_control(GLctx);webgl_enable_WEBGL_polygon_mode(GLctx);webgl_enable_ANGLE_instanced_arrays(GLctx);webgl_enable_OES_vertex_array_object(GLctx);webgl_enable_WEBGL_draw_buffers(GLctx);webgl_enable_WEBGL_draw_instanced_base_vertex_base_instance(GLctx);webgl_enable_WEBGL_multi_draw_instanced_base_vertex_base_instance(GLctx);if(context.version>=2){GLctx.disjointTimerQueryExt=GLctx.getExtension("EXT_disjoint_timer_query_webgl2")}if(context.version<2||!GLctx.disjointTimerQueryExt){GLctx.disjointTimerQueryExt=GLctx.getExtension("EXT_disjoint_timer_query")}for(var ext of getEmscriptenSupportedExtensions(GLctx)){if(!ext.includes("lose_context")&&!ext.includes("debug")){GLctx.getExtension(ext)}}}};var _emscripten_webgl_do_commit_frame=()=>{if(!GL.currentContext||!GL.currentContext.GLctx){return-3}if(GL.currentContext.defaultFbo){GL.blitOffscreenFramebuffer(GL.currentContext);return 0}if(!GL.currentContext.attributes.explicitSwapControl){return-3}return 0};var _emscripten_webgl_commit_frame=_emscripten_webgl_do_commit_frame;var webglPowerPreferences=["default","low-power","high-performance"];var _emscripten_webgl_do_create_context=(target,attributes)=>{var attr32=attributes>>2;var powerPreference=HEAP32[attr32+(8>>2)];var contextAttributes={alpha:!!HEAP8[attributes+0],depth:!!HEAP8[attributes+1],stencil:!!HEAP8[attributes+2],antialias:!!HEAP8[attributes+3],premultipliedAlpha:!!HEAP8[attributes+4],preserveDrawingBuffer:!!HEAP8[attributes+5],powerPreference:webglPowerPreferences[powerPreference],failIfMajorPerformanceCaveat:!!HEAP8[attributes+12],majorVersion:HEAP32[attr32+(16>>2)],minorVersion:HEAP32[attr32+(20>>2)],enableExtensionsByDefault:HEAP8[attributes+24],explicitSwapControl:HEAP8[attributes+25],proxyContextToMainThread:HEAP32[attr32+(28>>2)],renderViaOffscreenBackBuffer:HEAP8[attributes+32]};var canvas=findCanvasEventTarget(target);if(!canvas){return 0}var contextHandle=GL.createContext(canvas,contextAttributes);return contextHandle};var _emscripten_webgl_create_context=_emscripten_webgl_do_create_context;var _emscripten_webgl_destroy_context=contextHandle=>{if(GL.currentContext==contextHandle)GL.currentContext=0;GL.deleteContext(contextHandle)};var _emscripten_webgl_enable_extension=(contextHandle,extension)=>{var context=GL.getContext(contextHandle);var extString=UTF8ToString(extension);if(extString.startsWith("GL_"))extString=extString.slice(3);if(extString=="ANGLE_instanced_arrays")webgl_enable_ANGLE_instanced_arrays(GLctx);if(extString=="OES_vertex_array_object")webgl_enable_OES_vertex_array_object(GLctx);if(extString=="WEBGL_draw_buffers")webgl_enable_WEBGL_draw_buffers(GLctx);if(extString=="WEBGL_draw_instanced_base_vertex_base_instance")webgl_enable_WEBGL_draw_instanced_base_vertex_base_instance(GLctx);if(extString=="WEBGL_multi_draw_instanced_base_vertex_base_instance")webgl_enable_WEBGL_multi_draw_instanced_base_vertex_base_instance(GLctx);if(extString=="WEBGL_multi_draw")webgl_enable_WEBGL_multi_draw(GLctx);if(extString=="EXT_polygon_offset_clamp")webgl_enable_EXT_polygon_offset_clamp(GLctx);if(extString=="EXT_clip_control")webgl_enable_EXT_clip_control(GLctx);if(extString=="WEBGL_polygon_mode")webgl_enable_WEBGL_polygon_mode(GLctx);var ext=context.GLctx.getExtension(extString);return!!ext};var stringToNewUTF8=str=>{var size=lengthBytesUTF8(str)+1;var ret=_malloc(size);if(ret)stringToUTF8(str,ret,size);return ret};var _emscripten_webgl_get_supported_extensions=()=>stringToNewUTF8(GLctx.getSupportedExtensions().join(" "));var _emscripten_webgl_make_context_current=contextHandle=>{var success=GL.makeContextCurrent(contextHandle);return success?0:-5};var ENV={};var getExecutableName=()=>thisProgram||"./this.program";var getEnvStrings=()=>{if(!getEnvStrings.strings){var lang=(typeof navigator=="object"&&navigator.language||"C").replace("-","_")+".UTF-8";var env={USER:"web_user",LOGNAME:"web_user",PATH:"/",PWD:"/",HOME:"/home/web_user",LANG:lang,_:getExecutableName()};for(var x in ENV){if(ENV[x]===undefined)delete env[x];else env[x]=ENV[x]}var strings=[];for(var x in env){strings.push(`${x}=${env[x]}`)}getEnvStrings.strings=strings}return getEnvStrings.strings};var _environ_get=(__environ,environ_buf)=>{var bufSize=0;var envp=0;for(var string of getEnvStrings()){var ptr=environ_buf+bufSize;HEAPU32[__environ+envp>>2]=ptr;bufSize+=stringToUTF8(string,ptr,Infinity)+1;envp+=4}return 0};var _environ_sizes_get=(penviron_count,penviron_buf_size)=>{var strings=getEnvStrings();HEAPU32[penviron_count>>2]=strings.length;var bufSize=0;for(var string of strings){bufSize+=lengthBytesUTF8(string)+1}HEAPU32[penviron_buf_size>>2]=bufSize;return 0};function _fd_close(fd){try{var stream=SYSCALLS.getStreamFromFD(fd);FS.close(stream);return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return e.errno}}function _fd_fdstat_get(fd,pbuf){try{var rightsBase=0;var rightsInheriting=0;var flags=0;{var stream=SYSCALLS.getStreamFromFD(fd);var type=stream.tty?2:FS.isDir(stream.mode)?3:FS.isLink(stream.mode)?7:4}HEAP8[pbuf]=type;HEAP16[pbuf+2>>1]=flags;HEAP64[pbuf+8>>3]=BigInt(rightsBase);HEAP64[pbuf+16>>3]=BigInt(rightsInheriting);return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return e.errno}}var doReadv=(stream,iov,iovcnt,offset)=>{var ret=0;for(var i=0;i<iovcnt;i++){var ptr=HEAPU32[iov>>2];var len=HEAPU32[iov+4>>2];iov+=8;var curr=FS.read(stream,HEAP8,ptr,len,offset);if(curr<0)return-1;ret+=curr;if(curr<len)break;if(typeof offset!="undefined"){offset+=curr}}return ret};function _fd_read(fd,iov,iovcnt,pnum){try{var stream=SYSCALLS.getStreamFromFD(fd);var num=doReadv(stream,iov,iovcnt);HEAPU32[pnum>>2]=num;return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return e.errno}}function _fd_seek(fd,offset,whence,newOffset){offset=bigintToI53Checked(offset);try{if(isNaN(offset))return 61;var stream=SYSCALLS.getStreamFromFD(fd);FS.llseek(stream,offset,whence);HEAP64[newOffset>>3]=BigInt(stream.position);if(stream.getdents&&offset===0&&whence===0)stream.getdents=null;return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return e.errno}}var doWritev=(stream,iov,iovcnt,offset)=>{var ret=0;for(var i=0;i<iovcnt;i++){var ptr=HEAPU32[iov>>2];var len=HEAPU32[iov+4>>2];iov+=8;var curr=FS.write(stream,HEAP8,ptr,len,offset);if(curr<0)return-1;ret+=curr;if(curr<len){break}if(typeof offset!="undefined"){offset+=curr}}return ret};function _fd_write(fd,iov,iovcnt,pnum){try{var stream=SYSCALLS.getStreamFromFD(fd);var num=doWritev(stream,iov,iovcnt);HEAPU32[pnum>>2]=num;return 0}catch(e){if(typeof FS=="undefined"||!(e.name==="ErrnoError"))throw e;return e.errno}}var _emscripten_glActiveTexture=x0=>GLctx.activeTexture(x0);var _glActiveTexture=_emscripten_glActiveTexture;var _emscripten_glAttachShader=(program,shader)=>{var one=GL.programs[program];(one.llShaders||(one.llShaders=[])).push(GL.shaders[shader]);GLctx.attachShader(one,GL.shaders[shader])};var _glAttachShader=_emscripten_glAttachShader;var _emscripten_glBeginTransformFeedback=x0=>GLctx.beginTransformFeedback(x0);var _glBeginTransformFeedback=_emscripten_glBeginTransformFeedback;var _emscripten_glBindBuffer=(target,buffer)=>{if(target==35051){GLctx.currentPixelPackBufferBinding=buffer}else if(target==35052){GLctx.currentPixelUnpackBufferBinding=buffer}GLctx.bindBuffer(target,GL.buffers[buffer])};var _glBindBuffer=_emscripten_glBindBuffer;var _emscripten_glBindBufferBase=(target,index,buffer)=>{GLctx.bindBufferBase(target,index,GL.buffers[buffer])};var _glBindBufferBase=_emscripten_glBindBufferBase;var _emscripten_glBindBufferRange=(target,index,buffer,offset,ptrsize)=>{GLctx.bindBufferRange(target,index,GL.buffers[buffer],offset,ptrsize)};var _glBindBufferRange=_emscripten_glBindBufferRange;var _emscripten_glBindFramebuffer=(target,framebuffer)=>{GLctx.bindFramebuffer(target,framebuffer?GL.framebuffers[framebuffer]:GL.currentContext.defaultFbo)};var _glBindFramebuffer=_emscripten_glBindFramebuffer;var _emscripten_glBindRenderbuffer=(target,renderbuffer)=>{GLctx.bindRenderbuffer(target,GL.renderbuffers[renderbuffer])};var _glBindRenderbuffer=_emscripten_glBindRenderbuffer;var _emscripten_glBindTexture=(target,texture)=>{GLctx.bindTexture(target,GL.textures[texture])};var _glBindTexture=_emscripten_glBindTexture;var _emscripten_glBindVertexArray=vao=>{GLctx.bindVertexArray(GL.vaos[vao])};var _glBindVertexArray=_emscripten_glBindVertexArray;var _emscripten_glBlendColor=(x0,x1,x2,x3)=>GLctx.blendColor(x0,x1,x2,x3);var _glBlendColor=_emscripten_glBlendColor;var _emscripten_glBlendEquation=x0=>GLctx.blendEquation(x0);var _glBlendEquation=_emscripten_glBlendEquation;var _emscripten_glBlendFunc=(x0,x1)=>GLctx.blendFunc(x0,x1);var _glBlendFunc=_emscripten_glBlendFunc;var _emscripten_glBlendFuncSeparate=(x0,x1,x2,x3)=>GLctx.blendFuncSeparate(x0,x1,x2,x3);var _glBlendFuncSeparate=_emscripten_glBlendFuncSeparate;var _emscripten_glBlitFramebuffer=(x0,x1,x2,x3,x4,x5,x6,x7,x8,x9)=>GLctx.blitFramebuffer(x0,x1,x2,x3,x4,x5,x6,x7,x8,x9);var _glBlitFramebuffer=_emscripten_glBlitFramebuffer;var _emscripten_glBufferData=(target,size,data,usage)=>{llHold(GLctx,target,size);if(GL.currentContext.version>=2){if(data&&size){GLctx.bufferData(target,HEAPU8,usage,data,size)}else{GLctx.bufferData(target,size,usage)}return}GLctx.bufferData(target,data?HEAPU8.subarray(data,data+size):size,usage)};var _glBufferData=_emscripten_glBufferData;var _emscripten_glBufferSubData=(target,offset,size,data)=>{if(GL.currentContext.version>=2){size&&GLctx.bufferSubData(target,offset,HEAPU8,data,size);return}GLctx.bufferSubData(target,offset,HEAPU8.subarray(data,data+size))};var _glBufferSubData=_emscripten_glBufferSubData;var _emscripten_glCheckFramebufferStatus=x0=>GLctx.checkFramebufferStatus(x0);var _glCheckFramebufferStatus=_emscripten_glCheckFramebufferStatus;var _emscripten_glClear=x0=>GLctx.clear(x0);var _glClear=_emscripten_glClear;var _emscripten_glClearBufferfv=(buffer,drawbuffer,value)=>{GLctx.clearBufferfv(buffer,drawbuffer,HEAPF32,value>>2)};var _glClearBufferfv=_emscripten_glClearBufferfv;var _emscripten_glClearColor=(x0,x1,x2,x3)=>GLctx.clearColor(x0,x1,x2,x3);var _glClearColor=_emscripten_glClearColor;var _emscripten_glClearDepthf=x0=>GLctx.clearDepth(x0);var _glClearDepthf=_emscripten_glClearDepthf;var _emscripten_glClearStencil=x0=>GLctx.clearStencil(x0);var _glClearStencil=_emscripten_glClearStencil;var _emscripten_glColorMask=(red,green,blue,alpha)=>{GLctx.colorMask(!!red,!!green,!!blue,!!alpha)};var _glColorMask=_emscripten_glColorMask;var _emscripten_glCompileShader=shader=>{if(GL.shaders[shader].llKnown)return;GLctx.compileShader(GL.shaders[shader])};var _glCompileShader=_emscripten_glCompileShader;var _emscripten_glCompressedTexImage2D=(target,level,internalFormat,width,height,border,imageSize,data)=>{if(GL.currentContext.version>=2){if(GLctx.currentPixelUnpackBufferBinding||!imageSize){GLctx.compressedTexImage2D(target,level,internalFormat,width,height,border,imageSize,data);return}GLctx.compressedTexImage2D(target,level,internalFormat,width,height,border,HEAPU8,data,imageSize);return}GLctx.compressedTexImage2D(target,level,internalFormat,width,height,border,HEAPU8.subarray(data,data+imageSize))};var _glCompressedTexImage2D=_emscripten_glCompressedTexImage2D;var _emscripten_glCompressedTexImage3D=(target,level,internalFormat,width,height,depth,border,imageSize,data)=>{if(GLctx.currentPixelUnpackBufferBinding){GLctx.compressedTexImage3D(target,level,internalFormat,width,height,depth,border,imageSize,data)}else{GLctx.compressedTexImage3D(target,level,internalFormat,width,height,depth,border,HEAPU8,data,imageSize)}};var _glCompressedTexImage3D=_emscripten_glCompressedTexImage3D;var _emscripten_glCompressedTexSubImage3D=(target,level,xoffset,yoffset,zoffset,width,height,depth,format,imageSize,data)=>{if(GLctx.currentPixelUnpackBufferBinding){GLctx.compressedTexSubImage3D(target,level,xoffset,yoffset,zoffset,width,height,depth,format,imageSize,data)}else{GLctx.compressedTexSubImage3D(target,level,xoffset,yoffset,zoffset,width,height,depth,format,HEAPU8,data,imageSize)}};var _glCompressedTexSubImage3D=_emscripten_glCompressedTexSubImage3D;var _emscripten_glCopyBufferSubData=(x0,x1,x2,x3,x4)=>GLctx.copyBufferSubData(x0,x1,x2,x3,x4);var _glCopyBufferSubData=_emscripten_glCopyBufferSubData;var _emscripten_glCreateProgram=()=>{var id=GL.getNewId(GL.programs);var program=GLctx.createProgram();program.name=id;program.maxUniformLength=program.maxAttributeLength=program.maxUniformBlockNameLength=0;program.uniformIdCounter=1;GL.programs[id]=program;return id};var _glCreateProgram=_emscripten_glCreateProgram;var _emscripten_glCreateShader=shaderType=>{var id=GL.getNewId(GL.shaders);GL.shaders[id]=GLctx.createShader(shaderType);return id};var _glCreateShader=_emscripten_glCreateShader;var _emscripten_glCullFace=x0=>GLctx.cullFace(x0);var _glCullFace=_emscripten_glCullFace;var _emscripten_glDeleteBuffers=(n,buffers)=>{for(var i=0;i<n;i++){var id=HEAP32[buffers+i*4>>2];var buffer=GL.buffers[id];if(!buffer)continue;llGone(buffer,"buffers");GLctx.deleteBuffer(buffer);buffer.name=0;GL.buffers[id]=null;if(id==GLctx.currentPixelPackBufferBinding)GLctx.currentPixelPackBufferBinding=0;if(id==GLctx.currentPixelUnpackBufferBinding)GLctx.currentPixelUnpackBufferBinding=0}};var _glDeleteBuffers=_emscripten_glDeleteBuffers;var _emscripten_glDeleteFramebuffers=(n,framebuffers)=>{for(var i=0;i<n;++i){var id=HEAP32[framebuffers+i*4>>2];var framebuffer=GL.framebuffers[id];if(!framebuffer)continue;GLctx.deleteFramebuffer(framebuffer);framebuffer.name=0;GL.framebuffers[id]=null}};var _glDeleteFramebuffers=_emscripten_glDeleteFramebuffers;var _emscripten_glDeleteProgram=id=>{if(!id)return;var program=GL.programs[id];if(!program){GL.recordError(1281);return}GLctx.deleteProgram(program);program.name=0;GL.programs[id]=null};var _glDeleteProgram=_emscripten_glDeleteProgram;var _emscripten_glDeleteQueries=(n,ids)=>{for(var i=0;i<n;i++){var id=HEAP32[ids+i*4>>2];var query=GL.queries[id];if(!query)continue;GLctx.deleteQuery(query);GL.queries[id]=null}};var _glDeleteQueries=_emscripten_glDeleteQueries;var _emscripten_glDeleteRenderbuffers=(n,renderbuffers)=>{for(var i=0;i<n;i++){var id=HEAP32[renderbuffers+i*4>>2];var renderbuffer=GL.renderbuffers[id];if(!renderbuffer)continue;GLctx.deleteRenderbuffer(renderbuffer);renderbuffer.name=0;GL.renderbuffers[id]=null}};var _glDeleteRenderbuffers=_emscripten_glDeleteRenderbuffers;var _emscripten_glDeleteShader=id=>{if(!id)return;var shader=GL.shaders[id];if(!shader){GL.recordError(1281);return}GLctx.deleteShader(shader);GL.shaders[id]=null};var _glDeleteShader=_emscripten_glDeleteShader;var _emscripten_glDeleteSync=id=>{if(!id)return;var sync=GL.syncs[id];if(!sync){GL.recordError(1281);return}GLctx.deleteSync(sync);sync.name=0;GL.syncs[id]=null};var _glDeleteSync=_emscripten_glDeleteSync;var _emscripten_glDeleteTextures=(n,textures)=>{for(var i=0;i<n;i++){var id=HEAP32[textures+i*4>>2];var texture=GL.textures[id];if(!texture)continue;GLctx.deleteTexture(texture);texture.name=0;GL.textures[id]=null}};var _glDeleteTextures=_emscripten_glDeleteTextures;var _emscripten_glDeleteVertexArrays=(n,vaos)=>{for(var i=0;i<n;i++){var id=HEAP32[vaos+i*4>>2];GLctx.deleteVertexArray(GL.vaos[id]);GL.vaos[id]=null}};var _glDeleteVertexArrays=_emscripten_glDeleteVertexArrays;var _emscripten_glDepthFunc=x0=>GLctx.depthFunc(x0);var _glDepthFunc=_emscripten_glDepthFunc;var _emscripten_glDepthMask=flag=>{GLctx.depthMask(!!flag)};var _glDepthMask=_emscripten_glDepthMask;var _emscripten_glDisable=x0=>GLctx.disable(x0);var _glDisable=_emscripten_glDisable;var _emscripten_glDisableVertexAttribArray=index=>{GLctx.disableVertexAttribArray(index)};var _glDisableVertexAttribArray=_emscripten_glDisableVertexAttribArray;var _emscripten_glDrawArrays=(mode,first,count)=>{GLctx.drawArrays(mode,first,count)};var _glDrawArrays=_emscripten_glDrawArrays;var _emscripten_glDrawArraysInstanced=(mode,first,count,primcount)=>{GLctx.drawArraysInstanced(mode,first,count,primcount)};var _glDrawArraysInstanced=_emscripten_glDrawArraysInstanced;var tempFixedLengthArray=[];var _emscripten_glDrawBuffers=(n,bufs)=>{var bufArray=tempFixedLengthArray[n];for(var i=0;i<n;i++){bufArray[i]=HEAP32[bufs+i*4>>2]}GLctx.drawBuffers(bufArray)};var _glDrawBuffers=_emscripten_glDrawBuffers;var _emscripten_glDrawElements=(mode,count,type,indices)=>{GLctx.drawElements(mode,count,type,indices)};var _glDrawElements=_emscripten_glDrawElements;var _emscripten_glDrawElementsInstanced=(mode,count,type,indices,primcount)=>{GLctx.drawElementsInstanced(mode,count,type,indices,primcount)};var _glDrawElementsInstanced=_emscripten_glDrawElementsInstanced;var _emscripten_glEnable=x0=>GLctx.enable(x0);var _glEnable=_emscripten_glEnable;var _emscripten_glEnableVertexAttribArray=index=>{GLctx.enableVertexAttribArray(index)};var _glEnableVertexAttribArray=_emscripten_glEnableVertexAttribArray;var _emscripten_glEndTransformFeedback=()=>GLctx.endTransformFeedback();var _glEndTransformFeedback=_emscripten_glEndTransformFeedback;var _emscripten_glFenceSync=(condition,flags)=>{var sync=GLctx.fenceSync(condition,flags);if(sync){var id=GL.getNewId(GL.syncs);sync.name=id;GL.syncs[id]=sync;return id}return 0};var _glFenceSync=_emscripten_glFenceSync;var _emscripten_glFinish=()=>GLctx.finish();var _glFinish=_emscripten_glFinish;var _emscripten_glFramebufferRenderbuffer=(target,attachment,renderbuffertarget,renderbuffer)=>{GLctx.framebufferRenderbuffer(target,attachment,renderbuffertarget,GL.renderbuffers[renderbuffer])};var _glFramebufferRenderbuffer=_emscripten_glFramebufferRenderbuffer;var _emscripten_glFramebufferTexture2D=(target,attachment,textarget,texture,level)=>{GLctx.framebufferTexture2D(target,attachment,textarget,GL.textures[texture],level)};var _glFramebufferTexture2D=_emscripten_glFramebufferTexture2D;var _emscripten_glFramebufferTextureLayer=(target,attachment,texture,level,layer)=>{GLctx.framebufferTextureLayer(target,attachment,GL.textures[texture],level,layer)};var _glFramebufferTextureLayer=_emscripten_glFramebufferTextureLayer;var _emscripten_glFrontFace=x0=>GLctx.frontFace(x0);var _glFrontFace=_emscripten_glFrontFace;var _emscripten_glGenBuffers=(n,buffers)=>{GL.genObject(n,buffers,"createBuffer",GL.buffers)};var _glGenBuffers=_emscripten_glGenBuffers;var _emscripten_glGenFramebuffers=(n,ids)=>{GL.genObject(n,ids,"createFramebuffer",GL.framebuffers)};var _glGenFramebuffers=_emscripten_glGenFramebuffers;var _emscripten_glGenQueries=(n,ids)=>{GL.genObject(n,ids,"createQuery",GL.queries)};var _glGenQueries=_emscripten_glGenQueries;var _emscripten_glGenRenderbuffers=(n,renderbuffers)=>{GL.genObject(n,renderbuffers,"createRenderbuffer",GL.renderbuffers)};var _glGenRenderbuffers=_emscripten_glGenRenderbuffers;var _emscripten_glGenTextures=(n,textures)=>{GL.genObject(n,textures,"createTexture",GL.textures)};var _glGenTextures=_emscripten_glGenTextures;var _emscripten_glGenVertexArrays=(n,arrays)=>{GL.genObject(n,arrays,"createVertexArray",GL.vaos)};var _glGenVertexArrays=_emscripten_glGenVertexArrays;var _emscripten_glGenerateMipmap=x0=>GLctx.generateMipmap(x0);var _glGenerateMipmap=_emscripten_glGenerateMipmap;var writeI53ToI64=(ptr,num)=>{HEAPU32[ptr>>2]=num;var lower=HEAPU32[ptr>>2];HEAPU32[ptr+4>>2]=(num-lower)/4294967296};var webglGetExtensions=()=>{var exts=getEmscriptenSupportedExtensions(GLctx);exts=exts.concat(exts.map(e=>"GL_"+e));return exts};var emscriptenWebGLGet=(name_,p,type)=>{if(!p){GL.recordError(1281);return}var ret=undefined;switch(name_){case 36346:ret=1;break;case 36344:if(type!=0&&type!=1){GL.recordError(1280)}return;case 34814:case 36345:ret=0;break;case 34466:var formats=GLctx.getParameter(34467);ret=formats?formats.length:0;break;case 33309:if(GL.currentContext.version<2){GL.recordError(1282);return}ret=webglGetExtensions().length;break;case 33307:case 33308:if(GL.currentContext.version<2){GL.recordError(1280);return}ret=name_==33307?3:0;break}if(ret===undefined){var result=GLctx.getParameter(name_);switch(typeof result){case"number":ret=result;break;case"boolean":ret=result?1:0;break;case"string":GL.recordError(1280);return;case"object":if(result===null){switch(name_){case 34964:case 35725:case 34965:case 36006:case 36007:case 32873:case 34229:case 36662:case 36663:case 35053:case 35055:case 36010:case 35097:case 35869:case 32874:case 36389:case 35983:case 35368:case 34068:{ret=0;break}default:{GL.recordError(1280);return}}}else if(result instanceof Float32Array||result instanceof Uint32Array||result instanceof Int32Array||result instanceof Array){for(var i=0;i<result.length;++i){switch(type){case 0:HEAP32[p+i*4>>2]=result[i];break;case 2:HEAPF32[p+i*4>>2]=result[i];break;case 4:HEAP8[p+i]=result[i]?1:0;break}}return}else{try{ret=result.name|0}catch(e){GL.recordError(1280);err(`GL_INVALID_ENUM in glGet${type}v: Unknown object returned from WebGL getParameter(${name_})! (error: ${e})`);return}}break;default:GL.recordError(1280);err(`GL_INVALID_ENUM in glGet${type}v: Native code calling glGet${type}v(${name_}) and it returns ${result} of type ${typeof result}!`);return}}switch(type){case 1:writeI53ToI64(p,ret);break;case 0:HEAP32[p>>2]=ret;break;case 2:HEAPF32[p>>2]=ret;break;case 4:HEAP8[p]=ret?1:0;break}};var _emscripten_glGetFloatv=(name_,p)=>emscriptenWebGLGet(name_,p,2);var _glGetFloatv=_emscripten_glGetFloatv;var _emscripten_glGetInteger64v=(name_,p)=>{emscriptenWebGLGet(name_,p,1)};var _glGetInteger64v=_emscripten_glGetInteger64v;var _emscripten_glGetIntegerv=(name_,p)=>emscriptenWebGLGet(name_,p,0);var _glGetIntegerv=_emscripten_glGetIntegerv;var _emscripten_glGetProgramInfoLog=(program,maxLength,length,infoLog)=>{var log=GLctx.getProgramInfoLog(GL.programs[program]);if(log===null)log="(unknown error)";var numBytesWrittenExclNull=maxLength>0&&infoLog?stringToUTF8(log,infoLog,maxLength):0;if(length)HEAP32[length>>2]=numBytesWrittenExclNull};var _glGetProgramInfoLog=_emscripten_glGetProgramInfoLog;var _emscripten_glGetProgramiv=(program,pname,p)=>{if(!p){GL.recordError(1281);return}if(program>=GL.counter){GL.recordError(1281);return}program=GL.programs[program];if(pname==35716){var log=GLctx.getProgramInfoLog(program);if(log===null)log="(unknown error)";HEAP32[p>>2]=log.length+1}else if(pname==35719){if(!program.maxUniformLength){var numActiveUniforms=GLctx.getProgramParameter(program,35718);for(var i=0;i<numActiveUniforms;++i){program.maxUniformLength=Math.max(program.maxUniformLength,GLctx.getActiveUniform(program,i).name.length+1)}}HEAP32[p>>2]=program.maxUniformLength}else if(pname==35722){if(!program.maxAttributeLength){var numActiveAttributes=GLctx.getProgramParameter(program,35721);for(var i=0;i<numActiveAttributes;++i){program.maxAttributeLength=Math.max(program.maxAttributeLength,GLctx.getActiveAttrib(program,i).name.length+1)}}HEAP32[p>>2]=program.maxAttributeLength}else if(pname==35381){if(!program.maxUniformBlockNameLength){var numActiveUniformBlocks=GLctx.getProgramParameter(program,35382);for(var i=0;i<numActiveUniformBlocks;++i){program.maxUniformBlockNameLength=Math.max(program.maxUniformBlockNameLength,GLctx.getActiveUniformBlockName(program,i).length+1)}}HEAP32[p>>2]=program.maxUniformBlockNameLength}else if(pname==35714&&program.llLater){HEAP32[p>>2]=1}else{HEAP32[p>>2]=GLctx.getProgramParameter(program,pname);if(pname==35714&&!program.llTaken)llLoose(GLctx,program,true)}};var _glGetProgramiv=_emscripten_glGetProgramiv;var _emscripten_glGetShaderInfoLog=(shader,maxLength,length,infoLog)=>{var log=GLctx.getShaderInfoLog(GL.shaders[shader]);if(log===null)log="(unknown error)";var numBytesWrittenExclNull=maxLength>0&&infoLog?stringToUTF8(log,infoLog,maxLength):0;if(length)HEAP32[length>>2]=numBytesWrittenExclNull};var _glGetShaderInfoLog=_emscripten_glGetShaderInfoLog;var _emscripten_glGetShaderiv=(shader,pname,p)=>{if(!p){GL.recordError(1281);return}if(pname==35716){var log=GLctx.getShaderInfoLog(GL.shaders[shader]);if(log===null)log="(unknown error)";var logLength=log?log.length+1:0;HEAP32[p>>2]=logLength}else if(pname==35720){var source=GLctx.getShaderSource(GL.shaders[shader]);var sourceLength=source?source.length+1:0;HEAP32[p>>2]=sourceLength}else if(pname==35713&&GL.shaders[shader].llKnown){HEAP32[p>>2]=1}else{HEAP32[p>>2]=GLctx.getShaderParameter(GL.shaders[shader],pname)}};var _glGetShaderiv=_emscripten_glGetShaderiv;var _emscripten_glGetString=name_=>{var ret=GL.stringCache[name_];if(!ret){switch(name_){case 7939:ret=stringToNewUTF8(webglGetExtensions().join(" "));break;case 7936:case 7937:case 37445:case 37446:var s=GLctx.getParameter(name_);if(!s){GL.recordError(1280)}ret=s?stringToNewUTF8(s):0;break;case 7938:var webGLVersion=GLctx.getParameter(7938);var glVersion=`OpenGL ES 2.0 (${webGLVersion})`;if(GL.currentContext.version>=2)glVersion=`OpenGL ES 3.0 (${webGLVersion})`;ret=stringToNewUTF8(glVersion);break;case 35724:var glslVersion=GLctx.getParameter(35724);var ver_re=/^WebGL GLSL ES ([0-9]\.[0-9][0-9]?)(?:$| .*)/;var ver_num=glslVersion.match(ver_re);if(ver_num!==null){if(ver_num[1].length==3)ver_num[1]=ver_num[1]+"0";glslVersion=`OpenGL ES GLSL ES ${ver_num[1]} (${glslVersion})`}ret=stringToNewUTF8(glslVersion);break;default:GL.recordError(1280)}GL.stringCache[name_]=ret}return ret};var _glGetString=_emscripten_glGetString;var _emscripten_glGetSynciv=(sync,pname,bufSize,length,values)=>{if(bufSize<0){GL.recordError(1281);return}if(!values){GL.recordError(1281);return}var ret=GLctx.getSyncParameter(GL.syncs[sync],pname);if(ret!==null){HEAP32[values>>2]=ret;if(length)HEAP32[length>>2]=1}};var _glGetSynciv=_emscripten_glGetSynciv;var _emscripten_glGetUniformBlockIndex=(program,uniformBlockName)=>{var one=GL.programs[program],name=UTF8ToString(uniformBlockName);return one.llLater?one.llLater.blocks.push(name)-1:GLctx.getUniformBlockIndex(one,name)};var _glGetUniformBlockIndex=_emscripten_glGetUniformBlockIndex;var jstoi_q=str=>parseInt(str);var webglGetLeftBracePos=name=>name.slice(-1)=="]"&&name.lastIndexOf("[");var webglPrepareUniformLocationsBeforeFirstUse=program=>{var uniformLocsById=program.uniformLocsById,uniformSizeAndIdsByName=program.uniformSizeAndIdsByName,i,j;if(!uniformLocsById){program.uniformLocsById=uniformLocsById={};program.uniformArrayNamesById={};var numActiveUniforms=GLctx.getProgramParameter(program,35718);for(i=0;i<numActiveUniforms;++i){var u=GLctx.getActiveUniform(program,i);var nm=u.name;var sz=u.size;var lb=webglGetLeftBracePos(nm);var arrayName=lb>0?nm.slice(0,lb):nm;var id=program.uniformIdCounter;program.uniformIdCounter+=sz;uniformSizeAndIdsByName[arrayName]=[sz,id];for(j=0;j<sz;++j){uniformLocsById[id]=j;program.uniformArrayNamesById[id++]=arrayName}}}};var _emscripten_glGetUniformLocation=(program,name)=>{name=UTF8ToString(name);if(program=GL.programs[program]){if(program.llLater){return program.llLater.names.push(name)}webglPrepareUniformLocationsBeforeFirstUse(program);var uniformLocsById=program.uniformLocsById;var arrayIndex=0;var uniformBaseName=name;var leftBrace=webglGetLeftBracePos(name);if(leftBrace>0){arrayIndex=jstoi_q(name.slice(leftBrace+1))>>>0;uniformBaseName=name.slice(0,leftBrace)}var sizeAndId=program.uniformSizeAndIdsByName[uniformBaseName];if(sizeAndId&&arrayIndex<sizeAndId[0]){arrayIndex+=sizeAndId[1];if(uniformLocsById[arrayIndex]=uniformLocsById[arrayIndex]||GLctx.getUniformLocation(program,name)){return arrayIndex}}}else{GL.recordError(1281)}return-1};var _glGetUniformLocation=_emscripten_glGetUniformLocation;var _emscripten_glLinkProgram=program=>{var number=program;program=GL.programs[program];var ready=window.llPrograms&&window.llPrograms.take(GLctx,program);if(ready===program){return}if(ready){ready.name=number;ready.maxUniformLength=ready.maxAttributeLength=ready.maxUniformBlockNameLength=0;ready.uniformIdCounter=1;GLctx.deleteProgram(program);GL.programs[number]=program=ready}else GLctx.linkProgram(program);program.uniformLocsById=0;program.uniformSizeAndIdsByName={}};var _glLinkProgram=_emscripten_glLinkProgram;var _emscripten_glPixelStorei=(pname,param)=>{if(pname==3317){GL.unpackAlignment=param}else if(pname==3314){GL.unpackRowLength=param}GLctx.pixelStorei(pname,param)};var _glPixelStorei=_emscripten_glPixelStorei;var _emscripten_glReadBuffer=x0=>GLctx.readBuffer(x0);var _glReadBuffer=_emscripten_glReadBuffer;var computeUnpackAlignedImageSize=(width,height,sizePerPixel)=>{function roundedToNextMultipleOf(x,y){return x+y-1&-y}var plainRowSize=(GL.unpackRowLength||width)*sizePerPixel;var alignedRowSize=roundedToNextMultipleOf(plainRowSize,GL.unpackAlignment);return height*alignedRowSize};var colorChannelsInGlTextureFormat=format=>{var colorChannels={5:3,6:4,8:2,29502:3,29504:4,26917:2,26918:2,29846:3,29847:4};return colorChannels[format-6402]||1};var heapObjectForWebGLType=type=>{type-=5120;if(type==0)return HEAP8;if(type==1)return HEAPU8;if(type==2)return HEAP16;if(type==4)return HEAP32;if(type==6)return HEAPF32;if(type==5||type==28922||type==28520||type==30779||type==30782)return HEAPU32;return HEAPU16};var toTypedArrayIndex=(pointer,heap)=>pointer>>>31-Math.clz32(heap.BYTES_PER_ELEMENT);var emscriptenWebGLGetTexPixelData=(type,format,width,height,pixels,internalFormat)=>{var heap=heapObjectForWebGLType(type);var sizePerPixel=colorChannelsInGlTextureFormat(format)*heap.BYTES_PER_ELEMENT;var bytes=computeUnpackAlignedImageSize(width,height,sizePerPixel);return heap.subarray(toTypedArrayIndex(pixels,heap),toTypedArrayIndex(pixels+bytes,heap))};var _emscripten_glReadPixels=(x,y,width,height,format,type,pixels)=>{if(GL.currentContext.version>=2){if(GLctx.currentPixelPackBufferBinding){GLctx.readPixels(x,y,width,height,format,type,pixels);return}var heap=heapObjectForWebGLType(type);var target=toTypedArrayIndex(pixels,heap);GLctx.readPixels(x,y,width,height,format,type,heap,target);return}var pixelData=emscriptenWebGLGetTexPixelData(type,format,width,height,pixels,format);if(!pixelData){GL.recordError(1280);return}GLctx.readPixels(x,y,width,height,format,type,pixelData)};var _glReadPixels=_emscripten_glReadPixels;var _emscripten_glRenderbufferStorage=(x0,x1,x2,x3)=>GLctx.renderbufferStorage(x0,x1,x2,x3);var _glRenderbufferStorage=_emscripten_glRenderbufferStorage;var _emscripten_glRenderbufferStorageMultisample=(x0,x1,x2,x3,x4)=>GLctx.renderbufferStorageMultisample(x0,x1,x2,x3,x4);var _glRenderbufferStorageMultisample=_emscripten_glRenderbufferStorageMultisample;var _emscripten_glScissor=(x0,x1,x2,x3)=>GLctx.scissor(x0,x1,x2,x3);var _glScissor=_emscripten_glScissor;var _emscripten_glShaderSource=(shader,count,string,length)=>{var source=GL.getSource(shader,count,string,length);if(window.llPrograms&&window.llPrograms.known(GL.shaders[shader],source))return;GLctx.shaderSource(GL.shaders[shader],source)};var _glShaderSource=_emscripten_glShaderSource;var _emscripten_glStencilFunc=(x0,x1,x2)=>GLctx.stencilFunc(x0,x1,x2);var _glStencilFunc=_emscripten_glStencilFunc;var _emscripten_glStencilMask=x0=>GLctx.stencilMask(x0);var _glStencilMask=_emscripten_glStencilMask;var _emscripten_glStencilOp=(x0,x1,x2)=>GLctx.stencilOp(x0,x1,x2);var _glStencilOp=_emscripten_glStencilOp;var _emscripten_glTexImage2D=(target,level,internalFormat,width,height,border,format,type,pixels)=>{if(GL.currentContext.version>=2){if(GLctx.currentPixelUnpackBufferBinding){GLctx.texImage2D(target,level,internalFormat,width,height,border,format,type,pixels);return}if(pixels){var heap=heapObjectForWebGLType(type);var index=toTypedArrayIndex(pixels,heap);GLctx.texImage2D(target,level,internalFormat,width,height,border,format,type,heap,index);return}}var pixelData=pixels?emscriptenWebGLGetTexPixelData(type,format,width,height,pixels,internalFormat):null;GLctx.texImage2D(target,level,internalFormat,width,height,border,format,type,pixelData)};var _glTexImage2D=_emscripten_glTexImage2D;var _emscripten_glTexImage3D=(target,level,internalFormat,width,height,depth,border,format,type,pixels)=>{if(GLctx.currentPixelUnpackBufferBinding){GLctx.texImage3D(target,level,internalFormat,width,height,depth,border,format,type,pixels)}else if(pixels){var heap=heapObjectForWebGLType(type);GLctx.texImage3D(target,level,internalFormat,width,height,depth,border,format,type,heap,toTypedArrayIndex(pixels,heap))}else{GLctx.texImage3D(target,level,internalFormat,width,height,depth,border,format,type,null)}};var _glTexImage3D=_emscripten_glTexImage3D;var _emscripten_glTexParameterf=(x0,x1,x2)=>GLctx.texParameterf(x0,x1,x2);var _glTexParameterf=_emscripten_glTexParameterf;var _emscripten_glTexParameteri=(x0,x1,x2)=>GLctx.texParameteri(x0,x1,x2);var _glTexParameteri=_emscripten_glTexParameteri;var _emscripten_glTexStorage2D=(x0,x1,x2,x3,x4)=>GLctx.texStorage2D(x0,x1,x2,x3,x4);var _glTexStorage2D=_emscripten_glTexStorage2D;var _emscripten_glTexSubImage3D=(target,level,xoffset,yoffset,zoffset,width,height,depth,format,type,pixels)=>{if(GLctx.currentPixelUnpackBufferBinding){GLctx.texSubImage3D(target,level,xoffset,yoffset,zoffset,width,height,depth,format,type,pixels)}else if(pixels){var heap=heapObjectForWebGLType(type);GLctx.texSubImage3D(target,level,xoffset,yoffset,zoffset,width,height,depth,format,type,heap,toTypedArrayIndex(pixels,heap))}else{GLctx.texSubImage3D(target,level,xoffset,yoffset,zoffset,width,height,depth,format,type,null)}};var _glTexSubImage3D=_emscripten_glTexSubImage3D;var _emscripten_glTransformFeedbackVaryings=(program,count,varyings,bufferMode)=>{program=GL.programs[program];var vars=[];for(var i=0;i<count;i++)vars.push(UTF8ToString(HEAP32[varyings+i*4>>2]));program.llOut=[vars,bufferMode];GLctx.transformFeedbackVaryings(program,vars,bufferMode)};var _glTransformFeedbackVaryings=_emscripten_glTransformFeedbackVaryings;var webglGetUniformLocation=location=>{var p=GLctx.currentProgram;if(p){var webglLoc=p.uniformLocsById[location];if(typeof webglLoc=="number"){p.uniformLocsById[location]=webglLoc=GLctx.getUniformLocation(p,p.uniformArrayNamesById[location]+(webglLoc>0?`[${webglLoc}]`:""))}return webglLoc}else{GL.recordError(1282)}};var _emscripten_glUniform1f=(location,v0)=>{GLctx.uniform1f(webglGetUniformLocation(location),v0)};var _glUniform1f=_emscripten_glUniform1f;var _emscripten_glUniform1i=(location,v0)=>{var its=GLctx.currentProgram;if(its&&its.llLater){its.llLater.set.push([location,[v0]]);return}GLctx.uniform1i(webglGetUniformLocation(location),v0)};var _glUniform1i=_emscripten_glUniform1i;var miniTempWebGLIntBuffers=[];var _emscripten_glUniform1iv=(location,count,value)=>{var its=GLctx.currentProgram;if(its&&its.llLater){its.llLater.set.push([location,Array.from(HEAP32.subarray(value>>2,(value>>2)+count))]);return}if(GL.currentContext.version>=2){count&&GLctx.uniform1iv(webglGetUniformLocation(location),HEAP32,value>>2,count);return}if(count<=288){var view=miniTempWebGLIntBuffers[count];for(var i=0;i<count;++i){view[i]=HEAP32[value+4*i>>2]}}else{var view=HEAP32.subarray(value>>2,value+count*4>>2)}GLctx.uniform1iv(webglGetUniformLocation(location),view)};var _glUniform1iv=_emscripten_glUniform1iv;var _emscripten_glUniform1ui=(location,v0)=>{GLctx.uniform1ui(webglGetUniformLocation(location),v0)};var _glUniform1ui=_emscripten_glUniform1ui;var _emscripten_glUniform1uiv=(location,count,value)=>{count&&GLctx.uniform1uiv(webglGetUniformLocation(location),HEAPU32,value>>2,count)};var _glUniform1uiv=_emscripten_glUniform1uiv;var _emscripten_glUniform2f=(location,v0,v1)=>{GLctx.uniform2f(webglGetUniformLocation(location),v0,v1)};var _glUniform2f=_emscripten_glUniform2f;var miniTempWebGLFloatBuffers=[];var _emscripten_glUniform2fv=(location,count,value)=>{if(GL.currentContext.version>=2){count&&GLctx.uniform2fv(webglGetUniformLocation(location),HEAPF32,value>>2,count*2);return}if(count<=144){count*=2;var view=miniTempWebGLFloatBuffers[count];for(var i=0;i<count;i+=2){view[i]=HEAPF32[value+4*i>>2];view[i+1]=HEAPF32[value+(4*i+4)>>2]}}else{var view=HEAPF32.subarray(value>>2,value+count*8>>2)}GLctx.uniform2fv(webglGetUniformLocation(location),view)};var _glUniform2fv=_emscripten_glUniform2fv;var _emscripten_glUniform2iv=(location,count,value)=>{if(GL.currentContext.version>=2){count&&GLctx.uniform2iv(webglGetUniformLocation(location),HEAP32,value>>2,count*2);return}if(count<=144){count*=2;var view=miniTempWebGLIntBuffers[count];for(var i=0;i<count;i+=2){view[i]=HEAP32[value+4*i>>2];view[i+1]=HEAP32[value+(4*i+4)>>2]}}else{var view=HEAP32.subarray(value>>2,value+count*8>>2)}GLctx.uniform2iv(webglGetUniformLocation(location),view)};var _glUniform2iv=_emscripten_glUniform2iv;var _emscripten_glUniform3fv=(location,count,value)=>{if(GL.currentContext.version>=2){count&&GLctx.uniform3fv(webglGetUniformLocation(location),HEAPF32,value>>2,count*3);return}if(count<=96){count*=3;var view=miniTempWebGLFloatBuffers[count];for(var i=0;i<count;i+=3){view[i]=HEAPF32[value+4*i>>2];view[i+1]=HEAPF32[value+(4*i+4)>>2];view[i+2]=HEAPF32[value+(4*i+8)>>2]}}else{var view=HEAPF32.subarray(value>>2,value+count*12>>2)}GLctx.uniform3fv(webglGetUniformLocation(location),view)};var _glUniform3fv=_emscripten_glUniform3fv;var _emscripten_glUniform4f=(location,v0,v1,v2,v3)=>{GLctx.uniform4f(webglGetUniformLocation(location),v0,v1,v2,v3)};var _glUniform4f=_emscripten_glUniform4f;var _emscripten_glUniform4fv=(location,count,value)=>{if(GL.currentContext.version>=2){count&&GLctx.uniform4fv(webglGetUniformLocation(location),HEAPF32,value>>2,count*4);return}if(count<=72){var view=miniTempWebGLFloatBuffers[4*count];var heap=HEAPF32;value=value>>2;count*=4;for(var i=0;i<count;i+=4){var dst=value+i;view[i]=heap[dst];view[i+1]=heap[dst+1];view[i+2]=heap[dst+2];view[i+3]=heap[dst+3]}}else{var view=HEAPF32.subarray(value>>2,value+count*16>>2)}GLctx.uniform4fv(webglGetUniformLocation(location),view)};var _glUniform4fv=_emscripten_glUniform4fv;var _emscripten_glUniformBlockBinding=(program,uniformBlockIndex,uniformBlockBinding)=>{program=GL.programs[program];if(program.llLater){program.llLater.bound.push([uniformBlockIndex,uniformBlockBinding]);return}GLctx.uniformBlockBinding(program,uniformBlockIndex,uniformBlockBinding)};var _glUniformBlockBinding=_emscripten_glUniformBlockBinding;var _emscripten_glUniformMatrix3fv=(location,count,transpose,value)=>{if(GL.currentContext.version>=2){count&&GLctx.uniformMatrix3fv(webglGetUniformLocation(location),!!transpose,HEAPF32,value>>2,count*9);return}if(count<=32){count*=9;var view=miniTempWebGLFloatBuffers[count];for(var i=0;i<count;i+=9){view[i]=HEAPF32[value+4*i>>2];view[i+1]=HEAPF32[value+(4*i+4)>>2];view[i+2]=HEAPF32[value+(4*i+8)>>2];view[i+3]=HEAPF32[value+(4*i+12)>>2];view[i+4]=HEAPF32[value+(4*i+16)>>2];view[i+5]=HEAPF32[value+(4*i+20)>>2];view[i+6]=HEAPF32[value+(4*i+24)>>2];view[i+7]=HEAPF32[value+(4*i+28)>>2];view[i+8]=HEAPF32[value+(4*i+32)>>2]}}else{var view=HEAPF32.subarray(value>>2,value+count*36>>2)}GLctx.uniformMatrix3fv(webglGetUniformLocation(location),!!transpose,view)};var _glUniformMatrix3fv=_emscripten_glUniformMatrix3fv;var _emscripten_glUniformMatrix4fv=(location,count,transpose,value)=>{if(GL.currentContext.version>=2){count&&GLctx.uniformMatrix4fv(webglGetUniformLocation(location),!!transpose,HEAPF32,value>>2,count*16);return}if(count<=18){var view=miniTempWebGLFloatBuffers[16*count];var heap=HEAPF32;value=value>>2;count*=16;for(var i=0;i<count;i+=16){var dst=value+i;view[i]=heap[dst];view[i+1]=heap[dst+1];view[i+2]=heap[dst+2];view[i+3]=heap[dst+3];view[i+4]=heap[dst+4];view[i+5]=heap[dst+5];view[i+6]=heap[dst+6];view[i+7]=heap[dst+7];view[i+8]=heap[dst+8];view[i+9]=heap[dst+9];view[i+10]=heap[dst+10];view[i+11]=heap[dst+11];view[i+12]=heap[dst+12];view[i+13]=heap[dst+13];view[i+14]=heap[dst+14];view[i+15]=heap[dst+15]}}else{var view=HEAPF32.subarray(value>>2,value+count*64>>2)}GLctx.uniformMatrix4fv(webglGetUniformLocation(location),!!transpose,view)};var _glUniformMatrix4fv=_emscripten_glUniformMatrix4fv;var _emscripten_glUseProgram=program=>{program=GL.programs[program];if(program&&program.llLater){if(!program.llLater.told){program.llLater.told=true;GLctx.currentProgram=program;return}program=window.llPrograms.now(GL,GLctx,program)}GLctx.useProgram(program);GLctx.currentProgram=program};var _glUseProgram=_emscripten_glUseProgram;var _emscripten_glVertexAttrib4f=(x0,x1,x2,x3,x4)=>GLctx.vertexAttrib4f(x0,x1,x2,x3,x4);var _glVertexAttrib4f=_emscripten_glVertexAttrib4f;var _emscripten_glVertexAttribDivisor=(index,divisor)=>{GLctx.vertexAttribDivisor(index,divisor)};var _glVertexAttribDivisor=_emscripten_glVertexAttribDivisor;var _emscripten_glVertexAttribI4ui=(x0,x1,x2,x3,x4)=>GLctx.vertexAttribI4ui(x0,x1,x2,x3,x4);var _glVertexAttribI4ui=_emscripten_glVertexAttribI4ui;var _emscripten_glVertexAttribIPointer=(index,size,type,stride,ptr)=>{GLctx.vertexAttribIPointer(index,size,type,stride,ptr)};var _glVertexAttribIPointer=_emscripten_glVertexAttribIPointer;var _emscripten_glVertexAttribPointer=(index,size,type,normalized,stride,ptr)=>{GLctx.vertexAttribPointer(index,size,type,!!normalized,stride,ptr)};var _glVertexAttribPointer=_emscripten_glVertexAttribPointer;var _emscripten_glViewport=(x0,x1,x2,x3)=>GLctx.viewport(x0,x1,x2,x3);var _glViewport=_emscripten_glViewport;var GodotRuntime={get_func:function(ptr){return wasmTable.get(ptr)},error:function(){err.apply(null,Array.from(arguments))},print:function(){out.apply(null,Array.from(arguments))},malloc:function(p_size){return _malloc(p_size)},free:function(p_ptr){_free(p_ptr)},getHeapValue:function(p_ptr,p_type){return getValue(p_ptr,p_type)},setHeapValue:function(p_ptr,p_value,p_type){setValue(p_ptr,p_value,p_type)},heapSub:function(p_heap,p_ptr,p_len){const bytes=p_heap.BYTES_PER_ELEMENT;return p_heap.subarray(p_ptr/bytes,p_ptr/bytes+p_len)},heapSlice:function(p_heap,p_ptr,p_len){const bytes=p_heap.BYTES_PER_ELEMENT;return p_heap.slice(p_ptr/bytes,p_ptr/bytes+p_len)},heapCopy:function(p_dst,p_src,p_ptr){const bytes=p_src.BYTES_PER_ELEMENT;return p_dst.set(p_src,p_ptr/bytes)},parseString:function(p_ptr){return UTF8ToString(p_ptr)},parseStringArray:function(p_ptr,p_size){const strings=[];const ptrs=GodotRuntime.heapSub(HEAP32,p_ptr,p_size);ptrs.forEach(function(ptr){strings.push(GodotRuntime.parseString(ptr))});return strings},strlen:function(p_str){return lengthBytesUTF8(p_str)},allocString:function(p_str){const length=GodotRuntime.strlen(p_str)+1;const c_str=GodotRuntime.malloc(length);stringToUTF8(p_str,c_str,length);return c_str},allocStringArray:function(p_strings){const size=p_strings.length;const c_ptr=GodotRuntime.malloc(size*4);for(let i=0;i<size;i++){HEAP32[(c_ptr>>2)+i]=GodotRuntime.allocString(p_strings[i])}return c_ptr},freeStringArray:function(p_ptr,p_len){for(let i=0;i<p_len;i++){GodotRuntime.free(HEAP32[(p_ptr>>2)+i])}GodotRuntime.free(p_ptr)},stringToHeap:function(p_str,p_ptr,p_len){return stringToUTF8Array(p_str,HEAP8,p_ptr,p_len)}};var GodotConfig={canvas:null,locale:"en",canvas_resize_policy:2,virtual_keyboard:false,persistent_drops:false,godot_pool_size:4,on_execute:null,on_exit:null,init_config:function(p_opts){GodotConfig.canvas_resize_policy=p_opts["canvasResizePolicy"];GodotConfig.canvas=p_opts["canvas"];GodotConfig.locale=p_opts["locale"]||GodotConfig.locale;GodotConfig.virtual_keyboard=p_opts["virtualKeyboard"];GodotConfig.persistent_drops=!!p_opts["persistentDrops"];GodotConfig.godot_pool_size=p_opts["godotPoolSize"];GodotConfig.on_execute=p_opts["onExecute"];GodotConfig.on_exit=p_opts["onExit"];if(p_opts["focusCanvas"]){GodotConfig.canvas.focus()}},locate_file:function(file){return Module["locateFile"](file)},clear:function(){GodotConfig.canvas=null;GodotConfig.locale="en";GodotConfig.canvas_resize_policy=2;GodotConfig.virtual_keyboard=false;GodotConfig.persistent_drops=false;GodotConfig.on_execute=null;GodotConfig.on_exit=null}};var GodotFS={ENOENT:44,_idbfs:false,_syncing:false,_mount_points:[],is_persistent:function(){return GodotFS._idbfs?1:0},init:function(persistentPaths){GodotFS._idbfs=false;if(!Array.isArray(persistentPaths)){return Promise.reject(new Error("Persistent paths must be an array"))}if(!persistentPaths.length){return Promise.resolve()}GodotFS._mount_points=persistentPaths.slice();function createRecursive(dir){try{FS.stat(dir)}catch(e){if(e.errno!==GodotFS.ENOENT){GodotRuntime.error(e)}FS.mkdirTree(dir)}}GodotFS._mount_points.forEach(function(path){createRecursive(path);FS.mount(IDBFS,{},path)});return new Promise(function(resolve,reject){FS.syncfs(true,function(err){if(err){GodotFS._mount_points=[];GodotFS._idbfs=false;GodotRuntime.print(`IndexedDB not available: ${err.message}`)}else{GodotFS._idbfs=true}resolve(err)})})},deinit:function(){GodotFS._mount_points.forEach(function(path){try{FS.unmount(path)}catch(e){GodotRuntime.print("Already unmounted",e)}if(GodotFS._idbfs&&IDBFS.dbs[path]){IDBFS.dbs[path].close();delete IDBFS.dbs[path]}});GodotFS._mount_points=[];GodotFS._idbfs=false;GodotFS._syncing=false},sync:function(){if(GodotFS._syncing){GodotRuntime.error("Already syncing!");return Promise.resolve()}GodotFS._syncing=true;return new Promise(function(resolve,reject){let tries=0;const save=()=>FS.syncfs(false,function(error){if(error&&++tries<5){console.warn(`Learner Legend: not saved (${error.message||error}): the store is opened again`);for(const path of GodotFS._mount_points){const db=IDBFS.dbs[path];delete IDBFS.dbs[path];try{db.close()}catch(e){}}setTimeout(save,tries*tries*300);return}if(error){GodotRuntime.error(`Failed to save IDB file system: ${error.message}`)}GodotFS._syncing=false;resolve(error)});save()})},copy_to_fs:function(path,buffer){const idx=path.lastIndexOf("/");let dir="/";if(idx>0){dir=path.slice(0,idx)}try{FS.stat(dir)}catch(e){if(e.errno!==GodotFS.ENOENT){GodotRuntime.error(e)}FS.mkdirTree(dir)}if(buffer.hang){FS.writeFile(path,new Uint8Array(1));buffer.hang(FS.lookupPath(path).node)}else FS.writeFile(path,new Uint8Array(buffer))}};var GodotOS={request_quit:function(){},_async_cbs:[],_fs_sync_promise:null,atexit:function(p_promise_cb){GodotOS._async_cbs.push(p_promise_cb)},cleanup:function(exit_code){const cb=GodotConfig.on_exit;GodotFS.deinit();GodotConfig.clear();if(cb){cb(exit_code)}},finish_async:function(callback){GodotOS._fs_sync_promise.then(function(err){const promises=[];GodotOS._async_cbs.forEach(function(cb){promises.push(new Promise(cb))});return Promise.all(promises)}).then(function(){return GodotFS.sync()}).then(function(err){setTimeout(function(){callback()},0)})}};var GodotAudio={MAX_VOLUME_CHANNELS:8,GodotChannel:{CHANNEL_L:0,CHANNEL_R:1,CHANNEL_C:3,CHANNEL_LFE:4,CHANNEL_RL:5,CHANNEL_RR:6,CHANNEL_SL:7,CHANNEL_SR:8},WebChannel:{CHANNEL_L:0,CHANNEL_R:1,CHANNEL_SL:2,CHANNEL_SR:3,CHANNEL_C:4,CHANNEL_LFE:5},samples:null,Sample:class Sample{static getSample(id){if(!GodotAudio.samples.has(id)){throw new ReferenceError(`Could not find sample "${id}"`)}return GodotAudio.samples.get(id)}static getSampleOrNull(id){return GodotAudio.samples.get(id)??null}static create(params,options={}){const sample=new GodotAudio.Sample(params,options);GodotAudio.samples.set(params.id,sample);return sample}static delete(id){GodotAudio.samples.delete(id)}constructor(params,options={}){this.id=params.id;this._audioBuffer=null;this.numberOfChannels=options.numberOfChannels??2;this.sampleRate=options.sampleRate??44100;this.loopMode=options.loopMode??"disabled";this.loopBegin=options.loopBegin??0;this.loopEnd=options.loopEnd??0;this.setAudioBuffer(params.audioBuffer)}getAudioBuffer(){return this.tone?window.llTones.buffer(this.tone):this._audioBuffer}setAudioBuffer(val){this._audioBuffer=val}clear(){this.setAudioBuffer(null);GodotAudio.Sample.delete(this.id)}_duplicateAudioBuffer(){if(this._audioBuffer==null){throw new Error("couldn't duplicate a null audioBuffer")}const channels=new Array(this._audioBuffer.numberOfChannels);for(let i=0;i<this._audioBuffer.numberOfChannels;i++){const channel=new Float32Array(this._audioBuffer.getChannelData(i));channels[i]=channel}const buffer=GodotAudio.ctx.createBuffer(this.numberOfChannels,this._audioBuffer.length,this._audioBuffer.sampleRate);for(let i=0;i<channels.length;i++){buffer.copyToChannel(channels[i],i,0)}return buffer}},SampleNodeBus:class SampleNodeBus{static create(bus){return new GodotAudio.SampleNodeBus(bus)}constructor(bus){const ctx=GodotAudio.ctx;this._bus=bus;this._in=ctx.createGain();this._l=ctx.createGain();this._r=ctx.createGain();this._out=ctx.createChannelMerger(2);this._in.connect(this._l);this._in.connect(this._r);this._l.connect(this._out,0,0);this._r.connect(this._out,0,1);this._out.connect(this._bus.getInputNode())}getInputNode(){return this._in}getOutputNode(){return this._out}setVolume(volume){if(volume.length!==GodotAudio.MAX_VOLUME_CHANNELS){throw new Error(`Volume length isn't "${GodotAudio.MAX_VOLUME_CHANNELS}", is ${volume.length} instead`)}const glide=this._llPrimed===true;this._llPrimed=true;const put=(node,value)=>{if(node._llLast===value){return}node._llLast=value;if(glide){GodotAudio.llGlide(node.gain,value)}else{node.gain.value=value}};put(this._l,volume[GodotAudio.GodotChannel.CHANNEL_L]??0);put(this._r,volume[GodotAudio.GodotChannel.CHANNEL_R]??0)}clear(){this._bus=null;for(const one of ["_in","_l","_r","_out"]){this[one].disconnect();this[one]=null}}},sampleNodes:null,SampleNode:class SampleNode{static getSampleNode(id){if(!GodotAudio.sampleNodes.has(id)){throw new ReferenceError(`Could not find sample node "${id}"`)}return GodotAudio.sampleNodes.get(id)}static getSampleNodeOrNull(id){return GodotAudio.sampleNodes.get(id)??null}static stopSampleNode(id){const sampleNode=GodotAudio.SampleNode.getSampleNodeOrNull(id);if(sampleNode==null){return}sampleNode.stop()}static pauseSampleNode(id,enable){const sampleNode=GodotAudio.SampleNode.getSampleNodeOrNull(id);if(sampleNode==null){return}sampleNode.pause(enable)}static create(params,options={}){const sampleNode=new GodotAudio.SampleNode(params,options);GodotAudio.sampleNodes.set(params.id,sampleNode);return sampleNode}static delete(id){GodotAudio.deleteSampleNode(id)}constructor(params,options={}){this.id=params.id;this.streamObjectId=params.streamObjectId;this.offset=options.offset??0;this._playbackPosition=options.offset;this.startTime=options.startTime??0;this.isPaused=false;this.isStarted=false;this.isCanceled=false;this.pauseTime=0;this._playbackRate=44100;this.loopMode=options.loopMode??this.getSample().loopMode??"disabled";this._pitchScale=options.pitchScale??1;this._sourceStartTime=0;this._sampleNodeBuses=new Map;this._source=GodotAudio.ctx.createBufferSource();this._onended=null;this._positionWorklet=null;this.setPlaybackRate(options.playbackRate??44100);this._source.buffer=this.getSample().getAudioBuffer();this._llLoop();this._addEndedListener();const bus=GodotAudio.Bus.getBus(params.busIndex);const sampleNodeBus=this.getSampleNodeBus(bus);sampleNodeBus.setVolume(options.volume);this.connectPositionWorklet(options.start).catch(err=>{const newErr=new Error("Failed to create PositionWorklet.");newErr.cause=err;GodotRuntime.error(newErr)})}_llLoop(){if(this.getSample().loopMode!=="forward"){return}const src=this._source;src.loop=true;const hint=GodotAudio.loopHints.get(this.streamObjectId);if(hint!==undefined&&hint[1]>hint[0]&&hint[1]<=src.buffer.duration){src.loopStart=hint[0];src.loopEnd=hint[1]}}getPlaybackRate(){return this._playbackRate}getPlaybackPosition(){return this._playbackPosition}setPlaybackRate(val){this._playbackRate=val;this._syncPlaybackRate()}getPitchScale(){return this._pitchScale}setPitchScale(val){this._pitchScale=val;this._syncPlaybackRate()}getSample(){return GodotAudio.Sample.getSample(this.streamObjectId)}getOutputNode(){return this._source}start(){if(this.isStarted){return}this._resetSourceStartTime();this._source.start(Math.max(this.startTime,this.llSet=GodotAudio.llMoment("start")),this.offset);this.isStarted=true}stop(){this.clear()}restart(){this.isPaused=false;this.pauseTime=0;this._resetSourceStartTime();this._restart()}pause(enable=true){if(enable){this._pause();return}this._unpause()}connect(node){return this.getOutputNode().connect(node)}setVolumes(buses,volumes){for(let busIdx=0;busIdx<buses.length;busIdx++){const sampleNodeBus=this.getSampleNodeBus(buses[busIdx]);sampleNodeBus.setVolume(volumes.slice(busIdx*GodotAudio.MAX_VOLUME_CHANNELS,busIdx*GodotAudio.MAX_VOLUME_CHANNELS+GodotAudio.MAX_VOLUME_CHANNELS))}}getSampleNodeBus(bus){if(!this._sampleNodeBuses.has(bus)){const sampleNodeBus=GodotAudio.SampleNodeBus.create(bus);this._sampleNodeBuses.set(bus,sampleNodeBus);this._source.connect(sampleNodeBus.getInputNode())}return this._sampleNodeBuses.get(bus)}async connectPositionWorklet(start){await GodotAudio.audioPositionWorkletPromise;if(this.isCanceled){return}if(start){this.start()}}getPositionWorklet(){if(this._positionWorklet!=null){return this._positionWorklet}if(GodotAudio.audioPositionWorkletNodes.length>0){this._positionWorklet=GodotAudio.audioPositionWorkletNodes.pop()}else{this._positionWorklet=new AudioWorkletNode(GodotAudio.ctx,"godot-position-reporting-processor")}this._playbackPosition=this.offset;this._positionWorklet.port.onmessage=event=>{switch(event.data["type"]){case"position":this._playbackPosition=parseInt(event.data.data,10)/this.getSample().sampleRate+this.offset;break;default:}};const resetParameter=this._positionWorklet.parameters.get("reset");resetParameter.setValueAtTime(1,GodotAudio.ctx.currentTime);resetParameter.setValueAtTime(0,GodotAudio.ctx.currentTime+1);return this._positionWorklet}clear(){this.isCanceled=true;this.isPaused=false;this.pauseTime=0;if(this._source!=null){this._source.removeEventListener("ended",this._onended);this._onended=null;if(this.isStarted){this._source.stop()}this._source.disconnect();this._source=null}for(const sampleNodeBus of this._sampleNodeBuses.values()){sampleNodeBus.clear()}this._sampleNodeBuses.clear();if(this._positionWorklet){this._positionWorklet.disconnect();this._positionWorklet.port.onmessage=null;GodotAudio.audioPositionWorkletNodes.push(this._positionWorklet);this._positionWorklet=null}GodotAudio.SampleNode.delete(this.id)}_resetSourceStartTime(){this._sourceStartTime=GodotAudio.ctx.currentTime}_syncPlaybackRate(){const rate=this.getPlaybackRate()*this.getPitchScale();if(this.isStarted){GodotAudio.llGlide(this._source.playbackRate,rate,this.llSet)}else{this._source.playbackRate.value=rate}}_restart(){if(this._source!=null){this._source.disconnect()}this._source=GodotAudio.ctx.createBufferSource();this._source.buffer=this.getSample().getAudioBuffer();this._llLoop();this._source.playbackRate.value=this.getPlaybackRate()*this.getPitchScale();for(const sampleNodeBus of this._sampleNodeBuses.values()){this.connect(sampleNodeBus.getInputNode())}this._addEndedListener();const pauseTime=this.isPaused?this.pauseTime:0;if(this._positionWorklet!=null){this._positionWorklet.port.postMessage({type:"clear"});this._source.connect(this._positionWorklet)}this._source.start(this.startTime,this.offset+pauseTime);this.isStarted=true}_pause(){if(!this.isStarted){return}this.isPaused=true;this.pauseTime=(GodotAudio.ctx.currentTime-this._sourceStartTime)/this.getPlaybackRate();this._source.stop()}_unpause(){this._restart();this.isPaused=false;this.pauseTime=0}_addEndedListener(){if(this._onended!=null){this._source.removeEventListener("ended",this._onended)}const self=this;this._onended=_=>{if(self.isPaused){return}switch(self.getSample().loopMode){case"disabled":self.stop();break;case"forward":case"backward":self.restart();break;default:}};this._source.addEventListener("ended",this._onended)}},deleteSampleNode:pSampleNodeId=>{GodotAudio.sampleNodes.delete(pSampleNodeId);if(GodotAudio.sampleFinishedCallback==null){return}const sampleNodeIdPtr=GodotRuntime.allocString(pSampleNodeId);GodotAudio.sampleFinishedCallback(sampleNodeIdPtr);GodotRuntime.free(sampleNodeIdPtr)},buses:null,busSolo:null,Bus:class Bus{static getCount(){return GodotAudio.buses.length}static setCount(val){const buses=GodotAudio.buses;if(val===buses.length){return}if(val<buses.length){const deletedBuses=buses.slice(val);for(let i=0;i<deletedBuses.length;i++){const deletedBus=deletedBuses[i];deletedBus.clear()}GodotAudio.buses=buses.slice(0,val);return}for(let i=GodotAudio.buses.length;i<val;i++){GodotAudio.Bus.create()}}static getBus(index){if(index<0||index>=GodotAudio.buses.length){throw new ReferenceError(`invalid bus index "${index}"`)}return GodotAudio.buses[index]}static getBusOrNull(index){if(index<0||index>=GodotAudio.buses.length){return null}return GodotAudio.buses[index]}static move(fromIndex,toIndex){const movedBus=GodotAudio.Bus.getBusOrNull(fromIndex);if(movedBus==null){return}const buses=GodotAudio.buses.filter((_,i)=>i!==fromIndex);buses.splice(toIndex<0?buses.length:(toIndex>fromIndex?toIndex-1:toIndex),0,movedBus);GodotAudio.buses=buses}static addAt(index){const newBus=GodotAudio.Bus.create();if(index!==newBus.getId()){GodotAudio.Bus.move(newBus.getId(),index)}}static create(){const newBus=new GodotAudio.Bus;const isFirstBus=GodotAudio.buses.length===0;GodotAudio.buses.push(newBus);if(isFirstBus){newBus.setSend(null)}else{newBus.setSend(GodotAudio.Bus.getBus(0))}return newBus}constructor(){this._sampleNodes=new Set;this.isSolo=false;this._send=null;this._gainNode=GodotAudio.ctx.createGain();this._soloNode=GodotAudio.ctx.createGain();this._muteNode=GodotAudio.ctx.createGain();this._gainNode.connect(this._soloNode).connect(this._muteNode)}getId(){return GodotAudio.buses.indexOf(this)}getVolumeDb(){return GodotAudio.linear_to_db(this._gainNode.gain.value)}setVolumeDb(val){const linear=GodotAudio.db_to_linear(val);if(isFinite(linear)){this._gainNode.gain.value=linear}}getSend(){return this._send}setSend(val){this._send=val;if(val==null){if(this.getId()==0){const lim=GodotAudio.ctx.createDynamicsCompressor(),back=GodotAudio.ctx.createGain();lim.threshold.value=-3;lim.knee.value=0;lim.ratio.value=20;lim.attack.value=.001;lim.release.value=.12;back.gain.value=0.82130;this.getOutputNode().connect(lim);lim.connect(back);back.connect(GodotAudio.ctx.destination);return}throw new Error(`Cannot send to "${val}" without the bus being at index 0 (current index: ${this.getId()})`)}this.connect(val)}getInputNode(){return this._gainNode}getOutputNode(){return this._muteNode}mute(enable){this._muteNode.gain.value=enable?0:1}solo(enable){if(this.isSolo===enable){return}if(enable){if(GodotAudio.busSolo!=null&&GodotAudio.busSolo!==this){GodotAudio.busSolo._disableSolo()}this._enableSolo();return}this._disableSolo()}addSampleNode(sampleNode){this._sampleNodes.add(sampleNode);sampleNode.getOutputNode().connect(this.getInputNode())}removeSampleNode(sampleNode){this._sampleNodes.delete(sampleNode);sampleNode.getOutputNode().disconnect()}connect(bus){if(bus==null){throw new Error("cannot connect to null bus")}this.getOutputNode().disconnect();this.getOutputNode().connect(bus.getInputNode());return bus}clear(){GodotAudio.buses=GodotAudio.buses.filter(v=>v!==this)}_syncSampleNodes(){const sampleNodes=Array.from(this._sampleNodes);for(let i=0;i<sampleNodes.length;i++){const sampleNode=sampleNodes[i];sampleNode.getOutputNode().disconnect();sampleNode.getOutputNode().connect(this.getInputNode())}}_enableSolo(){this.isSolo=true;GodotAudio.busSolo=this;this._soloNode.gain.value=1;const otherBuses=GodotAudio.buses.filter(otherBus=>otherBus!==this);for(let i=0;i<otherBuses.length;i++){const otherBus=otherBuses[i];otherBus._soloNode.gain.value=0}}_disableSolo(){this.isSolo=false;GodotAudio.busSolo=null;this._soloNode.gain.value=1;const otherBuses=GodotAudio.buses.filter(otherBus=>otherBus!==this);for(let i=0;i<otherBuses.length;i++){const otherBus=otherBuses[i];otherBus._soloNode.gain.value=1}}},sampleFinishedCallback:null,ctx:null,input:null,driver:null,interval:0,audioPositionWorkletPromise:null,audioPositionWorkletNodes:null,llGo:{first:-1e9,last:-1e9,at:0,frame:-1,sets:new Map},loopHints:new Map,llMoment:function(set){const now=performance.now(),go=GodotAudio.llGo,clock=GodotAudio.ctx.currentTime;if(set){if(go.frame!==MainLoop.currentFrameNumber){go.frame=MainLoop.currentFrameNumber;go.sets.clear()}if(!(go.sets.get(set)-clock>.003)){go.sets.set(set,clock+.015)}return go.sets.get(set)}if(now-go.last>2||now-go.first>9){go.first=now;go.at=clock+.015}go.last=now;return go.at},llGlide:function(param,value,set){if(GodotAudio.ctx.state!=="running"){param.cancelScheduledValues(0);param.value=value;return}const at=GodotAudio.llMoment(set);param.cancelScheduledValues(at);param.setTargetAtTime(value,at,.012)},linear_to_db:function(linear){return Math.log(linear)*8.685889638065037},db_to_linear:function(db){return Math.exp(db*.11512925464970228)},init:function(mix_rate,latency,onstatechange,onlatencyupdate){GodotAudio.samples=new Map;GodotAudio.sampleNodes=new Map;GodotAudio.buses=[];GodotAudio.busSolo=null;GodotAudio.audioPositionWorkletNodes=[];const opts={};if(mix_rate){GodotAudio.sampleRate=mix_rate;opts["sampleRate"]=mix_rate}const ctx=new(window.AudioContext||window.webkitAudioContext)(opts);GodotAudio.ctx=ctx;window.llTones.join(GodotAudio);window.godotLoopHint=function(id,start,end){GodotAudio.loopHints.set(String(id),[start,end])};ctx.onstatechange=function(){let state=0;switch(ctx.state){case"suspended":state=0;break;case"running":state=1;break;case"closed":state=2;break;default:}onstatechange(state)};ctx.onstatechange();GodotAudio.interval=setInterval(function(){let computed_latency=0;if(ctx.baseLatency){computed_latency+=GodotAudio.ctx.baseLatency}if(ctx.outputLatency){computed_latency+=GodotAudio.ctx.outputLatency}onlatencyupdate(computed_latency)},1e3);GodotOS.atexit(GodotAudio.close_async);const path=GodotConfig.locate_file("godot.audio.position.worklet.js");GodotAudio.audioPositionWorkletPromise=ctx.audioWorklet.addModule(path);return ctx.destination.channelCount},create_input:function(callback){if(GodotAudio.input){return 0}function gotMediaInput(stream){try{GodotAudio.input=GodotAudio.ctx.createMediaStreamSource(stream);callback(GodotAudio.input)}catch(e){GodotRuntime.error("Failed creating input.",e)}}if(navigator.mediaDevices&&navigator.mediaDevices.getUserMedia){navigator.mediaDevices.getUserMedia({audio:true}).then(gotMediaInput,function(e){GodotRuntime.error("Error getting user media.",e)})}else{if(!navigator.getUserMedia){navigator.getUserMedia=navigator.webkitGetUserMedia||navigator.mozGetUserMedia}if(!navigator.getUserMedia){GodotRuntime.error("getUserMedia not available.");return 1}navigator.getUserMedia({audio:true},gotMediaInput,function(e){GodotRuntime.print(e)})}return 0},close_async:function(resolve,reject){const ctx=GodotAudio.ctx;GodotAudio.ctx=null;if(!ctx){resolve();return}if(GodotAudio.interval){clearInterval(GodotAudio.interval);GodotAudio.interval=0}if(GodotAudio.input){GodotAudio.input.disconnect();GodotAudio.input=null}let closed=Promise.resolve();if(GodotAudio.driver){closed=GodotAudio.driver.close()}closed.then(function(){return ctx.close()}).then(function(){ctx.onstatechange=null;resolve()}).catch(function(e){ctx.onstatechange=null;GodotRuntime.error("Error closing AudioContext",e);resolve()})},start_sample:function(playbackObjectId,streamObjectId,busIndex,startOptions){GodotAudio.SampleNode.stopSampleNode(playbackObjectId);GodotAudio.SampleNode.create({busIndex,id:playbackObjectId,streamObjectId},startOptions)},stop_sample:function(playbackObjectId){GodotAudio.SampleNode.stopSampleNode(playbackObjectId)},sample_set_pause:function(playbackObjectId,pause){GodotAudio.SampleNode.pauseSampleNode(playbackObjectId,pause)},update_sample_pitch_scale:function(playbackObjectId,pitchScale){const sampleNode=GodotAudio.SampleNode.getSampleNodeOrNull(playbackObjectId);if(sampleNode==null){return}sampleNode.setPitchScale(pitchScale)},sample_set_volumes_linear:function(playbackObjectId,busIndexes,volumes){const sampleNode=GodotAudio.SampleNode.getSampleNodeOrNull(playbackObjectId);if(sampleNode==null){return}const buses=busIndexes.map(busIndex=>GodotAudio.Bus.getBus(busIndex));sampleNode.setVolumes(buses,volumes)},set_sample_bus_count:function(count){GodotAudio.Bus.setCount(count)},remove_sample_bus:function(index){const bus=GodotAudio.Bus.getBusOrNull(index);if(bus==null){return}bus.clear()},add_sample_bus:function(atPos){GodotAudio.Bus.addAt(atPos)},move_sample_bus:function(busIndex,toPos){GodotAudio.Bus.move(busIndex,toPos)},set_sample_bus_send:function(busIndex,sendIndex){const bus=GodotAudio.Bus.getBusOrNull(busIndex);if(bus==null){return}let targetBus=GodotAudio.Bus.getBusOrNull(sendIndex);if(targetBus==null){targetBus=GodotAudio.Bus.getBus(0)}bus.setSend(targetBus)},set_sample_bus_volume_db:function(busIndex,volumeDb){const bus=GodotAudio.Bus.getBusOrNull(busIndex);if(bus==null){return}bus.setVolumeDb(volumeDb)},set_sample_bus_solo:function(busIndex,enable){const bus=GodotAudio.Bus.getBusOrNull(busIndex);if(bus==null){return}bus.solo(enable)},set_sample_bus_mute:function(busIndex,enable){const bus=GodotAudio.Bus.getBusOrNull(busIndex);if(bus==null){return}bus.mute(enable)}};function _godot_audio_get_sample_playback_position(playbackObjectIdStrPtr){const playbackObjectId=GodotRuntime.parseString(playbackObjectIdStrPtr);const sampleNode=GodotAudio.SampleNode.getSampleNodeOrNull(playbackObjectId);if(sampleNode==null){return 0}return sampleNode.getPlaybackPosition()}function _godot_audio_has_script_processor(){return GodotAudio.ctx&&GodotAudio.ctx.createScriptProcessor?1:0}function _godot_audio_has_worklet(){return GodotAudio.ctx&&GodotAudio.ctx.audioWorklet?1:0}function _godot_audio_init(p_mix_rate,p_latency,p_state_change,p_latency_update){const statechange=GodotRuntime.get_func(p_state_change);const latencyupdate=GodotRuntime.get_func(p_latency_update);const mix_rate=GodotRuntime.getHeapValue(p_mix_rate,"i32");const channels=GodotAudio.init(mix_rate,p_latency,statechange,latencyupdate);GodotRuntime.setHeapValue(p_mix_rate,GodotAudio.ctx.sampleRate,"i32");return channels}function _godot_audio_input_start(){return GodotAudio.create_input(function(input){input.connect(GodotAudio.driver.get_node())})}function _godot_audio_input_stop(){if(GodotAudio.input){const tracks=GodotAudio.input["mediaStream"]["getTracks"]();for(let i=0;i<tracks.length;i++){tracks[i]["stop"]()}GodotAudio.input.disconnect();GodotAudio.input=null}}function _godot_audio_is_available(){if(!(window.AudioContext||window.webkitAudioContext)){return 0}return 1}function _godot_audio_resume(){if(GodotAudio.ctx&&GodotAudio.ctx.state!=="running"){GodotAudio.ctx.resume()}}function _godot_audio_sample_bus_add(atPos){GodotAudio.add_sample_bus(atPos)}function _godot_audio_sample_bus_move(fromPos,toPos){GodotAudio.move_sample_bus(fromPos,toPos)}function _godot_audio_sample_bus_remove(index){GodotAudio.remove_sample_bus(index)}function _godot_audio_sample_bus_set_count(count){GodotAudio.set_sample_bus_count(count)}function _godot_audio_sample_bus_set_mute(bus,enable){GodotAudio.set_sample_bus_mute(bus,Boolean(enable))}function _godot_audio_sample_bus_set_send(bus,sendIndex){GodotAudio.set_sample_bus_send(bus,sendIndex)}function _godot_audio_sample_bus_set_solo(bus,enable){GodotAudio.set_sample_bus_solo(bus,Boolean(enable))}function _godot_audio_sample_bus_set_volume_db(bus,volumeDb){GodotAudio.set_sample_bus_volume_db(bus,volumeDb)}function _godot_audio_sample_is_active(playbackObjectIdStrPtr){const playbackObjectId=GodotRuntime.parseString(playbackObjectIdStrPtr);return Number(GodotAudio.sampleNodes.has(playbackObjectId))}function _godot_audio_sample_register_stream(streamObjectIdStrPtr,framesPtr,framesTotal,loopModeStrPtr,loopBegin,loopEnd){const BYTES_PER_FLOAT32=4;const streamObjectId=GodotRuntime.parseString(streamObjectIdStrPtr);const loopMode=GodotRuntime.parseString(loopModeStrPtr);const numberOfChannels=2;const sampleRate=GodotAudio.ctx.sampleRate;const subLeft=GodotRuntime.heapSub(HEAPF32,framesPtr,framesTotal);const subRight=GodotRuntime.heapSub(HEAPF32,framesPtr+framesTotal*BYTES_PER_FLOAT32,framesTotal);const audioBuffer=GodotAudio.ctx.createBuffer(numberOfChannels,framesTotal,sampleRate);audioBuffer.copyToChannel(new Float32Array(subLeft),0,0);audioBuffer.copyToChannel(new Float32Array(subRight),1,0);GodotAudio.Sample.create({id:streamObjectId,audioBuffer},{loopBegin,loopEnd,loopMode,numberOfChannels,sampleRate})}function _godot_audio_sample_set_finished_callback(callbackPtr){GodotAudio.sampleFinishedCallback=GodotRuntime.get_func(callbackPtr)}function _godot_audio_sample_set_pause(playbackObjectIdStrPtr,pause){const playbackObjectId=GodotRuntime.parseString(playbackObjectIdStrPtr);GodotAudio.sample_set_pause(playbackObjectId,Boolean(pause))}function _godot_audio_sample_set_volumes_linear(playbackObjectIdStrPtr,busesPtr,busesSize,volumesPtr,volumesSize){const playbackObjectId=GodotRuntime.parseString(playbackObjectIdStrPtr);const buses=GodotRuntime.heapSub(HEAP32,busesPtr,busesSize);const volumes=GodotRuntime.heapSub(HEAPF32,volumesPtr,volumesSize);GodotAudio.sample_set_volumes_linear(playbackObjectId,Array.from(buses),volumes)}function _godot_audio_sample_start(playbackObjectIdStrPtr,streamObjectIdStrPtr,busIndex,offset,pitchScale,volumePtr){const playbackObjectId=GodotRuntime.parseString(playbackObjectIdStrPtr);const streamObjectId=GodotRuntime.parseString(streamObjectIdStrPtr);const volume=GodotRuntime.heapSub(HEAPF32,volumePtr,8);const startOptions={offset,volume,playbackRate:1,pitchScale,start:true};GodotAudio.start_sample(playbackObjectId,streamObjectId,busIndex,startOptions)}function _godot_audio_sample_stop(playbackObjectIdStrPtr){const playbackObjectId=GodotRuntime.parseString(playbackObjectIdStrPtr);GodotAudio.stop_sample(playbackObjectId)}function _godot_audio_sample_stream_is_registered(streamObjectIdStrPtr){const streamObjectId=GodotRuntime.parseString(streamObjectIdStrPtr);return Number(GodotAudio.Sample.getSampleOrNull(streamObjectId)!=null)}function _godot_audio_sample_unregister_stream(streamObjectIdStrPtr){const streamObjectId=GodotRuntime.parseString(streamObjectIdStrPtr);const sample=GodotAudio.Sample.getSampleOrNull(streamObjectId);if(sample!=null){sample.clear()}}function _godot_audio_sample_update_pitch_scale(playbackObjectIdStrPtr,pitchScale){const playbackObjectId=GodotRuntime.parseString(playbackObjectIdStrPtr);GodotAudio.update_sample_pitch_scale(playbackObjectId,pitchScale)}var GodotAudioScript={script:null,create:function(buffer_length,channel_count){GodotAudioScript.script=GodotAudio.ctx.createScriptProcessor(buffer_length,2,channel_count);GodotAudio.driver=GodotAudioScript;return GodotAudioScript.script.bufferSize},start:function(p_in_buf,p_in_size,p_out_buf,p_out_size,onprocess){GodotAudioScript.script.onaudioprocess=function(event){const inb=GodotRuntime.heapSub(HEAPF32,p_in_buf,p_in_size);const input=event.inputBuffer;if(GodotAudio.input){const inlen=input.getChannelData(0).length;for(let ch=0;ch<2;ch++){const data=input.getChannelData(ch);for(let s=0;s<inlen;s++){inb[s*2+ch]=data[s]}}}onprocess();const outb=GodotRuntime.heapSub(HEAPF32,p_out_buf,p_out_size);const output=event.outputBuffer;const channels=output.numberOfChannels;for(let ch=0;ch<channels;ch++){const data=output.getChannelData(ch);for(let sample=0;sample<data.length;sample++){data[sample]=outb[sample*channels+ch]}}};GodotAudioScript.script.connect(GodotAudio.ctx.destination)},get_node:function(){return GodotAudioScript.script},close:function(){return new Promise(function(resolve,reject){GodotAudioScript.script.disconnect();GodotAudioScript.script.onaudioprocess=null;GodotAudioScript.script=null;resolve()})}};function _godot_audio_script_create(buffer_length,channel_count){const buf_len=GodotRuntime.getHeapValue(buffer_length,"i32");try{const out_len=GodotAudioScript.create(buf_len,channel_count);GodotRuntime.setHeapValue(buffer_length,out_len,"i32")}catch(e){GodotRuntime.error("Error starting AudioDriverScriptProcessor",e);return 1}return 0}function _godot_audio_script_start(p_in_buf,p_in_size,p_out_buf,p_out_size,p_cb){const onprocess=GodotRuntime.get_func(p_cb);GodotAudioScript.start(p_in_buf,p_in_size,p_out_buf,p_out_size,onprocess)}var GodotAudioWorklet={promise:null,worklet:null,ring_buffer:null,create:function(channels){const path=GodotConfig.locate_file("godot.audio.worklet.js");GodotAudioWorklet.promise=GodotAudio.ctx.audioWorklet.addModule(path).then(function(){GodotAudioWorklet.worklet=new AudioWorkletNode(GodotAudio.ctx,"godot-processor",{outputChannelCount:[channels]});return Promise.resolve()});GodotAudio.driver=GodotAudioWorklet},start:function(in_buf,out_buf,state){GodotAudioWorklet.promise.then(function(){const node=GodotAudioWorklet.worklet;node.connect(GodotAudio.ctx.destination);node.port.postMessage({cmd:"start",data:[state,in_buf,out_buf]});node.port.onmessage=function(event){GodotRuntime.error(event.data)}})},start_no_threads:function(p_out_buf,p_out_size,out_callback,p_in_buf,p_in_size,in_callback){function RingBuffer(){let wpos=0;let rpos=0;let pending_samples=0;const wbuf=new Float32Array(p_out_size);function send(port){if(pending_samples===0){return}const buffer=GodotRuntime.heapSub(HEAPF32,p_out_buf,p_out_size);const size=buffer.length;const tot_sent=pending_samples;out_callback(wpos,pending_samples);if(wpos+pending_samples>=size){const high=size-wpos;wbuf.set(buffer.subarray(wpos,size));pending_samples-=high;wpos=0}if(pending_samples>0){wbuf.set(buffer.subarray(wpos,wpos+pending_samples),tot_sent-pending_samples)}port.postMessage({cmd:"chunk",data:wbuf.subarray(0,tot_sent)});wpos+=pending_samples;pending_samples=0}this.receive=function(recv_buf){const buffer=GodotRuntime.heapSub(HEAPF32,p_in_buf,p_in_size);const from=rpos;let to_write=recv_buf.length;let high=0;if(rpos+to_write>=p_in_size){high=p_in_size-rpos;buffer.set(recv_buf.subarray(0,high),rpos);to_write-=high;rpos=0}if(to_write){buffer.set(recv_buf.subarray(high,to_write),rpos)}in_callback(from,recv_buf.length);rpos+=to_write};this.consumed=function(size,port){pending_samples+=size;send(port)}}GodotAudioWorklet.ring_buffer=new RingBuffer;GodotAudioWorklet.promise.then(function(){const node=GodotAudioWorklet.worklet;const buffer=GodotRuntime.heapSlice(HEAPF32,p_out_buf,p_out_size);node.connect(GodotAudio.ctx.destination);node.port.postMessage({cmd:"start_nothreads",data:[buffer,p_in_size]});node.port.onmessage=function(event){if(!GodotAudioWorklet.worklet){return}if(event.data["cmd"]==="read"){const read=event.data["data"];GodotAudioWorklet.ring_buffer.consumed(read,GodotAudioWorklet.worklet.port)}else if(event.data["cmd"]==="input"){const buf=event.data["data"];if(buf.length>p_in_size){GodotRuntime.error("Input chunk is too big");return}GodotAudioWorklet.ring_buffer.receive(buf)}else{GodotRuntime.error(event.data)}}})},get_node:function(){return GodotAudioWorklet.worklet},close:function(){return new Promise(function(resolve,reject){if(GodotAudioWorklet.promise===null){return}const p=GodotAudioWorklet.promise;p.then(function(){GodotAudioWorklet.worklet.port.postMessage({cmd:"stop",data:null});GodotAudioWorklet.worklet.disconnect();GodotAudioWorklet.worklet.port.onmessage=null;GodotAudioWorklet.worklet=null;GodotAudioWorklet.promise=null;resolve()}).catch(function(err){GodotRuntime.error(err)})})}};function _godot_audio_worklet_create(channels){try{GodotAudioWorklet.create(channels)}catch(e){GodotRuntime.error("Error starting AudioDriverWorklet",e);return 1}return 0}function _godot_audio_worklet_start_no_threads(p_out_buf,p_out_size,p_out_callback,p_in_buf,p_in_size,p_in_callback){const out_callback=GodotRuntime.get_func(p_out_callback);const in_callback=GodotRuntime.get_func(p_in_callback);GodotAudioWorklet.start_no_threads(p_out_buf,p_out_size,out_callback,p_in_buf,p_in_size,in_callback)}function _godot_js_config_canvas_id_get(p_ptr,p_ptr_max){GodotRuntime.stringToHeap(`#${GodotConfig.canvas.id}`,p_ptr,p_ptr_max)}function _godot_js_config_locale_get(p_ptr,p_ptr_max){GodotRuntime.stringToHeap(GodotConfig.locale,p_ptr,p_ptr_max)}var GodotDisplayCursor={shape:"default",visible:true,cursors:{},set_style:function(style){GodotConfig.canvas.style.cursor=style},set_shape:function(shape){GodotDisplayCursor.shape=shape;let css=shape;if(shape in GodotDisplayCursor.cursors){const c=GodotDisplayCursor.cursors[shape];css=`url("${c.url}") ${c.x} ${c.y}, default`}if(GodotDisplayCursor.visible){GodotDisplayCursor.set_style(css)}},clear:function(){GodotDisplayCursor.set_style("");GodotDisplayCursor.shape="default";GodotDisplayCursor.visible=true;Object.keys(GodotDisplayCursor.cursors).forEach(function(key){URL.revokeObjectURL(GodotDisplayCursor.cursors[key]);delete GodotDisplayCursor.cursors[key]})},lockPointer:function(){const canvas=GodotConfig.canvas;if(canvas.requestPointerLock){canvas.requestPointerLock()}},releasePointer:function(){if(document.exitPointerLock){document.exitPointerLock()}},isPointerLocked:function(){return document.pointerLockElement===GodotConfig.canvas}};var GodotEventListeners={handlers:[],has:function(target,event,method,capture){return GodotEventListeners.handlers.findIndex(function(e){return e.target===target&&e.event===event&&e.method===method&&e.capture===capture})!==-1},add:function(target,event,method,capture){if(GodotEventListeners.has(target,event,method,capture)){return}function Handler(p_target,p_event,p_method,p_capture){this.target=p_target;this.event=p_event;this.method=p_method;this.capture=p_capture}GodotEventListeners.handlers.push(new Handler(target,event,method,capture));target.addEventListener(event,method,capture)},clear:function(){GodotEventListeners.handlers.forEach(function(h){h.target.removeEventListener(h.event,h.method,h.capture)});GodotEventListeners.handlers.length=0}};var _emscripten_webgl_do_get_current_context=()=>GL.currentContext?GL.currentContext.handle:0;var _emscripten_webgl_get_current_context=_emscripten_webgl_do_get_current_context;var GodotDisplayScreen={desired_size:[0,0],hidpi:true,getPixelRatio:function(){return GodotDisplayScreen.hidpi?window.devicePixelRatio||1:1},isFullscreen:function(){const elem=document.fullscreenElement||document.mozFullscreenElement||document.webkitFullscreenElement||document.msFullscreenElement;if(elem){return elem===document.documentElement}return document.fullscreen||document.mozFullScreen||document.webkitIsFullscreen},hasFullscreen:function(){return document.fullscreenEnabled||document.mozFullScreenEnabled||document.webkitFullscreenEnabled},requestFullscreen:function(){if(!GodotDisplayScreen.hasFullscreen()){return 1}const canvas=document.documentElement;try{const promise=(canvas.requestFullscreen||canvas.msRequestFullscreen||canvas.mozRequestFullScreen||canvas.mozRequestFullscreen||canvas.webkitRequestFullscreen).call(canvas);if(promise){promise.catch(function(){})}}catch(e){return 1}return 0},exitFullscreen:function(){if(!GodotDisplayScreen.isFullscreen()){return 0}try{const promise=document.exitFullscreen();if(promise){promise.catch(function(){})}}catch(e){return 1}return 0},_updateGL:function(){const gl_context_handle=_emscripten_webgl_get_current_context();const gl=GL.getContext(gl_context_handle);if(gl){GL.resizeOffscreenFramebuffer(gl)}},updateSize:function(){const isFullscreen=GodotDisplayScreen.isFullscreen();const wantsFullWindow=GodotConfig.canvas_resize_policy===2;const noResize=GodotConfig.canvas_resize_policy===0;const dWidth=GodotDisplayScreen.desired_size[0];const dHeight=GodotDisplayScreen.desired_size[1];const canvas=GodotConfig.canvas;let width=dWidth;let height=dHeight;if(noResize){if(canvas.width!==width||canvas.height!==height){GodotDisplayScreen.desired_size=[canvas.width,canvas.height];GodotDisplayScreen._updateGL();return 1}return 0}const scale=GodotDisplayScreen.getPixelRatio();if(isFullscreen||wantsFullWindow){window.llTurn.look();[width,height]=window.llTurn.dots(scale)}const csw=`${width/scale}px`;const csh=`${height/scale}px`;if(window.llTurn.took!==csw+csh||canvas.width!==width||canvas.height!==height){window.llTurn.took=csw+csh;canvas.width=width;canvas.height=height;canvas.style.width=csw;canvas.style.height=csh;GodotDisplayScreen._updateGL();return 1}return 0}};var GodotInputGamepads={samples:[],get_pads:function(){try{const pads=navigator.getGamepads();if(pads){return pads}return[]}catch(e){return[]}},get_samples:function(){return GodotInputGamepads.samples},get_sample:function(index){const samples=GodotInputGamepads.samples;return index<samples.length?samples[index]:null},sample:function(){const pads=GodotInputGamepads.get_pads();const samples=[];for(let i=0;i<pads.length;i++){const pad=pads[i];if(!pad){samples.push(null);continue}const s={standard:pad.mapping==="standard",buttons:[],axes:[],connected:pad.connected};for(let b=0;b<pad.buttons.length;b++){s.buttons.push(pad.buttons[b].value)}for(let a=0;a<pad.axes.length;a++){s.axes.push(pad.axes[a])}samples.push(s)}GodotInputGamepads.samples=samples},init:function(onchange){GodotInputGamepads.samples=[];function add(pad){const guid=GodotInputGamepads.get_guid(pad);const c_id=GodotRuntime.allocString(pad.id);const c_guid=GodotRuntime.allocString(guid);onchange(pad.index,1,c_id,c_guid);GodotRuntime.free(c_id);GodotRuntime.free(c_guid)}const pads=GodotInputGamepads.get_pads();for(let i=0;i<pads.length;i++){if(pads[i]){add(pads[i])}}GodotEventListeners.add(window,"gamepadconnected",function(evt){if(evt.gamepad){add(evt.gamepad)}},false);GodotEventListeners.add(window,"gamepaddisconnected",function(evt){if(evt.gamepad){onchange(evt.gamepad.index,0)}},false)},get_guid:function(pad){if(pad.mapping){return pad.mapping}const ua=navigator.userAgent;let os="Unknown";if(ua.indexOf("Android")>=0){os="Android"}else if(ua.indexOf("Linux")>=0){os="Linux"}else if(ua.indexOf("iPhone")>=0){os="iOS"}else if(ua.indexOf("Macintosh")>=0){os="MacOSX"}else if(ua.indexOf("Windows")>=0){os="Windows"}const id=pad.id;const exp1=/vendor: ([0-9a-f]{4}) product: ([0-9a-f]{4})/i;const exp2=/^([0-9a-f]+)-([0-9a-f]+)-/i;let vendor="";let product="";if(exp1.test(id)){const match=exp1.exec(id);vendor=match[1].padStart(4,"0");product=match[2].padStart(4,"0")}else if(exp2.test(id)){const match=exp2.exec(id);vendor=match[1].padStart(4,"0");product=match[2].padStart(4,"0")}if(!vendor||!product){return`${os}Unknown`}return os+vendor+product}};var GodotInputDragDrop={promises:[],pending_files:[],add_entry:function(entry){if(entry.isDirectory){GodotInputDragDrop.add_dir(entry)}else if(entry.isFile){GodotInputDragDrop.add_file(entry)}else{GodotRuntime.error("Unrecognized entry...",entry)}},add_dir:function(entry){GodotInputDragDrop.promises.push(new Promise(function(resolve,reject){const reader=entry.createReader();reader.readEntries(function(entries){for(let i=0;i<entries.length;i++){GodotInputDragDrop.add_entry(entries[i])}resolve()})}))},add_file:function(entry){GodotInputDragDrop.promises.push(new Promise(function(resolve,reject){entry.file(function(file){const reader=new FileReader;reader.onload=function(){const f={path:file.relativePath||file.webkitRelativePath,name:file.name,type:file.type,size:file.size,data:reader.result};if(!f["path"]){f["path"]=f["name"]}GodotInputDragDrop.pending_files.push(f);resolve()};reader.onerror=function(){GodotRuntime.print("Error reading file");reject()};reader.readAsArrayBuffer(file)},function(err){GodotRuntime.print("Error!");reject()})}))},process:function(resolve,reject){if(GodotInputDragDrop.promises.length===0){resolve();return}GodotInputDragDrop.promises.pop().then(function(){setTimeout(function(){GodotInputDragDrop.process(resolve,reject)},0)})},_process_event:function(ev,callback){ev.preventDefault();if(ev.dataTransfer.items){for(let i=0;i<ev.dataTransfer.items.length;i++){const item=ev.dataTransfer.items[i];let entry=null;if("getAsEntry"in item){entry=item.getAsEntry()}else if("webkitGetAsEntry"in item){entry=item.webkitGetAsEntry()}if(entry){GodotInputDragDrop.add_entry(entry)}}}else{GodotRuntime.error("File upload not supported")}new Promise(GodotInputDragDrop.process).then(function(){const DROP=`/tmp/drop-${parseInt(Math.random()*(1<<30),10)}/`;const drops=[];const files=[];FS.mkdir(DROP.slice(0,-1));GodotInputDragDrop.pending_files.forEach(elem=>{const path=elem["path"];GodotFS.copy_to_fs(DROP+path,elem["data"]);let idx=path.indexOf("/");if(idx===-1){drops.push(DROP+path)}else{const sub=path.substr(0,idx);idx=sub.indexOf("/");if(idx<0&&drops.indexOf(DROP+sub)===-1){drops.push(DROP+sub)}}files.push(DROP+path)});GodotInputDragDrop.promises=[];GodotInputDragDrop.pending_files=[];callback(drops);if(GodotConfig.persistent_drops){GodotOS.atexit(function(resolve,reject){GodotInputDragDrop.remove_drop(files,DROP);resolve()})}else{GodotInputDragDrop.remove_drop(files,DROP)}})},remove_drop:function(files,drop_path){const dirs=[drop_path.substr(0,drop_path.length-1)];files.forEach(function(file){FS.unlink(file);let dir=file.replace(drop_path,"");let idx=dir.lastIndexOf("/");while(idx>0){dir=dir.substr(0,idx);if(dirs.indexOf(drop_path+dir)===-1){dirs.push(drop_path+dir)}idx=dir.lastIndexOf("/")}});dirs.sort(function(a,b){const al=(a.match(/\//g)||[]).length;const bl=(b.match(/\//g)||[]).length;if(al>bl){return-1}else if(al<bl){return 1}return 0}).forEach(function(dir){FS.rmdir(dir)})},handler:function(callback){return function(ev){GodotInputDragDrop._process_event(ev,callback)}}};var GodotIME={ime:null,active:false,focusTimerIntervalId:-1,getModifiers:function(evt){return evt.shiftKey+0+(evt.altKey+0<<1)+(evt.ctrlKey+0<<2)+(evt.metaKey+0<<3)},ime_active:function(active){function clearFocusTimerInterval(){clearInterval(GodotIME.focusTimerIntervalId);GodotIME.focusTimerIntervalId=-1}function focusTimer(){if(GodotIME.ime==null){clearFocusTimerInterval();return}GodotIME.ime.focus()}if(GodotIME.focusTimerIntervalId>-1){clearFocusTimerInterval()}if(GodotIME.ime==null){return}GodotIME.active=active;if(active){GodotIME.ime.style.display="block";GodotIME.focusTimerIntervalId=setInterval(focusTimer,100)}else{GodotIME.ime.style.display="none";GodotConfig.canvas.focus()}},ime_position:function(x,y){if(GodotIME.ime==null){return}const canvas=GodotConfig.canvas;const rect=canvas.getBoundingClientRect();const rw=canvas.width/rect.width;const rh=canvas.height/rect.height;const clx=x/rw+rect.x;const cly=y/rh+rect.y;GodotIME.ime.style.left=`${clx}px`;GodotIME.ime.style.top=`${cly}px`},init:function(ime_cb,key_cb,code,key){function key_event_cb(pressed,evt){const modifiers=GodotIME.getModifiers(evt);GodotRuntime.stringToHeap(evt.code,code,32);GodotRuntime.stringToHeap(evt.key,key,32);key_cb(pressed,evt.repeat,modifiers);evt.preventDefault()}function ime_event_cb(event){if(GodotIME.ime==null){return}switch(event.type){case"compositionstart":ime_cb(0,null);GodotIME.ime.innerHTML="";break;case"compositionupdate":{const ptr=GodotRuntime.allocString(event.data);ime_cb(1,ptr);GodotRuntime.free(ptr)}break;case"compositionend":{const ptr=GodotRuntime.allocString(event.data);ime_cb(2,ptr);GodotRuntime.free(ptr);GodotIME.ime.innerHTML=""}break;default:}}const ime=document.createElement("div");ime.className="ime";ime.style.background="none";ime.style.opacity=0;ime.style.position="fixed";ime.style.textAlign="left";ime.style.fontSize="1px";ime.style.left="0px";ime.style.top="0px";ime.style.width="100%";ime.style.height="40px";ime.style.pointerEvents="none";ime.style.display="none";ime.contentEditable="true";GodotEventListeners.add(ime,"compositionstart",ime_event_cb,false);GodotEventListeners.add(ime,"compositionupdate",ime_event_cb,false);GodotEventListeners.add(ime,"compositionend",ime_event_cb,false);GodotEventListeners.add(ime,"keydown",key_event_cb.bind(null,1),false);GodotEventListeners.add(ime,"keyup",key_event_cb.bind(null,0),false);ime.onblur=function(){this.style.display="none";GodotConfig.canvas.focus();GodotIME.active=false};GodotConfig.canvas.parentElement.appendChild(ime);GodotIME.ime=ime},clear:function(){if(GodotIME.ime==null){return}if(GodotIME.focusTimerIntervalId>-1){clearInterval(GodotIME.focusTimerIntervalId);GodotIME.focusTimerIntervalId=-1}GodotIME.ime.remove();GodotIME.ime=null}};var GodotInput={inputKeyCallback:null,setInputKeyData:null,getModifiers:function(evt){return evt.shiftKey+0+(evt.altKey+0<<1)+(evt.ctrlKey+0<<2)+(evt.metaKey+0<<3)},computePosition:function(evt,rect){const canvas=GodotConfig.canvas;if(window.llTurn.on){return[(evt.clientY-rect.y)*canvas.width/rect.height,(rect.x+rect.width-evt.clientX)*canvas.height/rect.width]}const rw=canvas.width/rect.width;const rh=canvas.height/rect.height;const x=(evt.clientX-rect.x)*rw;const y=(evt.clientY-rect.y)*rh;return[x,y]},onKeyEvent:function(pIsPressed,pEvent){if(GodotInput.inputKeyCallback==null){throw new TypeError("GodotInput.onKeyEvent(): GodotInput.inputKeyCallback is null, cannot process key event.")}if(GodotInput.setInputKeyData==null){throw new TypeError("GodotInput.onKeyEvent(): GodotInput.setInputKeyData is null, cannot process key event.")}const modifiers=GodotInput.getModifiers(pEvent);GodotInput.setInputKeyData(pEvent.code,pEvent.key);GodotInput.inputKeyCallback(pIsPressed?1:0,pEvent.repeat,modifiers);pEvent.preventDefault()}};var GodotDisplayVK={textinput:null,textarea:null,available:function(){return GodotConfig.virtual_keyboard&&"ontouchstart"in window},init:function(input_cb){function create(what){const elem=document.createElement(what);elem.style.display="none";elem.style.position="absolute";elem.style.zIndex="-1";elem.style.background="transparent";elem.style.padding="0px";elem.style.margin="0px";elem.style.overflow="hidden";elem.style.width="0px";elem.style.height="0px";elem.style.border="0px";elem.style.outline="none";elem.readonly=true;elem.disabled=true;GodotEventListeners.add(elem,"input",function(evt){const c_str=GodotRuntime.allocString(elem.value);input_cb(c_str,elem.selectionEnd);GodotRuntime.free(c_str)},false);if(what==="input"){const onKey=(pEvent,pEventName)=>{if(pEvent.key!=="Enter"){return}GodotInput.onKeyEvent(pEventName==="keydown",pEvent)};GodotEventListeners.add(elem,"keydown",pEvent=>onKey(pEvent,"keydown"),false);GodotEventListeners.add(elem,"keyup",pEvent=>onKey(pEvent,"keyup"),false)}GodotEventListeners.add(elem,"blur",function(evt){elem.style.display="none";elem.readonly=true;elem.disabled=true},false);GodotConfig.canvas.insertAdjacentElement("beforebegin",elem);return elem}GodotDisplayVK.textinput=create("input");GodotDisplayVK.textarea=create("textarea");GodotDisplayVK.updateSize()},show:function(text,type,start,end){if(!GodotDisplayVK.textinput||!GodotDisplayVK.textarea){return}if(GodotDisplayVK.textinput.style.display!==""||GodotDisplayVK.textarea.style.display!==""){GodotDisplayVK.hide()}GodotDisplayVK.updateSize();let elem=GodotDisplayVK.textinput;switch(type){case 0:elem.type="text";elem.inputmode="";break;case 1:elem=GodotDisplayVK.textarea;break;case 2:elem.type="text";elem.inputmode="numeric";break;case 3:elem.type="text";elem.inputmode="decimal";break;case 4:elem.type="tel";elem.inputmode="";break;case 5:elem.type="email";elem.inputmode="";break;case 6:elem.type="password";elem.inputmode="";break;case 7:elem.type="url";elem.inputmode="";break;default:elem.type="text";elem.inputmode="";break}elem.readonly=false;elem.disabled=false;elem.value=text;elem.style.display="block";elem.focus();elem.setSelectionRange(start,end)},hide:function(){if(!GodotDisplayVK.textinput||!GodotDisplayVK.textarea){return}[GodotDisplayVK.textinput,GodotDisplayVK.textarea].forEach(function(elem){elem.blur();elem.style.display="none";elem.value=""})},updateSize:function(){if(!GodotDisplayVK.textinput||!GodotDisplayVK.textarea){return}const rect=GodotConfig.canvas.getBoundingClientRect();function update(elem){elem.style.left=`${rect.left}px`;elem.style.top=`${rect.top}px`;elem.style.width=`${rect.width}px`;elem.style.height=`${rect.height}px`}update(GodotDisplayVK.textinput);update(GodotDisplayVK.textarea)},clear:function(){if(GodotDisplayVK.textinput){GodotDisplayVK.textinput.remove();GodotDisplayVK.textinput=null}if(GodotDisplayVK.textarea){GodotDisplayVK.textarea.remove();GodotDisplayVK.textarea=null}}};var GodotDisplay={window_icon:"",getDPI:function(){const dpi=Math.round(window.devicePixelRatio*96);return dpi>=96?dpi:96}};function _godot_js_display_alert(p_text){window.alert(GodotRuntime.parseString(p_text))}function _godot_js_display_canvas_focus(){GodotConfig.canvas.focus()}function _godot_js_display_canvas_is_focused(){return document.activeElement===GodotConfig.canvas}function _godot_js_display_clipboard_get(callback){const func=GodotRuntime.get_func(callback);try{navigator.clipboard.readText().then(function(result){const ptr=GodotRuntime.allocString(result);func(ptr);GodotRuntime.free(ptr)}).catch(function(e){})}catch(e){}}function _godot_js_display_clipboard_set(p_text){const text=GodotRuntime.parseString(p_text);if(!navigator.clipboard||!navigator.clipboard.writeText){return 1}navigator.clipboard.writeText(text).catch(function(e){GodotRuntime.error("Setting OS clipboard is only possible from an input callback for the Web platform. Exception:",e)});return 0}function _godot_js_display_cursor_is_hidden(){return!GodotDisplayCursor.visible}function _godot_js_display_cursor_is_locked(){return GodotDisplayCursor.isPointerLocked()?1:0}function _godot_js_display_cursor_lock_set(p_lock){if(p_lock){GodotDisplayCursor.lockPointer()}else{GodotDisplayCursor.releasePointer()}}function _godot_js_display_cursor_set_custom_shape(p_shape,p_ptr,p_len,p_hotspot_x,p_hotspot_y){const shape=GodotRuntime.parseString(p_shape);const old_shape=GodotDisplayCursor.cursors[shape];if(p_len>0){const png=new Blob([GodotRuntime.heapSlice(HEAPU8,p_ptr,p_len)],{type:"image/png"});const url=URL.createObjectURL(png);GodotDisplayCursor.cursors[shape]={url,x:p_hotspot_x,y:p_hotspot_y}}else{delete GodotDisplayCursor.cursors[shape]}if(shape===GodotDisplayCursor.shape){GodotDisplayCursor.set_shape(GodotDisplayCursor.shape)}if(old_shape){URL.revokeObjectURL(old_shape.url)}}function _godot_js_display_cursor_set_shape(p_string){GodotDisplayCursor.set_shape(GodotRuntime.parseString(p_string))}function _godot_js_display_cursor_set_visible(p_visible){const visible=p_visible!==0;if(visible===GodotDisplayCursor.visible){return}GodotDisplayCursor.visible=visible;if(visible){GodotDisplayCursor.set_shape(GodotDisplayCursor.shape)}else{GodotDisplayCursor.set_style("none")}}function _godot_js_display_desired_size_set(width,height){GodotDisplayScreen.desired_size=[width,height];GodotDisplayScreen.updateSize()}function _godot_js_display_fullscreen_cb(callback){const canvas=GodotConfig.canvas;const func=GodotRuntime.get_func(callback);function change_cb(evt){if(evt.target===document.documentElement||evt.target===document){func(GodotDisplayScreen.isFullscreen())}}GodotEventListeners.add(document,"fullscreenchange",change_cb,false);GodotEventListeners.add(document,"mozfullscreenchange",change_cb,false);GodotEventListeners.add(document,"webkitfullscreenchange",change_cb,false)}function _godot_js_display_fullscreen_exit(){return GodotDisplayScreen.exitFullscreen()}function _godot_js_display_fullscreen_request(){return GodotDisplayScreen.requestFullscreen()}function _godot_js_display_has_webgl(p_version){if(p_version!==1&&p_version!==2){return false}try{return!!document.createElement("canvas").getContext(p_version===2?"webgl2":"webgl")}catch(e){}return false}function _godot_js_display_is_swap_ok_cancel(){const win=["Windows","Win64","Win32","WinCE"];const plat=navigator.platform||"";if(win.indexOf(plat)!==-1){return 1}return 0}function _godot_js_display_notification_cb(callback,p_enter,p_exit,p_in,p_out){const canvas=GodotConfig.canvas;const func=GodotRuntime.get_func(callback);const notif=[p_enter,p_exit,p_in,p_out];["mouseover","mouseleave","focus","blur"].forEach(function(evt_name,idx){GodotEventListeners.add(canvas,evt_name,function(){func(notif[idx])},true)})}function _godot_js_display_pixel_ratio_get(){return GodotDisplayScreen.getPixelRatio()}function _godot_js_display_screen_dpi_get(){return GodotDisplay.getDPI()}function _godot_js_display_screen_size_get(width,height){const scale=GodotDisplayScreen.getPixelRatio();GodotRuntime.setHeapValue(width,window.screen.width*scale,"i32");GodotRuntime.setHeapValue(height,window.screen.height*scale,"i32")}function _godot_js_display_setup_canvas(p_width,p_height,p_fullscreen,p_hidpi){const canvas=GodotConfig.canvas;GodotEventListeners.add(canvas,"contextmenu",function(ev){ev.preventDefault()},false);canvas.llSave=function(){ABORT=true;if(GodotAudio.ctx)GodotAudio.ctx.suspend();return GodotFS.sync()};GodotDisplayScreen.hidpi=!!p_hidpi;switch(GodotConfig.canvas_resize_policy){case 0:GodotDisplayScreen.desired_size=[canvas.width,canvas.height];break;case 1:GodotDisplayScreen.desired_size=[p_width,p_height];break;default:canvas.style.position="absolute";canvas.style.top=0;canvas.style.left=0;break}GodotDisplayScreen.updateSize();if(p_fullscreen){GodotDisplayScreen.requestFullscreen()}}function _godot_js_display_size_update(){const updated=GodotDisplayScreen.updateSize();if(updated){GodotDisplayVK.updateSize()}return updated}function _godot_js_display_touchscreen_is_available(){return"ontouchstart"in window}function _godot_js_display_tts_available(){return"speechSynthesis"in window}function _godot_js_display_vk_available(){return GodotDisplayVK.available()}function _godot_js_display_vk_cb(p_input_cb){const input_cb=GodotRuntime.get_func(p_input_cb);if(GodotDisplayVK.available()){GodotDisplayVK.init(input_cb)}}function _godot_js_display_vk_hide(){GodotDisplayVK.hide()}function _godot_js_display_vk_show(p_text,p_type,p_start,p_end){const text=GodotRuntime.parseString(p_text);const start=p_start>0?p_start:0;const end=p_end>0?p_end:start;GodotDisplayVK.show(text,p_type,start,end)}function _godot_js_display_window_blur_cb(callback){const func=GodotRuntime.get_func(callback);GodotEventListeners.add(window,"blur",function(){func()},false)}function _godot_js_display_window_icon_set(p_ptr,p_len){let link=document.getElementById("-gd-engine-icon");const old_icon=GodotDisplay.window_icon;if(p_ptr){if(link===null){link=document.createElement("link");link.rel="icon";link.id="-gd-engine-icon";document.head.appendChild(link)}const png=new Blob([GodotRuntime.heapSlice(HEAPU8,p_ptr,p_len)],{type:"image/png"});GodotDisplay.window_icon=URL.createObjectURL(png);link.href=GodotDisplay.window_icon}else{if(link){link.remove()}GodotDisplay.window_icon=null}if(old_icon){URL.revokeObjectURL(old_icon)}}function _godot_js_display_window_size_get(p_width,p_height){GodotRuntime.setHeapValue(p_width,GodotConfig.canvas.width,"i32");GodotRuntime.setHeapValue(p_height,GodotConfig.canvas.height,"i32")}function _godot_js_display_window_title_set(p_data){document.title=GodotRuntime.parseString(p_data)}function _godot_js_emscripten_get_version(){const emscriptenVersionPtr=GodotRuntime.allocString("4.0.20");return emscriptenVersionPtr}function _godot_js_eval(p_js,p_use_global_ctx,p_union_ptr,p_byte_arr,p_byte_arr_write,p_callback){const js_code=GodotRuntime.parseString(p_js);let eval_ret=null;try{if(p_use_global_ctx){const global_eval=eval;eval_ret=global_eval(js_code)}else{eval_ret=eval(js_code)}}catch(e){GodotRuntime.error(e)}switch(typeof eval_ret){case"boolean":GodotRuntime.setHeapValue(p_union_ptr,eval_ret,"i32");return 1;case"number":GodotRuntime.setHeapValue(p_union_ptr,eval_ret,"double");return 3;case"string":GodotRuntime.setHeapValue(p_union_ptr,GodotRuntime.allocString(eval_ret),"*");return 4;case"object":if(eval_ret===null){break}if(ArrayBuffer.isView(eval_ret)&&!(eval_ret instanceof Uint8Array)){eval_ret=new Uint8Array(eval_ret.buffer)}else if(eval_ret instanceof ArrayBuffer){eval_ret=new Uint8Array(eval_ret)}if(eval_ret instanceof Uint8Array){const func=GodotRuntime.get_func(p_callback);const bytes_ptr=func(p_byte_arr,p_byte_arr_write,eval_ret.length);HEAPU8.set(eval_ret,bytes_ptr);return 29}break}return 0}var IDHandler={_last_id:0,_references:{},get:function(p_id){return IDHandler._references[p_id]},add:function(p_data){const id=++IDHandler._last_id;IDHandler._references[id]=p_data;return id},remove:function(p_id){delete IDHandler._references[p_id]}};var GodotFetch={onread:function(id,result){const obj=IDHandler.get(id);if(!obj){return}if(result.value){obj.chunks.push(result.value)}obj.reading=false;obj.done=result.done},onresponse:function(id,response){const obj=IDHandler.get(id);if(!obj){return}let chunked=false;response.headers.forEach(function(value,header){const v=value.toLowerCase().trim();const h=header.toLowerCase().trim();if(h==="transfer-encoding"&&v==="chunked"){chunked=true}});obj.status=response.status;obj.response=response;obj.reader=response.body?.getReader();obj.chunked=chunked},onerror:function(id,err){GodotRuntime.error(err);const obj=IDHandler.get(id);if(!obj){return}obj.error=err},create:function(method,url,headers,body){const obj={request:null,response:null,reader:null,error:null,done:false,reading:false,status:0,chunks:[]};const id=IDHandler.add(obj);const init={method,headers,body};obj.request=fetch(url,init);obj.request.then(GodotFetch.onresponse.bind(null,id)).catch(GodotFetch.onerror.bind(null,id));return id},free:function(id){const obj=IDHandler.get(id);if(!obj){return}IDHandler.remove(id);if(!obj.request){return}obj.request.then(function(response){response.abort()}).catch(function(e){})},read:function(id){const obj=IDHandler.get(id);if(!obj){return}if(obj.reader&&!obj.reading){if(obj.done){obj.reader=null;return}obj.reading=true;obj.reader.read().then(GodotFetch.onread.bind(null,id)).catch(GodotFetch.onerror.bind(null,id))}else if(obj.reader==null&&obj.response.body==null){obj.reading=true;GodotFetch.onread(id,{value:undefined,done:true})}}};function _godot_js_fetch_create(p_method,p_url,p_headers,p_headers_size,p_body,p_body_size){const method=GodotRuntime.parseString(p_method);const url=GodotRuntime.parseString(p_url);const headers=GodotRuntime.parseStringArray(p_headers,p_headers_size);const body=p_body_size?GodotRuntime.heapSlice(HEAP8,p_body,p_body_size):null;return GodotFetch.create(method,url,headers.map(function(hv){const idx=hv.indexOf(":");if(idx<=0){return[]}return[hv.slice(0,idx).trim(),hv.slice(idx+1).trim()]}).filter(function(v){return v.length===2}),body)}function _godot_js_fetch_free(id){GodotFetch.free(id)}function _godot_js_fetch_http_status_get(p_id){const obj=IDHandler.get(p_id);if(!obj||!obj.response){return 0}return obj.status}function _godot_js_fetch_is_chunked(p_id){const obj=IDHandler.get(p_id);if(!obj||!obj.response){return-1}return obj.chunked?1:0}function _godot_js_fetch_read_chunk(p_id,p_buf,p_buf_size){const obj=IDHandler.get(p_id);if(!obj||!obj.response){return 0}let to_read=p_buf_size;const chunks=obj.chunks;while(to_read&&chunks.length){const chunk=obj.chunks[0];if(chunk.length>to_read){GodotRuntime.heapCopy(HEAP8,chunk.slice(0,to_read),p_buf);chunks[0]=chunk.slice(to_read);to_read=0}else{GodotRuntime.heapCopy(HEAP8,chunk,p_buf);to_read-=chunk.length;chunks.pop()}}if(!chunks.length){GodotFetch.read(p_id)}return p_buf_size-to_read}function _godot_js_fetch_read_headers(p_id,p_parse_cb,p_ref){const obj=IDHandler.get(p_id);if(!obj||!obj.response){return 1}const cb=GodotRuntime.get_func(p_parse_cb);const arr=[];obj.response.headers.forEach(function(v,h){arr.push(`${h}:${v}`)});const c_ptr=GodotRuntime.allocStringArray(arr);cb(arr.length,c_ptr,p_ref);GodotRuntime.freeStringArray(c_ptr,arr.length);return 0}function _godot_js_fetch_state_get(p_id){const obj=IDHandler.get(p_id);if(!obj){return-1}if(obj.error){return-1}if(!obj.response){return 0}if(obj.reader||obj.response.body==null&&!obj.done){return 1}if(obj.done){return 2}return-1}function _godot_js_input_drop_files_cb(callback){const func=GodotRuntime.get_func(callback);const dropFiles=function(files){const args=files||[];if(!args.length){return}const argc=args.length;const argv=GodotRuntime.allocStringArray(args);func(argv,argc);GodotRuntime.freeStringArray(argv,argc)};const canvas=GodotConfig.canvas;GodotEventListeners.add(canvas,"dragover",function(ev){ev.preventDefault()},false);GodotEventListeners.add(canvas,"drop",GodotInputDragDrop.handler(dropFiles))}function _godot_js_input_gamepad_cb(change_cb){const onchange=GodotRuntime.get_func(change_cb);GodotInputGamepads.init(onchange)}function _godot_js_input_gamepad_sample(){GodotInputGamepads.sample();return 0}function _godot_js_input_gamepad_sample_count(){return GodotInputGamepads.get_samples().length}function _godot_js_input_gamepad_sample_get(p_index,r_btns,r_btns_num,r_axes,r_axes_num,r_standard){const sample=GodotInputGamepads.get_sample(p_index);if(!sample||!sample.connected){return 1}const btns=sample.buttons;const btns_len=btns.length<16?btns.length:16;for(let i=0;i<btns_len;i++){GodotRuntime.setHeapValue(r_btns+(i<<2),btns[i],"float")}GodotRuntime.setHeapValue(r_btns_num,btns_len,"i32");const axes=sample.axes;const axes_len=axes.length<10?axes.length:10;for(let i=0;i<axes_len;i++){GodotRuntime.setHeapValue(r_axes+(i<<2),axes[i],"float")}GodotRuntime.setHeapValue(r_axes_num,axes_len,"i32");const is_standard=sample.standard?1:0;GodotRuntime.setHeapValue(r_standard,is_standard,"i32");return 0}var _godot_js_input_key_cb=function(pCallback,pCodePtr,pKeyPtr){GodotInput.inputKeyCallback=GodotRuntime.get_func(pCallback);GodotInput.setInputKeyData=(pCode,pKey)=>{GodotRuntime.stringToHeap(pCode,pCodePtr,32);GodotRuntime.stringToHeap(pKey,pKeyPtr,32)};GodotEventListeners.add(GodotConfig.canvas,"keydown",GodotInput.onKeyEvent.bind(null,true),false);GodotEventListeners.add(GodotConfig.canvas,"keyup",GodotInput.onKeyEvent.bind(null,false),false)};function _godot_js_input_mouse_button_cb(callback){const func=GodotRuntime.get_func(callback);const canvas=GodotConfig.canvas;function button_cb(p_pressed,evt){const rect=canvas.getBoundingClientRect();const pos=GodotInput.computePosition(evt,rect);const modifiers=GodotInput.getModifiers(evt);if(p_pressed){GodotConfig.canvas.focus()}if(func(p_pressed,evt.button,pos[0],pos[1],modifiers)){evt.preventDefault()}}GodotEventListeners.add(canvas,"mousedown",button_cb.bind(null,1),false);GodotEventListeners.add(window,"mouseup",button_cb.bind(null,0),false)}function _godot_js_input_mouse_move_cb(callback){const func=GodotRuntime.get_func(callback);const canvas=GodotConfig.canvas;function move_cb(evt){const rect=canvas.getBoundingClientRect();const pos=GodotInput.computePosition(evt,rect);const rw=canvas.width/rect.width;const rh=canvas.height/rect.height;const its=window.llTurn.on;const rel_pos_x=its?evt.movementY*canvas.width/rect.height:evt.movementX*rw;const rel_pos_y=its?-evt.movementX*canvas.height/rect.width:evt.movementY*rh;const modifiers=GodotInput.getModifiers(evt);func(pos[0],pos[1],rel_pos_x,rel_pos_y,modifiers,evt.pressure)}GodotEventListeners.add(window,"pointermove",move_cb,false)}function _godot_js_input_mouse_wheel_cb(callback){const func=GodotRuntime.get_func(callback);function wheel_cb(evt){if(func(evt.deltaMode,evt.deltaX??0,evt.deltaY??0)){evt.preventDefault()}}GodotEventListeners.add(GodotConfig.canvas,"wheel",wheel_cb,false)}function _godot_js_input_paste_cb(callback){const func=GodotRuntime.get_func(callback);GodotEventListeners.add(window,"paste",function(evt){const text=evt.clipboardData.getData("text");const ptr=GodotRuntime.allocString(text);func(ptr);GodotRuntime.free(ptr)},false)}function _godot_js_input_touch_cb(callback,ids,coords){const func=GodotRuntime.get_func(callback);const canvas=GodotConfig.canvas;function touch_cb(type,evt){if(type===0){GodotConfig.canvas.focus()}const rect=canvas.getBoundingClientRect();const touches=evt.changedTouches;for(let i=0;i<touches.length;i++){const touch=touches[i];const pos=GodotInput.computePosition(touch,rect);GodotRuntime.setHeapValue(coords+i*2*8,pos[0],"double");GodotRuntime.setHeapValue(coords+(i*2+1)*8,pos[1],"double");GodotRuntime.setHeapValue(ids+i*4,touch.identifier,"i32")}func(type,touches.length);if(evt.cancelable){evt.preventDefault()}}GodotEventListeners.add(canvas,"touchstart",touch_cb.bind(null,0),false);GodotEventListeners.add(canvas,"touchend",touch_cb.bind(null,1),false);GodotEventListeners.add(canvas,"touchcancel",touch_cb.bind(null,1),false);GodotEventListeners.add(canvas,"touchmove",touch_cb.bind(null,2),false)}function _godot_js_input_vibrate_handheld(p_duration_ms){if(typeof navigator.vibrate!=="function"){GodotRuntime.print("This browser does not support vibration.")}else{navigator.vibrate(p_duration_ms)}}function _godot_js_is_ime_focused(){return GodotIME.active}function _godot_js_os_download_buffer(p_ptr,p_size,p_name,p_mime){const buf=GodotRuntime.heapSlice(HEAP8,p_ptr,p_size);const name=GodotRuntime.parseString(p_name);const mime=GodotRuntime.parseString(p_mime);const blob=new Blob([buf],{type:mime});const url=window.URL.createObjectURL(blob);const a=document.createElement("a");a.href=url;a.download=name;a.style.display="none";document.body.appendChild(a);a.click();a.remove();window.URL.revokeObjectURL(url)}function _godot_js_os_execute(p_json){const json_args=GodotRuntime.parseString(p_json);const args=JSON.parse(json_args);if(GodotConfig.on_execute){GodotConfig.on_execute(args);return 0}return 1}function _godot_js_os_finish_async(p_callback){const func=GodotRuntime.get_func(p_callback);GodotOS.finish_async(func)}function _godot_js_os_fs_is_persistent(){return GodotFS.is_persistent()}function _godot_js_os_fs_sync(callback){const func=GodotRuntime.get_func(callback);GodotOS._fs_sync_promise=GodotFS.sync();GodotOS._fs_sync_promise.then(function(err){func()})}function _godot_js_os_has_feature(p_ftr){const ftr=GodotRuntime.parseString(p_ftr);const ua=navigator.userAgent;if(ftr==="web_macos"){return ua.indexOf("Mac")!==-1?1:0}if(ftr==="web_windows"){return ua.indexOf("Windows")!==-1?1:0}if(ftr==="web_android"){return ua.indexOf("Android")!==-1?1:0}if(ftr==="web_ios"){return ua.indexOf("iPhone")!==-1||ua.indexOf("iPad")!==-1||ua.indexOf("iPod")!==-1?1:0}if(ftr==="web_linuxbsd"){return ua.indexOf("CrOS")!==-1||ua.indexOf("BSD")!==-1||ua.indexOf("Linux")!==-1||ua.indexOf("X11")!==-1?1:0}return 0}function _godot_js_os_hw_concurrency_get(){const concurrency=navigator.hardwareConcurrency||1;return concurrency<2?concurrency:2}function _godot_js_os_request_quit_cb(p_callback){GodotOS.request_quit=GodotRuntime.get_func(p_callback)}function _godot_js_os_shell_open(p_uri){window.open(GodotRuntime.parseString(p_uri),"_blank")}var GodotPWA={hasUpdate:false,updateState:function(cb,reg){if(!reg){return}if(!reg.active){return}if(reg.waiting){GodotPWA.hasUpdate=true;cb()}GodotEventListeners.add(reg,"updatefound",function(){const installing=reg.installing;GodotEventListeners.add(installing,"statechange",function(){if(installing.state==="installed"){GodotPWA.hasUpdate=true;cb()}})})}};function _godot_js_pwa_cb(p_update_cb){if("serviceWorker"in navigator){try{const cb=GodotRuntime.get_func(p_update_cb);navigator.serviceWorker.getRegistration().then(GodotPWA.updateState.bind(null,cb))}catch(e){GodotRuntime.error("Failed to assign PWA callback",e)}}}function _godot_js_pwa_update(){if("serviceWorker"in navigator&&GodotPWA.hasUpdate){try{navigator.serviceWorker.getRegistration().then(function(reg){if(!reg||!reg.waiting){return}reg.waiting.postMessage("update")})}catch(e){GodotRuntime.error(e);return 1}return 0}return 1}function _godot_js_set_ime_active(p_active){GodotIME.ime_active(p_active)}function _godot_js_set_ime_cb(p_ime_cb,p_key_cb,code,key){const ime_cb=GodotRuntime.get_func(p_ime_cb);const key_cb=GodotRuntime.get_func(p_key_cb);GodotIME.init(ime_cb,key_cb,code,key)}function _godot_js_set_ime_position(p_x,p_y){GodotIME.ime_position(p_x,p_y)}function _godot_js_tts_get_voices(p_callback){const func=GodotRuntime.get_func(p_callback);try{const arr=[];const voices=window.speechSynthesis.getVoices();for(let i=0;i<voices.length;i++){arr.push(`${voices[i].lang};${voices[i].name}`)}const c_ptr=GodotRuntime.allocStringArray(arr);func(arr.length,c_ptr);GodotRuntime.freeStringArray(c_ptr,arr.length)}catch(e){}}function _godot_js_tts_is_paused(){return window.speechSynthesis.paused}function _godot_js_tts_is_speaking(){return window.speechSynthesis.speaking}function _godot_js_tts_pause(){window.speechSynthesis.pause()}function _godot_js_tts_resume(){window.speechSynthesis.resume()}function _godot_js_tts_speak(p_text,p_voice,p_volume,p_pitch,p_rate,p_utterance_id,p_callback){const func=GodotRuntime.get_func(p_callback);function listener_end(evt){evt.currentTarget.cb(1,evt.currentTarget.id,0)}function listener_start(evt){evt.currentTarget.cb(0,evt.currentTarget.id,0)}function listener_error(evt){evt.currentTarget.cb(2,evt.currentTarget.id,0)}function listener_bound(evt){evt.currentTarget.cb(3,evt.currentTarget.id,evt.charIndex)}const utterance=new SpeechSynthesisUtterance(GodotRuntime.parseString(p_text));utterance.rate=p_rate;utterance.pitch=p_pitch;utterance.volume=p_volume/100;utterance.addEventListener("end",listener_end);utterance.addEventListener("start",listener_start);utterance.addEventListener("error",listener_error);utterance.addEventListener("boundary",listener_bound);utterance.id=p_utterance_id;utterance.cb=func;const voice=GodotRuntime.parseString(p_voice);const voices=window.speechSynthesis.getVoices();for(let i=0;i<voices.length;i++){if(voices[i].name===voice){utterance.voice=voices[i];break}}window.speechSynthesis.resume();window.speechSynthesis.speak(utterance)}function _godot_js_tts_stop(){window.speechSynthesis.cancel();window.speechSynthesis.resume()}var GodotWebMidi={abortControllers:[],isListening:false};function _godot_js_webmidi_close_midi_inputs(){for(const abortController of GodotWebMidi.abortControllers){abortController.abort()}GodotWebMidi.abortControllers=[];GodotWebMidi.isListening=false}function _godot_js_webmidi_open_midi_inputs(pSetInputNamesCb,pOnMidiMessageCb,pDataBuffer,dataBufferLen){if(GodotWebMidi.is_listening){return 0}if(!navigator.requestMIDIAccess){return 2}const setInputNamesCb=GodotRuntime.get_func(pSetInputNamesCb);const onMidiMessageCb=GodotRuntime.get_func(pOnMidiMessageCb);GodotWebMidi.isListening=true;navigator.requestMIDIAccess().then(midi=>{const inputs=[...midi.inputs.values()];const inputNames=inputs.map(input=>input.name);const c_ptr=GodotRuntime.allocStringArray(inputNames);setInputNamesCb(inputNames.length,c_ptr);GodotRuntime.freeStringArray(c_ptr,inputNames.length);inputs.forEach((input,i)=>{const abortController=new AbortController;GodotWebMidi.abortControllers.push(abortController);input.addEventListener("midimessage",event=>{const status=event.data[0];const data=event.data.slice(1);const size=data.length;if(size>dataBufferLen){throw new Error(`data too big ${size} > ${dataBufferLen}`)}HEAPU8.set(data,pDataBuffer);onMidiMessageCb(i,status,pDataBuffer,data.length)},{signal:abortController.signal})})});return 0}var GodotJSWrapper={proxies:null,cb_ret:null,MyProxy:function(val){const id=IDHandler.add(this);GodotJSWrapper.proxies.set(val,id);let refs=1;this.ref=function(){refs++};this.unref=function(){refs--;if(refs===0){IDHandler.remove(id);GodotJSWrapper.proxies.delete(val)}};this.get_val=function(){return val};this.get_id=function(){return id}},get_proxied:function(val){const id=GodotJSWrapper.proxies.get(val);if(id===undefined){const proxy=new GodotJSWrapper.MyProxy(val);return proxy.get_id()}IDHandler.get(id).ref();return id},get_proxied_value:function(id){const proxy=IDHandler.get(id);if(proxy===undefined){return undefined}return proxy.get_val()},variant2js:function(type,val){switch(type){case 0:return null;case 1:return Boolean(GodotRuntime.getHeapValue(val,"i64"));case 2:{const heap_value=GodotRuntime.getHeapValue(val,"i64");return heap_value>=Number.MIN_SAFE_INTEGER&&heap_value<=Number.MAX_SAFE_INTEGER?Number(heap_value):heap_value}case 3:return Number(GodotRuntime.getHeapValue(val,"double"));case 4:return GodotRuntime.parseString(GodotRuntime.getHeapValue(val,"*"));case 24:return GodotJSWrapper.get_proxied_value(GodotRuntime.getHeapValue(val,"i64"));default:return undefined}},js2variant:function(p_val,p_exchange){if(p_val===undefined||p_val===null){return 0}const type=typeof p_val;if(type==="boolean"){GodotRuntime.setHeapValue(p_exchange,p_val,"i64");return 1}else if(type==="number"){if(Number.isInteger(p_val)){GodotRuntime.setHeapValue(p_exchange,p_val,"i64");return 2}GodotRuntime.setHeapValue(p_exchange,p_val,"double");return 3}else if(type==="bigint"){GodotRuntime.setHeapValue(p_exchange,p_val,"i64");return 2}else if(type==="string"){const c_str=GodotRuntime.allocString(p_val);GodotRuntime.setHeapValue(p_exchange,c_str,"*");return 4}const id=GodotJSWrapper.get_proxied(p_val);GodotRuntime.setHeapValue(p_exchange,id,"i64");return 24},isBuffer:function(obj){return obj instanceof ArrayBuffer||ArrayBuffer.isView(obj)}};function _godot_js_wrapper_create_cb(p_ref,p_func){const func=GodotRuntime.get_func(p_func);let id=0;const cb=function(){if(!GodotJSWrapper.get_proxied_value(id)){return undefined}GodotJSWrapper.cb_ret=null;const args=Array.from(arguments);const argsProxy=new GodotJSWrapper.MyProxy(args);func(p_ref,argsProxy.get_id(),args.length);argsProxy.unref();const ret=GodotJSWrapper.cb_ret;GodotJSWrapper.cb_ret=null;return ret};id=GodotJSWrapper.get_proxied(cb);return id}function _godot_js_wrapper_create_object(p_object,p_args,p_argc,p_convert_callback,p_exchange,p_lock,p_free_lock_callback){const name=GodotRuntime.parseString(p_object);if(typeof window[name]==="undefined"){return-1}const convert=GodotRuntime.get_func(p_convert_callback);const freeLock=GodotRuntime.get_func(p_free_lock_callback);const args=new Array(p_argc);for(let i=0;i<p_argc;i++){const type=convert(p_args,i,p_exchange,p_lock);const lock=GodotRuntime.getHeapValue(p_lock,"*");args[i]=GodotJSWrapper.variant2js(type,p_exchange);if(lock){freeLock(p_lock,type)}}try{const res=new window[name](...args);return GodotJSWrapper.js2variant(res,p_exchange)}catch(e){GodotRuntime.error(`Error calling constructor ${name} with args:`,args,"error:",e);return-1}}function _godot_js_wrapper_interface_get(p_name){const name=GodotRuntime.parseString(p_name);if(typeof window[name]!=="undefined"){return GodotJSWrapper.get_proxied(window[name])}return 0}function _godot_js_wrapper_object_call(p_id,p_method,p_args,p_argc,p_convert_callback,p_exchange,p_lock,p_free_lock_callback){const obj=GodotJSWrapper.get_proxied_value(p_id);if(obj===undefined){return-1}const method=GodotRuntime.parseString(p_method);const convert=GodotRuntime.get_func(p_convert_callback);const freeLock=GodotRuntime.get_func(p_free_lock_callback);const args=new Array(p_argc);for(let i=0;i<p_argc;i++){const type=convert(p_args,i,p_exchange,p_lock);const lock=GodotRuntime.getHeapValue(p_lock,"*");args[i]=GodotJSWrapper.variant2js(type,p_exchange);if(lock){freeLock(p_lock,type)}}try{const res=obj[method](...args);return GodotJSWrapper.js2variant(res,p_exchange)}catch(e){GodotRuntime.error(`Error calling method ${method} on:`,obj,"error:",e);return-1}}function _godot_js_wrapper_object_get(p_id,p_exchange,p_prop){const obj=GodotJSWrapper.get_proxied_value(p_id);if(obj===undefined){return 0}if(p_prop){const prop=GodotRuntime.parseString(p_prop);try{return GodotJSWrapper.js2variant(obj[prop],p_exchange)}catch(e){GodotRuntime.error(`Error getting variable ${prop} on object`,obj);return 0}}return GodotJSWrapper.js2variant(obj,p_exchange)}function _godot_js_wrapper_object_getvar(p_id,p_type,p_exchange){const obj=GodotJSWrapper.get_proxied_value(p_id);if(obj===undefined){return-1}const prop=GodotJSWrapper.variant2js(p_type,p_exchange);if(prop===undefined||prop===null){return-1}try{return GodotJSWrapper.js2variant(obj[prop],p_exchange)}catch(e){GodotRuntime.error(`Error getting variable ${prop} on object`,obj,e);return-1}}function _godot_js_wrapper_object_is_buffer(p_id){const obj=GodotJSWrapper.get_proxied_value(p_id);return GodotJSWrapper.isBuffer(obj)?1:0}function _godot_js_wrapper_object_set(p_id,p_name,p_type,p_exchange){const obj=GodotJSWrapper.get_proxied_value(p_id);if(obj===undefined){return}const name=GodotRuntime.parseString(p_name);try{obj[name]=GodotJSWrapper.variant2js(p_type,p_exchange)}catch(e){GodotRuntime.error(`Error setting variable ${name} on object`,obj)}}function _godot_js_wrapper_object_set_cb_ret(p_val_type,p_val_ex){GodotJSWrapper.cb_ret=GodotJSWrapper.variant2js(p_val_type,p_val_ex)}function _godot_js_wrapper_object_setvar(p_id,p_key_type,p_key_ex,p_val_type,p_val_ex){const obj=GodotJSWrapper.get_proxied_value(p_id);if(obj===undefined){return-1}const key=GodotJSWrapper.variant2js(p_key_type,p_key_ex);try{obj[key]=GodotJSWrapper.variant2js(p_val_type,p_val_ex);return 0}catch(e){GodotRuntime.error(`Error setting variable ${key} on object`,obj);return-1}}function _godot_js_wrapper_object_transfer_buffer(p_id,p_byte_arr,p_byte_arr_write,p_callback){let obj=GodotJSWrapper.get_proxied_value(p_id);if(!GodotJSWrapper.isBuffer(obj)){return}if(ArrayBuffer.isView(obj)&&!(obj instanceof Uint8Array)){obj=new Uint8Array(obj.buffer)}else if(obj instanceof ArrayBuffer){obj=new Uint8Array(obj)}const resizePackedByteArrayAndOpenWrite=GodotRuntime.get_func(p_callback);const bytesPtr=resizePackedByteArrayAndOpenWrite(p_byte_arr,p_byte_arr_write,obj.length);HEAPU8.set(obj,bytesPtr)}function _godot_js_wrapper_object_unref(p_id){const proxy=IDHandler.get(p_id);if(proxy!==undefined){proxy.unref()}}function _godot_webgl2_glFramebufferTextureMultisampleMultiviewOVR(target,attachment,texture,level,samples,base_view_index,num_views){const context=GL.currentContext;if(typeof context.oculusMultiviewExt==="undefined"){const ext=context.GLctx.getExtension("OCULUS_multiview");if(!ext){GodotRuntime.error("Trying to call glFramebufferTextureMultisampleMultiviewOVR() without the OCULUS_multiview extension");return}context.oculusMultiviewExt=ext}const ext=context.oculusMultiviewExt;ext.framebufferTextureMultisampleMultiviewOVR(target,attachment,GL.textures[texture],level,samples,base_view_index,num_views)}function _godot_webgl2_glFramebufferTextureMultiviewOVR(target,attachment,texture,level,base_view_index,num_views){const context=GL.currentContext;if(typeof context.multiviewExt==="undefined"){const ext=context.GLctx.getExtension("OVR_multiview2");if(!ext){GodotRuntime.error("Trying to call glFramebufferTextureMultiviewOVR() without the OVR_multiview2 extension");return}context.multiviewExt=ext}const ext=context.multiviewExt;ext.framebufferTextureMultiviewOVR(target,attachment,GL.textures[texture],level,base_view_index,num_views)}function _godot_webgl2_glGetBufferSubData(target,offset,size,data){const gl_context_handle=_emscripten_webgl_get_current_context();const gl=GL.getContext(gl_context_handle);if(gl){gl.GLctx["getBufferSubData"](target,offset,HEAPU8,data,size)}}var stackAlloc=sz=>__emscripten_stack_alloc(sz);var stringToUTF8OnStack=str=>{var size=lengthBytesUTF8(str)+1;var ret=stackAlloc(size);stringToUTF8(str,ret,size);return ret};var getCFunc=ident=>{var func=Module["_"+ident];return func};var writeArrayToMemory=(array,buffer)=>{HEAP8.set(array,buffer)};var stackSave=()=>_emscripten_stack_get_current();var stackRestore=val=>__emscripten_stack_restore(val);var ccall=(ident,returnType,argTypes,args,opts)=>{var toC={string:str=>{var ret=0;if(str!==null&&str!==undefined&&str!==0){ret=stringToUTF8OnStack(str)}return ret},array:arr=>{var ret=stackAlloc(arr.length);writeArrayToMemory(arr,ret);return ret}};function convertReturnValue(ret){if(returnType==="string"){return UTF8ToString(ret)}if(returnType==="boolean")return Boolean(ret);return ret}var func=getCFunc(ident);var cArgs=[];var stack=0;if(args){for(var i=0;i<args.length;i++){var converter=toC[argTypes[i]];if(converter){if(stack===0)stack=stackSave();cArgs[i]=converter(args[i])}else{cArgs[i]=args[i]}}}var ret=func(...cArgs);function onDone(ret){if(stack!==0)stackRestore(stack);return convertReturnValue(ret)}ret=onDone(ret);return ret};var cwrap=(ident,returnType,argTypes,opts)=>{var numericArgs=!argTypes||argTypes.every(type=>type==="number"||type==="boolean");var numericRet=returnType!=="string";if(numericRet&&numericArgs&&!opts){return getCFunc(ident)}return(...args)=>ccall(ident,returnType,argTypes,args,opts)};FS.createPreloadedFile=FS_createPreloadedFile;FS.preloadFile=FS_preloadFile;FS.staticInit();Module["requestAnimationFrame"]=MainLoop.requestAnimationFrame;Module["pauseMainLoop"]=MainLoop.pause;Module["resumeMainLoop"]=MainLoop.resume;MainLoop.init();for(let i=0;i<32;++i)tempFixedLengthArray.push(new Array(i));var miniTempWebGLIntBuffersStorage=new Int32Array(288);for(var i=0;i<=288;++i){miniTempWebGLIntBuffers[i]=miniTempWebGLIntBuffersStorage.subarray(0,i)}var miniTempWebGLFloatBuffersStorage=new Float32Array(288);for(var i=0;i<=288;++i){miniTempWebGLFloatBuffers[i]=miniTempWebGLFloatBuffersStorage.subarray(0,i)}Module["request_quit"]=function(){GodotOS.request_quit()};Module["onExit"]=GodotOS.cleanup;GodotOS._fs_sync_promise=Promise.resolve();Module["initConfig"]=GodotConfig.init_config;Module["initFS"]=GodotFS.init;Module["copyToFS"]=GodotFS.copy_to_fs;GodotOS.atexit(function(resolve,reject){GodotDisplayCursor.clear();resolve()});GodotOS.atexit(function(resolve,reject){GodotEventListeners.clear();resolve()});GodotOS.atexit(function(resolve,reject){GodotDisplayVK.clear();resolve()});GodotOS.atexit(function(resolve,reject){GodotIME.clear();resolve()});GodotJSWrapper.proxies=new Map;{if(Module["noExitRuntime"])noExitRuntime=Module["noExitRuntime"];if(Module["preloadPlugins"])preloadPlugins=Module["preloadPlugins"];if(Module["print"])out=Module["print"];if(Module["printErr"])err=Module["printErr"];if(Module["wasmBinary"])wasmBinary=Module["wasmBinary"];if(Module["arguments"])arguments_=Module["arguments"];if(Module["thisProgram"])thisProgram=Module["thisProgram"];if(Module["preInit"]){if(typeof Module["preInit"]=="function")Module["preInit"]=[Module["preInit"]];while(Module["preInit"].length>0){Module["preInit"].shift()()}}}Module["callMain"]=callMain;Module["cwrap"]=cwrap;var _free,__Z14godot_web_mainiPPc,_main,_malloc,_fflush,___funcs_on_exit,__emscripten_timeout,__emscripten_stack_restore,__emscripten_stack_alloc,_emscripten_stack_get_current,memory,__indirect_function_table,wasmMemory,wasmTable;function assignWasmExports(wasmExports){_free=Module["_free"]=wasmExports["ze"];__Z14godot_web_mainiPPc=Module["__Z14godot_web_mainiPPc"]=wasmExports["Ae"];_main=Module["_main"]=wasmExports["Be"];_malloc=Module["_malloc"]=wasmExports["Ce"];_fflush=wasmExports["De"];___funcs_on_exit=wasmExports["Fe"];__emscripten_timeout=wasmExports["Ge"];__emscripten_stack_restore=wasmExports["He"];__emscripten_stack_alloc=wasmExports["Ie"];_emscripten_stack_get_current=wasmExports["Je"];memory=wasmMemory=wasmExports["xe"];__indirect_function_table=wasmTable=wasmExports["Ee"]}var wasmImports={we:___call_sighandler,ve:___syscall_chdir,lb:___syscall_chmod,ue:___syscall_faccessat,te:___syscall_fchmod,U:___syscall_fcntl64,se:___syscall_fstat64,re:___syscall_ftruncate64,qe:___syscall_getcwd,pe:___syscall_getdents64,Ha:___syscall_ioctl,oe:___syscall_lstat64,ne:___syscall_mkdirat,me:___syscall_mknodat,le:___syscall_newfstatat,kb:___syscall_openat,ke:___syscall_readlinkat,je:___syscall_renameat,ie:___syscall_rmdir,he:___syscall_stat64,ge:___syscall_statfs64,fe:___syscall_symlinkat,ee:___syscall_unlinkat,_d:__abort_js,Zd:__emscripten_runtime_keepalive_clear,Yd:__gmtime_js,Xd:__localtime_js,Wd:__setitimer_js,Vd:__tzset_js,de:_clock_time_get,hb:_emscripten_cancel_main_loop,gb:_emscripten_date_now,Ud:_emscripten_force_exit,Td:_emscripten_get_heap_max,Fa:_emscripten_get_now,Sd:_emscripten_resize_heap,Rd:_emscripten_set_canvas_element_size,Ea:_emscripten_set_main_loop,fb:_emscripten_webgl_commit_frame,Qd:_emscripten_webgl_create_context,Pd:_emscripten_webgl_destroy_context,Od:_emscripten_webgl_enable_extension,Nd:_emscripten_webgl_get_supported_extensions,Md:_emscripten_webgl_make_context_current,ce:_environ_get,be:_environ_sizes_get,ma:_fd_close,jb:_fd_fdstat_get,ib:_fd_read,ae:_fd_seek,Ga:_fd_write,f:_glActiveTexture,eb:_glAttachShader,ha:_glBeginTransformFeedback,b:_glBindBuffer,w:_glBindBufferBase,Da:_glBindBufferRange,d:_glBindFramebuffer,sa:_glBindRenderbuffer,c:_glBindTexture,g:_glBindVertexArray,Ld:_glBlendColor,D:_glBlendEquation,ga:_glBlendFunc,y:_glBlendFuncSeparate,fa:_glBlitFramebuffer,h:_glBufferData,M:_glBufferSubData,Q:_glCheckFramebufferStatus,E:_glClear,db:_glClearBufferfv,N:_glClearColor,_:_glClearDepthf,cb:_glClearStencil,R:_glColorMask,bb:_glCompileShader,Kd:_glCompressedTexImage2D,Jd:_glCompressedTexImage3D,Id:_glCompressedTexSubImage3D,Hd:_glCopyBufferSubData,Gd:_glCreateProgram,ab:_glCreateShader,la:_glCullFace,k:_glDeleteBuffers,r:_glDeleteFramebuffers,ea:_glDeleteProgram,Fd:_glDeleteQueries,ra:_glDeleteRenderbuffers,T:_glDeleteShader,$a:_glDeleteSync,A:_glDeleteTextures,J:_glDeleteVertexArrays,G:_glDepthFunc,v:_glDepthMask,e:_glDisable,q:_glDisableVertexAttribArray,F:_glDrawArrays,Z:_glDrawArraysInstanced,ca:_glDrawBuffers,P:_glDrawElements,O:_glDrawElementsInstanced,o:_glEnable,j:_glEnableVertexAttribArray,da:_glEndTransformFeedback,_a:_glFenceSync,Ed:_glFinish,Ca:_glFramebufferRenderbuffer,n:_glFramebufferTexture2D,ba:_glFramebufferTextureLayer,Za:_glFrontFace,i:_glGenBuffers,z:_glGenFramebuffers,Dd:_glGenQueries,Ba:_glGenRenderbuffers,p:_glGenTextures,I:_glGenVertexArrays,Cd:_glGenerateMipmap,Bd:_glGetFloatv,Ad:_glGetInteger64v,aa:_glGetIntegerv,zd:_glGetProgramInfoLog,Ya:_glGetProgramiv,Xa:_glGetShaderInfoLog,qa:_glGetShaderiv,Y:_glGetString,yd:_glGetSynciv,xd:_glGetUniformBlockIndex,Aa:_glGetUniformLocation,wd:_glLinkProgram,za:_glPixelStorei,vd:_glReadBuffer,ya:_glReadPixels,ud:_glRenderbufferStorage,Wa:_glRenderbufferStorageMultisample,pa:_glScissor,Va:_glShaderSource,Ua:_glStencilFunc,ka:_glStencilMask,td:_glStencilOp,t:_glTexImage2D,X:_glTexImage3D,xa:_glTexParameterf,a:_glTexParameteri,wa:_glTexStorage2D,Ta:_glTexSubImage3D,sd:_glTransformFeedbackVaryings,m:_glUniform1f,L:_glUniform1i,rd:_glUniform1iv,s:_glUniform1ui,ja:_glUniform1uiv,ia:_glUniform2f,H:_glUniform2fv,qd:_glUniform2iv,u:_glUniform3fv,W:_glUniform4f,B:_glUniform4fv,pd:_glUniformBlockBinding,Sa:_glUniformMatrix3fv,K:_glUniformMatrix4fv,C:_glUseProgram,oa:_glVertexAttrib4f,V:_glVertexAttribDivisor,Ra:_glVertexAttribI4ui,$:_glVertexAttribIPointer,l:_glVertexAttribPointer,x:_glViewport,od:_godot_audio_get_sample_playback_position,nd:_godot_audio_has_script_processor,md:_godot_audio_has_worklet,ld:_godot_audio_init,kd:_godot_audio_input_start,jd:_godot_audio_input_stop,id:_godot_audio_is_available,hd:_godot_audio_resume,gd:_godot_audio_sample_bus_add,fd:_godot_audio_sample_bus_move,ed:_godot_audio_sample_bus_remove,dd:_godot_audio_sample_bus_set_count,cd:_godot_audio_sample_bus_set_mute,bd:_godot_audio_sample_bus_set_send,ad:_godot_audio_sample_bus_set_solo,$c:_godot_audio_sample_bus_set_volume_db,_c:_godot_audio_sample_is_active,Zc:_godot_audio_sample_register_stream,Yc:_godot_audio_sample_set_finished_callback,Xc:_godot_audio_sample_set_pause,Wc:_godot_audio_sample_set_volumes_linear,Vc:_godot_audio_sample_start,Uc:_godot_audio_sample_stop,Tc:_godot_audio_sample_stream_is_registered,Sc:_godot_audio_sample_unregister_stream,Rc:_godot_audio_sample_update_pitch_scale,Qc:_godot_audio_script_create,Pc:_godot_audio_script_start,Oc:_godot_audio_worklet_create,Nc:_godot_audio_worklet_start_no_threads,Mc:_godot_js_config_canvas_id_get,Lc:_godot_js_config_locale_get,Kc:_godot_js_display_alert,Jc:_godot_js_display_canvas_focus,Ic:_godot_js_display_canvas_is_focused,Hc:_godot_js_display_clipboard_get,Gc:_godot_js_display_clipboard_set,Fc:_godot_js_display_cursor_is_hidden,Ec:_godot_js_display_cursor_is_locked,va:_godot_js_display_cursor_lock_set,Qa:_godot_js_display_cursor_set_custom_shape,Dc:_godot_js_display_cursor_set_shape,ua:_godot_js_display_cursor_set_visible,Cc:_godot_js_display_desired_size_set,Bc:_godot_js_display_fullscreen_cb,Ac:_godot_js_display_fullscreen_exit,zc:_godot_js_display_fullscreen_request,yc:_godot_js_display_has_webgl,xc:_godot_js_display_is_swap_ok_cancel,wc:_godot_js_display_notification_cb,vc:_godot_js_display_pixel_ratio_get,uc:_godot_js_display_screen_dpi_get,tc:_godot_js_display_screen_size_get,sc:_godot_js_display_setup_canvas,rc:_godot_js_display_size_update,qc:_godot_js_display_touchscreen_is_available,pc:_godot_js_display_tts_available,Pa:_godot_js_display_vk_available,oc:_godot_js_display_vk_cb,nc:_godot_js_display_vk_hide,mc:_godot_js_display_vk_show,lc:_godot_js_display_window_blur_cb,Oa:_godot_js_display_window_icon_set,Na:_godot_js_display_window_size_get,kc:_godot_js_display_window_title_set,jc:_godot_js_emscripten_get_version,ic:_godot_js_eval,hc:_godot_js_fetch_create,Ma:_godot_js_fetch_free,gc:_godot_js_fetch_http_status_get,fc:_godot_js_fetch_is_chunked,ec:_godot_js_fetch_read_chunk,dc:_godot_js_fetch_read_headers,ta:_godot_js_fetch_state_get,cc:_godot_js_input_drop_files_cb,bc:_godot_js_input_gamepad_cb,ac:_godot_js_input_gamepad_sample,$b:_godot_js_input_gamepad_sample_count,_b:_godot_js_input_gamepad_sample_get,Zb:_godot_js_input_key_cb,Yb:_godot_js_input_mouse_button_cb,Xb:_godot_js_input_mouse_move_cb,Wb:_godot_js_input_mouse_wheel_cb,Vb:_godot_js_input_paste_cb,Ub:_godot_js_input_touch_cb,Tb:_godot_js_input_vibrate_handheld,La:_godot_js_is_ime_focused,Sb:_godot_js_os_download_buffer,Rb:_godot_js_os_execute,Ka:_godot_js_os_finish_async,Qb:_godot_js_os_fs_is_persistent,Pb:_godot_js_os_fs_sync,Ob:_godot_js_os_has_feature,Nb:_godot_js_os_hw_concurrency_get,Mb:_godot_js_os_request_quit_cb,Lb:_godot_js_os_shell_open,Kb:_godot_js_pwa_cb,Jb:_godot_js_pwa_update,Ib:_godot_js_set_ime_active,Hb:_godot_js_set_ime_cb,Gb:_godot_js_set_ime_position,Fb:_godot_js_tts_get_voices,Eb:_godot_js_tts_is_paused,Db:_godot_js_tts_is_speaking,Cb:_godot_js_tts_pause,Bb:_godot_js_tts_resume,Ab:_godot_js_tts_speak,zb:_godot_js_tts_stop,yb:_godot_js_webmidi_close_midi_inputs,xb:_godot_js_webmidi_open_midi_inputs,wb:_godot_js_wrapper_create_cb,vb:_godot_js_wrapper_create_object,ub:_godot_js_wrapper_interface_get,tb:_godot_js_wrapper_object_call,sb:_godot_js_wrapper_object_get,Ja:_godot_js_wrapper_object_getvar,rb:_godot_js_wrapper_object_is_buffer,qb:_godot_js_wrapper_object_set,pb:_godot_js_wrapper_object_set_cb_ret,ob:_godot_js_wrapper_object_setvar,nb:_godot_js_wrapper_object_transfer_buffer,mb:_godot_js_wrapper_object_unref,Ia:_godot_webgl2_glFramebufferTextureMultisampleMultiviewOVR,S:_godot_webgl2_glFramebufferTextureMultiviewOVR,na:_godot_webgl2_glGetBufferSubData,$d:_proc_exit};function callMain(args=[]){var entryFunction=_main;args.unshift(thisProgram);var argc=args.length;var argv=stackAlloc((argc+1)*4);var argv_ptr=argv;for(var arg of args){HEAPU32[argv_ptr>>2]=stringToUTF8OnStack(arg);argv_ptr+=4}HEAPU32[argv_ptr>>2]=0;try{var ret=entryFunction(argc,argv);exitJS(ret,true);return ret}catch(e){return handleException(e)}}function run(args=arguments_){if(runDependencies>0){dependenciesFulfilled=run;return}preRun();if(runDependencies>0){dependenciesFulfilled=run;return}function doRun(){Module["calledRun"]=true;if(ABORT)return;initRuntime();preMain();readyPromiseResolve?.(Module);Module["onRuntimeInitialized"]?.();var noInitialRun=Module["noInitialRun"]||true;if(!noInitialRun)callMain(args);postRun()}if(Module["setStatus"]){Module["setStatus"]("Running...");setTimeout(()=>{setTimeout(()=>Module["setStatus"](""),1);doRun()},1)}else{doRun()}}var wasmExports;wasmExports=await (createWasm());run();addOnPostRun(function(){GL.getSource=(shader,count,string,length)=>{let source="";for(let i=0;i<count;++i){const ptr=HEAPU32[string+i*4>>2];const len=length?HEAPU32[length+i*4>>2]:undefined;if(len){const endPtr=ptr+len;const slice=HEAPU8.buffer instanceof ArrayBuffer?HEAPU8.subarray(ptr,endPtr):HEAPU8.slice(ptr,endPtr);source+=UTF8Decoder.decode(slice)}else{source+=UTF8ToString(ptr,len)}}return source}});if(runtimeInitialized){moduleRtn=Module}else{moduleRtn=new Promise((resolve,reject)=>{readyPromiseResolve=resolve;readyPromiseReject=reject})}
;return moduleRtn}})();if(typeof exports==="object"&&typeof module==="object"){module.exports=Godot;module.exports.default=Godot}else if(typeof define==="function"&&define["amd"])define([],()=>Godot);

const Features = {
	/**
	 * Check whether WebGL is available. Optionally, specify a particular version of WebGL to check for.
	 *
	 * @param {number=} [majorVersion=1] The major WebGL version to check for.
	 * @returns {boolean} If the given major version of WebGL is available.
	 * @function Engine.isWebGLAvailable
	 */
	isWebGLAvailable: function (majorVersion = 1) {
		try {
			return !!document.createElement('canvas').getContext(['webgl', 'webgl2'][majorVersion - 1]);
		} catch (e) { /* Not available */ }
		return false;
	},

	/**
	 * Check whether the Fetch API available and supports streaming responses.
	 *
	 * @returns {boolean} If the Fetch API is available and supports streaming responses.
	 * @function Engine.isFetchAvailable
	 */
	isFetchAvailable: function () {
		return 'fetch' in window && 'Response' in window && 'body' in window.Response.prototype;
	},

	/**
	 * Check whether the engine is running in a Secure Context.
	 *
	 * @returns {boolean} If the engine is running in a Secure Context.
	 * @function Engine.isSecureContext
	 */
	isSecureContext: function () {
		return window['isSecureContext'] === true;
	},

	/**
	 * Check whether the engine is cross origin isolated.
	 * This value is dependent on Cross-Origin-Opener-Policy and Cross-Origin-Embedder-Policy headers sent by the server.
	 *
	 * @returns {boolean} If the engine is running in a Secure Context.
	 * @function Engine.isSecureContext
	 */
	isCrossOriginIsolated: function () {
		return window['crossOriginIsolated'] === true;
	},

	/**
	 * Check whether SharedBufferArray is available.
	 *
	 * Most browsers require the page to be running in a secure context, and the
	 * the server to provide specific CORS headers for SharedArrayBuffer to be available.
	 *
	 * @returns {boolean} If SharedArrayBuffer is available.
	 * @function Engine.isSharedArrayBufferAvailable
	 */
	isSharedArrayBufferAvailable: function () {
		return 'SharedArrayBuffer' in window;
	},

	/**
	 * Check whether the AudioContext supports AudioWorkletNodes.
	 *
	 * @returns {boolean} If AudioWorkletNode is available.
	 * @function Engine.isAudioWorkletAvailable
	 */
	isAudioWorkletAvailable: function () {
		return 'AudioContext' in window && 'audioWorklet' in AudioContext.prototype;
	},

	/**
	 * Return an array of missing required features (as string).
	 *
	 * @returns {Array<string>} A list of human-readable missing features.
	 * @function Engine.getMissingFeatures
	 * @param {{threads: (boolean|undefined)}} supportedFeatures
	 */
	getMissingFeatures: function (supportedFeatures = {}) {
		const {
			// Quotes are needed for the Closure compiler.
			'threads': supportsThreads = true,
		} = supportedFeatures;

		const missing = [];
		if (!Features.isWebGLAvailable(2)) {
			missing.push('WebGL2 - Check web browser configuration and hardware support');
		}
		if (!Features.isFetchAvailable()) {
			missing.push('Fetch - Check web browser version');
		}
		if (!Features.isSecureContext()) {
			missing.push('Secure Context - Check web server configuration (use HTTPS)');
		}

		if (supportsThreads) {
			if (!Features.isCrossOriginIsolated()) {
				missing.push('Cross-Origin Isolation - Check that the web server configuration sends the correct headers.');
			}
			if (!Features.isSharedArrayBufferAvailable()) {
				missing.push('SharedArrayBuffer - Check that the web server configuration sends the correct headers.');
			}
		}

		// Audio is normally optional since we have a dummy fallback.
		return missing;
	},
};

const Preloader = /** @constructor */ function () { // eslint-disable-line no-unused-vars
	function getTrackedResponse(response, load_status) {
		function onloadprogress(reader, controller) {
			return reader.read().then(function (result) {
				if (load_status.done) {
					return Promise.resolve();
				}
				if (result.value) {
					controller.enqueue(result.value);
					load_status.loaded += result.value.length;
				}
				if (!result.done) {
					return onloadprogress(reader, controller);
				}
				load_status.done = true;
				return Promise.resolve();
			});
		}
		const reader = response.body.getReader();
		return new Response(new ReadableStream({
			start: function (controller) {
				onloadprogress(reader, controller).then(function () {
					controller.close();
				});
			},
		}), { headers: response.headers });
	}

	function llAsk(file){const sum=(window.llBuild||{sums:{}}).sums[file];return sum?file+'?'+sum.slice(0,16):file}
	window.llEngineHere = new Promise((there) => { window.llEngineIn = there; });
	window.llEngineAgain = (response) => llLast(response, response.url.split('/').pop().split('?')[0]);
	function llLast(response, file) {
		const asked = llAsk(file);
		try {
			new PerformanceObserver((list, watch) => {
				if (list.getEntries().some((one) => one.name === response.url || one.name.endsWith(asked))) {
					watch.disconnect();
					window.llEngineIn();
					window.llEngineIs();
				}
			}).observe({ type: 'resource', buffered: true });
		} catch (err) {
			window.llEngineIn();
		}
	}
	function loadFetch(file, tracker, fileSize, raw) {
		if (raw) {
			return window.llGet(file).then((response) => {
				if (!response.ok) {
					window.llFailed(file, response.status);
					return Promise.reject(new Error(`Failed loading file '${file}'`));
				}
				llLast(response, file);
				return response;
			});
		}
		tracker[file] = {
			total: fileSize || 0,
			loaded: 0,
			done: false,
		};
		return fetch(llAsk(file)).then(function (response) {
			if (!response.ok) {
				return Promise.reject(new Error(`Failed loading file '${file}'`));
			}
			const tr = getTrackedResponse(response, tracker[file]);
			if (raw) {
				return Promise.resolve(tr);
			}
			return tr.arrayBuffer();
		});
	}

	function retry(func, attempts = 1) {
		function onerror(err) {
			if (attempts <= 1) {
				return Promise.reject(err);
			}
			return new Promise(function (resolve, reject) {
				setTimeout(function () {
					retry(func, attempts - 1).then(resolve).catch(reject);
				}, 1000);
			});
		}
		return func().catch(onerror);
	}

	const DOWNLOAD_ATTEMPTS_MAX = 4;
	const loadingFiles = {};
	const lastProgress = { loaded: 0, total: 0 };
	let progressFunc = null;

	const animateProgress = function () {
		let loaded = 0;
		let total = 0;
		let totalIsValid = true;
		let progressIsFinal = true;

		Object.keys(loadingFiles).forEach(function (file) {
			const stat = loadingFiles[file];
			if (!stat.done) {
				progressIsFinal = false;
			}
			if (!totalIsValid || stat.total === 0) {
				totalIsValid = false;
				total = 0;
			} else {
				total += stat.total;
			}
			loaded += stat.loaded;
		});
		if (loaded !== lastProgress.loaded || total !== lastProgress.total) {
			lastProgress.loaded = loaded;
			lastProgress.total = total;
			if (typeof progressFunc === 'function') {
				progressFunc(loaded, total);
			}
		}
		if (!progressIsFinal) {
			requestAnimationFrame(animateProgress);
		}
	};

	this.animateProgress = animateProgress;

	this.setProgressFunc = function (callback) {
		progressFunc = callback;
	};

	this.loadPromise = function (file, fileSize, raw = false) {
		return retry(loadFetch.bind(null, file, loadingFiles, fileSize, raw), DOWNLOAD_ATTEMPTS_MAX);
	};

	// tools/web_patch.py: window.llBuild.shelves = [{name, file, size (as sent), at, long, sum, coded, last, first, late}]
	// the sounds are sent as the third differences of their samples, low bytes first, then the high ones
	async function llSound(buffer, long) {
		const plain = await llUnzip(buffer);
		const n = long / 2;
		const out = new Int16Array(n);
		for (let i = 0, a = 0, b = 0, c = 0; i < n; i++) {
			const z = plain[i] | plain[n + i] << 8;
			a = a + (z >>> 1 ^ -(z & 1)) | 0;
			b = b + a | 0;
			c = c + b | 0;
			out[i] = c;
		}
		return new Uint8Array(out.buffer);
	}
	// The scripts come sorted by what their numbers are (tools/web_patch.py code_scripts); put together
	// again as the engine writes them, each on a round place.
	function llScripts(plain, long) {
		const head = new DataView(plain.buffer, plain.byteOffset);
		const files = head.getUint32(0, true);
		const parts = [];
		for (let i = 0, at = 44; i < 10; i++) {
			const size = head.getUint32(4 + i * 4, true);
			parts.push(plain.subarray(at, at + size));
			at += size;
		}
		// (the low bytes of all of them, then the high ones; `sign`: numbers that go down as well)
		const pairs = (p, sign) => {
			const n = p.length / 2, x = sign ? new Int16Array(n) : new Uint16Array(n);
			for (let i = 0; i < n; i++) {
				x[i] = p[i] | p[n + i] << 8;
			}
			return x;
		};
		const heads = parts[0], many = heads.length / 4;
		const number = (i) => heads[i] | heads[many + i] << 8 | heads[many * 2 + i] << 16 | heads[many * 3 + i] << 24;
		const words = new TextDecoder().decode(parts[2]).split('\n').map((word) => Array.from(word, (c) => c.codePointAt(0)));
		const refs = pairs(parts[1]), begins = pairs(parts[4]), steps = pairs(parts[5]), columns = pairs(parts[6]);
		const low = parts[7], high = pairs(parts[8]), downs = pairs(parts[9], true);
		// (each script is made in the one large row and then given bytes of its own: they go one by one)
		const large = new Uint8Array(1 << 20), spots = [];
		let out = large, view = new DataView(out.buffer);
		let to = 0, r = 0, k = 0, l = 0, t = 0, h = 0, begin = 0;
		const put = (x) => { view.setUint32(to, x, true); to += 4; };
		for (let f = 0; f < files; f++) {
			begin = begin + 31 & ~31;
			to = 0;
			const [ids, size, count, starts, tokens] = [0, 1, 2, 3, 4].map((i) => number(f * 5 + i));
			const spot = { at: begin, count, starts, tokens, lines: 0, size: 0, opened: 0, outline: null, bytes: null };
			spots.push(spot);
			put(0x43534447);
			put(101);
			put(0);
			put(ids);
			put(count);
			put(starts);
			put(tokens);
			for (let i = 0; i < ids; i++) {
				const word = words[refs[r++]];
				put(word.length);
				for (const c of word) {
					put((c ^ 0xb6b6b6b6) >>> 0);
				}
			}
			out.set(parts[3].subarray(k, k + size), to);
			k += size;
			to += size;
			spot.lines = to;
			for (let i = 0, at = 0, line = 0, from = to; i < starts; i++, l++) {
				at += begins[l];
				line += steps[l];
				view.setUint32(from + i * 8, at, true);
				view.setUint32(from + i * 8 + 4, line, true);
				view.setUint32(from + (starts + i) * 8, at, true);
				view.setUint32(from + (starts + i) * 8 + 4, columns[l], true);
			}
			to += starts * 16;
			for (let i = 0, line = 0; i < tokens; i++, t++) {
				// (a token of four bytes has the top bit of its first set, and a number of two in the next)
				if (low[t] & 128) {
					put(low[t] | high[h++] << 8);
				} else {
					out[to++] = low[t];
				}
				line += downs[t];
				put(line);
			}
			spot.size = to;
			spot.bytes = out.slice(0, to);
			begin += to;
		}
		if (begin > long) {
			throw new Error('the scripts are longer than they should be');
		}
		return spots;
	}
	// While the engine makes one script it wants to know of every other that one leans on what is in it: its
	// names, its numbers, how its functions are called. It reads the whole of it for that, once more for
	// each, functions and all. From the second time on it is given an outline: the same script with nothing
	// in its functions but `pass`, as long as the whole one and with the same sum (it holds the two against
	// each other), what is missing filled up with one long number nobody asks for. The first time a script is
	// opened it is to be made and has to be whole; but for those another one extends: of these it asks what
	// they hold first (`bases`: they are always whole).
	function llOutlines(spots, bases) {
		// (the engine's sum of a file, hash_djb2_buffer: for every byte, sum = sum * 33 ^ byte. It can be taken back
		// byte by byte, and each byte lets one set the last eight bits of it as one likes)
		const on = (part, from, to, sum) => { for (let i = from; i < to; i++) { sum = Math.imul(sum, 33) ^ part[i]; } return sum >>> 0; };
		const back = (part, from, to, sum) => { for (let i = to - 1; i >= from; i--) { sum = Math.imul(sum ^ part[i], 0x3e0f83e1); } return sum >>> 0; };
		const power = (n) => { let out = 1; for (let by = 33; n; n = Math.floor(n / 2), by = Math.imul(by, by)) { if (n % 2) { out = Math.imul(out, by); } } return out; };
		// Eight bytes that bring `sum` to `want`: the first tried one after the other, the seven others are what is
		// missing, written in thirty-threes, as far as the bits there let them.
		const bridge = (sum, want) => {
			const out = new Uint8Array(8);
			const step = (i, h, rest) => {
				if (i === 8) {
					return rest === 0;
				}
				const weight = 33 ** (7 - i), next = Math.imul(h, 33) >>> 0, low = next & 255, most = Math.floor(rest / weight);
				for (const digit of [most, most + 1]) {
					if (low + digit >= 0 && low + digit < 256) {
						out[i] = low ^ low + digit;
						if (step(i + 1, next + digit, rest - digit * weight)) {
							return true;
						}
					}
				}
				return false;
			};
			for (out[0] = 0; ; out[0]++) {
				const h = (Math.imul(sum, 33) ^ out[0]) >>> 0, rest = want - Math.imul(h, power(7)) >>> 0, first = out[0];
				if (step(1, h, rest) || step(1, h, rest - 2 ** 32)) {
					out[0] = first;
					return out;
				}
				if (first === 255) {
					return null;
				}
				out[0] = first;
			}
		};
		spots.forEach((spot, number) => {
			const { bytes, count, starts, tokens, lines, size } = spot, columns = lines + starts * 8, words = columns + starts * 8, at = 0;
			if (bases.includes(number)) {
				return;
			}
			const view = new DataView(bytes.buffer);
			// what lies in the functions: [first word, the word after the last, the same as places]
			const cuts = [];
			let depth = 0, state = 0, column = 0, next = 0, gone = 0;
			for (let i = 0, p = words; i <= tokens; i++) {
				const kind = i < tokens ? bytes[p] & 127 : -1, long = i < tokens && bytes[p] & 128 ? 8 : 5;
				let begins = 0;
				if (next < starts && view.getUint32(lines + next * 8, true) === i) {
					begins = view.getUint32(columns + next * 8 + 4, true);
					next++;
				}
				if (state === 2 && depth === 0 && (i === tokens || begins && begins <= column)) {
					const cut = cuts[cuts.length - 1];
					cut.push(i, p);
					gone += i - cut[0];
					state = 0;
				}
				if (state === 0 && begins && depth === 0 && (kind === 60 || kind === 67 && (bytes[p + long] & 127) === 60)) {
					state = 1;
					column = begins;
				}
				if (kind === 73 || kind === 75 || kind === 77) {
					depth++;
				} else if (kind === 74 || kind === 76 || kind === 78) {
					depth--;
				} else if (state === 1 && depth === 0 && kind === 84) {
					state = 2;
					cuts.push([i + 1, p + long]);
				}
				p += long;
			}
			if (gone < 100 || state || depth) {
				return;
			}
			// the lines that stay, and the words: `pass` for each function, as long as the rest needs to come out even
			const rows = [];
			for (let k = 0, c = 0, less = 0; k < starts; k++) {
				const i = view.getUint32(lines + k * 8, true);
				while (c < cuts.length && i >= cuts[c][2]) {
					less += cuts[c][2] - cuts[c][0] - 1;
					c++;
				}
				if (c === cuts.length || i < cuts[c][0]) {
					rows.push([i - less, k]);
				}
			}
			const before = lines - at, kept = cuts.reduce((n, cut) => n - (cut[3] - cut[1]), size - (words - at)) + cuts.length * 5;
			let room = size - before - 8 - rows.length * 16 - kept;
			const longer = (room % 4 + 4) % 4 * 3 % 4;
			room -= longer * 3;
			if (longer > cuts.length || room < 8) {
				return;
			}
			const head = new Uint8Array(before + 8), h = new DataView(head.buffer);
			head.set(bytes.subarray(at, lines));
			h.setUint32(16, count + 1, true);
			h.setUint32(20, rows.length, true);
			h.setUint32(24, tokens - gone + cuts.length, true);
			h.setUint32(before, 29, true);                    // (a row of bytes)
			h.setUint32(before + 4, room, true);
			const tail = new Uint8Array(8 + rows.length * 16 + kept + longer * 3), v = new DataView(tail.buffer);
			rows.forEach(([i, k], n) => {
				v.setUint32(8 + n * 8, i, true);
				v.setUint32(12 + n * 8, view.getUint32(lines + k * 8 + 4, true), true);
				v.setUint32(8 + (rows.length + n) * 8, i, true);
				v.setUint32(12 + (rows.length + n) * 8, view.getUint32(columns + k * 8 + 4, true), true);
			});
			let to = 8 + rows.length * 16, from = words;
			cuts.forEach(([, begin, , end], n) => {
				tail.set(bytes.subarray(from, begin), to);
				to += begin - from;
				const line = view.getUint32(begin - 4, true);
				if (n < longer) {
					v.setUint32(to, 47 | 128, true);
					v.setUint32(to + 4, line, true);
					to += 8;
				} else {
					tail[to] = 47;
					v.setUint32(to + 1, line, true);
					to += 5;
				}
				from = end;
			});
			tail.set(bytes.subarray(from, at + size), to);
			// the last eight bytes of the filling make the sum come out as the whole script's: from the front up to
			// them, and from the end back to them
			const filled = bridge(Math.imul(on(head, 0, head.length, 5381), power(room - 8)) >>> 0, back(tail, 8, tail.length, on(bytes, at, at + size, 5381)));
			if (!filled) {
				return;
			}
			tail.set(filled);
			spot.outline = { head, tail, from: size - tail.length };
		});
		return new Map(spots.map((spot) => [spot.at, spot]));
	}
	// The game's one file, as the engine sees it, lies on shelves that come down the line one after
	// another. The engine starts when the first are there; driving-test/core/shelves.gd asks here
	// what else is. What a shelf holds is read straight off it: no second copy of anything.
	this.shelves = function (dest) {
		const all = window.llBuild.shelves;
		const total = all.reduce((sum, one) => sum + one.long, 0);
		const me = this;
		// Where each file begins and ends in the whole (the pack's own list, on the first shelf). A shelf whose files
		// are read once (`once`) is taken apart as it comes, each file for itself, and each goes when it has been read.
		let list = null;
		const listed = () => {
			if (!list && all[0].bytes) {
				const its = new DataView(all[0].bytes.buffer, all[0].bytes.byteOffset), rows = [];
				let at = Number(its.getBigUint64(32, true));
				for (let left = its.getUint32(at, true), next = at + 4; left > 0; left--) {
					at = next + 4 + its.getUint32(next, true);
					const from = Number(its.getBigUint64(at, true));
					rows.push([from, from + Number(its.getBigUint64(at + 8, true))]);
					next = at + 36;
				}
				list = rows.sort((a, b) => a[0] - b[0]);
			}
			return list;
		};
		const file = (position) => {
			const rows = listed() || [];
			let low = 0, high = rows.length;
			while (low < high) {
				const mid = low + high >> 1;
				if (rows[mid][0] <= position) { low = mid + 1; } else { high = mid; }
			}
			return low ? rows[low - 1] : null;
		};
		// (what waits for room. Nothing waits for good: whoever is about to read asks first, here() and has(), and what
		// is asked for is let in at once, with all that comes before it.)
		const waiting = new Set();
		const asked = (one) => {
			if (!one.bytes && !one.gone && !one.wanted) {
				one.wanted = true;
				come();
			}
			return Boolean(one.bytes || one.gone);
		};
		const lying = () => all.reduce((sum, one) => sum + (one.files ? one.unread : 0), 0);
		const apart = (one) => {
			one.files = new Map();
			one.unread = 0;
			for (const [from, to] of listed()) {
				if (from >= one.at && from < one.at + one.long) {
					one.files.set(from, one.bytes.slice(from - one.at, to - one.at));
					one.unread += to - from;
				}
			}
			one.bytes = new Uint8Array(0);
		};
		// A file that has gone and is asked for all the same: the page stands still and fetches its piece once more
		// (as a rule out of what the browser keeps). It is not meant to happen, and web_check.js looks for it
		// (`again`); but a game that halts for a moment is better than one with a hole in it.
		const once_more = (one, its) => {
			const ask = new XMLHttpRequest();
			ask.open('GET', llAsk(one.file), false);
			ask.overrideMimeType('text/plain; charset=x-user-defined');
			ask.send();
			const text = ask.responseText, from = its[0] - one.at, bytes = new Uint8Array(its[1] - its[0]);
			if (ask.status !== 200 || text.length !== one.size) {
				throw new Error(one.file + ' answered ' + ask.status);
			}
			for (let i = 0; i < bytes.length; i++) {
				bytes[i] = text.charCodeAt(from + i) & 255;
			}
			return bytes;
		};
		const come = () => {
			for (const on of waiting) {
				waiting.delete(on);
				on();
			}
		};
		const room = async () => {
			while (lying() > window.llBuild.room && !all.some((one) => one.once && one.wanted && !one.bytes && !one.gone)) {
				await new Promise((on) => waiting.add(on));
			}
		};
		const forget = (one) => {
			one.gone = true;
			one.bytes = null;
			one.spots = null;
			one.files = null;
			come();
		};
		const wanted = new Set();
		let wake = () => {};
		const line = window.llShelves = {
			left: all.length, early: 0, again: 0, lost: 0, bar: 0,
			/** How much has come of what the engine needs to start, 0..1. */
			begun() {
				const those = all.filter((one) => one.first);
				return those.reduce((sum, one) => sum + Math.min(one.came || 0, one.size), 0) / those.reduce((sum, one) => sum + one.size, 0);
			},
			/** Is everything of that name there? (A name nobody knows: yes, and it is said.) */
			here(name) {
				const those = all.filter((one) => one.name === name);
				if (!those.length) {
					console.error('Learner Legend: no shelf is called ' + name);
				}
				return those.map(asked).every(Boolean);
			},
			/** All on it has been read, once and for all: it need not be held any longer. */
			drop(name) {
				all.filter((it) => it.name === name && it.bytes).forEach(forget);
			},
			/** Is this file of that shelf there? */
			has(name, path) {
				const one = all.find((it) => it.name === name && path <= it.last);
				return !one || asked(one);
			},
			/** How many bytes lie on them now. */
			holds() {
				const long = (one) => (one ? one.byteLength || 0 : 0), rows = (its, f) => (its ? Array.from(its.values()).reduce((n, x) => n + f(x), 0) : 0);
				return all.reduce((sum, one) => sum + long(one.bytes) + rows(one.files, long) + rows(one.spots, (s) => long(s.bytes) + (s.outline ? long(s.outline.head) + long(s.outline.tail) : 0)), 0);
			},
			/** These are wanted ("people,drive"), or all, for somebody wants to drive (driving-test/core/shelves.gd want()). After a start that died nothing else comes. */
			want(names) {
				for (const name of (names || 'all').split(',')) {
					wanted.add(name);
				}
				wake();
				if (!names && !window.llDrives) {
					window.llDrives = true;
					if (window.llSky) {
						window.llSky('');
					}
				}
			},
			/** How much has come of what the title waits for, or of all, 0..1. */
			part(whole) {
				const those = all.filter((one) => whole || !one.late);
				return those.reduce((sum, one) => sum + (one.had ? one.size : Math.min(one.came || 0, one.size)), 0) / those.reduce((sum, one) => sum + one.size, 0);
			},
			/** The engine's file `node` reads from the shelves. */
			hang(node) {
				node.usedBytes = total;
				node.stream_ops = { ...node.stream_ops, close(stream) {
					// (a file is read when it is closed again with no more than its last four signs unread: the engine
					// opens some only to look at the head)
					const { llOne: one, llFile: its, llSpot: spot } = stream;
					if (spot && !stream.llOutline && spot.outline && stream.llFar >= one.at + spot.at + spot.size) {
						spot.bytes = null;                   // (made: from now on only its outline is asked for)
					}
					if (one && one.files && its && stream.llFar >= its[1] - 8 && one.files.delete(its[0])) {
						one.unread -= its[1] - its[0];
						come();
					}
				}, read(stream, out, offset, length, position) {
					const one = all.find((it) => position < it.at + it.long);
					if (!one || length <= 0) {
						return 0;
					}
					// (never past a shelf's end: the engine asks again for the rest)
					let n = Math.min(length, one.at + one.long - position);
					if (stream.llOne === undefined) {
						// (each time the engine opens a file of its own it is another stream)
						stream.llOne = one;
						stream.llFar = 0;
						stream.llFile = one.files || one.spots || one.once ? file(position) : null;
						if (one.once && stream.llFile && (one.had || one.came === one.size) && !(one.files && one.files.has(stream.llFile[0]))) {
							line.again++;
							console.warn('Learner Legend: read once more, after it was let go: ' + one.file + ' at ' + (stream.llFile[0] - one.at));
							try {
								one.files = one.files || new Map();
								one.files.set(stream.llFile[0], once_more(one, stream.llFile));
								one.unread += stream.llFile[1] - stream.llFile[0];
							} catch (err) {
								console.error('Learner Legend: ' + err);
							}
						}
						stream.llSpot = one.spots && stream.llFile ? one.spots.get(stream.llFile[0] - one.at) : null;
						stream.llOutline = Boolean(stream.llSpot && stream.llSpot.opened++ && stream.llSpot.outline);
					}
					stream.llFar = Math.max(stream.llFar, position + n);
					if (stream.llSpot && !stream.llOutline) {
						const { at, size, bytes } = stream.llSpot, here = position - one.at - at;
						n = Math.min(n, size - here);
						if (bytes) {
							out.set(bytes.subarray(here, here + n), offset);
						} else {
							line.early++;
							console.error('Learner Legend: a script read after it was let go, at ' + (position - one.at));
							out.fill(0, offset, offset + n);
						}
					} else if (stream.llSpot) {
						const { at, size, outline } = stream.llSpot, here = position - one.at - at;
						n = Math.min(n, size - here);
						out.fill(0, offset, offset + n);
						if (here < outline.head.length) {
							out.set(outline.head.subarray(here, here + n), offset);
						}
						if (here + n > outline.from) {
							const first = Math.max(here, outline.from);
							out.set(outline.tail.subarray(first - outline.from, here + n - outline.from), offset + first - here);
						}
					} else if (one.files && stream.llFile && one.files.has(stream.llFile[0])) {
						const from = position - stream.llFile[0];
						n = Math.min(n, stream.llFile[1] - position);
						out.set(one.files.get(stream.llFile[0]).subarray(from, from + n), offset);
					} else if (one.bytes && !one.files) {
						out.set(one.bytes.subarray(position - one.at, position - one.at + n), offset);
					} else {
						line.early++;
						console.error('Learner Legend: read ' + (one.gone || one.files ? 'after it was let go: ' : 'before it was there: ') + one.file + ' at ' + (position - one.at));
						out.fill(0, offset, offset + n);
					}
					if (line.reads) {
						line.reads.push([Math.round(performance.now()), position, n]);
					}
					return n;
				} };
			},
		};
		// (as it was sent, and proved to be this build's)
		const fetched = async (one) => {
			for (let tries = 0; ; tries++) {
				let buffer = null;
				try {
					one.came = 0;
					buffer = await fetchShelf(one, tries);
				} catch (err) {
					if (window.llFailed(one.file, err)) {
						tries--;                 // (the other host's fault: the site is asked at once, and nothing said)
						continue;
					}
					// the line is broken: say so, and ask again a little later, for as long as the page is open
					console.warn('Learner Legend: ' + one.file + ' did not come (' + err + '); asked for again');
					if (tries) {
						window.llNotice('line');
					}
					await new Promise((again) => {
						window.addEventListener('online', again, { once: true });
						setTimeout(again, Math.min(1000 * 2 ** tries, 15000));
					});
					continue;
				}
				const right = await window.llRight(buffer, one.sum);
				if (!right && window.llFailed(one.file, 'not the file it should be')) {
					tries--;
					continue;
				}
				if (!right) {
					// half a publish, or an old copy on the way: once more, past every copy
					buffer = await fetch(llAsk(one.file) + '-again', { cache: 'no-store' }).then((answer) => answer.arrayBuffer()).catch(() => new ArrayBuffer(0));
					if (!await window.llRight(buffer, one.sum)) {
						if (!buffer.byteLength) {
							continue;
						}
						// the site has another build than this page: the page is asked for again (index.html)
						return window.llOtherBuild(one.file);
					}
				}
				one.came = one.size;
				one.had = true;                 // (asked for again, for it was lost: the bar does not go back)
				line.left--;
				window.llNotice('');
				return buffer;
			}
		};
		const unpack = async (one, buffer) => {
			if (one.coded === 'code') {
				one.spots = llOutlines(llScripts(await llUnzip(buffer), one.long), one.bases);
				one.bytes = new Uint8Array(0);               // (each script has its own)
			} else {
				one.bytes = one.coded === 'sound' ? await llSound(buffer, one.long) : new Uint8Array(buffer);
			}
			if (one.once) {
				apart(one);
			}
		};
		const bring = async (one) => unpack(one, await fetched(one));
		// (`came` counts what has come of it, for the bar)
		const fetchShelf = async (one, tries) => {
			// (a line that says nothing for half a minute is taken for broken. Counted in turns, not by the
			// clock: while the engine keeps the page's thread nothing can be heard, and that is no silence)
			const stop = typeof AbortController === 'function' ? new AbortController() : null;
			let quiet = 0;
			const ear = setInterval(() => { if (++quiet > 5 && stop) { stop.abort(); } }, 5000);
			try {
				return await readShelf(one, await window.llGet(one.file, { ...(tries > 1 ? { cache: 'reload' } : {}), ...(stop ? { signal: stop.signal } : {}) }), () => { quiet = 0; window.llHeard(); });
			} finally {
				clearInterval(ear);
			}
		};
		const readShelf = async (one, answer, heard) => {
			if (!answer.ok) {
				throw new Error(one.file + ' answered ' + answer.status);
			}
			if (!answer.body || !answer.body.getReader) {
				return answer.arrayBuffer();
			}
			const out = new Uint8Array(one.size);
			const reader = answer.body.getReader();
			for (;;) {
				const { done, value } = await reader.read();
				if (done) {
					break;
				}
				heard();
				if (one.came + value.length > out.length) {
					return new ArrayBuffer(1);          // (longer than ours: another build's)
				}
				out.set(value, one.came);
				one.came += value.length;
			}
			return one.came === out.length ? out.buffer : out.slice(0, one.came || 1).buffer;
		};
		const first = Promise.all(all.filter((one) => one.first).map(bring));
		// the others two at a time, in their order, once the engine and the first have the line no more.
		// (After a start that died, one at a time, and what the title does without only when somebody wants to drive:
		// tools/web/stops.js)
		line.whole = Promise.all([first, window.llEngineHere, window.llStops.judged]).then(async () => {
			const rest = all.filter((one) => !one.first), coming = [...rest];
			// What is read once waits outside until there is room for it (a Blob: the browser holds it, not this page) and is
			// opened in its order. So the line never waits for the reading, nor the page's memory for the line.
			// WHAT WAITS OUTSIDE CAN BE LOST. The browser holds it in a process of its own, and a phone may end that one while the
			// page lives on (somebody else's app wanted the room): then the file is asked for again, like one that did not come.
			const boxes = new Map(rest.filter((one) => one.once).map((one) => {
				const box = {};
				box.here = new Promise((come) => { box.come = come; });
				return [one, box];
			}));
			const next = async (second) => {
				while (coming.length && !(second && window.llStops.gentle)) {
					const i = coming.findIndex((one) => !window.llStops.gentle || !one.late || one.name === 'plan' || wanted.has(one.name) || wanted.has('all'));
					if (i < 0) {
						await new Promise((yes) => { wake = yes; });
						continue;
					}
					const one = coming.splice(i, 1)[0], buffer = await fetched(one);
					if (one.once) {
						boxes.get(one).come(new Blob([buffer]));
					} else {
						await unpack(one, buffer);
					}
				}
			};
			const back = async (one, blob) => {
				let why = 'it is not whole';
				try {
					const buffer = await blob.arrayBuffer();
					if (buffer.byteLength === one.size) {
						return buffer;
					}
				} catch (err) {
					why = err;
				}
				console.warn('Learner Legend: ' + one.file + ' could not be given back (' + why + '); asked for again');
				line.lost++;
				line.left++;
				return fetched(one);
			};
			const open = async () => {
				for (const [one, box] of boxes) {
					const blob = await box.here;
					boxes.delete(one);
					await room();
					await unpack(one, await back(one, blob));
				}
			};
			open().catch((err) => window.llNotice('build', err));
			await Promise.all([next(), next(true)]);
			window.llSameBuild();
		});
		line.whole.catch((err) => window.llNotice('build', err));
		return first.then(() => {
			me.preloadedFiles.push({ path: dest, buffer: line });
		});
	};

	this.preloadedFiles = [];
	this.preload = function (pathOrBuffer, destPath, fileSize) {
		let buffer = null;
		if (typeof pathOrBuffer === 'string') {
			const me = this;
			return this.loadPromise(pathOrBuffer, fileSize).then(function (buf) {
				me.preloadedFiles.push({
					path: destPath || pathOrBuffer,
					buffer: buf,
				});
				return Promise.resolve();
			});
		} else if (pathOrBuffer instanceof ArrayBuffer) {
			buffer = new Uint8Array(pathOrBuffer);
		} else if (ArrayBuffer.isView(pathOrBuffer)) {
			buffer = new Uint8Array(pathOrBuffer.buffer);
		}
		if (buffer) {
			this.preloadedFiles.push({
				path: destPath,
				buffer: pathOrBuffer,
			});
			return Promise.resolve();
		}
		return Promise.reject(new Error('Invalid object for preloading'));
	};
};

/**
 * An object used to configure the Engine instance based on godot export options, and to override those in custom HTML
 * templates if needed.
 *
 * @header Engine configuration
 * @summary The Engine configuration object. This is just a typedef, create it like a regular object, e.g.:
 *
 * ``const MyConfig = { executable: 'godot', unloadAfterInit: false }``
 *
 * @typedef {Object} EngineConfig
 */
const EngineConfig = {}; // eslint-disable-line no-unused-vars

/**
 * @struct
 * @constructor
 * @ignore
 */
const InternalConfig = function (initConfig) { // eslint-disable-line no-unused-vars
	const cfg = /** @lends {InternalConfig.prototype} */ {
		/**
		 * Whether to unload the engine automatically after the instance is initialized.
		 *
		 * @memberof EngineConfig
		 * @default
		 * @type {boolean}
		 */
		unloadAfterInit: true,
		/**
		 * The HTML DOM Canvas object to use.
		 *
		 * By default, the first canvas element in the document will be used is none is specified.
		 *
		 * @memberof EngineConfig
		 * @default
		 * @type {?HTMLCanvasElement}
		 */
		canvas: null,
		/**
		 * The name of the WASM file without the extension. (Set by Godot Editor export process).
		 *
		 * @memberof EngineConfig
		 * @default
		 * @type {string}
		 */
		executable: '',
		/**
		 * An alternative name for the game pck to load. The executable name is used otherwise.
		 *
		 * @memberof EngineConfig
		 * @default
		 * @type {?string}
		 */
		mainPack: null,
		/**
		 * Specify a language code to select the proper localization for the game.
		 *
		 * The browser locale will be used if none is specified. See complete list of
		 * :ref:`supported locales <doc_locales>`.
		 *
		 * @memberof EngineConfig
		 * @type {?string}
		 * @default
		 */
		locale: null,
		/**
		 * The canvas resize policy determines how the canvas should be resized by Godot.
		 *
		 * ``0`` means Godot won't do any resizing. This is useful if you want to control the canvas size from
		 * javascript code in your template.
		 *
		 * ``1`` means Godot will resize the canvas on start, and when changing window size via engine functions.
		 *
		 * ``2`` means Godot will adapt the canvas size to match the whole browser window.
		 *
		 * @memberof EngineConfig
		 * @type {number}
		 * @default
		 */
		canvasResizePolicy: 2,
		/**
		 * The arguments to be passed as command line arguments on startup.
		 *
		 * See :ref:`command line tutorial <doc_command_line_tutorial>`.
		 *
		 * **Note**: :js:meth:`startGame <Engine.prototype.startGame>` will always add the ``--main-pack`` argument.
		 *
		 * @memberof EngineConfig
		 * @type {Array<string>}
		 * @default
		 */
		args: [],
		/**
		 * When enabled, the game canvas will automatically grab the focus when the engine starts.
		 *
		 * @memberof EngineConfig
		 * @type {boolean}
		 * @default
		 */
		focusCanvas: true,
		/**
		 * When enabled, this will turn on experimental virtual keyboard support on mobile.
		 *
		 * @memberof EngineConfig
		 * @type {boolean}
		 * @default
		 */
		experimentalVK: false,
		/**
		 * The progressive web app service worker to install.
		 * @memberof EngineConfig
		 * @default
		 * @type {string}
		 */
		serviceWorker: '',
		/**
		 * @ignore
		 * @type {Array.<string>}
		 */
		persistentPaths: ['/userfs'],
		/**
		 * @ignore
		 * @type {boolean}
		 */
		persistentDrops: false,
		/**
		 * @ignore
		 * @type {Array.<string>}
		 */
		gdextensionLibs: [],
		/**
		 * @ignore
		 * @type {Array.<string>}
		 */
		fileSizes: [],
		/**
		 * @ignore
		 * @type {number}
		 */
		emscriptenPoolSize: 8,
		/**
		 * @ignore
		 * @type {number}
		 */
		godotPoolSize: 4,
		/**
		 * A callback function for handling Godot's ``OS.execute`` calls.
		 *
		 * This is for example used in the Web Editor template to switch between project manager and editor, and for running the game.
		 *
		 * @callback EngineConfig.onExecute
		 * @param {string} path The path that Godot's wants executed.
		 * @param {Array.<string>} args The arguments of the "command" to execute.
		 */
		/**
		 * @ignore
		 * @type {?function(string, Array.<string>)}
		 */
		onExecute: null,
		/**
		 * A callback function for being notified when the Godot instance quits.
		 *
		 * **Note**: This function will not be called if the engine crashes or become unresponsive.
		 *
		 * @callback EngineConfig.onExit
		 * @param {number} status_code The status code returned by Godot on exit.
		 */
		/**
		 * @ignore
		 * @type {?function(number)}
		 */
		onExit: null,
		/**
		 * A callback function for displaying download progress.
		 *
		 * The function is called once per frame while downloading files, so the usage of ``requestAnimationFrame()``
		 * is not necessary.
		 *
		 * If the callback function receives a total amount of bytes as 0, this means that it is impossible to calculate.
		 * Possible reasons include:
		 *
		 * -  Files are delivered with server-side chunked compression
		 * -  Files are delivered with server-side compression on Chromium
		 * -  Not all file downloads have started yet (usually on servers without multi-threading)
		 *
		 * @callback EngineConfig.onProgress
		 * @param {number} current The current amount of downloaded bytes so far.
		 * @param {number} total The total amount of bytes to be downloaded.
		 */
		/**
		 * @ignore
		 * @type {?function(number, number)}
		 */
		onProgress: null,
		/**
		 * A callback function for handling the standard output stream. This method should usually only be used in debug pages.
		 *
		 * By default, ``console.log()`` is used.
		 *
		 * @callback EngineConfig.onPrint
		 * @param {...*} [var_args] A variadic number of arguments to be printed.
		 */
		/**
		 * @ignore
		 * @type {?function(...*)}
		 */
		onPrint: function () {
			console.log.apply(console, Array.from(arguments)); // eslint-disable-line no-console
		},
		/**
		 * A callback function for handling the standard error stream. This method should usually only be used in debug pages.
		 *
		 * By default, ``console.error()`` is used.
		 *
		 * @callback EngineConfig.onPrintError
		 * @param {...*} [var_args] A variadic number of arguments to be printed as errors.
		*/
		/**
		 * @ignore
		 * @type {?function(...*)}
		 */
		onPrintError: function (var_args) {
			console.error.apply(console, Array.from(arguments)); // eslint-disable-line no-console
		},
	};

	/**
	 * @ignore
	 * @struct
	 * @constructor
	 * @param {EngineConfig} opts
	 */
	function Config(opts) {
		this.update(opts);
	}

	Config.prototype = cfg;

	/**
	 * @ignore
	 * @param {EngineConfig} opts
	 */
	Config.prototype.update = function (opts) {
		const config = opts || {};
		// NOTE: We must explicitly pass the default, accessing it via
		// the key will fail due to closure compiler renames.
		function parse(key, def) {
			if (typeof (config[key]) === 'undefined') {
				return def;
			}
			return config[key];
		}
		// Module config
		this.unloadAfterInit = parse('unloadAfterInit', this.unloadAfterInit);
		this.onPrintError = parse('onPrintError', this.onPrintError);
		this.onPrint = parse('onPrint', this.onPrint);
		this.onProgress = parse('onProgress', this.onProgress);

		// Godot config
		this.canvas = parse('canvas', this.canvas);
		this.executable = parse('executable', this.executable);
		this.mainPack = parse('mainPack', this.mainPack);
		this.locale = parse('locale', this.locale);
		this.canvasResizePolicy = parse('canvasResizePolicy', this.canvasResizePolicy);
		this.persistentPaths = parse('persistentPaths', this.persistentPaths);
		this.persistentDrops = parse('persistentDrops', this.persistentDrops);
		this.experimentalVK = parse('experimentalVK', this.experimentalVK);
		this.focusCanvas = parse('focusCanvas', this.focusCanvas);
		this.serviceWorker = parse('serviceWorker', this.serviceWorker);
		this.gdextensionLibs = parse('gdextensionLibs', this.gdextensionLibs);
		this.fileSizes = parse('fileSizes', this.fileSizes);
		this.emscriptenPoolSize = parse('emscriptenPoolSize', this.emscriptenPoolSize);
		this.godotPoolSize = parse('godotPoolSize', this.godotPoolSize);
		this.args = parse('args', this.args);
		this.onExecute = parse('onExecute', this.onExecute);
		this.onExit = parse('onExit', this.onExit);
	};

	/**
	 * @ignore
	 * @param {string} loadPath
	 * @param {Response} response
	 */
	Config.prototype.getModuleConfig = function (loadPath, response) {
		let r = response;
		const gdext = this.gdextensionLibs;
		return {
			'print': this.onPrint,
			'printErr': this.onPrintError,
			'thisProgram': this.executable,
			'noExitRuntime': false,
			'dynamicLibraries': [`${loadPath}.side.wasm`].concat(this.gdextensionLibs),
			'emscriptenPoolSize': this.emscriptenPoolSize,
			'instantiateWasm': function (imports, onSuccess) {
				function done(result) {
					onSuccess(result['instance'], result['module']);
				}
				window.llCompile(`${loadPath}.wasm`, r, imports, window.llEngineAgain).then(done);
				r = null;
				return {};
			},
			'locateFile': function (path) {
				if (!path.startsWith('godot.')) {
					return path;
				} else if (path.endsWith('.audio.worklet.js')) {
					return `${loadPath}.audio.worklet.js`;
				} else if (path.endsWith('.audio.position.worklet.js')) {
					return `${loadPath}.audio.position.worklet.js`;
				} else if (path.endsWith('.js')) {
					return `${loadPath}.js`;
				} else if (path in gdext) {
					return path;
				} else if (path.endsWith('.side.wasm')) {
					return `${loadPath}.side.wasm`;
				} else if (path.endsWith('.wasm')) {
					return `${loadPath}.wasm`;
				}
				return path;
			},
		};
	};

	/**
	 * @ignore
	 * @param {function()} cleanup
	 */
	Config.prototype.getGodotConfig = function (cleanup) {
		// Try to find a canvas
		if (!(this.canvas instanceof HTMLCanvasElement)) {
			const nodes = document.getElementsByTagName('canvas');
			if (nodes.length && nodes[0] instanceof HTMLCanvasElement) {
				const first = nodes[0];
				this.canvas = /** @type {!HTMLCanvasElement} */ (first);
			}
			if (!this.canvas) {
				throw new Error('No canvas found in page');
			}
		}
		// Canvas can grab focus on click, or key events won't work.
		if (this.canvas.tabIndex < 0) {
			this.canvas.tabIndex = 0;
		}

		// Browser locale, or custom one if defined.
		let locale = this.locale;
		if (!locale) {
			locale = navigator.languages ? navigator.languages[0] : navigator.language;
			locale = locale.split('.')[0];
		}
		locale = locale.replace('-', '_');
		const onExit = this.onExit;

		// Godot configuration.
		return {
			'canvas': this.canvas,
			'canvasResizePolicy': this.canvasResizePolicy,
			'locale': locale,
			'persistentDrops': this.persistentDrops,
			'virtualKeyboard': this.experimentalVK,
			'godotPoolSize': this.godotPoolSize,
			'focusCanvas': this.focusCanvas,
			'onExecute': this.onExecute,
			'onExit': function (p_code) {
				cleanup(); // We always need to call the cleanup callback to free memory.
				if (typeof (onExit) === 'function') {
					onExit(p_code);
				}
			},
		};
	};
	return new Config(initConfig);
};

/**
 * Projects exported for the Web expose the :js:class:`Engine` class to the JavaScript environment, that allows
 * fine control over the engine's start-up process.
 *
 * This API is built in an asynchronous manner and requires basic understanding
 * of `Promises <https://developer.mozilla.org/en-US/docs/Web/JavaScript/Guide/Using_promises>`__.
 *
 * @module Engine
 * @header Web export JavaScript reference
 */
const Engine = (function () {
	const preloader = new Preloader();

	let loadPromise = null;
	let loadPath = '';
	let initPromise = null;

	/**
	 * @classdesc The ``Engine`` class provides methods for loading and starting exported projects on the Web. For default export
	 * settings, this is already part of the exported HTML page. To understand practical use of the ``Engine`` class,
	 * see :ref:`Custom HTML page for Web export <doc_customizing_html5_shell>`.
	 *
	 * @description Create a new Engine instance with the given configuration.
	 *
	 * @global
	 * @constructor
	 * @param {EngineConfig} initConfig The initial config for this instance.
	 */
	function Engine(initConfig) { // eslint-disable-line no-shadow
		this.config = new InternalConfig(initConfig);
		this.rtenv = null;
	}

	/**
	 * Load the engine from the specified base path.
	 *
	 * @param {string} basePath Base path of the engine to load.
	 * @param {number=} [size=0] The file size if known.
	 * @returns {Promise} A Promise that resolves once the engine is loaded.
	 *
	 * @function Engine.load
	 */
	Engine.load = function (basePath, size) {
		if (loadPromise == null) {
			loadPath = basePath;
			loadPromise = preloader.loadPromise(`${loadPath}.wasm`, size, true);
			requestAnimationFrame(preloader.animateProgress);
		}
		return loadPromise;
	};

	/**
	 * Unload the engine to free memory.
	 *
	 * This method will be called automatically depending on the configuration. See :js:attr:`unloadAfterInit`.
	 *
	 * @function Engine.unload
	 */
	Engine.unload = function () {
		loadPromise = null;
	};

	/**
	 * Safe Engine constructor, creates a new prototype for every new instance to avoid prototype pollution.
	 * @ignore
	 * @constructor
	 */
	function SafeEngine(initConfig) {
		const proto = /** @lends Engine.prototype */ {
			/**
			 * Initialize the engine instance. Optionally, pass the base path to the engine to load it,
			 * if it hasn't been loaded yet. See :js:meth:`Engine.load`.
			 *
			 * @param {string=} basePath Base path of the engine to load.
			 * @return {Promise} A ``Promise`` that resolves once the engine is loaded and initialized.
			 */
			init: function (basePath) {
				if (initPromise) {
					return initPromise;
				}
				if (loadPromise == null) {
					if (!basePath) {
						initPromise = Promise.reject(new Error('A base path must be provided when calling `init` and the engine is not loaded.'));
						return initPromise;
					}
					Engine.load(basePath, this.config.fileSizes[`${basePath}.wasm`]);
				}
				const me = this;
				function doInit(promise) {
					// Care! Promise chaining is bogus with old emscripten versions.
					// This caused a regression with the Mono build (which uses an older emscripten version).
					// Make sure to test that when refactoring.
					return new Promise(function (resolve, reject) {
						promise.then(function (response) {
							const cloned = /^application\/wasm/.test(response.headers.get('Content-Type') || '') ? response : new Response(response.body, { 'headers': [['content-type', 'application/wasm']] });
							Godot(me.config.getModuleConfig(loadPath, cloned)).then(function (module) {
								const paths = me.config.persistentPaths;
								module['initFS'](paths).then(function (err) {
									me.rtenv = module;
									if (me.config.unloadAfterInit) {
										Engine.unload();
									}
									resolve();
								});
							});
						});
					});
				}
				preloader.setProgressFunc(this.config.onProgress);
				initPromise = doInit(loadPromise);
				return initPromise;
			},

			/**
			 * Load a file so it is available in the instance's file system once it runs. Must be called **before** starting the
			 * instance.
			 *
			 * If not provided, the ``path`` is derived from the URL of the loaded file.
			 *
			 * @param {string|ArrayBuffer} file The file to preload.
			 *
			 * If a ``string`` the file will be loaded from that path.
			 *
			 * If an ``ArrayBuffer`` or a view on one, the buffer will used as the content of the file.
			 *
			 * @param {string=} path Path by which the file will be accessible. Required, if ``file`` is not a string.
			 *
			 * @returns {Promise} A Promise that resolves once the file is loaded.
			 */
			preloadFile: function (file, path) {
				return preloader.preload(file, path, this.config.fileSizes[file]);
			},

			/**
			 * Start the engine instance using the given override configuration (if any).
			 * :js:meth:`startGame <Engine.prototype.startGame>` can be used in typical cases instead.
			 *
			 * This will initialize the instance if it is not initialized. For manual initialization, see :js:meth:`init <Engine.prototype.init>`.
			 * The engine must be loaded beforehand.
			 *
			 * Fails if a canvas cannot be found on the page, or not specified in the configuration.
			 *
			 * @param {EngineConfig} override An optional configuration override.
			 * @return {Promise} Promise that resolves once the engine started.
			 */
			start: function (override) {
				this.config.update(override);
				const me = this;
				return me.init().then(function () {
					if (!me.rtenv) {
						return Promise.reject(new Error('The engine must be initialized before it can be started'));
					}

					let config = {};
					try {
						config = me.config.getGodotConfig(function () {
							me.rtenv = null;
						});
					} catch (e) {
						return Promise.reject(e);
					}
					// Godot configuration.
					me.rtenv['initConfig'](config);

					// Preload GDExtension libraries.
					if (me.config.gdextensionLibs.length > 0 && !me.rtenv['loadDynamicLibrary']) {
						return Promise.reject(new Error('GDExtension libraries are not supported by this engine version. '
							+ 'Enable "Extensions Support" for your export preset and/or build your custom template with "dlink_enabled=yes".'));
					}
					return new Promise(function (resolve, reject) {
						for (const file of preloader.preloadedFiles) {
							me.rtenv['copyToFS'](file.path, file.buffer);
						}
						preloader.preloadedFiles.length = 0; // Clear memory
						me.rtenv['callMain'](me.config.args);
						initPromise = null;
						window.llStops.calm.then(() => me.installServiceWorker());
						resolve();
					});
				});
			},

			/**
			 * Start the game instance using the given configuration override (if any).
			 *
			 * This will initialize the instance if it is not initialized. For manual initialization, see :js:meth:`init <Engine.prototype.init>`.
			 *
			 * This will load the engine if it is not loaded, and preload the main pck.
			 *
			 * This method expects the initial config (or the override) to have both the :js:attr:`executable` and :js:attr:`mainPack`
			 * properties set (normally done by the editor during export).
			 *
			 * @param {EngineConfig} override An optional configuration override.
			 * @return {Promise} Promise that resolves once the game started.
			 */
			startGame: function (override) {
				this.config.update(override);
				llMakePrograms(this.config.canvas || document.getElementById('canvas'));
				// Add main-pack argument.
				const exe = this.config.executable;
				const pack = this.config.mainPack || `${exe}.pck`;
				this.config.args = ['--main-pack', pack].concat(this.config.args);
				// Start and init with execName as loadPath if not inited.
				const me = this;
				return Promise.all([
					this.init(exe).then(() => { window.llStops.stage(1); window.llEngineIn(); }),
					preloader.shelves(pack),
				]).then(function () {
					return window.llStops.lost ? new Promise(() => {}) : me.start.apply(me);
				});
			},

			/**
			 * Create a file at the specified ``path`` with the passed as ``buffer`` in the instance's file system.
			 *
			 * @param {string} path The location where the file will be created.
			 * @param {ArrayBuffer} buffer The content of the file.
			 */
			copyToFS: function (path, buffer) {
				if (this.rtenv == null) {
					throw new Error('Engine must be inited before copying files');
				}
				this.rtenv['copyToFS'](path, buffer);
			},

			/**
			 * Request that the current instance quit.
			 *
			 * This is akin the user pressing the close button in the window manager, and will
			 * have no effect if the engine has crashed, or is stuck in a loop.
			 *
			 */
			requestQuit: function () {
				if (this.rtenv) {
					this.rtenv['request_quit']();
				}
			},

			/**
			 * Install the progressive-web app service worker.
			 * @returns {Promise} The service worker registration promise.
			 */
			installServiceWorker: function () {
				if (this.config.serviceWorker && 'serviceWorker' in navigator) {
					try {
						return navigator.serviceWorker.register(this.config.serviceWorker);
					} catch (e) {
						return Promise.reject(e);
					}
				}
				return Promise.resolve();
			},
		};

		Engine.prototype = proto;
		// Closure compiler exported instance methods.
		Engine.prototype['init'] = Engine.prototype.init;
		Engine.prototype['preloadFile'] = Engine.prototype.preloadFile;
		Engine.prototype['start'] = Engine.prototype.start;
		Engine.prototype['startGame'] = Engine.prototype.startGame;
		Engine.prototype['copyToFS'] = Engine.prototype.copyToFS;
		Engine.prototype['requestQuit'] = Engine.prototype.requestQuit;
		Engine.prototype['installServiceWorker'] = Engine.prototype.installServiceWorker;
		// Also expose static methods as instance methods
		Engine.prototype['load'] = Engine.load;
		Engine.prototype['unload'] = Engine.unload;
		return new Engine(initConfig);
	}

	// Closure compiler exported static methods.
	SafeEngine['load'] = Engine.load;
	SafeEngine['unload'] = Engine.unload;

	// Feature-detection utilities.
	SafeEngine['isWebGLAvailable'] = Features.isWebGLAvailable;
	SafeEngine['isFetchAvailable'] = Features.isFetchAvailable;
	SafeEngine['isSecureContext'] = Features.isSecureContext;
	SafeEngine['isCrossOriginIsolated'] = Features.isCrossOriginIsolated;
	SafeEngine['isSharedArrayBufferAvailable'] = Features.isSharedArrayBufferAvailable;
	SafeEngine['isAudioWorkletAvailable'] = Features.isAudioWorkletAvailable;
	SafeEngine['getMissingFeatures'] = Features.getMissingFeatures;

	return SafeEngine;
}());
if (typeof window !== 'undefined') {
	window['Engine'] = Engine;
}
