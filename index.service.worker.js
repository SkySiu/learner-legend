// Learner Legend: the page's offline keeper (a service worker), written into
// every browser build by tools/web_patch.py in place of the engine's own.
// docs/api/web.md, "The offline keeper".
//
// ONE BUILD, WHOLE OR NOT AT ALL. The engine's keeper filled its store in two
// halves (the page as it was installed, the game itself as a later visit
// happened to fetch it) and served whatever it had, so the page of one build
// could meet the game of another. This one:
// - knows every file of its build by its SHA-256 (FILES, made by the patch
//   tool from the finished files); VERSION is worked out from those, so
//   nothing is numbered by hand and two different builds never share a name;
// - fills its store in one go as it is installed: a file an older build
//   already keeps is copied from there, any other is fetched and measured.
//   One file that does not measure right (a site half published, a cut line)
//   and the whole fill fails: the old keeper goes on with the old build, and
//   the next look at the site tries again, with everything good kept;
// - keeps the two big files piece by piece as they come (PIECES, each piece
//   with its own SHA-256). A browser gives an install about five minutes and
//   then ends it: on a slow line that is less than one of these files. The
//   next try asks the site only for what is still missing, so any line that
//   brings one piece (1 MB) in a try gets the whole build in the end;
// - marks the store whole last of all, and serves from it only then. With no
//   whole store everything comes from the internet, nothing from two places.
//
// A NEW BUILD COMES IN AT A START, AND ONLY THERE. The browser runs one
// keeper at a time, and lets the next one in only when every window of the
// game is closed (asked to hurry, it took one to six seconds in Edge, and in
// that time a start got its page from one build and its game from the other).
// So the keepers hand nothing over: at every start the one in charge looks
// whether a newer keeper has stored its build whole, and if so answers that
// window out of that store, page and game alike, for as long as it is open.
// No waiting, no opening twice, and a window in the middle of a drive keeps
// what it began with. (So a store's form, its name beginning with PREFIX and
// its mark WHOLE, is a word between this keeper and the ones after it: keep
// it, or raise PREFIX and let one publish take a start longer.)
//
// ONE EXCEPTION: COMING FROM THE ENGINE'S OWN KEEPER (the page as it was
// published until 2026-12-22). That keeper does not look for a newer one: its
// page, as it starts, asks the one that waits to take over, with the word
// 'update'. Only such a page ever says it, and it is answered (takeOver,
// below): this keeper takes charge and opens that window again, new build
// whole. Other windows of the old build go on out of the old build's store,
// which stays until the last of them has closed.

