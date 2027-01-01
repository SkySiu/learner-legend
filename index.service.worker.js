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
// THE HEAVY FILES COME FROM ANOTHER HOST FIRST (FAR; docs/api/web.md, "The heavy
// files from the free host"), as in the page (tools/web/far.js): each is named
// there by its own sum, and measured here like any other. At the first trouble
// the site is asked for that one and for all the rest of the fill, and whatever
// came is kept. The part of a file that is still missing is asked of the site
// alone: the other host does not send parts. Only the filling does so; a file
// that a window wants and no store has comes from the site.
//
// IT NEVER WORKS WHILE THE GAME LOADS, AND HOLDS ONE FILE AT A TIME (docs/api/web_iphone.md). Safari runs
// it in the page's own process, with one measure of memory for both, and ends the page when that is full. So it
// asks the windows before each file ('busy?': tools/web/stops.js answers) and waits; a file is measured
// piece by piece as it is read; and nothing is asked of a store that its list of names or its mark can tell, for
// Safari hands a kept file over whole, in memory, for every match(), read or not (every file of a store asked for so
// was 60 MB at each start). The largest it ever holds is the engine's file, while that is put together: 10 MB.
//
// A NEW BUILD COMES IN AT A START, AND ONLY THERE. The browser runs one
// keeper at a time, and lets the next one in only when every window of the
// game is closed (asked to hurry, it took one to six seconds in Edge, and in
// that time a start got its page from one build and its game from the other).
// So the keepers hand nothing over: at every start the one in charge looks
// whether a newer keeper has stored its build whole, and if so answers that
// window out of that store, page and game alike, for as long as it is open.
// No waiting, no opening twice, and a window in the middle of a drive keeps
// what it began with. So A STORE'S FORM IS A WORD BETWEEN THIS KEEPER AND THE ONES BEFORE AND AFTER IT: its name
// begins with PREFIX, every file lies in it whole under its own name, and the mark WHOLE lists them. The keeper that
// reads it first is the one already on the player's phone, which nobody can mend any more: one that finds a file missing
// under its name wipes the mark, plays the old build again and has the new one fetched twice. (On 30 December 2026
// the big files were left in their pieces for Safari's sake: every iPhone would have played the old build at
// each reload. Part "before" of tools/web_check.js holds this keeper against the published ones.)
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

