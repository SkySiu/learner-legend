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

const VERSION = "65cffd383baadc34";
const FILES = {
	"index.144x144.png": "67480f1b95837598fd8b968a401006670987ef7d660a57e80867e44dde78a690",
	"index.180x180.png": "f4d04d638e04e3ce82994c48a7171311a8df7e42e01bc63039d27b442659395a",
	"index.192x192.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.512x512.png": "cb5fdde46d5884e23ae8a307a661596d49223ce49be0a5568e8dfae70c0e4243",
	"index.apple-touch-icon.png": "c87de9cd88c0ce396776f0b2e8d29822181d224347c8e11b4fa03f5d659835e0",
	"index.audio.position.worklet.js": "be33985bc7160d6bf9646f259cd86b259cd67b02ccb297ee5c44f8ac84327bc8",
	"index.audio.worklet.js": "5b476a9c9ce642c0ee4256436d1bc31d9c38f868aca0f9a8e2a57c18d2dec2a3",
	"index.code.bin": "7a4d966aad1b515144d554ecb0dd5e7701008e7b9b511d47a33be4aa7fb9d5cd",
	"index.detail.1.bin": "f3868b569a9c0606f4b055f8de8f4a2ca8b69f120d7a71d37511b07bf8241a39",
	"index.detail.2.bin": "61133322cdf8d36068021b3939bf05d55fe98662e9855f3b0dba16f88e60438b",
	"index.detail.3.bin": "a8d7a4ed65e264b9ab26052eab0b5a084f4d0a5d7f05e5da767d2685488b5bea",
	"index.drive.bin": "d9438a43ebb20645e48248d320add6e0433feaa3ba721c4316cdb4653c1eeb89",
	"index.faces.bin": "5147de06092f67d192d2b0ea433c2bf00ffdfd118c88e364a6ddd9ccc8ad9b03",
	"index.html": "4ea5ceb8d264a9900f0835b4c844e8085e6791fd33c5ec667557ada098a2aabc",
	"index.icon.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.js": "604a87e9e30ad06ae6b43fee8db95a9419002d564bf22467392dd8a3d005acb5",
	"index.letters.bin": "43fff724ffd1d373bf195291c21969e7c6ae93640de1ecf0db28f818e7b6372e",
	"index.manifest.json": "feffde3e3d3b9c773db28f99df263a62d276cd9a2bbf6fe325b9e79d0afabd28",
	"index.maskable.512x512.png": "2e399750b68e2fffd19238212af71adff14748c13bc112701f120e4ef9090fb0",
	"index.pck": "b39249af38a7187a48730fea9978ddf652c7e15ea73676554d5335df61d30b54",
	"index.people.1.bin": "f807a8ddf8d56670ef5fa7dad2c67b3208f146b47aae47e2b596cee91eabd042",
	"index.people.2.bin": "8f975c4db08484bd731f90068f19a10b28d68af2e084e87d1f89e43de4d1e8bc",
	"index.plan.bin": "b95668217b14cfdd6eb91102911bc0b15b854ab468e8e7dcbb9610a909660d8f",
	"index.png": "0583e26f17620e4679a9260705becdfdf6dce572870de584ab2a162e2e4d717f",
	"index.programs.bin": "bfb285186197a9a4e46f1217431fd3b173ffd067267135a7d23eacb8a3258791",
	"index.roads.1.bin": "75772ffde1e2901c83a29d179d3625c329b77bf440226932255a3b7d4a898af8",
	"index.roads.2.bin": "6812259e8168c53bdfaf08b90870033415d1484c441f27f7deb729894edf614f",
	"index.sound.bin": "859fe13297ab69755f6732b48966a659e278d91ff555ba0946015cbedd85e7f4",
	"index.town.bin": "3865501095d11f26778cd0585d377f9d131cb1acda17a2dd0489f289fb3a3140",
	"index.tunes.bin": "9d55a6b34c72d391d6d8d533f9c4d2122f9afe13a32aca82c92038a7416fffba",
	"index.wasm": "35116f68540ac41acf7d71ea457added91b5e960a9cca3e2acc72918eaf01277"
};
const PIECES = {"index.code.bin": {"size": 1865307, "each": 1048576, "sums": ["1e5bf7eae7a1c918df29af53412e0ca9a5fa3fde7489f9afc981e4e51fe7f456", "a236a192af3225b98c1784d26283e4eb3284bd55a949cbe4a270498d3804da49"]}, "index.detail.1.bin": {"size": 6285920, "each": 1048576, "sums": ["bab328ed17db2a1af99ebe8470cdfa68033a7ce2ce75e36898c354af7d395318", "9f8b236e47015a57cf8f04883914c45d5f3a88b8bd3332b6246d94a16d1ce990", "b5508793588df80f646d249a822c36634df310a9a6fdc5d872f91625c4b2f1dc", "bd4d220fa03dc802eca4b22832e80bddffd73202a4146bc85a6ef9918918e899", "c8635e8a75198fe7c1428e4ce192c59f61a1532525289c80e11c23656e6b736e", "899124f77cd40f03753f5c79b5add9cbaafc7a72ce9ac755717e7a970c485fd9"]}, "index.detail.2.bin": {"size": 6172832, "each": 1048576, "sums": ["01a8bdffe7fd2718160cb8e1603a8483306043d240703264028f4ab4484c001d", "b2a870b6f34d212db4534c59a8f50fbb6a40e9378ebc2edfba35cc077d3edfd3", "79ad2e9438ec290f6a1ffe9bcdd9af61c7a2b21f0dc4d843935f75cc985a0cee", "561e8310567464cd9109ad4d7ddb1538a3fa592eb6aece37abfafeb333577b5f", "670d1071c134c9df3f20271147f2bf18da96e3cf56b4ff2530164fb84af3e216", "9c7c32470a5f9957e846d5ded4b2b6a0e9880d3e9aecd8bc7f902e1d770ffe16"]}, "index.drive.bin": {"size": 6129408, "each": 1048576, "sums": ["bd15516e99f4078b575353387289be2edf8362100648e917fb4cfbe117b1b414", "08c3772e692f60bc3bd5a0f9e214625eb65fdaa83bc871ac5ee6f5a75e85a863", "a7019aec0d21af08c39f601f3ba484ab1d2ac58ed8b84204b31c93356047516c", "0b5e5854e8623075c8cc7a85ba3fe2b7da0fe8ddf9001993ed0a4d5a3962eb68", "034befd966882c9d4ddedfa2038607518c2e918de7020d03566d5ccf38dc01a1", "f0cf4ce8413fa2c91122b0fe7aee1fb7394371ef5a2797de79d8ba080fadf2bd"]}, "index.faces.bin": {"size": 1593920, "each": 1048576, "sums": ["cc91220355b9c321d2558899734ae5891b6d756b2e58e0ae9e64ff90b7cdc415", "b0137bc8f22e21dca09b73d5359ec24f37b9cc941ba68c4b1e8b336c1b507f63"]}, "index.pck": {"size": 15799040, "each": 1048576, "sums": ["6ccdc30746fa141153cd2ea23469c44d0e9e1180f717bd0c1815958092e07206", "67008a5edd8f6ae66de1830c370a92ac15c1ced2d2a5f480944b479f0ef4fdbd", "e17885eb4e7b615e1b32f5c681b429b6961c99ae36d4f65c7db3da2123ecfaaf", "273905698975c3960760785d475d645aa89a44dcb2c74fa1d70c9e924721b699", "1dab2a90aed47224d165ee595e93cf175d12b6c25df5e2da89fd15baaac6f28a", "da497b0912d402065cfd95e74b74d98af1c23418a112f52c4c4f2a6ec593ff93", "4ee71ea58a265e4d991d805ba04c96774f71a41316761e39d238c406f93fa85a", "943228b5bc5b9b3d3742e8751c5d58e18b968344a9a3f054f846265e9fbe6459", "5909082642c2e935af870cb44e9901929e9167c549ba5922d8d4ce6dcc5cc3c1", "983f4da88026edd8741b33138bb4c07474d8b59c823e8996e446f255084f5efa", "845db62cec45ca2af9d50cde8ab8fe2bb84ff94b8dbc031e5676dd0301bba8b5", "909c0f972c9d9edf6a11a75106168b7ac33c431181adc0446a29e40fd4f684ef", "ac1333dc06d379f4ea07ca6fcf908af5099e7ad61c4f713c78a55c92aeca0a99", "b45476d5366dc393388a71b8fb695dd3bc4bbb6853c18158fdc7ed36c3180017", "e9056260ddd67d0e7191b74e6014d9e8d6b2fcead956cb904332998225aa33b6", "3eee75931904c0ad9d679da4b32eeeb0eb39e9732fdc2a6f242587458c2615ea"]}, "index.people.1.bin": {"size": 6186112, "each": 1048576, "sums": ["3607b4a681ad1295d76d02484826602cbc7b3361487de9f0b62ff5a8d5e85b26", "76ece184b72504122849935a36d72647d6c5539d23815980b13a35dfc772f9ef", "075a8738870bf5ef434a59cab6c11791cc9b29ca0f61947510c7e1f4cdf84b28", "d63a636df2fb3a346ea22a0f47c56ea2a6b793644cb0d5f35ef10b3d2ae795b6", "77e9a5bbe074cce5b004983b002952088c84816c5a8d22264778544eaa347b68", "ff6dc62b4dc58ca8ba4965958304ed592e88f0a1203179a99d62f5611ed8c7dd"]}, "index.plan.bin": {"size": 5217728, "each": 1048576, "sums": ["853cce420a641e19d62d79ff2dadd8c6d30dab638f929802c174c86a715406e7", "11e34d7177728e1400b3289cb5283daf8648f75640f8be611b56ab93f64dd0d6", "f0728f554d18ddd90359c2fe7dd7ba3f5aff63be3d837689df4f3e76d27efe89", "9240974f2fb3be5138380fb8425fc80c473dab99ad4e62d68ac69f49fd88432a", "d9893fe608ece208202a943f3529b154235676aae2b6497a16d183badc792431"]}, "index.roads.1.bin": {"size": 6260800, "each": 1048576, "sums": ["9b2ac6eb69278855c7b543fd48843e2fe34c2175087af4d799fb5748177df100", "daa38d7fdfd9a98241c9fc3c7b72bb3b033f4a08c50a518ac00a79a2cf007c30", "67f824c8ffa16d1965daa18e2aee18233939131421a8f7c0a3d21dbf1b18992b", "138d62d3dba13028619f0cc9954dabf2c1e179824d88414346f2d6ac766a767e", "40a953a81f8d5dbdac1f89b0e376c1f357af784f984b284e777302d4e04b762f", "210ee1ca378a3ba6fc366d86e4f9dbf866eb85904ab16321742f3cd280bb8be4"]}, "index.roads.2.bin": {"size": 3319232, "each": 1048576, "sums": ["ef745d2b57e6a70d285a0595af3b6c59d978705882e7ae9901ce46ba5b6ee4d1", "82e9b7e1c844232a9136d1e8eb000eaa23e8abb074816574cdd3f0d04073e2d9", "ba6a14add7708b392aa41c2281f06e111100060a0bf32879b8c88284a5c80963", "b019f9748e83357a06bbe7a2c996e91b55ed531101a5a6eb2c11cfcde76d29ff"]}, "index.sound.bin": {"size": 5329127, "each": 1048576, "sums": ["11a0a3b2ca10c9ce68c9a73b53ec1eaa39e4cff62b045b43e7b13228a3c3f432", "180efb3d962fb4a36da744540696342ccdaa4fa8c2266c9449fd50d43ecdd6f5", "fd81fbcd0995290433ff0dc34af9459dd8afb79f41fa62f39c03b9f54f916e38", "ab42e9464cc34ddd2ba140c5aa227d2aa9cd1e0f67842d102fb9ee900f1a7046", "2db7ee0c7925884c2dbd1c9b469a0262527b29f685399352207e08f7b6cf642a", "c5074c602d7f01a30492c1fd37f8c4985aed7ff58e65a478b221b6cb23456e20"]}, "index.town.bin": {"size": 3094080, "each": 1048576, "sums": ["f0775266d798907c467b79ac1143a24de38585dfa4de6b761b887bcd1741a169", "38f4368c5defbe31aad449a2e55775568224ea3bd1ed5ecee06dd4ed14536f6b", "c57638e8c953d8c3025841739be691c2976de38eade3ccedd4ed92ace1d5556d"]}, "index.tunes.bin": {"size": 1450316, "each": 1048576, "sums": ["7db071a2b1961f50c96a34c6a693abd68f8991f6262939620068a420af11e63d", "bf6fba8d621b8b88ddae7fe015878beb02dc44b414bf3afd689d13ccec45a6c2"]}, "index.wasm": {"size": 39513091, "each": 1048576, "sums": ["a0e0378369843d9315138eade4243a2a43ed61e1e6ea59cc30e8bf1fd243503f", "94d42b81fec2f0fbcbdd8a5d582f1479f6327ed687240b3cfbfb7ac331b7cc38", "7278f68041cbc1f218db4de990d2d85284298b727822956c20b49ba7f30928a7", "7c726906df227b5e7c7a4cd9ab9b3d80c00f4d83e1682f7cf59bcdf6341c341f", "e85de6e248c4ff01ef0c3fb642484f76f1a3ad658fab6246bacabac612c2a69b", "5c1d8cdd919a9ebb73e34d0fa6b63377457ebbf18bc97420c2c9e3698188ff3c", "a2002afc5ee98cd7f70fea4a5e4687a00a1fbd8c766b1b990816036b3ed4f81e", "dcb47717a9385b4b7c6581a49be081682dddf6ed3226ec6b9022a1abc38bdd3a", "cd64bd5aa36025cc1f46fd29d0327ad3e0dfcc2c42b6512dea919313273baf5d", "f521fd13bde58ef82c574336e3c06c5fa9ccab541346d975effedeb5779e6057", "ec4420d554044a5c1700ce1c876a41c8404fe813ae0250cd242845c319edf0b1", "dae7e546eb24fb7a14ad418a71a1e6cba79312692d923281322de41e521b7a0e", "b2e1f91aa3835317e09d115888de1699a42bc17eb4cdef9aacc0643be5656e8b", "98c67df5bd0673bc85c7f570c63f9177cb2a5e3b7efafe805559940a086e0ecb", "2da3d87128da0b2505ffe604c6be8d7707e167e72a611819592466ed5fb3613c", "5958e2a084e5b6f13bd445cc0f6917e7ca4f4b28cc653d3f1d2fae9bb67b8829", "743bc733f6df383e15593cc8dc7ac49c5c6c7e518de222a98e84b04dc28db765", "dfd960db626a634548c6206faf0883a0c81c8981bdfc7efb3b956864d6366685", "7c936f655849ebb00bdfc6dd8c48ef9568d2aa86e5efc9b2d5cea8bbbbb7bb42", "873cab47a7b90eead5148f213edd7bd3c0016bf95f88f58b38635e7b7d001588", "604c0339dc6629004eb152d6c456345535aa80f866e230e5bfd16712887d86e8", "e2f08e9094f31118081a5cfc7827e4baf59f135a5e75b50340d69e4aabcd2aca", "1bea43a75bf9baf37a9669dd8b5bf871b8a882f455f79ee67823936a77c01302", "72e72c414682b8bb82ca816dd10cc34a6a08704e970ac5a73c0475d61bb3752b", "1fbcd2925c5668943676a6e4677da959cc09e4b8daf08635e32d106755514e41", "8ed14dc0f0848a2f9af4c1af989fd32c5ef001c45d7510e760f5bd184ec70d8c", "e94715b7f3496a1cf18d94f5c8a0109a8433d5e94baba5b220cac41235b181ae", "0de718de63852ca5861ff1baaf26447270f299b2ff66864fea15132e8261e196", "0485b50624c0c120d8de45d9fae36609b416023d4429c28f68e51d6fabb5667f", "05e9b847957f573acd227ded1292ecc8a812a23f9b9f28face281e0a7bca4af4", "8cf73b8ea6ef87568a28a28ac39e11ddc43e12bf5b347cf4139fe193c8933d25", "26da05d430840dbc16fc1789ac2c0607a4b868671af866cb4dba9a7bdd8a700c", "37ea57bf18afa67dc3da452bdaa1ba3a0958f7ec832bc8816c0bae5a352bd954", "fb49dc51884f1a7f113bbfd5bb06a1e16386e91faa1d089a4b7305e39cdc8dbc", "51ffeaa6beb65457d5d4915eab1fbaaf8650c1af08c205cdda83240691e42f1e", "b2aa72cd27ec05c3494c67fb144e8b7e34d1d6e81d8f63a4c77cb7e0d4bbeee2", "649a46191fbad5cea58ca00d856f3815a3152dc0a1d195c9d3abb9993e4c7dc4", "48b7a0e3a6175d900fc3ac0e5acf21a1db953728f2f79a0aba48b22aabc30372"]}};                   // a big file's name -> {size, each, sums: [a digest a piece]}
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
		const fresh = await sparedWhole(name) || await fetch(new Request(asked(name), { cache: 'no-cache' }));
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
	const { each, sums } = PIECES[name];
	const had = await Promise.all(sums.map((_, i) => store.match(PIECE + name + '/' + i)));
	const first = had.findIndex((one) => one === undefined);
	if (first < 0) {
		return had[0].headers.get('Content-Type');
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