const VERSION = "29d3cad50c380784";
const FILES = {
	"index.144x144.png": "67480f1b95837598fd8b968a401006670987ef7d660a57e80867e44dde78a690",
	"index.180x180.png": "f4d04d638e04e3ce82994c48a7171311a8df7e42e01bc63039d27b442659395a",
	"index.192x192.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.512x512.png": "cb5fdde46d5884e23ae8a307a661596d49223ce49be0a5568e8dfae70c0e4243",
	"index.apple-touch-icon.png": "c87de9cd88c0ce396776f0b2e8d29822181d224347c8e11b4fa03f5d659835e0",
	"index.audio.position.worklet.js": "be33985bc7160d6bf9646f259cd86b259cd67b02ccb297ee5c44f8ac84327bc8",
	"index.audio.worklet.js": "5b476a9c9ce642c0ee4256436d1bc31d9c38f868aca0f9a8e2a57c18d2dec2a3",
	"index.detail.bin": "79fd642020981bf4975a7a249fe522bfce57c95af81acbc57e0a531583037e6e",
	"index.html": "d6901e90cf66a49177981a144badf83ffd5ae615e8d24d17fd46b193eec84e16",
	"index.icon.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.js": "574b7fdc7931c665d92dcc5354ed0d9f2d117277ef990e7c39f9c09b62acddce",
	"index.letters.bin": "c6e50800069cdf09f08fa2eecaf2c3312b615f98b84a533a8f9bf2acb23f6961",
	"index.manifest.json": "feffde3e3d3b9c773db28f99df263a62d276cd9a2bbf6fe325b9e79d0afabd28",
	"index.maskable.512x512.png": "2e399750b68e2fffd19238212af71adff14748c13bc112701f120e4ef9090fb0",
	"index.pck": "e68a65095405040020e1e0b1f17c6d6b0ae4d14d3d9f6c3c110046cf070220c1",
	"index.people.bin": "6c387c20cb470ac66efdb041a90deacffa554d6e120d5ee917c759230a104cad",
	"index.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.programs.bin": "8e3b30d6b30b4396de424c34cdb5b61067c778e147a0ce76907a792811f88e15",
	"index.roads.bin": "3cd5260a81fcd309feaf80dbb21afcd1b3a1dcaecf812eee28436b0e2dc131c7",
	"index.sound.bin": "0fac3c72162aed50cc845ca3c4367158917f964bff5d1e9d76185ff45e546b6c",
	"index.town.bin": "522b180a6feb407c39a2ae67a1e3e624a5364bfc4e3bbed94117e75ff6427a04",
	"index.wasm": "35116f68540ac41acf7d71ea457added91b5e960a9cca3e2acc72918eaf01277"
};
const PIECES = {"index.detail.bin": {"size": 10089280, "each": 1048576, "sums": ["bf3944d594aa6ca2e954724875e4b88dd710bf06acc7234c5e15498b79b601ea", "acbcf38606764bb20711f05c41c97a744edb16f0596b86559241d93a3cfd9cf5", "6919d77cc347678662b4e7b5e9d490f5f6f267dbab7531ad73977bd5dfed0283", "e7fed3c762e6e8a89241824e8937e203506baa62d7f4067ab37dd0eeeb769c2d", "a8b1fac6d1138cf05549c1133a51f2d45b3be30baf78dc87014874b9dc30682c", "2c358b2255b75699456c2d665b6bdcc1658d47d8b60c345e9ac0d621d180084b", "4f321e5600a5ae9db033ab11383326281d57a52724d10dd277719a23b30b1c63", "11381c930781f244773b5754768fbf0fae0082b9447f46f8733269ded9d799de", "57cbfb2caef8db2d7fbc7d579564ec5de6bc6e46bba83fa7d45e75a4db71d1ee", "c3e879bb067edbc971ec26806afb21af48beab34b4e9e654f09aa06898951357"]}, "index.letters.bin": {"size": 2589536, "each": 1048576, "sums": ["149ecca941f102a809b2ea39bd71b17f58cb4bdb2503f01062d7c4d6d6d5fc66", "7f7ac2923171969b3af884144c5e79bf620181970a68edf410b8cdef94cdbedb", "efdb873dc7ec010645be6177d1c444e8c91783b21775bd41568a310973840fe8"]}, "index.pck": {"size": 3371296, "each": 1048576, "sums": ["edb461fbe656c9c348d0e1d51041fd55059b7cc20a25a264f7a3e801d031fbb2", "e2f1e81fa89b25bfce8634a9156714b1558c32c54e78e0843d138b0377e23cbf", "6bdd1d51ddc13a605d5270859e8fc350b5c9d7d0216154f88789d3e7ea219c04", "ba54ef936a71c000f9560e87b88b796ab79cf1835e7093bb95d7b1d56b1e9597"]}, "index.people.bin": {"size": 5728256, "each": 1048576, "sums": ["2d369f5aa106b04abfe20f79a62fe0fe12354ef2f40576c732dd1a40001e6724", "4af758b893cd4e3e8a991929128f3fc0ee18277ec06b37b59de385d3221fc595", "f80346c1dc116ef6726d9e03b7c82a98440fe1ee9ed90a4cff3f79de25e07006", "1bca89b3f67ad64c304ddc37063da9dfa963450d656ebd48bd8e53a8225d3579", "957a7b8a61b891aea046c121da6080e985e8a933f87c79cedfdab9b0d44e0ed9", "5719de9990f955cb935cd2eb1ef5eb52390876152034b8bb50e7c1017c6a74a4"]}, "index.roads.bin": {"size": 9088896, "each": 1048576, "sums": ["74ad1cb52ddefb7bff9e4cb4ddcbc4d6cf6de8dafb717ee959a0a757ad783c06", "da57747260f1da828b6697c276134ffbec3f0c9d74e347789de47f046183cb41", "c34456f5baecab34b8d5e45c3205933a2246aa7bf4db0bcf33f906bfbad34a70", "ebddd424d9c542e8311114d0ff4d6f9c06bd83996c9d3e2163c27d0a31a737c1", "03035c06b3f58a99b36bd77110d6a9f1aae3bb2f0429535e34ede05f6b211cd6", "4c106efa03bc11550857eb571d2f71b644cc9a049f4338569f16059af8f4ec59", "a193cac81f6ae49b2b94a50512506452ca268da9e3e753e85d3128a6981f330e", "70b7ce5146ff11cab3997833c767b24995ae7d26ded6b97e38d509835ece4e3f", "bb077dfa6d63c14334a4592d141bc748614a176f6633b1b089fe984feb5cda3c"]}, "index.sound.bin": {"size": 4522719, "each": 1048576, "sums": ["2af7cb8be4864818434db525eae33301a89cfdfb7ffcd68c6e9a7987f3cdf5ba", "9443795d03ac024b0b9b044d973c95c7b9ef5d177122e872a0026d2daaf72d21", "1d997ee81e8e118e5462fdad432af291bd48f4c882bdddcc6c97889404cec3e9", "7748df201ce813c9ff92dcfcb5697e3c48369d0d53c592c669aa770f91f33abd", "8e706ebd956cbc576f4b52f6485659ac5b32d526b02d7f442076c145bbade252"]}, "index.town.bin": {"size": 7922016, "each": 1048576, "sums": ["88e3af631ccd2ecbf6633df771561161ae25efab0c409662bb60bccd2cba219b", "ab7ad354f62a18483472f7d048eda5e81adcd29587daea6278a7dbe3afd66c2e", "ab2a6cf7422e87ed9b708188e81d05312bb83b6a95373aea8920794efe2e438d", "64997d5f35bd277a61c7bd3c42519b87dce7eac52d021994fc8fd0b1663ddfce", "76950d90ac82b151a996e903c4d67c0ad0f0ba93aec91963515064e154da442a", "35bd4f9cd6c0ca92fabb1251868dc336b7bc1b4df45cdb655a05d5f81c63ebf2", "cfded72ffbd9d1ba995be2b0a6e6e387223e5f8e5484e03aef71dc2df1375602", "a8891060fc1c6887ef5fe67889a9f980d97d583056a4d50ea261051c10604614"]}, "index.wasm": {"size": 39513091, "each": 1048576, "sums": ["a0e0378369843d9315138eade4243a2a43ed61e1e6ea59cc30e8bf1fd243503f", "94d42b81fec2f0fbcbdd8a5d582f1479f6327ed687240b3cfbfb7ac331b7cc38", "7278f68041cbc1f218db4de990d2d85284298b727822956c20b49ba7f30928a7", "7c726906df227b5e7c7a4cd9ab9b3d80c00f4d83e1682f7cf59bcdf6341c341f", "e85de6e248c4ff01ef0c3fb642484f76f1a3ad658fab6246bacabac612c2a69b", "5c1d8cdd919a9ebb73e34d0fa6b63377457ebbf18bc97420c2c9e3698188ff3c", "a2002afc5ee98cd7f70fea4a5e4687a00a1fbd8c766b1b990816036b3ed4f81e", "dcb47717a9385b4b7c6581a49be081682dddf6ed3226ec6b9022a1abc38bdd3a", "cd64bd5aa36025cc1f46fd29d0327ad3e0dfcc2c42b6512dea919313273baf5d", "f521fd13bde58ef82c574336e3c06c5fa9ccab541346d975effedeb5779e6057", "ec4420d554044a5c1700ce1c876a41c8404fe813ae0250cd242845c319edf0b1", "dae7e546eb24fb7a14ad418a71a1e6cba79312692d923281322de41e521b7a0e", "b2e1f91aa3835317e09d115888de1699a42bc17eb4cdef9aacc0643be5656e8b", "98c67df5bd0673bc85c7f570c63f9177cb2a5e3b7efafe805559940a086e0ecb", "2da3d87128da0b2505ffe604c6be8d7707e167e72a611819592466ed5fb3613c", "5958e2a084e5b6f13bd445cc0f6917e7ca4f4b28cc653d3f1d2fae9bb67b8829", "743bc733f6df383e15593cc8dc7ac49c5c6c7e518de222a98e84b04dc28db765", "dfd960db626a634548c6206faf0883a0c81c8981bdfc7efb3b956864d6366685", "7c936f655849ebb00bdfc6dd8c48ef9568d2aa86e5efc9b2d5cea8bbbbb7bb42", "873cab47a7b90eead5148f213edd7bd3c0016bf95f88f58b38635e7b7d001588", "604c0339dc6629004eb152d6c456345535aa80f866e230e5bfd16712887d86e8", "e2f08e9094f31118081a5cfc7827e4baf59f135a5e75b50340d69e4aabcd2aca", "1bea43a75bf9baf37a9669dd8b5bf871b8a882f455f79ee67823936a77c01302", "72e72c414682b8bb82ca816dd10cc34a6a08704e970ac5a73c0475d61bb3752b", "1fbcd2925c5668943676a6e4677da959cc09e4b8daf08635e32d106755514e41", "8ed14dc0f0848a2f9af4c1af989fd32c5ef001c45d7510e760f5bd184ec70d8c", "e94715b7f3496a1cf18d94f5c8a0109a8433d5e94baba5b220cac41235b181ae", "0de718de63852ca5861ff1baaf26447270f299b2ff66864fea15132e8261e196", "0485b50624c0c120d8de45d9fae36609b416023d4429c28f68e51d6fabb5667f", "05e9b847957f573acd227ded1292ecc8a812a23f9b9f28face281e0a7bca4af4", "8cf73b8ea6ef87568a28a28ac39e11ddc43e12bf5b347cf4139fe193c8933d25", "26da05d430840dbc16fc1789ac2c0607a4b868671af866cb4dba9a7bdd8a700c", "37ea57bf18afa67dc3da452bdaa1ba3a0958f7ec832bc8816c0bae5a352bd954", "fb49dc51884f1a7f113bbfd5bb06a1e16386e91faa1d089a4b7305e39cdc8dbc", "51ffeaa6beb65457d5d4915eab1fbaaf8650c1af08c205cdda83240691e42f1e", "b2aa72cd27ec05c3494c67fb144e8b7e34d1d6e81d8f63a4c77cb7e0d4bbeee2", "649a46191fbad5cea58ca00d856f3815a3152dc0a1d195c9d3abb9993e4c7dc4", "48b7a0e3a6175d900fc3ac0e5acf21a1db953728f2f79a0aba48b22aabc30372"]}};                   // a big file's name -> {size, each, sums: [a digest a piece]}
const OFFLINE_PAGE = "<!DOCTYPE html>\n<html lang=\"zh-Hant-HK\">\n\t<head>\n\t\t<meta charset=\"utf-8\">\n\t\t<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n\t\t<title>得意學神 Learner Legend</title>\n\t\t<style>\nhtml, body {\n\tmargin: 0;\n\theight: 100%;\n\tbackground: #ffc23d;\n\tcolor: #1c1a23;\n\tfont-family: system-ui, \"Noto Sans TC\", \"Microsoft JhengHei\", sans-serif;\n}\nbody {\n\tdisplay: flex;\n\talign-items: center;\n\tjustify-content: center;\n}\nmain {\n\tmax-width: 34rem;\n\tmargin: 1.5rem;\n\tpadding: 1.5rem 2rem;\n\tbackground: #fffdf6;\n\tborder: 0.3rem solid #1c1a23;\n\tborder-radius: 1.2rem;\n\ttext-align: center;\n}\nh1 {\n\tmargin: 0 0 0.6rem;\n\tfont-size: 1.6rem;\n}\np {\n\tmargin: 0.4rem 0;\n\tline-height: 1.4;\n}\nbutton {\n\tmargin-top: 1.2rem;\n\tmin-width: 10rem;\n\tmin-height: 3.2rem;\n\tpadding: 0.6rem 1.6rem;\n\tfont: inherit;\n\tfont-weight: bold;\n\tcolor: #1c1a23;\n\tbackground: #6ad35b;\n\tborder: 0.25rem solid #1c1a23;\n\tborder-radius: 0.9rem;\n}\n\t\t</style>\n\t</head>\n\t<body>\n\t\t<main>\n\t\t\t<h1>暫時連不上 · no connection</h1>\n\t\t\t<p>第一次開始遊戲需要上網，之後不上網也可以玩。</p>\n\t\t\t<p>the game needs the internet the first time it starts. after that it plays offline too.</p>\n\t\t\t<button type=\"button\">再試一次 · try again</button>\n\t\t</main>\n\t\t<script>\ndocument.querySelector('button').addEventListener('click', function () {\n\twindow.location.reload();\n});\n\t\t</script>\n\t</body>\n</html>\n";