const VERSION = "2ac3db19207cbcbf";
const FILES = {
	"index.144x144.png": "67480f1b95837598fd8b968a401006670987ef7d660a57e80867e44dde78a690",
	"index.180x180.png": "f4d04d638e04e3ce82994c48a7171311a8df7e42e01bc63039d27b442659395a",
	"index.192x192.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.512x512.png": "cb5fdde46d5884e23ae8a307a661596d49223ce49be0a5568e8dfae70c0e4243",
	"index.apple-touch-icon.png": "c87de9cd88c0ce396776f0b2e8d29822181d224347c8e11b4fa03f5d659835e0",
	"index.audio.position.worklet.js": "be33985bc7160d6bf9646f259cd86b259cd67b02ccb297ee5c44f8ac84327bc8",
	"index.audio.worklet.js": "5b476a9c9ce642c0ee4256436d1bc31d9c38f868aca0f9a8e2a57c18d2dec2a3",
	"index.code.bin": "e69f28eed5ba6c364c8892928f302cc808da294309ad9b7173a211a9ea5a20a2",
	"index.detail.1.bin": "2bbdd50d10e642e7fe6997d1a986a70927dabd7e6ebf82106f67bb284c2a7367",
	"index.detail.2.bin": "0d3e8d172692b591ecd4adc0290af603c08a3ac2d04b69ed9fbd5772f3d8d050",
	"index.detail.3.bin": "e6091bbdfd4dde7c63afffc475772db2aec70e15425cf35ea933736399aa101e",
	"index.detail.4.bin": "022542e04f7ee02c750f88ac06ba10a5602032ac1fa8bf317fc1a1f8735ca244",
	"index.detail.5.bin": "3a41529b5540e9ca35b40aa89ff0fcc9359d9dbce48c0d2daf73778be1af51dc",
	"index.drive.1.bin": "7aa359440ccec10217d7df3c2df7017d8671e84ce91e480dcf592dd9b899746f",
	"index.drive.2.bin": "c424ca390e3c4467f5f9de882b75fa131eabe6fc403bc25a8a1e0219d7c9ed3c",
	"index.drive.3.bin": "98a3b82688d38d496fdb7834fbd8bbc631b1870d89069bfd3bf26ed341e6fe9f",
	"index.drive.4.bin": "dda1c4147cb28e8cca1260a8f4124b7d86fb3019ce3cc6644a8c3e569a7cd69c",
	"index.faces.bin": "0f1c1ab69220e9ef1b37d223e5d46f4ead67507abe1f3895d6b19a680b59ee25",
	"index.html": "c7857c34a049c46718848a5e0edda3dae0e8b6de79119739183f8911552198e8",
	"index.icon.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.js": "b635346d506e335d53b3e2a0fae533ea6997c6eab585131d99327f5fb939e8f7",
	"index.letters.bin": "5e22398b5d41e385de40ef80e5b878767e40c06548cdb51495f9816f7e2741ae",
	"index.manifest.json": "feffde3e3d3b9c773db28f99df263a62d276cd9a2bbf6fe325b9e79d0afabd28",
	"index.maskable.512x512.png": "2e399750b68e2fffd19238212af71adff14748c13bc112701f120e4ef9090fb0",
	"index.pck": "e6f8bf50c9d50ed9b1f925ec54fb0ec0a5c4008b340c1afeb95296b330978b5d",
	"index.people.1.bin": "8f6190f6e7bd866478e9ce6364805b764e999786e6424075cb451d2c5b3b4763",
	"index.people.2.bin": "98100fafa7343d252a66797557b489f1e37511c43a3c19d04a59330f887fc4e1",
	"index.people.3.bin": "8bf85dfb531bc9dfe9bdfd400e122b97dabb0e57e1dbb0722b2aa31ac58d1fb1",
	"index.plan.1.bin": "a44002aed20fddd7ad73d24cfd2a41e6eca5e3e90767a526aacf2aa18149b55a",
	"index.plan.2.bin": "2e64cf2e3a787ed0386e0cbd1fb583d2e31fd53e49af36e649539c94d6d241cd",
	"index.plan.3.bin": "821522413850ca767ae712d2578df0adc915b462cb03234acf0ef0cf36b391d9",
	"index.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.programs.bin": "46549f30d77018220f661cb0bb865bf3f8438e4bc734145ebbce82638553932b",
	"index.roads.1.bin": "cd9f8f64d1709722902b26e9fa93fc08e0f85ba508ff423388415f8590b118e8",
	"index.roads.2.bin": "eb16886237a01645bbb0f4582fa500ed393ee557107b55ff7686ba66b5359320",
	"index.roads.3.bin": "1b3bb500d65ed7f2fbd3ae5c05cd7909a9bfae8691fc4b647eea2f85fb5639c7",
	"index.roads.4.bin": "305678942ea1f6679e2ebcd4656dc0e1400decc277aeb8070dfe1aca657429c4",
	"index.sound.bin": "3535538ef4fe20fd36de8e40b4531d477666eb8bfdd1ff27d423cc26174d7204",
	"index.town.bin": "99779fe50c18ddf90820fb219c5880a494a1b1b7c24f706da318cb4106a85fe5",
	"index.tunes.bin": "9d55a6b34c72d391d6d8d533f9c4d2122f9afe13a32aca82c92038a7416fffba",
	"index.wasm": "e2d3021a434240048b80a801432e40cb6c40a8d8f1fcd12aa1b2f7e0979e2d8d"
};
const PIECES = {"index.code.bin": {"size": 2101351, "each": 1048576, "sums": ["6e14c070bfefc6facebd3ed528365e35ed7ce89759f167275db2e45455f0f453", "2a7fe3c97f56446791d537880db123cf26559071dca2f6a4980f38b07f89bbf3", "4aadcd2069003c683afe60c2aa893c726e8f7774fa22c91dcd61f8dc1e34d60f"]}, "index.detail.1.bin": {"size": 2513472, "each": 1048576, "sums": ["c6f08792f192d584196f715805c7d124589f004e3f435b3d39d91873327b1c6d", "6d438e5862d483fbb87c11154f1c70b033343f69d9e14e14c775b5b10769976e", "73dedea5be70ea06e0faa82c405ed1f16c66c4ee5a3e9dde665cd50dd856143c"]}, "index.detail.2.bin": {"size": 2271456, "each": 1048576, "sums": ["874da185e72523c9906196adf18290bc12457bfbee8db0297dad59cb62fb8686", "d2aa96fded12fde9b75789376e16876f4e05d00706221943d19f07a7d3cf2deb", "e042bac358897f110ec1dbe2c50f0a3d9767a7f9d71e50139cb438f8add06582"]}, "index.detail.3.bin": {"size": 2094688, "each": 1048576, "sums": ["641a7c5c2f3cbcb47cecb277f28b260a0afe43ebefec0e4917fca6c7068bc285", "6233ec116cf9e1757e1ad6204c5d172c7620ff4837ced3bd5894472f01932604"]}, "index.detail.4.bin": {"size": 2381824, "each": 1048576, "sums": ["afd4668613a33b4ffb05e32e4027275223e03f7449bc7673fced8021a6403611", "2625024a2b1e8f76284aa8c8671c72b2bf7ea1ec681a9ae5484aacccc0d46f41", "2a6c12943c0ccd63e4e4751414ee44971bb0b6ad13b479dfa85bbb058c6444d4"]}, "index.detail.5.bin": {"size": 1717024, "each": 1048576, "sums": ["0434ea8bcceecec087460b64af5c6462f35242618d870c04a7256a54d54612df", "60b7d0b603e56c65dba76e81749d7fa9fdac9c9bb9b46fc7557bab6477c8bd63"]}, "index.drive.1.bin": {"size": 1547104, "each": 1048576, "sums": ["c64d4f563b39501bf753197c52d2cb5758046e92255a2a5d145f4d4e681caf1d", "c304a00c6a7f01e06d168b0e040af81bb36113dd27546170fd113f000c025dbf"]}, "index.drive.2.bin": {"size": 1452960, "each": 1048576, "sums": ["55abbca5c33607707055747b22dc5b4184127b405ecc6d345340684a17d39cce", "ee14ae7a1f757c58e0c5d95981fb598ef7ac76ac3aca2e017e033c82c5a789ef"]}, "index.drive.3.bin": {"size": 1455360, "each": 1048576, "sums": ["6cfee5dd7ff5c4c4c101370a34c9ed0ea58c52ed853917b027d46deab0c1f789", "8ee5f509219f52ece0cae57dd2d292773e36804b272dbc62b3548a505c6311dd"]}, "index.drive.4.bin": {"size": 1593728, "each": 1048576, "sums": ["f2756ec73560a97298508f85601d508109dcb241ce4b5fd98788b9bf3f61b64d", "7d5cfe92357336f53d48674a00c1b39aa3b967cad58c9d5a5995ef113c7503d8"]}, "index.faces.bin": {"size": 1419392, "each": 1048576, "sums": ["81078594ae297fa2c893b949d708ee2755e7ba00df9d2d3aaffc76d39cd40037", "764b376fe15879132e4601d7d44907f499cd91c18ccffa74302975c500f0c779"]}, "index.people.1.bin": {"size": 2394208, "each": 1048576, "sums": ["0cb5d9f71bdecacd2fdb3edf994634f85744183f12bbea5d02d2cf701bcbd705", "70cffad63ada5036a1c39eb2b992f20b00852e42a36e487c6a349ec9f72d3a08", "e0572c44ce2b0b1ff2b31b53f43b346c039a79b11c9cc6b3e9b28eb065028e17"]}, "index.people.2.bin": {"size": 2221120, "each": 1048576, "sums": ["adaf9130ec1341e5354a5e2c8ec375cfc63a2c3c32555914881f0fc994fd4ad2", "9568ed71941a194db468a2acfb9ff2c5d5b3fc188a75dd14d79029a8bc6ecf72", "1d0747600f902ea2f31eccf167e35b8a7017f4124b8b1ddc939185bb9ad2f9d7"]}, "index.people.3.bin": {"size": 1214560, "each": 1048576, "sums": ["667854cd0a1fe5083711bc246872f99de453813c4c8f6de3d593a611ad39d84e", "cdda178bf3a800e29bfdaeb2de224aba5c6709e88f1d5a77f8d71fbf7fdd6546"]}, "index.plan.1.bin": {"size": 2313376, "each": 1048576, "sums": ["f6f936654f14ec37170e4e8350ff06b4b1f0fe0cb6fbafedfc37478d2fb2b77b", "085219f27f9572d9f136acf7038336a29c179b6ba11cc40c042d39a8f26b4e64", "923aadda90c3d2aae2d9640f0cc77e9cba0a43095ae81ad1befc2e5ce7bccfdb"]}, "index.plan.2.bin": {"size": 2421824, "each": 1048576, "sums": ["86a9e47915e42e7671970ffc641e6f7cf529ebe5f6dac5a07343e39781450cf7", "ef9f1a604915c284eec3ece7208f5f1e1a57218b8736f202662be9773341b20b", "a5a7ef7f3032e4438430fcfcd9257fa325ba50194fd3e35cb64064068fe8fcfb"]}, "index.roads.1.bin": {"size": 2509120, "each": 1048576, "sums": ["e777ad796dd5fb78f6f4587a5fa1d53e7c335c66a992799df8d176b90e8e647a", "d2453a9c908632d472d31cf3975487f683ad463430168ec71e47847ae2e98476", "1505375f46214704562e8102f906c3bd7a0b7ec3bdc26b935584b6f6a03b69f3"]}, "index.roads.2.bin": {"size": 2108128, "each": 1048576, "sums": ["5d464271a18effbbbbd8d3156b4142fd2d97b796d4401f41fa957def340deec3", "7c53410f4e1d3ec208c79ecebd5387ccec7860f5cae29ab2e681ed052f940e1d", "e4bae6645703442974a54b10bec200220921e028183c36591cf74a157c9d6037"]}, "index.roads.3.bin": {"size": 2152384, "each": 1048576, "sums": ["67cb13d05a30ce35066759825eec39a5d7755e1a6ea9b3fb0f6a682937a4023e", "7f8f58b67546eff52e2e29bef447904e7413cc24fc46a99b0dedad50e38bc959", "269c7f15d0eb404da95b24248606c0d330604a59f2dde000b89fc2aa229d1a1b"]}, "index.roads.4.bin": {"size": 1125664, "each": 1048576, "sums": ["72a62b9a09d2a9cdf912bfd623b08e78754f1997c3ee2dc5b7e20537a9e0fb83", "294e59c522100bd46afa70db403d811437064c428ea554df687907fe4228be22"]}, "index.sound.bin": {"size": 5351975, "each": 1048576, "sums": ["370bbb2e31e1206e88d3c73296152b4fbbb5005b83e3273600e3b127b3b8d69e", "13282cac6684233ed24abf5f7b3050f486efa80d2190e0dc6a85952acd063e8f", "720ce981179269d13084139d4a8707601b7ee0332abb4b7829471451f2cb6e39", "8548f2b9323ce4dd9472690c241b5f406a78c9df47ba114d7143eabc41cf64ef", "74c3508c5928f188cd932ec2aead362b9903a97eba19670298199b0ee77631f7", "a5f81a8acf273a533d518f6b18926fef3d6a0cf2c096be0e87f4817130838c53"]}, "index.town.bin": {"size": 2474816, "each": 1048576, "sums": ["e85af7c5dbcaf3098d7dbef8a24e4dc2280f771d3bb8ee649e3fc73a15d10691", "6eefc41bd22aff2bf41f05d78adfeed637d0c12400add8b91dc2893e5a183318", "b0257727545407e65e15fee018cf609486d64e5749792a3013c5388f5af5684b"]}, "index.tunes.bin": {"size": 1450316, "each": 1048576, "sums": ["7db071a2b1961f50c96a34c6a693abd68f8991f6262939620068a420af11e63d", "bf6fba8d621b8b88ddae7fe015878beb02dc44b414bf3afd689d13ccec45a6c2"]}, "index.wasm": {"size": 9677326, "each": 1048576, "sums": ["7bbe4ac4cb8a75ddc799538d1f0679fe38f367521bca35214c07d5ae75249246", "6e8831deaf11abc56fdb4c705da6c3fb96e37c86fd29edaeb8d8216e58869195", "28ea33d4064255d302fdfa5ffbe28f32ce5f1e7b2580c78946e2895eaa34408b", "fe72f76ed04ddfe2c449d5da49ffd70aad38bb378f330f8c40d24695fbeeba1d", "184c4eb97ede7642fa027a2b1446946ae24858ef6b191ad8cb4d14b82a15d33a", "fcca1d492019dfae78290895279978e380a35b30988bf6945199a22973f99bd4", "e5d7f06e2195bec9d5057783abb9c8f549a7f31ea854e5639b460770ae300d8c", "2a086bbacef8d19fc6e7e14aa1bea87561ed76b933eeaaeb7050d23690f24b87", "dbc2692395db9dec4536706f7e84b1049b5c735653a4556ef7d15ec235d4d174", "a054056b78f9fe8545f862df735bc537ccbaaf644cc3666d8a7d87cf834ed5f3"]}};                   // a big file's name -> {size, each, sums: [a digest a piece]}
const OFFLINE_PAGE = "<!DOCTYPE html>\n<html lang=\"zh-Hant-HK\">\n\t<head>\n\t\t<meta charset=\"utf-8\">\n\t\t<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n\t\t<title>得意學神 Learner Legend</title>\n\t\t<style>\nhtml, body {\n\tmargin: 0;\n\theight: 100%;\n\tbackground: #ffc23d;\n\tcolor: #1c1a23;\n\tfont-family: system-ui, \"Noto Sans TC\", \"Microsoft JhengHei\", sans-serif;\n}\nbody {\n\tdisplay: flex;\n\talign-items: center;\n\tjustify-content: center;\n}\nmain {\n\tmax-width: 34rem;\n\tmargin: 1.5rem;\n\tpadding: 1.5rem 2rem;\n\tbackground: #fffdf6;\n\tborder: 0.3rem solid #1c1a23;\n\tborder-radius: 1.2rem;\n\ttext-align: center;\n}\nh1 {\n\tmargin: 0 0 0.6rem;\n\tfont-size: 1.6rem;\n}\np {\n\tmargin: 0.4rem 0;\n\tline-height: 1.4;\n}\nbutton {\n\tmargin-top: 1.2rem;\n\tmin-width: 10rem;\n\tmin-height: 3.2rem;\n\tpadding: 0.6rem 1.6rem;\n\tfont: inherit;\n\tfont-weight: bold;\n\tcolor: #1c1a23;\n\tbackground: #6ad35b;\n\tborder: 0.25rem solid #1c1a23;\n\tborder-radius: 0.9rem;\n}\n\t\t</style>\n\t</head>\n\t<body>\n\t\t<main>\n\t\t\t<h1>暫時連不上 · no connection</h1>\n\t\t\t<p>第一次開始遊戲需要上網，之後不上網也可以玩。</p>\n\t\t\t<p>the game needs the internet the first time it starts. after that it plays offline too.</p>\n\t\t\t<button type=\"button\">再試一次 · try again</button>\n\t\t</main>\n\t\t<script>\ndocument.querySelector('button').addEventListener('click', function () {\n\twindow.location.reload();\n});\n\t\t</script>\n\t</body>\n</html>\n";
const FAR = "https://learner-legend-files.pages.dev/f/";                       // where the heavy files are asked for first; '': nowhere but at the site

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

