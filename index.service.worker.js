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

const VERSION = "ed537341600d50c0";
const FILES = {
	"index.144x144.png": "67480f1b95837598fd8b968a401006670987ef7d660a57e80867e44dde78a690",
	"index.180x180.png": "f4d04d638e04e3ce82994c48a7171311a8df7e42e01bc63039d27b442659395a",
	"index.192x192.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.512x512.png": "cb5fdde46d5884e23ae8a307a661596d49223ce49be0a5568e8dfae70c0e4243",
	"index.apple-touch-icon.png": "c87de9cd88c0ce396776f0b2e8d29822181d224347c8e11b4fa03f5d659835e0",
	"index.audio.position.worklet.js": "be33985bc7160d6bf9646f259cd86b259cd67b02ccb297ee5c44f8ac84327bc8",
	"index.audio.worklet.js": "5b476a9c9ce642c0ee4256436d1bc31d9c38f868aca0f9a8e2a57c18d2dec2a3",
	"index.code.bin": "1612be93a120a3965892fd6f0a8f71349be84dd032a3d8502f05cb3d4427357a",
	"index.detail.1.bin": "64dc1c38633d60e3c0fc09dc0e90e838be9233abb9da5ba39c2ad46d6d18edde",
	"index.detail.2.bin": "37f116fd6bf1a01f13db5bf1a412893210b58ca1352a5c959c0ab90de8df9b19",
	"index.detail.3.bin": "0e0dcb6974f6796242f5cf1c2fbeed8408159def5cc415bcb4c5d6efbb95eb30",
	"index.drive.bin": "8d8aec0169d15cd32c2be62c385c78ddc099c12fae11eb64b920aa43978116fd",
	"index.faces.bin": "97a7c0153e2b52b04f725d76df877ab4303bc94cad17539917685ca4d5e1750f",
	"index.html": "36d8f24e1f74bb49fe2e486803bc397567f55d3ee6b823377f469092f30612d1",
	"index.icon.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.js": "6f9ffec71565b8f59b7f71c6a26002789b9fd05710511ce328216f9eec5e6a0d",
	"index.letters.bin": "1751426be4810144b1b7e86b1b1bfeadcf868e21c864f8e68748cc83fd389afc",
	"index.manifest.json": "feffde3e3d3b9c773db28f99df263a62d276cd9a2bbf6fe325b9e79d0afabd28",
	"index.maskable.512x512.png": "2e399750b68e2fffd19238212af71adff14748c13bc112701f120e4ef9090fb0",
	"index.pck": "47049eb86507246665999a73e021bc75263fb4c011b10c19b1128518687cc915",
	"index.people.bin": "9557481f672306db6aab0996db4973fee518625f9d8ef53b3a1bc0cd88fb4cd7",
	"index.plan.bin": "810701dca71a029ff6f408ef95cc885b2f3875a903e57da103ed03b0b58b94a6",
	"index.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.programs.bin": "59eadb8a7e73355e806e3e3f2625b94aedcfcd545c4cc42e45d1b1fcaaa32b26",
	"index.roads.1.bin": "bd2a14ab5102324e754d7f408d888380af3a9cf1a0f509224e0c48f80a71f109",
	"index.roads.2.bin": "25e8a00378b105699161b321d2776963d4011a4b5127e1b2144a84376815bb9e",
	"index.sound.bin": "7884edb18c540dab12a7f972986c70374fbf5796f1c4823a11be5804a9c1507e",
	"index.town.bin": "7784080846b3f86a09da29af61b4dd98438fc255e94feac9a27d6f1d9aa7fc7d",
	"index.tunes.bin": "9d55a6b34c72d391d6d8d533f9c4d2122f9afe13a32aca82c92038a7416fffba",
	"index.wasm": "35116f68540ac41acf7d71ea457added91b5e960a9cca3e2acc72918eaf01277"
};
const PIECES = {"index.code.bin": {"size": 1705476, "each": 1048576, "sums": ["2e04283fa59b37b84459e1e9c8766e42f72201da3cacdd30777a927493f859c9", "3dd396ca919582a52b0bcc866034e636ae5db31c1e431efc79328c4559730d22"]}, "index.detail.1.bin": {"size": 6229120, "each": 1048576, "sums": ["f771e40b6434aca8b2864a0866be388b849c6954d0a9b8508b9413d467ef6dd8", "5170d9a414691ff4496b51b40eded8d3d13d42d775de711354774df9773417b4", "9509aa1fa8688970ca0e0f1fb9a584fda5da97b68dab33c606d8e7395c21c418", "431abe20967133a13d760bd8af00de58572f87934dd874353c34b085f852602b", "eec7d78b87ff18ee5bf0cfa7b3dfa6ff4dd1f20e6971706fc65427ade8cea735", "970c79d1fbe0e1494b8e2a73b6830bfe61770d659187102dcb7e4c1044e51af2"]}, "index.detail.2.bin": {"size": 6243456, "each": 1048576, "sums": ["3135d9a3d5c917aaf5ff48971a5eebd0f43192ceeeb7c0bf629180b99c6aab15", "8d6e292a939588bcc11123cfcceab360c39794d9bff4eb5deaa58f2e90805638", "e080acd57b2fc87c64d81bd99f53bf2844e6c68bcc6dbc302d5cb3b379f6a9e7", "e8492e2b9973ce2ab41aed8df4466e1e5fe6ef5fa1028fa3d79da8cb6c0eea43", "b29fa6c3d8089e3f5683e47deb338c0dddd00946563851d044e532abb3689a35", "91c56d2559f84ed5038e04bd3fe3bc7cc79cf6d31341d5de6274958eff3140d5"]}, "index.detail.3.bin": {"size": 1161824, "each": 1048576, "sums": ["f7ac04be2a4bf3b68bb3cffc8313b588bf3ebd614b7aeeaeca8817ca74723c85", "539fdc0cd8c3c7fd4f357568760e7ed29e0c7656451e96362831bcd398c2cb70"]}, "index.drive.bin": {"size": 5945632, "each": 1048576, "sums": ["6485a1856a89d664af43ab4dbeb0e8bbf5943993d9c57db71b11b4f8bdc085d7", "f7c29f86d19fb154d8b7556f73587caa9e57197aea120a0421fe98b3a8bdf2f1", "fd2275ab2b68ce477a07b99acafc5759272e827cb6fe894671347a30480b2ff1", "4fe9273e3eb9052e182661e879c5355717979fa05d9b38ddcd5f698e73a9fb8c", "8c753e4a0b4d7b130b5ddf01d3bf571bb3e02ee401125e264f8fce23f432fca3", "cc28f028e4ed2bdfd67c32d9842b0f29714620b3be38a4bf25917dbd04a21e51"]}, "index.faces.bin": {"size": 1341280, "each": 1048576, "sums": ["9bac67bfd7c96b13e69e8dd67b59e3adf3b5194e473b2faee9751adc907a54a3", "4eef313016681c236639ce47523c39ca0b9458936f7e60b38c812b329aec6e70"]}, "index.people.bin": {"size": 5512192, "each": 1048576, "sums": ["f61e5aa2f1d9729897c3418ce2e25f5ecd5df35e164f9cf50d2e7e00ebee766d", "12780307eae3cfcfe58bc9a24efc53202a22c7416648c0a34b9b330863e04e97", "94aaa519fb6b618697e04412cf636480ee4adfd9e8f4c2830de2dd6bb686038c", "eb9bc5c8bc3a500c29290f1cd125487be24784c3eea8fc07a31639ab80e6fa48", "c419148409a2da59868d8ab49e4d95b20005470653fdd30ed0d3c9401d16ead1", "6bbd88cfcb9f4871df8b509d02e6f5da940dc48e0f5739daa47fc153b65fb037"]}, "index.plan.bin": {"size": 5250144, "each": 1048576, "sums": ["178e0e12a6625aebc640321c9f10630adccf96b5dde555c612c171fe858f40ee", "ea3bddf38ed6d3f31d90db107108160b06f0312968469911e48512812166e13f", "a8c42b553feada91b94a6b75ad1fb6c955e33c196c377d0075f32cd15cb34e27", "5e38e444febb9d5086bfa0a4374afd3cadfde4823c6e77e2cfaa1b97ac659384", "395f561a1b0b9f0f1c824a47aa91c7011f4547ef6d10eb4b48925021035850b4", "17bfda5b5f6634a2debf272f30a4618b6b5860e5ea9f70f97ad18e5e52314d32"]}, "index.roads.1.bin": {"size": 6253216, "each": 1048576, "sums": ["0be34eafdf2a6a6a50d83777a638e06b86a864b9eb44e9372512bd5dc31c5d27", "1f5c2845dc23a05c45db7610b3d3b1d691c41f845d8eb7c6ef47ae3c5b70054d", "72ebdc99bf943663669acf41bcd3292f9f2f63b4b32af2ec0c93abe2d3dd707a", "30af38a2a8cdadf2d4330c5c561fa9e0343a95b0c642da7324515aa2173ea8b9", "b690f177c56ea7c53fb312b0e82334368634a0ac8547bc4bdf7cdd309e8c410d", "d9dc31d76e66fa2601197cd037e4db4c421a9afc40508347143ba55ad075a9dd"]}, "index.roads.2.bin": {"size": 3426144, "each": 1048576, "sums": ["2072315b99c981a043b00ec8063515905e6c37fbabd9e17a2c3dae78235e4dd3", "78428f706aeec009590eb86af378bc571de3673f7852e93e0cd642bd41a90eba", "22a3f5a7a1f3401f0a7dcbe9d17e61d506da8cce1fe6e4c87822048e406c0ca1", "c15262cb0c978e4d0d0ed603c26528f989be752e95a87725a847d91ef548e9a3"]}, "index.sound.bin": {"size": 5272295, "each": 1048576, "sums": ["316488b8580d23a85d59382362177dfe44b817512d368594ccbe11d27ed97a48", "f75fd325a1762ef2cf7ea41b85efe311e72ff9d820aa634f724a4edc336aa464", "77216b82db4cefe9c76d550fd256febff1abb666281404797a403c31f00a8b64", "124814fdc3973799f8e878c955bad6161c380e17c398c00f26a11dcf548b7b26", "9f7c7c8423b401818a3eeafde48d675ed5d4e31ed411b9be48f39a59ec2b8b5c", "40f675ab5c5a717b0d669d129157d0e6503d1234f8b1afefb1d779f255135ac3"]}, "index.town.bin": {"size": 3197856, "each": 1048576, "sums": ["70ff535230673cb1186682782d48f230ce38c8b7b34af66e3c2378d66a4b510d", "cded36cb44351c7267d63cf701a0cc1c81334bcc4ba6536ae505aa07eeba344f", "e50abd9f6d6a5eb039aea8f53d3be99ddf733f76387803d647cd2dcad31411c5", "56cb0310ea85bd67f8a98d99db74b1d31a1ab7fbf33bfba20ba8fa2ffc346974"]}, "index.tunes.bin": {"size": 1450316, "each": 1048576, "sums": ["7db071a2b1961f50c96a34c6a693abd68f8991f6262939620068a420af11e63d", "bf6fba8d621b8b88ddae7fe015878beb02dc44b414bf3afd689d13ccec45a6c2"]}, "index.wasm": {"size": 39513091, "each": 1048576, "sums": ["a0e0378369843d9315138eade4243a2a43ed61e1e6ea59cc30e8bf1fd243503f", "94d42b81fec2f0fbcbdd8a5d582f1479f6327ed687240b3cfbfb7ac331b7cc38", "7278f68041cbc1f218db4de990d2d85284298b727822956c20b49ba7f30928a7", "7c726906df227b5e7c7a4cd9ab9b3d80c00f4d83e1682f7cf59bcdf6341c341f", "e85de6e248c4ff01ef0c3fb642484f76f1a3ad658fab6246bacabac612c2a69b", "5c1d8cdd919a9ebb73e34d0fa6b63377457ebbf18bc97420c2c9e3698188ff3c", "a2002afc5ee98cd7f70fea4a5e4687a00a1fbd8c766b1b990816036b3ed4f81e", "dcb47717a9385b4b7c6581a49be081682dddf6ed3226ec6b9022a1abc38bdd3a", "cd64bd5aa36025cc1f46fd29d0327ad3e0dfcc2c42b6512dea919313273baf5d", "f521fd13bde58ef82c574336e3c06c5fa9ccab541346d975effedeb5779e6057", "ec4420d554044a5c1700ce1c876a41c8404fe813ae0250cd242845c319edf0b1", "dae7e546eb24fb7a14ad418a71a1e6cba79312692d923281322de41e521b7a0e", "b2e1f91aa3835317e09d115888de1699a42bc17eb4cdef9aacc0643be5656e8b", "98c67df5bd0673bc85c7f570c63f9177cb2a5e3b7efafe805559940a086e0ecb", "2da3d87128da0b2505ffe604c6be8d7707e167e72a611819592466ed5fb3613c", "5958e2a084e5b6f13bd445cc0f6917e7ca4f4b28cc653d3f1d2fae9bb67b8829", "743bc733f6df383e15593cc8dc7ac49c5c6c7e518de222a98e84b04dc28db765", "dfd960db626a634548c6206faf0883a0c81c8981bdfc7efb3b956864d6366685", "7c936f655849ebb00bdfc6dd8c48ef9568d2aa86e5efc9b2d5cea8bbbbb7bb42", "873cab47a7b90eead5148f213edd7bd3c0016bf95f88f58b38635e7b7d001588", "604c0339dc6629004eb152d6c456345535aa80f866e230e5bfd16712887d86e8", "e2f08e9094f31118081a5cfc7827e4baf59f135a5e75b50340d69e4aabcd2aca", "1bea43a75bf9baf37a9669dd8b5bf871b8a882f455f79ee67823936a77c01302", "72e72c414682b8bb82ca816dd10cc34a6a08704e970ac5a73c0475d61bb3752b", "1fbcd2925c5668943676a6e4677da959cc09e4b8daf08635e32d106755514e41", "8ed14dc0f0848a2f9af4c1af989fd32c5ef001c45d7510e760f5bd184ec70d8c", "e94715b7f3496a1cf18d94f5c8a0109a8433d5e94baba5b220cac41235b181ae", "0de718de63852ca5861ff1baaf26447270f299b2ff66864fea15132e8261e196", "0485b50624c0c120d8de45d9fae36609b416023d4429c28f68e51d6fabb5667f", "05e9b847957f573acd227ded1292ecc8a812a23f9b9f28face281e0a7bca4af4", "8cf73b8ea6ef87568a28a28ac39e11ddc43e12bf5b347cf4139fe193c8933d25", "26da05d430840dbc16fc1789ac2c0607a4b868671af866cb4dba9a7bdd8a700c", "37ea57bf18afa67dc3da452bdaa1ba3a0958f7ec832bc8816c0bae5a352bd954", "fb49dc51884f1a7f113bbfd5bb06a1e16386e91faa1d089a4b7305e39cdc8dbc", "51ffeaa6beb65457d5d4915eab1fbaaf8650c1af08c205cdda83240691e42f1e", "b2aa72cd27ec05c3494c67fb144e8b7e34d1d6e81d8f63a4c77cb7e0d4bbeee2", "649a46191fbad5cea58ca00d856f3815a3152dc0a1d195c9d3abb9993e4c7dc4", "48b7a0e3a6175d900fc3ac0e5acf21a1db953728f2f79a0aba48b22aabc30372"]}};                   // a big file's name -> {size, each, sums: [a digest a piece]}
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
