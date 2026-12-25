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
// THE LAST WORD IS THE FILE'S OWN. The page names every file by what is in it
// (?the first sixteen signs of its sum: llAsk, tools/web_patch.py). A start made
// in the very seconds in which the next keeper takes charge could still get its
// page from the one and be asked about by the other (seen on 2026-12-25 on a PC
// at full load, once in six runs of web_check.js: page D, game C). So a file is
// given only out of a store that holds just that file (storeFor), else it comes
// from the site: never another build's file under the same name.
//
// ONE EXCEPTION: COMING FROM THE ENGINE'S OWN KEEPER (the page as it was
// published until 2026-12-22). That keeper does not look for a newer one: its
// page, as it starts, asks the one that waits to take over, with the word
// 'update'. Only such a page ever says it, and it is answered (takeOver,
// below): this keeper takes charge and opens that window again, new build
// whole. Other windows of the old build go on out of the old build's store,
// which stays until the last of them has closed.

const VERSION = "26aad229e70bf991";
const FILES = {
	"index.144x144.png": "67480f1b95837598fd8b968a401006670987ef7d660a57e80867e44dde78a690",
	"index.180x180.png": "f4d04d638e04e3ce82994c48a7171311a8df7e42e01bc63039d27b442659395a",
	"index.192x192.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.512x512.png": "cb5fdde46d5884e23ae8a307a661596d49223ce49be0a5568e8dfae70c0e4243",
	"index.apple-touch-icon.png": "c87de9cd88c0ce396776f0b2e8d29822181d224347c8e11b4fa03f5d659835e0",
	"index.audio.position.worklet.js": "be33985bc7160d6bf9646f259cd86b259cd67b02ccb297ee5c44f8ac84327bc8",
	"index.audio.worklet.js": "5b476a9c9ce642c0ee4256436d1bc31d9c38f868aca0f9a8e2a57c18d2dec2a3",
	"index.code.bin": "0dc5fd69c3de52d67e0ce2d828ed8b7c069a49a80e9ebd32783f747380a686d0",
	"index.detail.1.bin": "21019877fc108c180697eb725512470844af77b83a977b14af7ab5a1d51e91f2",
	"index.detail.2.bin": "a04b9260bbc554ff720c53908bbf1e3310a512a9e1c77955f2fc524672e9402c",
	"index.drive.1.bin": "e08029d678456496611b80a2f43d1a63a01bde56ae68f2891c0ca8b7613651da",
	"index.drive.2.bin": "b03fcca04db812f38e6a23c810912156b288d7ecc5bd88ab986e0b6a94815293",
	"index.faces.bin": "e994e313bbfd3e903ab752530c720e961fc8d727fc04ccfa478ca4283ceec0ef",
	"index.html": "282adf96d700bab745496e7c6cf492def8106aef66df627f618f902f8d6c3919",
	"index.icon.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.js": "6f9ffec71565b8f59b7f71c6a26002789b9fd05710511ce328216f9eec5e6a0d",
	"index.letters.bin": "f19ea536d054f37379093efa49cf332610b1efd47751cfaf1a6058c10ca10049",
	"index.manifest.json": "feffde3e3d3b9c773db28f99df263a62d276cd9a2bbf6fe325b9e79d0afabd28",
	"index.maskable.512x512.png": "2e399750b68e2fffd19238212af71adff14748c13bc112701f120e4ef9090fb0",
	"index.pck": "ceb370fea8036b52c4d6ab2ba04f34cd4d3ba26f06f43455408f593078212342",
	"index.people.1.bin": "1794210144e6fcf177211dc1e098b3d9511ad743ff6c15ef699fbbd11ebce114",
	"index.people.2.bin": "8c54599dc8bbac461f5395a05bdf73c5e2fea438588902987b7ded7e03697379",
	"index.plan.bin": "f2c33427f9a070891c29641567f01bd8f6026fea23606c299b91c56020eca7ab",
	"index.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.programs.bin": "8a428422d4335256090bfcea974c75054693e31bca0055b4499673032aabc7e9",
	"index.roads.1.bin": "178d3b9e340e7a3450affd94f6df21274b54082ffebf29e09489e0b3e05c4204",
	"index.roads.2.bin": "457587a01e1e483d1b2c14036d7549ad7565bd98e27c6c500222246298929ed7",
	"index.sound.bin": "7884edb18c540dab12a7f972986c70374fbf5796f1c4823a11be5804a9c1507e",
	"index.town.bin": "a88f49fc1e53e357e15101aaf3c163a73c04797797a56b8a3ae0b35b4b95e00b",
	"index.tunes.bin": "9d55a6b34c72d391d6d8d533f9c4d2122f9afe13a32aca82c92038a7416fffba",
	"index.wasm": "35116f68540ac41acf7d71ea457added91b5e960a9cca3e2acc72918eaf01277"
};
const PIECES = {"index.code.bin": {"size": 1836920, "each": 1048576, "sums": ["6962af703d367c5bbdc1ad2dc53e5079129fd9043a98636b2b8ee6aaccdb8f06", "9ccbd6c4c0863b1b5ccd2c698f06bbb1ffad0c2edc58351759111b3af56e5885"]}, "index.detail.1.bin": {"size": 6284128, "each": 1048576, "sums": ["05ef4990862fb8eded0f4187a4c003e85229b15f6a741dd021ce236201234c9e", "52e4486d0d7ca48bd644bd9b5cc24ff4556286ca10be001cc59e4c92a6f8893c", "9393f5ea8897fa712763eb12c6b7ff5757bf3bd5ecc6cafad75c2971a4be4a13", "7eb6ec5ae3263ec00ba18a3b2ba967047964e9a608c915cc0a8678a1eeb02728", "d629f7fe57018d94943249286d2ab2b7fa4f309172ef0fea0da1989f8f2b5923", "233f880301d438c98208fd4acba56d01175082ea9817039a35c944290dd5bafe"]}, "index.detail.2.bin": {"size": 4815200, "each": 1048576, "sums": ["1e0ae771f4b79002bdd85dfc1398dbe66153e7a24759ad2dd09d0c92a1346c7b", "6ab29ed33d475d6a9f279e3aadaa61abe2a2e87f734714122eca38e5a7920400", "d6f10265d3f0422d993bfaddcb5179f6c52b65679cf73f64cff03bbaa5204d83", "410d2e74f7be3218a111023a1ada892ae6599b284646d146b7eb91b8d2221f15", "7fb520557e472fa3838bc3113f1bfef1151f9dcefb938e22e62dafac5d5f5267"]}, "index.drive.1.bin": {"size": 5271968, "each": 1048576, "sums": ["a392cd1bd76b984b0cb94a44e89ead1f708359fbb39bef760b98bcd4b4c3edcd", "d0504a816c4961d20be8cae166ef5ead6ae07405a0938720d02a50cda880d2b5", "4f711c7cb94cb11e87524d5ac203fa384fe4adaeffc2b6a373dd5484825f8642", "c607e594c523855624ac7e15f2ccf09e784992645b2e1935b8c621effb2c976a", "6476902a122c71c5a1dbe138eb46b190ed35f1c9c2b9184e688bda5686cd5fb4", "b53017057c8d82e29b715356782a10242de3cfadb6374369bccbfbde1eb26b78"]}, "index.drive.2.bin": {"size": 1564512, "each": 1048576, "sums": ["24ee4297c964420ef523eddc997f13a36386dea8432ab19c3fe19777f9763296", "641e4af7098eb0c5bcdf9927e41d4413c1025c620b49999386bde39a31a9a1ef"]}, "index.faces.bin": {"size": 1511616, "each": 1048576, "sums": ["af1e439a1584116886ff48afe6774428f41e48d5c3cea99a673d95aed972eea9", "479585124a37391726449acd1e35aea7e10c71570033ac15ba8c116f12932d54"]}, "index.people.1.bin": {"size": 6193472, "each": 1048576, "sums": ["69fea5cdd4f2d5cc717611b74b73ffdc9a979efe301913a0616a6e931a584ac7", "6eacbf6dba6e288957e03e4cba89ace2defda863e1542e7225229918fe53a65b", "186d2593b45a584c47264be1954aae3c83cc58b52605b14ec88188c034fdaa56", "3a1b3d690957475d67cfcc07ea9d39b5c3c55d8aece4360143f72f2e2e3c9b39", "91813969e762e3aec88fa477f10663b2bcfaa487206317a2cd9ef115467f7048", "2f9bfd9cbbf145f5831aef936022314d85c14d7d372f172ba5ca3e9c651b5ed4"]}, "index.plan.bin": {"size": 5218048, "each": 1048576, "sums": ["4925e750604af443ac8043b11b25de60fe470abdb7259e7351de6edf207098d3", "2e950c162382758cf982efa0d117fe99a1d2495d20eec5384da5f594acd7cac4", "8afd8af5b30dfde7bf58916ab9ea4f4db0c9b847305155cd0ab81c511169b392", "a625e577b67286d0b035df99a30da54264c7bfbec5f2319f24a3cc8d560a3ecc", "696ccaab43ecf5c018ac3280d384805c6b2dd83925861c42169ac1ed465ad0dc"]}, "index.roads.1.bin": {"size": 6253248, "each": 1048576, "sums": ["93673a2f2f1c1aac4178b6f4d3f8fceef4ba1dd2ef398678e7804d1561d68289", "89f29926ce9358aedc2e7d00d3ab816438f1b87a8764b78b44a24ea44ac12bc8", "89bac3060cf2c56d6fce9f6d1f3c842bce575bb4690798d4f8e5ec88c6de75ad", "36c876f1bb74b9a03584cbb8984b3f0fb8556e33821524e4a9511b42a68e43c9", "a6521bc4284ac2fec17d62137079435b16fed0ca52ccf869a65aa0745f4ad020", "e9f331ca4e66f0c905f14571d01feafb7cb0291cab17f04b2132dab1429139bf"]}, "index.roads.2.bin": {"size": 3426144, "each": 1048576, "sums": ["758f8f2db507247db69189cfeeb28f214b4a1e928a93e6eb7e6613dc32834423", "27508d704da5aa8650709f5db882b8bbc7e3f737c54a913e4bd5a11cb79f8f8d", "b147bc23ec698c23c01200d7bcf094e3e6ebad91daef54ca40aee6ee7f1164f0", "c90bae5ff2885c4f846a3e253d3f4d48a48d58351a3f981b1f633a1579638ffe"]}, "index.sound.bin": {"size": 5272295, "each": 1048576, "sums": ["316488b8580d23a85d59382362177dfe44b817512d368594ccbe11d27ed97a48", "f75fd325a1762ef2cf7ea41b85efe311e72ff9d820aa634f724a4edc336aa464", "77216b82db4cefe9c76d550fd256febff1abb666281404797a403c31f00a8b64", "124814fdc3973799f8e878c955bad6161c380e17c398c00f26a11dcf548b7b26", "9f7c7c8423b401818a3eeafde48d675ed5d4e31ed411b9be48f39a59ec2b8b5c", "40f675ab5c5a717b0d669d129157d0e6503d1234f8b1afefb1d779f255135ac3"]}, "index.town.bin": {"size": 3093664, "each": 1048576, "sums": ["2d34e9f40a4e80aa714857af3cfdd2355f89cc7da4a277ca50ef278912b72b4c", "3581b9ff39a2faaec15568e2e061c6fee2ed8a9c8550929daec9b56e1bf46a89", "86111f08cbbab63dcc1775e653a390c245fdddccbddf884ae2afcb5ab29c6120"]}, "index.tunes.bin": {"size": 1450316, "each": 1048576, "sums": ["7db071a2b1961f50c96a34c6a693abd68f8991f6262939620068a420af11e63d", "bf6fba8d621b8b88ddae7fe015878beb02dc44b414bf3afd689d13ccec45a6c2"]}, "index.wasm": {"size": 39513091, "each": 1048576, "sums": ["a0e0378369843d9315138eade4243a2a43ed61e1e6ea59cc30e8bf1fd243503f", "94d42b81fec2f0fbcbdd8a5d582f1479f6327ed687240b3cfbfb7ac331b7cc38", "7278f68041cbc1f218db4de990d2d85284298b727822956c20b49ba7f30928a7", "7c726906df227b5e7c7a4cd9ab9b3d80c00f4d83e1682f7cf59bcdf6341c341f", "e85de6e248c4ff01ef0c3fb642484f76f1a3ad658fab6246bacabac612c2a69b", "5c1d8cdd919a9ebb73e34d0fa6b63377457ebbf18bc97420c2c9e3698188ff3c", "a2002afc5ee98cd7f70fea4a5e4687a00a1fbd8c766b1b990816036b3ed4f81e", "dcb47717a9385b4b7c6581a49be081682dddf6ed3226ec6b9022a1abc38bdd3a", "cd64bd5aa36025cc1f46fd29d0327ad3e0dfcc2c42b6512dea919313273baf5d", "f521fd13bde58ef82c574336e3c06c5fa9ccab541346d975effedeb5779e6057", "ec4420d554044a5c1700ce1c876a41c8404fe813ae0250cd242845c319edf0b1", "dae7e546eb24fb7a14ad418a71a1e6cba79312692d923281322de41e521b7a0e", "b2e1f91aa3835317e09d115888de1699a42bc17eb4cdef9aacc0643be5656e8b", "98c67df5bd0673bc85c7f570c63f9177cb2a5e3b7efafe805559940a086e0ecb", "2da3d87128da0b2505ffe604c6be8d7707e167e72a611819592466ed5fb3613c", "5958e2a084e5b6f13bd445cc0f6917e7ca4f4b28cc653d3f1d2fae9bb67b8829", "743bc733f6df383e15593cc8dc7ac49c5c6c7e518de222a98e84b04dc28db765", "dfd960db626a634548c6206faf0883a0c81c8981bdfc7efb3b956864d6366685", "7c936f655849ebb00bdfc6dd8c48ef9568d2aa86e5efc9b2d5cea8bbbbb7bb42", "873cab47a7b90eead5148f213edd7bd3c0016bf95f88f58b38635e7b7d001588", "604c0339dc6629004eb152d6c456345535aa80f866e230e5bfd16712887d86e8", "e2f08e9094f31118081a5cfc7827e4baf59f135a5e75b50340d69e4aabcd2aca", "1bea43a75bf9baf37a9669dd8b5bf871b8a882f455f79ee67823936a77c01302", "72e72c414682b8bb82ca816dd10cc34a6a08704e970ac5a73c0475d61bb3752b", "1fbcd2925c5668943676a6e4677da959cc09e4b8daf08635e32d106755514e41", "8ed14dc0f0848a2f9af4c1af989fd32c5ef001c45d7510e760f5bd184ec70d8c", "e94715b7f3496a1cf18d94f5c8a0109a8433d5e94baba5b220cac41235b181ae", "0de718de63852ca5861ff1baaf26447270f299b2ff66864fea15132e8261e196", "0485b50624c0c120d8de45d9fae36609b416023d4429c28f68e51d6fabb5667f", "05e9b847957f573acd227ded1292ecc8a812a23f9b9f28face281e0a7bca4af4", "8cf73b8ea6ef87568a28a28ac39e11ddc43e12bf5b347cf4139fe193c8933d25", "26da05d430840dbc16fc1789ac2c0607a4b868671af866cb4dba9a7bdd8a700c", "37ea57bf18afa67dc3da452bdaa1ba3a0958f7ec832bc8816c0bae5a352bd954", "fb49dc51884f1a7f113bbfd5bb06a1e16386e91faa1d089a4b7305e39cdc8dbc", "51ffeaa6beb65457d5d4915eab1fbaaf8650c1af08c205cdda83240691e42f1e", "b2aa72cd27ec05c3494c67fb144e8b7e34d1d6e81d8f63a4c77cb7e0d4bbeee2", "649a46191fbad5cea58ca00d856f3815a3152dc0a1d195c9d3abb9993e4c7dc4", "48b7a0e3a6175d900fc3ac0e5acf21a1db953728f2f79a0aba48b22aabc30372"]}};                   // a big file's name -> {size, each, sums: [a digest a piece]}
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
			await store.put(WHOLE, new Response(JSON.stringify({ made: Date.now(), files: Object.keys(FILES), sums: FILES })));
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
	// (every file of the game begins so, also one that only a newer build has: the window
	// that plays that build, given to it by this keeper, is answered out of its store)
	return /^index\.[\w.-]+$/.test(name) ? name : '';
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