// ------------------------------------------- the other host (FAR, above) --

const FIRST_WORD = 4000;                     // ms until it must have begun to answer
const SILENCE = 20000;                       // ... and without a word in the middle of a file
let farOff = false;                          // it failed once in this fill: left alone until the next

/** What a heavy file is called there; '': it is not there. */
function farName(name) {
	return FAR && /^index\.(wasm|pck|[\w.-]+\.bin)$/.test(name) ? FAR + FILES[name].slice(0, 16) + name.slice(name.lastIndexOf('.')) : '';
}

/**
 * An answer for a whole heavy file that costs the site nothing, or null. The
 * reader calls `heard` with every piece that comes, `done` at the end, and
 * farFailed if it is not right.
 */
async function spared(name) {
	if (farOff || !farName(name)) {
		return null;
	}
	// (the page may have had it from the site a moment ago: then the browser has it, and it is not sent twice)
	const held = await fetch(new Request(asked(name), { mode: 'same-origin', cache: 'only-if-cached' })).catch(() => null);
	if (held && held.ok) {
		return { answer: held, heard() {}, done() {} };
	}
	const stop = new AbortController();
	let clock = setTimeout(() => stop.abort(), FIRST_WORD);
	const heard = () => { clearTimeout(clock); clock = setTimeout(() => stop.abort(), SILENCE); };
	const done = () => clearTimeout(clock);
	try {
		// (what the page has just had from there the browser still holds: it is not asked for again)
		const answer = await fetch(new Request(farName(name), { credentials: 'omit', signal: stop.signal }));
		if (!answer.ok || (name.endsWith('.wasm') && !/^application\/wasm/.test(answer.headers.get('Content-Type') || ''))) {
			stop.abort();
			throw new Error('answered ' + answer.status);
		}
		heard();
		return { answer, heard, done };
	} catch (err) {
		done();
		farFailed(name, err);
		return null;
	}
}