const PAGE = 'index.html';
const PREFIX = 'Learner Legend-sw-cache-';   // (the engine's name for it: its old stores are cleared by it)
const STORE = PREFIX + VERSION;
const WHOLE = 'll-whole';                    // the mark: written when every file is in and measured right
const WINDOW = 'll-window/';                 // + a window's id: that window plays this store's build
const PIECE = 'll-piece/';                   // + a file's name / a number: that piece of it, measured
const ENGINES = 'index.offline.html';        // a file only the engine's own keeper keeps: its store is known by it
const ROOT = new URL('./', self.location.href);

/**
 * How a file is asked of the site: by what is in it, as the page asks (llAsk,
 * tools/web_patch.py). So a copy of another build, in the browser or on the
 * way to it, is never the answer, and at a first visit the browser still has
 * what the page has just fetched.
 */
function asked(name) {
	return name === PAGE ? name : name + '?' + FILES[name].slice(0, 16);
}

// -------------------------------------------------------------- the store --

async function digest(response) {
	return digestOf(await response.arrayBuffer());
}

async function digestOf(bytes) {
	const sum = await crypto.subtle.digest('SHA-256', bytes);
	return Array.from(new Uint8Array(sum), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** `name` as this build has it, out of `cache`: measured, or nothing. */
async function good(cache, name) {
	const kept = await cache.match(name);
	return kept && await digest(kept.clone()) === FILES[name] ? kept : null;
}

/** One file into the store, and measured THERE (what will be served is what is measured). */
async function keep(store, older, name) {
	if (await good(store, name)) {
		return;                       // an earlier try got this one
	}
	for (const cache of older) {
		const kept = await good(cache, name);
		if (kept) {
			await store.put(name, kept);
			return;
		}
	}
	if (PIECES[name]) {
		const type = await piecesOf(store, name);
		const parts = await Promise.all(PIECES[name].sums.map((_, i) => store.match(PIECE + name + '/' + i).then((one) => one.blob())));
		await store.put(name, new Response(new Blob(parts, { type }), { headers: { 'Content-Type': type, 'Content-Length': String(PIECES[name].size) } }));
	} else {
		// (no-cache: asked of the site again, never the browser's own short-lived copy)
		const fresh = await fetch(new Request(asked(name), { cache: 'no-cache' }));
		if (!fresh.ok) {
			throw new Error('keeper: ' + name + ' answered ' + fresh.status);
		}
		await store.put(name, fresh);
	}
	const right = await good(store, name);
	if (PIECES[name]) {
		await Promise.all(PIECES[name].sums.map((_, i) => store.delete(PIECE + name + '/' + i)));
	}
	if (!right) {
		await store.delete(name);
		throw new Error('keeper: ' + name + ' is not the file of build ' + VERSION);
	}
}

/**
 * Every piece of a big file into the store, each measured before it is kept;
 * gives back the file's type. It goes on where the last try was ended: the
 * site is asked for the rest only (a site that cannot do that sends the whole
 * file again, and the pieces kept are passed over).
 */
async function piecesOf(store, name) {
	const { size, each, sums } = PIECES[name];
	const at = (i) => PIECE + name + '/' + i;
	const had = await Promise.all(sums.map((_, i) => store.match(at(i))));
	const first = had.findIndex((one) => one === undefined);
	if (first < 0) {
		return had[0].headers.get('Content-Type');
	}
	// (the rest of a file is never looked for among the browser's own copies)
	const answer = await fetch(new Request(asked(name), first ? { cache: 'no-store', headers: { Range: 'bytes=' + first * each + '-' } } : { cache: 'no-cache' }));
	let from = 0;
	if (answer.status === 206) {
		from = Number((/^bytes (\d+)-/.exec(answer.headers.get('Content-Range') || '') || [])[1]);
		if (from !== first * each) {
			throw new Error('keeper: ' + name + ' came from another place than asked');
		}
	} else if (answer.status !== 200) {
		throw new Error('keeper: ' + name + ' answered ' + answer.status);
	}
	const type = answer.headers.get('Content-Type') || 'application/octet-stream';
	const reader = answer.body.getReader();
	let i = from / each;
	let piece = new Uint8Array(Math.min(each, size - from));
	let full = 0;
	try {
		for (;;) {
			const { done, value } = await reader.read();
			if (done) {
				break;
			}
			for (let took = 0; took < value.length;) {
				if (i >= sums.length) {
					throw new Error('keeper: ' + name + ' is longer than the file of build ' + VERSION);
				}
				const n = Math.min(value.length - took, piece.length - full);
				piece.set(value.subarray(took, took + n), full);
				took += n;
				full += n;
				if (full === piece.length) {
					if (!had[i]) {
						if (await digestOf(piece) !== sums[i]) {
							throw new Error('keeper: ' + name + ' is not the file of build ' + VERSION);
						}
						await store.put(at(i), new Response(piece, { headers: { 'Content-Type': type } }));
					}
					i++;
					full = 0;
					piece = new Uint8Array(Math.max(Math.min(each, size - i * each), 0));
				}
			}
		}
	} catch (err) {
		reader.cancel().catch(() => {});
		throw err;
	}
	if (i < sums.length) {
		throw new Error('keeper: ' + name + ' was cut off');
	}
	return type;
}

let filling = null;

/** The whole build into the store, or an error and no mark. */
function fill() {
	if (!filling) {
		filling = (async () => {
			const store = await caches.open(STORE);
			if (await whole(store)) {
				return;
			}
			const older = await Promise.all((await others()).map((key) => caches.open(key)));
			// one at a time: the two big files are measured in memory
			for (const name of Object.keys(FILES)) {
				await keep(store, older, name);
			}
			await store.put(WHOLE, new Response(JSON.stringify({ made: Date.now(), files: Object.keys(FILES) })));
		})().finally(() => { filling = null; });
	}
	return filling;
}

/** When a store's build was made whole, by its own mark; 0 if it is not whole. A mark with a file missing (a browser short of room) is taken off. */
async function whole(store) {
	const mark = await store.match(WHOLE);
	if (!mark) {
		return 0;
	}
	const { made, files } = await mark.json();
	const kept = await Promise.all(files.map((name) => store.match(name)));
	if (kept.every((one) => one !== undefined)) {
		return made;
	}
	await store.delete(WHOLE);
	return 0;
}

/** The names of the game's other stores: older builds', and a newer one that waits. */
async function others() {
	return (await caches.keys()).filter((key) => key.startsWith(PREFIX) && key !== STORE);
}

/** The stores of the engine's own keeper. */
async function enginesStores() {
	const out = [];
	for (const key of await others()) {
		if (await (await caches.open(key)).match(ENGINES)) {
			out.push(key);
		}
	}
	return out;
}

/** The engine's stores are thrown away, once no window plays from them any more. */
async function clearEngines() {
	const open = new Set((await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).map((one) => one.id));
	const from = (ROOT.pathname + WINDOW).length;
	for (const key of await enginesStores()) {
		const noted = (await (await caches.open(key)).keys()).map((one) => new URL(one.url).pathname).filter((path) => path.startsWith(ROOT.pathname + WINDOW));
		if (!noted.some((path) => open.has(path.slice(from)))) {
			await caches.delete(key);
		}
	}
}

self.addEventListener('install', (event) => {
	event.waitUntil(fill());
});

// A browser hands a keeper questions while it is still taking charge, even
// before it says "activate" (Edge): they wait until it knows which windows
// are the old build's. (Ten seconds at most, should the word never come.)
let settle = null;
const settled = new Promise((ok) => { settle = ok; });

async function inCharge() {
	const own = self.registration.active;
	if (own && own.state === 'activating') {
		await Promise.race([settled, new Promise((ok) => setTimeout(ok, 10000))]);
	}
}

self.addEventListener('activate', (event) => {
	event.waitUntil((async () => {
		// (windows are still open only when we were asked to hurry: they are
		// the engine's keeper's, and go on out of its store)
		const engines = await enginesStores();
		if (engines.length) {
			const store = await caches.open(engines[0]);
			for (const one of await self.clients.matchAll({ type: 'window', includeUncontrolled: true })) {
				await store.put(WINDOW + one.id, new Response(''));
			}
		}
		await clearEngines();
		// (only this game's: other pages share the site)
		for (const key of await others()) {
			// (while a newer keeper is filling its store, one that is not whole may be that one)
			if (!engines.includes(key) && !(self.registration.installing && !await whole(await caches.open(key)))) {
				await caches.delete(key);
			}
		}
		const store = await caches.open(STORE);
		await Promise.all((await store.keys()).filter((one) => new URL(one.url).pathname.startsWith(ROOT.pathname + WINDOW)).map((one) => store.delete(one)));
		if ('navigationPreload' in self.registration) {
			await self.registration.navigationPreload.disable();
		}
	})().finally(settle));
});

// ------------------------------------------------------------- the answers --

/** Which file of the build a request is for; '' = none of it (another page, another site). */
function fileOf(request) {
	const url = new URL(request.url);
	if (request.method !== 'GET' || url.origin !== ROOT.origin || !url.pathname.startsWith(ROOT.pathname)) {
		return '';
	}
	const name = url.pathname.slice(ROOT.pathname.length);
	if (name === '' || name === PAGE) {
		return PAGE;                  // the game's page, opened at its folder, with or without a query
	}
	return Object.prototype.hasOwnProperty.call(FILES, name) ? name : '';
}

const windows = new Map();                   // a window's id -> its store's name

/** The store a start is to be played from: a newer keeper's, once it is whole, or our own. */
async function newest() {
	let best = STORE;
	if (self.registration.waiting) {
		let when = 0;
		for (const key of await others()) {
			const made = await whole(await caches.open(key));
			if (made > when) {
				when = made;
				best = key;
			}
		}
	}
	return best;
}

/** The store this window plays from. (Written into the store too: the browser stops an idle keeper and forgets what it held.) */
async function storeOf(id) {
	if (!windows.has(id)) {
		let name = STORE;
		for (const key of await others()) {
			if (await (await caches.open(key)).match(WINDOW + id)) {
				name = key;
			}
		}
		windows.set(id, name);
	}
	return windows.get(id);
}

async function answer(event, name, page) {
	await inCharge();
	if (page && name) {
		// (a browser that does not say which window this will be: our own build, whose store needs no remembering)
		const key = event.resultingClientId ? await newest() : STORE;
		const store = await caches.open(key);
		if (key !== STORE) {
			await store.put(WINDOW + event.resultingClientId, new Response(''));
		}
		windows.set(event.resultingClientId, key);
		// (the page asks for every file to be there; the files that follow only for the mark)
		const kept = await whole(store) ? await store.match(name) : undefined;
		if (kept) {
			return kept;
		}
	} else if (name) {
		const store = await caches.open(await storeOf(event.clientId));
		const engines = await store.match(ENGINES);
		const kept = engines || await store.match(WHOLE) ? await store.match(name) : undefined;
		if (kept) {
			return kept;
		}
		if (engines) {
			// a window of the engine's build, still loading, wants a file that build no
			// longer has here: the site has only the new one. Opened again, it is whole
			const window = await self.clients.get(event.clientId);
			if (window) {
				event.waitUntil(window.navigate(window.url).catch(() => {}));
				return Response.error();
			}
		}
	}
	try {
		// (the game's own files are asked of the site again: the browser may
		// hold copies of the last ten minutes, from before a new build)
		return await fetch(name ? new Request(page ? name : event.request.url, { cache: 'no-cache' }) : event.request);
	} catch (err) {
		if (page) {
			return new Response(OFFLINE_PAGE, { headers: { 'Content-Type': 'text/html; charset=utf-8' } });
		}
		throw err;
	}
}

self.addEventListener('fetch', (event) => {
	const name = fileOf(event.request);
	const page = event.request.mode === 'navigate';
	if (name || page) {
		event.respondWith(answer(event, name, page));
	}
});

// ------------------------------------------------------ the page's messages --
// 'fill': the page's game is running: put right a store that is not whole, and
// throw away the engine's when nobody plays from it any more. (Nothing else is
// thrown away here: a store that is not whole may be the next build's, with the
// pieces of a download that was cut off.)
// 'update': a page of the engine's keeper (ONE EXCEPTION, above). Our own pages
// never say it. ('claim' and 'clear', its other words, are not answered.)

/** This keeper takes charge now, and the window that asked is opened again: the new build, page and game. */
async function takeOver(id) {
	await fill();
	await self.skipWaiting();
	await self.clients.claim();
	const window = await self.clients.get(id);
	if (window) {
		await window.navigate(window.url);
	}
}

self.addEventListener('message', (event) => {
	if (event.origin !== self.origin || !event.source) {
		return;
	}
	if (event.data === 'fill') {
		event.waitUntil(fill().then(clearEngines).catch(() => {}));
	} else if (event.data === 'update') {
		event.waitUntil(takeOver(event.source.id).catch(() => {}));
	}
});