const inside = new Map();                    // a store's name -> the sums of its files (a store once whole never changes them)

/** The sums of the files a store keeps; null when its mark does not say (a keeper's of before 2026-12-25, or it is not whole). */
async function sumsOf(key, store) {
	if (key === STORE) {
		return FILES;
	}
	if (!inside.has(key)) {
		const mark = await store.match(WHOLE);
		const sums = mark ? (await mark.json()).sums : null;
		if (!sums) {
			return null;
		}
		inside.set(key, sums);
	}
	return inside.get(key);
}

/** The store a window's file comes from: its own (storeOf), if that holds the file the page means; else whichever does; null: none. */
async function storeFor(event, name) {
	const own = await storeOf(event.clientId);
	const sum = /^\?([0-9a-f]{16})$/.exec(new URL(event.request.url).search);
	if (!sum) {
		return caches.open(own);      // (the page does not say: an icon, the engine's old page)
	}
	const fits = async (key) => {
		const store = await caches.open(key);
		const sums = await sumsOf(key, store);
		return (sums ? (sums[name] || '').startsWith(sum[1]) : key === own) ? store : null;
	};
	const store = await fits(own);
	if (store) {
		return store;
	}
	for (const key of [STORE, ...await others()]) {
		const other = key === own ? null : await fits(key);
		if (other) {
			return other;
		}
	}
	return null;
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
		const store = await storeFor(event, name);
		const engines = store && await store.match(ENGINES);
		const kept = store && (engines || await store.match(WHOLE)) ? await store.match(name) : undefined;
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