function farFailed(name, why) {
	farOff = true;
	console.warn('keeper: ' + name + ' from the site itself (' + why + ')');
}

/** A small heavy file by that way: measured, or null. */
async function sparedWhole(name) {
	const from = await spared(name);
	if (!from) {
		return null;
	}
	try {
		const parts = [];
		const reader = from.answer.body.getReader();
		for (;;) {
			const { done, value } = await reader.read();
			if (done) {
				break;
			}
			from.heard();
			parts.push(value);
		}
		const all = new Blob(parts);
		if (await digestOf(await all.arrayBuffer()) !== FILES[name]) {
			throw new Error('not the file of build ' + VERSION);
		}
		return new Response(all, { headers: { 'Content-Type': from.answer.headers.get('Content-Type') || 'application/octet-stream', 'Content-Length': String(all.size) } });
	} catch (err) {
		farFailed(name, err);
		return null;
	} finally {
		from.done();
	}
}

// -------------------------------------------------------------- the store --

async function digest(response) {
	return digestOf(await response.arrayBuffer());
}

async function digestOf(bytes) {
	const sum = await crypto.subtle.digest('SHA-256', bytes);
	return Array.from(new Uint8Array(sum), (b) => b.toString(16).padStart(2, '0')).join('');
}

/** Is this the file `name` of this build? (A big one is measured in its pieces as it comes, and never held whole.) */
async function right(response, name) {
	if (!PIECES[name]) {
		return await digest(response) === FILES[name];
	}
	const { size, each, sums } = PIECES[name];
	const reader = response.body.getReader();
	let i = 0, full = 0, piece = new Uint8Array(Math.min(each, size));
	for (;;) {
		const { done, value } = await reader.read();
		if (done) {
			return i === sums.length;
		}
		for (let took = 0; took < value.length;) {
			const n = Math.min(value.length - took, piece.length - full);
			piece.set(value.subarray(took, took + n), full);
			took += n;
			full += n;
			if (full === piece.length) {
				if (i >= sums.length || await digestOf(piece) !== sums[i]) {
					reader.cancel().catch(() => {});
					return false;
				}
				i++;
				full = 0;
				piece = new Uint8Array(Math.max(Math.min(each, size - i * each), 0));
			}
		}
	}
}

/** Is `name` in `cache` as this build has it? (Measured.) */
async function holds(cache, name) {
	const kept = await cache.match(name);
	return Boolean(kept) && right(kept, name);
}

/** The names of what lies in `cache`, as they were put there. */
async function namesIn(cache) {
	return new Set((await cache.keys()).map((one) => decodeURIComponent(new URL(one.url).pathname.slice(ROOT.pathname.length))));
}

// ------------------------------------------------- not while a game loads --

const LISTENS = 4000;                        // ms: a page whose thread is busy answers late
const WAITS = 200000;                        // ms in one fill (a browser ends an install after five minutes)
let waited = 0;
let heard = false;                           // a window has answered: silence then means that it is busy
let deaf = false;                            // nobody knows the word: the pages of every build before this one (fill)

function ask(one) {
	return new Promise((says) => {
		const line = new MessageChannel();
		line.port1.onmessage = (event) => says(event.data);
		setTimeout(() => says(''), LISTENS);
		one.postMessage('busy?', [line.port2]);
	});
}

/** Goes on when no window of the game is loading anything. */
async function quiet() {
	for (let tries = 0; !deaf && waited < WAITS; tries++) {
		const from = Date.now();
		const said = await Promise.all((await self.clients.matchAll({ type: 'window', includeUncontrolled: true })).filter((one) => one.visibilityState === 'visible').map(ask));
		heard = heard || said.some(Boolean);
		if (!said.length || (heard && said.every((one) => one === 'calm'))) {
			return;
		}
		if (!heard && tries > 1) {
			deaf = true;
			return;
		}
		await new Promise((go) => setTimeout(go, 2000));
		waited += Date.now() - from;
	}
}

/** One file into the store, and measured THERE (what will be served is what is measured). */
async function keep(store, older, name) {
	await quiet();
	if (await holds(store, name)) {
		return;                       // an earlier try got this one
	}
	for (const { cache, sums } of older) {
		// (one that its mark says is another is not even looked at)
		if ((!sums || sums[name] === FILES[name]) && await holds(cache, name)) {
			// (asked for once more, not copied: of a copy the browser keeps all that the other one has read)
			await store.put(name, await cache.match(name));
			return;
		}
	}
	if (PIECES[name]) {
		const type = await piecesOf(store, name);
		const parts = [];
		for (let i = 0; i < PIECES[name].sums.length; i++) {
			parts.push(await (await store.match(PIECE + name + '/' + i)).blob());
		}
		await store.put(name, new Response(new Blob(parts, { type }), { headers: { 'Content-Type': type, 'Content-Length': String(PIECES[name].size) } }));
	} else {
		// (no-cache: asked of the site again, never the browser's own short-lived copy)
		const fresh = await sparedWhole(name) || await fetch(new Request(asked(name), { cache: 'no-cache' }));
		if (!fresh.ok) {
			throw new Error('keeper: ' + name + ' answered ' + fresh.status);
		}
		await store.put(name, fresh);
	}
	const well = await holds(store, name);
	if (PIECES[name]) {
		await Promise.all(PIECES[name].sums.map((_, i) => store.delete(PIECE + name + '/' + i)));
	}
	if (!well) {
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
	const { each, sums } = PIECES[name];
	const names = await namesIn(store);
	const had = sums.map((_, i) => names.has(PIECE + name + '/' + i));
	const first = had.indexOf(false);
	if (first < 0) {
		return (await store.match(PIECE + name + '/0')).headers.get('Content-Type');
	}
	const other = first ? null : await spared(name);
	if (other) {
		try {
			return await pour(store, name, other.answer, 0, had, other.heard);
		} catch (err) {
			farFailed(name, err);
		} finally {
			other.done();
		}
		return piecesOf(store, name);        // (the pieces that came are kept: the rest from the site)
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
	return pour(store, name, answer, from, had, () => {});
}

/** What an answer brings of a big file, from byte `from` on, into the store piece by piece; gives back the file's type. */
async function pour(store, name, answer, from, had, heard) {
	const { size, each, sums } = PIECES[name];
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
			heard();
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
						await store.put(PIECE + name + '/' + i, new Response(piece, { headers: { 'Content-Type': type } }));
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
			farOff = false;
			waited = 0;
			const older = [];
			for (const key of await others()) {
				const cache = await caches.open(key), mark = await cache.match(WHOLE);
				older.push({ cache, ...(mark ? await mark.json() : {}) });
			}
			// (the pages of a build whose mark does not say so have never heard of 'busy?'. They are not asked and not waited for: what
			// comes may be what mends them, and Safari ended such a page within a minute or two)
			deaf = older.length > 0 && !older.some((one) => one.answers);
			// (one at a time)
			for (const name of Object.keys(FILES)) {
				await keep(store, older, name);
			}
			await store.put(WHOLE, new Response(JSON.stringify({ made: Date.now(), files: Object.keys(FILES), sums: FILES, answers: true })));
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
	const names = await namesIn(store);
	if (files.every((name) => names.has(name))) {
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

/**
 * What this keeper should have thrown away as it took charge ('activate', below): Safari ends a keeper together with the last window, now and
 * then in the middle of just that, and calls it done (one time in ten or so on a full PC, 30 December 2026). So a build of ours
 * that is whole and older than our own goes now, while a page stands. A newer one is the next build, and one that is not whole may become it.
 */
async function clearOlder() {
	const own = await whole(await caches.open(STORE));
	for (const key of await others()) {
		const made = await whole(await caches.open(key));
		if (made && made < own) {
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
// throw away the engine's when nobody plays from it any more, and an older build of ours
// that was left behind (clearOlder). (Nothing else is thrown away here: a store that is not whole
// may be the next build's, with the pieces of a download that was cut off.)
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
		event.waitUntil(fill().then(clearEngines).then(clearOlder).catch(() => {}));
	} else if (event.data === 'update') {
		event.waitUntil(takeOver(event.source.id).catch(() => {}));
	}
});
