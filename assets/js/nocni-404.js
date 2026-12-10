// Noční ASCII scéna táboráku ve Vlčí jámě pro stránku 404.
// Načítá se dynamicky až při aktivaci tajného nočního režimu na 404.html.

const COLS = 118;
const ROWS = 38;
const SCENE_ASPECT = 1024 / 576;

const CHARS = [
  ",   *   m  MMM  M W M%  %%W%+%MMWM  MM .##MMW%                                            ////////////////////////////",
  "  * W  M W*WM;W*W }MW%  @%% @ %#*0|M%% ++    + M   '               *     _    *         ////////////////////-///-~-~z%",
  " .   WM;W*'W'W ('% WK%  %% +@W*M%= 7*%**W  W  M         *     '         /              /////////#/--/_/////////#///.. ",
  " MM*%W MW.M(M|.%|~#'#W. %%#  % (.%K  @ @#####K  \"                      (             /////_///~z///###*///////// /////",
  "MMWM  'W *M. WMW #WX.#|  #WW| MM  K ,'**M   X /3=            .    *     \\_          #///////\"/.////////////////////__-",
  "MWM W**;%%M* N*; (W%M=  %#% WWW;W# #M% KWXK      /      '       *           *        //////// ////-*\"___-~*_.=--\"__#/-",
  "% %;O|WW*X (%%.@M*@WW*MM(M  MM|@*+,;*%W |'XK M /+#%: .   .  ,       .           ___%%####_#~*\"\"###*\"~~-~/_############",
  "#%W(@%%%+M.M@MMW W.@    M WW % WW*|WM *WXMX &#=  ~+ :*                   ___%%##~*~###*\"____/--############**\"\"\\\\     ",
  "#@#*@ ;W  M*M M M.(MMMWMN .WW'X% (K*KKX';;;;;@ ,   .  ~+           __%%##/r~*.#################**\"\"       |   \\\\\\\\    ",
  "+;;;## #|*M  MMM*M*W M * M*|M* W@W ;K* ;;;,'*      * .  +       _%%%###########**'//      ||==####| |     |   \\ \\\\\\ |I",
  ";;=:; ###(#%W# (M.WW( W%NW.M WW  W#%;;XX%*K;*M*%+ ( .  I     : \\**\"\\{/  ;  ;|I] /// +; **%||=###=#| |     |  /|\\  \\\\|I",
  "&%##*/# M; WM.M% MW  WMM'WW   W %KX; K*  %XA));   ---  *+  :: | ::,I\\\\__ ;, |I/// *  X**  ||######| |       /_|_\\  \\|I",
  ";;*%O%;M%MWW WW* WWW  #% %& @ #KXK,;Y%%, ;;;@KXXA&+ .;(. *        , I  \\_-__|I//  #' ,,   ||######| |     +{AAAAA   |I",
  "   ###M  WMM M;WW M@% %%&WW;%@%W#',;   ;.XXX __ %&= /    *    |  X; I ,  ;\\\\\\I| ;; ,  ,   ||#=####| |___-{%0}       |I",
  "* -#)%;WW &*;;MW O%O #* #I%%M@%XO     ;.;      %&^_ I.    '   %{ ;; I  .,  ||I|   ..   ., ||{A####| | |@0\\{I        |I",
  "&%%#+W;  WWM%\\ *X*+ / / //%)%&%;;:.;;:;:.:.;,|-|--| + *~   ).    .; I , ;; ||I| , . , . ;%||######| | |A|\"          |I",
  "#% %  %@MW%K%~\\ |M) }/ /(;;:==#=;%X;+.=X;%=;%|\"|\"\"|    *),   |:;  _/I _____||I|____#______||######| |               |I",
  "W M; ;W#'./%W%\\\\\\{) ///#%%_ ,,:,,.,:*=-+~~.._|\"|\"\"|*.  ,*    |    |II**\"\"II||I|*II**II**II||===#==| |               |I",
  "WW WWWW#_    :; \\]) /##X%KKK:,..,.,:;:::,.,\"\"|\"|\"\"| .).*+'  ,+@;. /##888_||||I| | %+||,,||||,~\"\"\"-| |____,*--_  __ _|I",
  "###;##;###:      /#########WKWKXK:..,.::: \\--*\"S^; *'.*)  -+;###  \\@###|/~-||I|########~I-|/ _~~*\") I_IBgBB#~-*$ \\*_II",
  "%%##__7####:)  _____~~~~~~~~~~~~~~-~~~-~-~    ..  ,,;;,.    I{}+:}||**~~~~-||I|-~~~~~~~~~-|~#~-__=<I0I\\BNBNBNWK_ (o#)\\",
  "===@###C=;::  #####################=####**f$\" .,_,,,,... .::,.:._I||\"***_--||I|###########||==#####**\"\"\"*\"***~~I~*~###",
  "#######;::     ///'\\\\_//X___I__I___=@\\\\//__C**-*_. ,,,,,, _I%*_.IfI\"**~>*-_-|I|###########||||\"\"\"*\"-########====|  II#",
  "#|||  ||;;__  ///  \\\\\\//~~-____#######\\\\||IIIIII|  ==,,,,, #%~___ ;,.   ########**=--~~~_===||  /.\\,#,*(  ____||   ||_",
  "  ..,;   .** ///...\"\\\\/\"\"-#*####################*   ,, ,,,,#= .::;       ###########-_      ||  | |# # P~[-~--_.~%###3",
  " -** ,..,;  ///  ,  j\\\\::   :,. .||\"\"\"///   \\\\\"\"  ,      ;  ~/-:;==*;*    |||| *#######*_   ||~~\\~(L-L-\\_)_o~\"########",
  "###  --      \"*  ., ,\\\\ ,;,;  ,;,|| /// .:::=\\\\        , .  .,  ~~~   '*  ||||    *#########*-__    .\"\"\"///#|\\_I#####3",
  "######-   ;;, _  ...:- \\ : .. .. ||// ..,  ..   . .,;;    =   ....\" I..,  |||   .    \"\"*########|.:::::_*#/#|\\_\\_-*\"|-",
  "]***\\\\\\\"  *     --  .,...,  ,  , ||/ : :  ::-          ,.       ..     ..   ;,  .  .. .  |||||| ,.  __-|#=##| \\\\\\###_%",
  "####_\\\\\\,*   ,,. ,. --. .,,..  .  ,. ..  ,,,~=    $$$@   ; =g~< ,., ^ '-: .   . ::   ::  ||||||__~#######/##|#$_\\\\\\#*\"",
  "#########*~+___    _          ,.:  .  ;:X##%= .- *-$$%%$   \\I\"/@g@::,     .,,,.    ,.    ||,~############|##|\"  _\\\\\\_\"",
  "##################    ,.-- .:  .,:   :-\"/#@#@@@=@@$/C$$%@gg(##]..-\"### ,:,..   ,. ;; __-###############~=|##H\"  --.\\\\\\",
  "*;############\"\". ~~,,,  .   ,:.,.   :' I\"#@/C###>(##**\\\"\"\">-~-::'##@#,,:,..     _~-########I#####%##**\"~|#|'    _~_\\\\",
  ". \"*{||} [|||   -   .,.  ,. _____--**~-__  ##@@;####;@,,;##@;:####,@@.      __~##########%\"\"|I| ''\"\"*    \\#|   -  .   ",
  ",.  {||} [||]   ,. ____~~################I-,;.###@@##,;:#\";.##;;,      ,;   '##########.   _|I|_   ;.,  ||#|  :   .:::",
  ", , {||} [|||_-#######################~%%**'         \"\"##;.   ...  ,,   .    ||||  :||| ...{|I|#####~_ _|I#|::.   .   ",
  ":__~##########################I%%*\"I||}      **   _.                 --   ., ||||  ||||::::||I|*-#######~~#|   ;;,.   ",
  "*###################%%%^\"\"\".  \\\\\\ {|||}     ... .,.,.,.-  ,-..,.~       ::::  \"\"*~~III*' ..'*~* ,.. .\"\"*--|| *        "
];

const COLORS = [
  "s...S...G..GGG..G.G.GG..gGGGggGgGG..Gg.ggGGGGG............................................TTTTTTTTTTTTTTTTTTTTTTTTTTTT",
  "..S.G..G.gGgGGGGG.GGGg..GGg.g.GGgGgGgg.gg....G.g...S...............S.....S....s.........TTTTTTTTTTTTTTTTTtTTTTTTTTtttt",
  ".s...ggGGGGGGG.GGG.ggG..gG.GgGgggG.gGgGgG..g..g.........S.....s.........S..............TTTTTTTTTTTTTTTTTTTTTTTTtTTTtt.",
  ".GGGgg.GgGGGGGGGGGGgGGg.GGg..g.gGgG..G.ggggggg..G......................S.............TTTTTTTTTttTTTttttTTTTTTTTT.TTTTT",
  "GGGg..GG.GGG.GGG.GGGGGg..gGgg.Gg..g.GggGG...g.ggG............s....s.....SS..........tTTTTTTTtTtTTTTTTTTTTTTTTTTTTTTttt",
  "Ggg.GGGGGGGG.GGG.GGGGG..Ggg.gGggGg.ggg.GgGg......G......S.......S...........S........TTTTTTTT.TTTTtttttttttttttttttttt",
  "G.GGGGGGGG.GGGGggGGGGGGGGG..gGgGGGGgggG.gGgG.g.gGGgG.G...s..S.......s...........ttttttttttttttttttttTTTttttttttttttttt",
  "GGGGGGGGGGGGGGGG.gGG....G.GG.G.GggGGg.GggGg.ggg..GG.GG...................Tttttttttttttttttttttttttttttttttttttttt.....",
  "GGGGG.GG..GGG.G.GGGGGGGGG.GGGGgG.GGGGGGgGgGggg.g...G..GG...........tttttttttttttttttttttttttttttttt.......s...Wwww....",
  "GGGGGG.GGGg..gggGGGG.G.G.GGGGG.GgG.gGG.gggGgg......g.g..g.......tttttttttttttttttttt......ddddddddd.d.....s...b.ddd.dd",
  "GGGGG.GGGGGGGG.GGGGGG.GGGGGG.GG..ggggggGgGggGgggg.g.G..g.....G.gdddddd..G..Gddd.ddd.GG.gGgddddddddd.d.....s..bbb..dddd",
  "GGGGGGG.GG.GGGGG.GG..GGGGGG...G.gGGg.gg..gGGGgG...Ggg..Gg..Gg.G.ggGddddd.gG.ddddd.G..gGG..ddddddddd.d.......bbbbb..ddd",
  "gGGGGGGGGGGG.GGG.GGG..GG.GG.G.GGGGgggggg.gGgggggggg.gggG.G........g.W..ddddddddd..gg.GG...ddddddddd.d.....TTbbbbb...dd",
  "...GGGG..GGG.GGGG.GGG.GGGGGGGGGGGGgG...GgGGG.GG.ggg.g....G....g..Gg.W.G..Gddddd.Gg.g..g...ddddddddd.dssssTTTT.......dd",
  "G.GGGGGGG.GGGGGG.GgG.GG.GgGGGssss.....GgG......gggg.gg....g...gG.gg.W..Gg..dddd...Gg...GG.ddddddddd.d.sssTTT........dd",
  "GGGGGGG..GGGgG.GGgG.G.G.GGGGGGssssssssGGGGGGgdwddwd.g.Gg...gg....gg.W.g.Gg.dddd.G.g.G.G.Ggddddddddd.d.sssT..........dd",
  "GG.G..GGGGGGgGG.GgG.GG.GGGGGGGGGGsssssssssGGGdddddd....gGG...ggG..ddW.dddgdddddddddgddddddddddddddd.d...............dd",
  "G.GG.GGGggGgGggGGGG.GgGGGGG.GGGGGGGGsssssssGddwddddGg..Gg....g....ddWdddddddddddddddddddddddddddddd.d...............dd",
  "GG.GGGGGG....gG.GGG.GGsbbttSSGGGGGGGGsssssssddddddd.gGgggg..ddddd.dGGggGddddddd.d.gdddgdddddSSSSSSd.ddwwdddwwd..ww.wdd",
  "GGGGGGGGGGG......ssssssbbbttSSSSsGGGGGGGs.sssdwWWW.GGggG..gGdddd..dGggGddddddddddddddddddddS.SSSSSs.bbSSSSssSSss.sdddd",
  "GGGGGGGGGGGGG..wwwwwwwwbbbttSSSSwwwwwwwwwW....WW..WWWsss....wwdddddddddddddddddwwwwwwwwwwddSSSSSSsbbbbbsSSssssss.ssddd",
  "GGGGGGGGGGGG..wwwwwwwwwwwwwwwwwwWwwwwwwwwwwww.WWWWWWWWWW.sssssddddddddddddddddddddddddddddddssdddddddddddddddddddddddd",
  "GGGGGGGGGG.....WWwwWwwwwwwwwwwwwwwwwwWWwWWwwwwwwwW.WWWWWW.wwwwdddddddddddwwwwwddddddddddddddddddbbbSSSddddddssssT..ddd",
  "GGGG..GGGGGG..wwW..WWWWWwwwwwwwwwwwwwwWWWWWWwWWWW..WWWWWWW.GwGGdd.sss...wwwwwwwwddwwwwwwdddddd..bbSSSSss..bbbbTT...ddw",
  "..GGGG...GGG.wwWssswwWWwwwwwwwwwwwwwwwwwwwwwwwwww...ss.WWWWGG.GGGG.......wwwwwwwwwwwww......dd..b.SS.S.sssbbbbTTTTdddd",
  ".sss.sssss..wWW..s..wWwss...sss.swwwwwWww...wwww..s......s..GGGGGGGGss....wwww.wwwwwwwwww...wwbbbbSSSSssssbbbbdddddddd",
  "www..ss......WW..ss.swW.ssss..sssww.Www.sssssww........s.s..ss..sss...ss..wwww....wwwwwwWwwWwwww....swwwWWwddwwddddddd",
  "wWWwWWW...sss.s..sssss.w.s.ss.ss.wwww.sss..ss...s.ssss....s...sssss.ssss..Www...s....wwwWWWWWWwwwsssssswwWwddwwwwddddd",
  "wwWwWwWw..s.....ss..ssssss..s..s.www.s.s..sss..........ss.......ss.....ss...ss..s..ss.s..wwwwww.ss..WWWWdwddd.ddwddddd",
  "wwWwwWwWss...sss.ss.sss.sssss..s..ss.ss..sssss....ssss...s.ssss.sss.s.sss.s...s.ss...ss..wwwwwwWwWwwwwwwddddddddwwwddd",
  "WWWwwwwwwwwwwww....s..........sss..s..SSsssss.SS.SSSSSSS...sSSsSSsSSs.....sssss....ss....WwswwwWWwwwdddddddddd..wwwwdd",
  "wwwWWwwWWwwwwwwwww....ssss.ss..sss...sSSsssSsssrrrrooooooossSSsSSSSsss.sssss...ss.ss.wwwwwwWWwdddwdddddddddddd..wwswww",
  "wwwwWWwwwWwwwwwws.wwsss..s...sssss...sS.SSssssSSSsrSSoooSSSsSSSSSSSSssssssss.....wWWwwwwWWwwwwddddddddddddddd....wwwww",
  "s.wwwwww.wwww...w...sss..ss.wwwWwwWwwWSSS..sssssssssssssssssssssssssss......WwwwWWwwWwwWwwwwddd.ddddd....ddd...w..s...",
  "ss..wwww.wwwW...ss.wwWWwwwwwWwwwwwwwWWWssssssssssssssssssssssssss......ss...wwwwwwwwwwws...Wdddd...sss..dddd..s...ssss",
  "s.s.wwww.wwwwWwwwwwwwwwWWwwWwWWWwwwwwwwsssss.........ssssss...sss..ss...s....wwww..swww.sssWdddddddddd.dddddsss...s...",
  "swwwwwwwwwwwwwwwWWWwWwWwwWwwwwwwwwwwwwW......ss...ss.................ss...ss.wwww..wwwwsssswdddddddddddddddd...ssss...",
  "WwWwwwWWWwwWwwwwwwwwwwwwwwws..www.WwwwW.....sss.ssssssss..sssssss.......ssss..wwwsswwwws.ssswsw.ssd.dddddddd.s........"
];

const PALETTE = {
  g: "#3b8744",
  G: "#6ec468",
  t: "#3b8f8c",
  T: "#6cc4bf",
  d: "#9c5630",
  w: "#b88248",
  W: "#e3bc82",
  s: "#838780",
  S: "#bcc4c8",
  b: "#82b5cc",
  r: "#cf542a",
  o: "#f09034",
  y: "#f8d46c",
  // 8 vrstev sloupcového ohně a kouře
  fh: "#fff6c9",
  fy: "#ffd052",
  fo: "#ff8524",
  fr: "#e24b22",
  fd: "#b3381e",
  fk1: "#7e5540",
  fk2: "#627079",
  fk3: "#434f57",
  // Světlušky, oči v lese a lucerna v přístřešku
  ff1: "#d5f56e",
  ff2: "#f6ffb0",
  eye: "#ffe275",
  lan1: "#ffe7a3",
  lan2: "#ffaa44",
  lan3: "#c96d2c"
};

const BASE_RGB = Object.create(null);
for (const [k, hex] of Object.entries(PALETTE)) {
  const clean = hex.replace("#", "");
  BASE_RGB[k] = [
    parseInt(clean.slice(0, 2), 16),
    parseInt(clean.slice(2, 4), 16),
    parseInt(clean.slice(4, 6), 16)
  ];
}
const FIREFLY_LIGHT_RGB = [228, 255, 138];

const LEAF_SWAP = { M: "W", W: "M", "%": "#", "#": "%", "*": "+", ";": "," };

// Sloupcová simulace ohně (3 jazyky), 2x delší kouř a poryvy větru
const FIRE_W = 52;
const FIRE_H = 33;
const FIRE_COL0 = 28;
const FIRE_ROW0 = 0;  // spodní řádek (32) sedí přímo v ohništi
const CENTER_X = 26;  // globální sloupec 54
const FIRE_GLOBAL_COL = FIRE_COL0 + CENTER_X;
const FIRE_GLOBAL_ROW = 29;

// Obdélník pro kliknutí na oheň (rozhoření nezávisle na přesné pozici kliku)
const FIRE_HIT_MIN_COL = 43;
const FIRE_HIT_MAX_COL = 65;
const FIRE_HIT_MIN_ROW = 13;
const FIRE_HIT_MAX_ROW = 33;

// Lucerna zavěšená v pravém přístřešku (znak "|" na r10 s106, tělo "(o)" na r11 s105..107)
const LANTERN_COL = 106;
const LANTERN_ROW = 11;

const STAR_CHARS = "*.,'+";
const STARS = Object.create(null);
for (let r = 0; r <= 6; r++) {
  for (let c = 0; c < COLS; c++) {
    // Vynechat srpek měsíce (r=1..4, c=70..74)
    if (r >= 1 && r <= 4 && c >= 70 && c <= 74) continue;
    const ch = CHARS[r][c];
    const col = COLORS[r][c];
    if ((col === "S" || col === "s") && STAR_CHARS.indexOf(ch) >= 0) {
      const seed = (r * 73 + c * 41) % 97;
      STARS[r + "," + c] = {
        baseCh: ch,
        phase: seed * 0.27,
        speed: 0.45 + (seed % 11) * 0.065,
        glintPhase: seed * 0.53,
        glintSpeed: 0.22 + (seed % 7) * 0.04
      };
    }
  }
}

// Platná místa pro oči v lese: od r13 s43 doleva nahoru (r<=13, c<=41), součet r+c >= 10, uvnitř lesa (g/G)
const EYE_SPOTS = [];
for (let r = 1; r <= 13; r++) {
  for (let c = 1; c <= 41; c++) {
    if (r + c < 10) continue;
    const colL = COLORS[r][c];
    const colM = COLORS[r][c + 1];
    const colR = COLORS[r][c + 2];
    const isForestL = colL === "g" || colL === "G";
    const isForestR = colR === "g" || colR === "G";
    const isForestM = colM === "g" || colM === "G" || CHARS[r][c + 1] === " ";
    if (isForestL && isForestR && isForestM) {
      EYE_SPOTS.push({ r, c });
    }
  }
}

const EYE_STYLES = [
  { name: "klasika", open1: ["o", "o"], blink: ["-", "-"], open2: ["o", "o"], color: "#ffe275" },
  { name: "vykulene", open1: ["O", "O"], blink: ["-", "-"], open2: ["O", "O"], color: "#fff08a" },
  { name: "zvedave", open1: ["o", "O"], blink: ["-", "-"], open2: ["O", "o"], color: "#ffd866" },
  { name: "mrkaci", open1: ["o", "o"], blink: ["o", "-"], open2: ["o", "o"], color: "#ffe275" },
  { name: "silhave", open1: [">", "<"], blink: ["-", "-"], open2: ["o", "o"], color: "#ffe074" }
];

const SCARED_EYES = [
  [">", "<"],
  ["O", "O"]
];
const SCARED_DURATION = 0.90;

function blendColorToward(cls, targetRgb, amount) {
  const rgb = BASE_RGB[cls];
  if (!rgb) return PALETTE[cls] || PALETTE.s;
  const t = Math.max(0, Math.min(0.70, amount));
  const r = Math.min(255, Math.round(rgb[0] + (targetRgb[0] - rgb[0]) * t));
  const g = Math.min(255, Math.round(rgb[1] + (targetRgb[1] - rgb[1]) * t));
  const b = Math.min(255, Math.round(rgb[2] + (targetRgb[2] - rgb[2]) * t));
  return "rgb(" + r + "," + g + "," + b + ")";
}

function blendWarmColor(cls, warmAmount) {
  const rgb = BASE_RGB[cls];
  if (!rgb) return PALETTE[cls] || PALETTE.s;
  const t = Math.max(-0.22, Math.min(0.62, warmAmount));
  let r, g, b;
  if (t >= 0) {
    r = Math.min(255, Math.round(rgb[0] + (255 - rgb[0]) * t * 0.96));
    g = Math.min(255, Math.round(rgb[1] + (186 - rgb[1]) * t * 0.68));
    b = Math.max(0, Math.round(rgb[2] + (76 - rgb[2]) * t * 0.45));
  } else {
    const factor = 1 + t;
    r = Math.round(rgb[0] * factor);
    g = Math.round(rgb[1] * factor);
    b = Math.round(rgb[2] * factor);
  }
  return "rgb(" + r + "," + g + "," + b + ")";
}

export function createNight404Scene() {
  const stageEl = document.getElementById("night-404-stage");
  const frameEl = document.getElementById("night-404-frame");
  const canvas = document.getElementById("night-404-canvas");
  const panHintEl = document.getElementById("night-404-pan-hint");
  if (!stageEl || !frameEl || !canvas) return null;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  let heat = new Float32Array(FIRE_W * FIRE_H);
  let nextHeat = new Float32Array(FIRE_W * FIRE_H);
  const sparks = [];
  const leafPuffs = [];

  let currentWind = 0;
  let currentAvgHeat = 0.55;
  let simTime = 0;
  let windPhase = 0;

  let gustTarget = 0.25;
  let gustTimer = 2.4;
  let gustIsStrong = false;

  let lightTarget = 1.0;
  let lightIntensity = 1.0;
  let lightTimer = 0.9;
  let pokeBoost = 0;

  let lastLanternFlicker = 0.9;
  let lastLanternSway = 0;

  // Světlušky po celé scéně
  const FIREFLY_COUNT = 9;
  const fireflies = [];
  for (let i = 0; i < FIREFLY_COUNT; i++) {
    const homeC = 4 + Math.random() * (COLS - 8);
    const homeR = 4 + Math.random() * (ROWS - 8);
    fireflies.push({
      homeC,
      homeR,
      driftC: (Math.random() - 0.5) * 1.4,
      driftR: (Math.random() - 0.5) * 0.7,
      c: homeC,
      r: homeR,
      vx: 0,
      vy: 0,
      phaseX: Math.random() * Math.PI * 2,
      phaseY: Math.random() * Math.PI * 2,
      speedX: 0.85 + Math.random() * 0.55,
      speedY: 1.0 + Math.random() * 0.65,
      blinkPhase: Math.random() * Math.PI * 2,
      blinkSpeed: 1.15 + Math.random() * 0.85,
      ampC: 4.0 + Math.random() * 4.5,
      ampR: 1.8 + Math.random() * 2.2,
      glow: 0
    });
  }

  // Oči v lese
  let lastEyeStyleIdx = -1;
  let eyeState = {
    phase: "hidden", // hidden | in | open1 | blink | open2 | out | scared
    timer: 5.0 + Math.random() * 6.0,
    spot: EYE_SPOTS[0] || { r: 8, c: 12 },
    style: EYE_STYLES[0],
    scaredChars: [">", "<"],
    scaredElapsed: 0,
    scaredGlow: 0,
    alpha: 0,
    shakePhase: 0
  };

  function triggerEyesNow() {
    if (!EYE_SPOTS.length) return;
    const nextSpot = EYE_SPOTS[Math.floor(Math.random() * EYE_SPOTS.length)];
    let idx = Math.floor(Math.random() * EYE_STYLES.length);
    if (idx === lastEyeStyleIdx) idx = (idx + 1) % EYE_STYLES.length;
    lastEyeStyleIdx = idx;
    eyeState = {
      phase: "in",
      timer: 0.42,
      spot: nextSpot,
      style: EYE_STYLES[idx],
      scaredChars: SCARED_EYES[Math.floor(Math.random() * SCARED_EYES.length)],
      scaredElapsed: 0,
      scaredGlow: 0,
      alpha: 0,
      shakePhase: 0
    };
  }

  function spawnNormalFireSpark() {
    if (sparks.length >= 48) sparks.shift();
    sparks.push({
      col: FIRE_GLOBAL_COL + (Math.random() - 0.5) * 10,
      row: FIRE_ROW0 + FIRE_H - 4 - Math.random() * 6,
      vy: -(0.32 + Math.random() * 0.58),
      vxJitter: (Math.random() - 0.5) * 0.28,
      life: 1.0,
      decay: 0.018 + Math.random() * 0.026,
      warmBias: Math.random()
    });
  }

  // Rozměry a mobilní pan do stran
  let frameW = 1024;
  let frameH = 576;
  let cellW = frameW / COLS;
  let cellH = frameH / ROWS;
  let lastFireTick = 0;
  let lastDrawTick = 0;
  let warmedUp = false;

  let canPan = false;
  let panX = 0;
  let panMinX = 0;
  let panMaxX = 0;
  let panVelocity = 0;
  let hasUserPanned = false;

  let activePointerId = null;
  let dragStartX = 0;
  let dragStartY = 0;
  let dragStartPanX = 0;
  let lastPointerX = 0;
  let lastPointerTime = 0;
  let pointerMovedDist = 0;

  function applyPanTransform() {
    if (!canPan) {
      frameEl.style.transform = "";
      return;
    }
    panX = Math.max(panMinX, Math.min(panMaxX, panX));
    frameEl.style.transform = "translate3d(" + panX.toFixed(1) + "px, 0, 0)";
  }

  function syncHeaderHeightVar() {
    const headerWrap = document.querySelector('[data-component="header"]');
    if (!headerWrap) return;
    const h = headerWrap.getBoundingClientRect().height;
    if (h > 20) {
      document.documentElement.style.setProperty("--night-404-header-h", Math.round(h) + "px");
    }
  }

  function resize() {
    syncHeaderHeightVar();
    const rect = stageEl.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const prevCanPan = canPan;
    const prevRatio = canPan && (panMaxX - panMinX) !== 0
      ? (panX - panMinX) / (panMaxX - panMinX)
      : 0.5;

    const availW = rect.width;
    const availH = rect.height;

    if (availW / availH < 1.15) {
      // Na mobilu fitnout na zbývající výšku pod headerem bez scrollu, zpočátku vycentrované na oheň + pan do stran
      frameH = Math.max(240, availH - 8);
      frameW = frameH * SCENE_ASPECT;
      const overflowX = Math.max(0, (frameW - availW) / 2);
      canPan = overflowX > 8;
      panMinX = -overflowX;
      panMaxX = overflowX;
      stageEl.classList.toggle("can-pan", canPan);

      if (prevCanPan && hasUserPanned && canPan) {
        panX = panMinX + prevRatio * (panMaxX - panMinX);
      } else {
        panX = (0.5 - FIRE_GLOBAL_COL / COLS) * frameW;
      }
      panHintEl?.classList.toggle("is-visible", canPan && !hasUserPanned);
    } else {
      canPan = false;
      panMinX = 0;
      panMaxX = 0;
      panX = 0;
      panVelocity = 0;
      stageEl.classList.remove("can-pan", "is-panning");
      panHintEl?.classList.remove("is-visible");

      const padX = Math.min(24, availW * 0.02);
      const padY = Math.min(10, availH * 0.015);
      const w = Math.max(240, availW - padX * 2);
      const h = Math.max(180, availH - padY * 2);
      if (w / h > SCENE_ASPECT) {
        frameH = h;
        frameW = frameH * SCENE_ASPECT;
      } else {
        frameW = w;
        frameH = frameW / SCENE_ASPECT;
      }
    }

    frameEl.style.width = Math.round(frameW) + "px";
    frameEl.style.height = Math.round(frameH) + "px";
    applyPanTransform();

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(frameW * dpr));
    canvas.height = Math.max(1, Math.round(frameH * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cellW = frameW / COLS;
    cellH = frameH / ROWS;
  }

  function clientToCell(clientX, clientY) {
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const c = ((clientX - rect.left) / rect.width) * COLS;
    const r = ((clientY - rect.top) / rect.height) * ROWS;
    return { c, r };
  }

  function isInsideFireRect(cell) {
    if (!cell) return false;
    return (
      cell.c >= FIRE_HIT_MIN_COL &&
      cell.c <= FIRE_HIT_MAX_COL &&
      cell.r >= FIRE_HIT_MIN_ROW &&
      cell.r <= FIRE_HIT_MAX_ROW
    );
  }

  function isInsideEyesHitbox(cell) {
    if (!cell) return false;
    if (eyeState.alpha <= 0.25 || eyeState.phase === "hidden" || eyeState.phase === "scared") return false;
    return (
      Math.abs(cell.c - (eyeState.spot.c + 1)) <= 3.6 &&
      Math.abs(cell.r - eyeState.spot.r) <= 2.3
    );
  }

  function stokeFire() {
    pokeBoost = Math.min(1.4, pokeBoost + 0.92);
    lightTarget = 1.48;
    lightTimer = 0.85;

    const extraSparks = 4 + Math.floor(Math.random() * 4);
    for (let i = 0; i < extraSparks; i++) {
      spawnNormalFireSpark();
    }
  }

  function scareEyes() {
    eyeState.phase = "scared";
    eyeState.timer = SCARED_DURATION;
    eyeState.scaredElapsed = 0;
    eyeState.scaredGlow = 0;
    eyeState.alpha = 1;
    eyeState.shakePhase = 0;
    eyeState.scaredChars = SCARED_EYES[Math.floor(Math.random() * SCARED_EYES.length)];

    const leafChars = ["*", ",", "'", ";", "+", "`"];
    const count = 6 + Math.floor(Math.random() * 4);
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 0.35 + Math.random() * 0.75;
      leafPuffs.push({
        col: eyeState.spot.c + 1 + (Math.random() - 0.5) * 2.2,
        row: eyeState.spot.r + (Math.random() - 0.5) * 0.8,
        vx: Math.cos(angle) * speed * 1.4,
        vy: Math.sin(angle) * speed * 0.55 - 0.22,
        ch: leafChars[Math.floor(Math.random() * leafChars.length)],
        cls: Math.random() < 0.5 ? "G" : "g",
        life: 1.0,
        decay: 0.045 + Math.random() * 0.035
      });
    }
  }

  function isNight404Interactive() {
    if (!document.body.classList.contains("night-mode-active")) return false;
    if (document.body.classList.contains("menu-open") || document.body.classList.contains("menu-closing")) return false;
    return true;
  }

  function onPointerDown(e) {
    if (!isNight404Interactive()) return;
    if (e.button !== 0 && e.pointerType === "mouse") return;
    activePointerId = e.pointerId;
    dragStartX = e.clientX;
    dragStartY = e.clientY;
    dragStartPanX = panX;
    lastPointerX = e.clientX;
    lastPointerTime = performance.now();
    pointerMovedDist = 0;
    panVelocity = 0;
    if (canPan) {
      stageEl.classList.add("is-panning");
      try { stageEl.setPointerCapture(e.pointerId); } catch {}
    }
  }

  function onPointerMove(e) {
    if (!isNight404Interactive()) return;
    const now = performance.now();
    const dtMs = Math.max(8, now - lastPointerTime);
    const dx = e.clientX - lastPointerX;

    if (activePointerId === e.pointerId && canPan) {
      const totalDx = e.clientX - dragStartX;
      const totalDy = e.clientY - dragStartY;
      pointerMovedDist = Math.hypot(totalDx, totalDy);
      if (pointerMovedDist > 6) {
        hasUserPanned = true;
        panHintEl?.classList.remove("is-visible");
      }
      panX = dragStartPanX + totalDx;
      panVelocity = (dx / dtMs) * 16;
      applyPanTransform();
    }

    if (e.pointerType === "mouse") {
      const cell = clientToCell(e.clientX, e.clientY);
      if (!canPan) {
        const hoverInteractive = isInsideFireRect(cell) || isInsideEyesHitbox(cell);
        stageEl.style.cursor = hoverInteractive ? "pointer" : "";
      }
      if (cell) {
        for (const ff of fireflies) {
          const dist = Math.hypot(ff.c - cell.c, (ff.r - cell.r) * 1.8);
          if (dist < 6.5 && dist > 0.1) {
            ff.vx += ((ff.c - cell.c) / dist) * 0.45;
            ff.vy += ((ff.r - cell.r) / dist) * 0.26;
          }
        }
      }
    }

    lastPointerX = e.clientX;
    lastPointerTime = now;
  }

  function onPointerEnd(e) {
    if (activePointerId !== e.pointerId) return;
    const wasTap = pointerMovedDist < 8;
    if (canPan) {
      stageEl.classList.remove("is-panning");
      try { stageEl.releasePointerCapture(e.pointerId); } catch {}
    }
    activePointerId = null;

    if (wasTap && isNight404Interactive()) {
      const cell = clientToCell(e.clientX, e.clientY);
      if (isInsideEyesHitbox(cell)) {
        scareEyes();
      } else if (isInsideFireRect(cell)) {
        stokeFire();
      }
    }
  }

  stageEl.addEventListener("pointerdown", onPointerDown);
  stageEl.addEventListener("pointermove", onPointerMove);
  stageEl.addEventListener("pointerup", onPointerEnd);
  stageEl.addEventListener("pointercancel", onPointerEnd);

  function pickNextGust() {
    const roll = Math.random();
    if (roll < 0.30) {
      gustTarget = (Math.random() - 0.5) * 0.45;
      gustTimer = 2.2 + Math.random() * 3.2;
      gustIsStrong = false;
    } else if (roll < 0.68) {
      const dir = Math.random() < 0.5 ? -1 : 1;
      gustTarget = dir * (0.70 + Math.random() * 0.65);
      gustTimer = 1.8 + Math.random() * 2.6;
      gustIsStrong = false;
    } else {
      const dir = Math.random() < 0.5 ? -1 : 1;
      gustTarget = dir * (1.45 + Math.random() * 0.75);
      gustTimer = 1.1 + Math.random() * 1.4;
      gustIsStrong = true;
    }
  }

  function stepEyes(dtSec) {
    for (let i = leafPuffs.length - 1; i >= 0; i--) {
      const lp = leafPuffs[i];
      lp.col += lp.vx;
      lp.row += lp.vy;
      lp.vy += 0.035;
      lp.vx *= 0.94;
      lp.life -= lp.decay;
      if (lp.life <= 0) leafPuffs.splice(i, 1);
    }

    eyeState.timer -= dtSec;
    if (eyeState.phase === "hidden") {
      eyeState.alpha = 0;
      eyeState.scaredGlow = 0;
      if (eyeState.timer <= 0) {
        triggerEyesNow();
      }
    } else if (eyeState.phase === "in") {
      eyeState.alpha = Math.min(1, 1 - eyeState.timer / 0.42);
      if (eyeState.timer <= 0) {
        eyeState.phase = "open1";
        eyeState.timer = 1.25 + Math.random() * 0.9;
        eyeState.alpha = 1;
      }
    } else if (eyeState.phase === "open1") {
      eyeState.alpha = 1;
      if (eyeState.timer <= 0) {
        eyeState.phase = "blink";
        eyeState.timer = 0.18;
      }
    } else if (eyeState.phase === "blink") {
      eyeState.alpha = 0.88;
      if (eyeState.timer <= 0) {
        eyeState.phase = "open2";
        eyeState.timer = 1.05 + Math.random() * 0.8;
      }
    } else if (eyeState.phase === "open2") {
      eyeState.alpha = 1;
      if (eyeState.timer <= 0) {
        eyeState.phase = "out";
        eyeState.timer = 0.55;
      }
    } else if (eyeState.phase === "out") {
      eyeState.alpha = Math.max(0, eyeState.timer / 0.55);
      if (eyeState.timer <= 0) {
        eyeState.phase = "hidden";
        eyeState.timer = 12 + Math.random() * 12;
        eyeState.alpha = 0;
      }
    } else if (eyeState.phase === "scared") {
      eyeState.scaredElapsed += dtSec;
      eyeState.shakePhase += dtSec * 44;
      const p = Math.max(0, Math.min(1, eyeState.scaredElapsed / SCARED_DURATION));
      // Plynulé zesílení světla (0 -> 1 -> 0) a pozvolné zhasnutí očí na konci
      eyeState.scaredGlow = Math.sin(p * Math.PI);
      if (p <= 0.62) {
        eyeState.alpha = 1;
      } else {
        const fadeT = (p - 0.62) / 0.38;
        eyeState.alpha = Math.max(0, 1 - fadeT * fadeT * (3 - 2 * fadeT));
      }
      if (eyeState.timer <= 0) {
        eyeState.phase = "hidden";
        eyeState.timer = 4.5 + Math.random() * 4.0;
        eyeState.scaredGlow = 0;
        eyeState.alpha = 0;
      }
    }
  }

  function stepFireflies(dtSec) {
    for (const ff of fireflies) {
      ff.homeC += ff.driftC * dtSec;
      ff.homeR += ff.driftR * dtSec;
      if (ff.homeC < 4 || ff.homeC > COLS - 5) {
        ff.driftC *= -1;
        ff.homeC = Math.max(4, Math.min(COLS - 5, ff.homeC));
      }
      if (ff.homeR < 3 || ff.homeR > ROWS - 4) {
        ff.driftR *= -1;
        ff.homeR = Math.max(3, Math.min(ROWS - 4, ff.homeR));
      }

      const targetC = Math.max(2, Math.min(COLS - 3, ff.homeC + Math.sin(simTime * ff.speedX + ff.phaseX) * ff.ampC));
      const targetR = Math.max(2, Math.min(ROWS - 3, ff.homeR + Math.cos(simTime * ff.speedY + ff.phaseY) * ff.ampR));
      ff.vx = (ff.vx + (targetC - ff.c) * 1.25 * dtSec) * Math.exp(-dtSec * 2.4);
      ff.vy = (ff.vy + (targetR - ff.r) * 1.25 * dtSec) * Math.exp(-dtSec * 2.4);
      ff.c = Math.max(2, Math.min(COLS - 3, ff.c + ff.vx));
      ff.r = Math.max(2, Math.min(ROWS - 3, ff.r + ff.vy));
    }
  }

  function stepFire(dtSec) {
    simTime += dtSec;

    gustTimer -= dtSec;
    if (gustTimer <= 0) pickNextGust();

    const liveTargetW = gustTarget + 0.18 * Math.sin(simTime * 2.1);
    const windLerp = gustIsStrong ? 0.24 : 0.13;
    currentWind += (liveTargetW - currentWind) * windLerp;
    windPhase += dtSec * (1.2 + Math.abs(currentWind) * 2.4);

    pokeBoost = Math.max(0, pokeBoost - dtSec * 0.34);

    lightTimer -= dtSec;
    if (lightTimer <= 0) {
      const roll = Math.random();
      if (roll < 0.25) {
        lightTarget = 1.20 + Math.random() * 0.22;
        lightTimer = 0.45 + Math.random() * 0.75;
      } else if (roll < 0.55) {
        lightTarget = 0.68 + Math.random() * 0.16;
        lightTimer = 0.60 + Math.random() * 1.10;
      } else {
        lightTarget = 0.90 + Math.random() * 0.24;
        lightTimer = 0.55 + Math.random() * 0.95;
      }
    }
    const effectiveTarget = lightTarget + pokeBoost * 0.62;
    lightIntensity += (effectiveTarget - lightIntensity) * 0.20;

    const bottomOffset = (FIRE_H - 1) * FIRE_W;
    const p1 = CENTER_X - 2.9 + 0.95 * Math.sin(simTime * 2.4);
    const p2 = CENTER_X + 0.1 + 0.85 * Math.sin(simTime * 1.8 + 1.2);
    const p3 = CENTER_X + 2.9 + 0.95 * Math.sin(simTime * 2.7 + 2.5);

    const pulseScale = 0.88 + 0.20 * (lightIntensity - 0.85) + pokeBoost * 0.32;
    const amp1 = (0.78 + 0.24 * Math.sin(simTime * 3.1 + 0.4)) * pulseScale;
    const amp2 = (0.86 + 0.18 * Math.sin(simTime * 2.5 + 2.1)) * pulseScale;
    const amp3 = (0.76 + 0.24 * Math.sin(simTime * 3.5 + 4.0)) * pulseScale;

    for (let x = 0; x < FIRE_W; x++) {
      const wSpread = 1 + pokeBoost * 0.30;
      const d1 = (x - p1) / (2.2 * wSpread);
      const d2 = (x - p2) / (2.3 * wSpread);
      const d3 = (x - p3) / (2.2 * wSpread);
      const plume = Math.max(
        amp1 * Math.exp(-d1 * d1),
        amp2 * Math.exp(-d2 * d2),
        amp3 * Math.exp(-d3 * d3)
      );
      const baseDist = Math.abs(x - CENTER_X);
      const flatBed = baseDist <= (4.2 + pokeBoost * 1.1)
        ? Math.min(1.0, 0.72 + pokeBoost * 0.26 + 0.18 * Math.random())
        : 0;
      const combined = Math.max(plume * (0.82 + 0.22 * Math.random()), flatBed);
      heat[bottomOffset + x] = combined > 0.20 ? Math.min(1.0, combined) : 0;
    }

    const hotCoolFactor = 1 - Math.min(0.56, pokeBoost * 0.44);
    const midCoolFactor = 1 - Math.min(0.46, pokeBoost * 0.35);

    let heatSum = 0;
    for (let y = 0; y < FIRE_H - 1; y++) {
      const heightFrac = 1.0 - (y / (FIRE_H - 1));
      const wave = 0.40 * Math.sin(y * 0.45 - simTime * 4.4);
      const windShift = currentWind * (0.18 + 0.72 * heightFrac) + wave * (0.25 + 0.70 * heightFrac);

      for (let x = 0; x < FIRE_W; x++) {
        const jitter = (Math.random() - 0.5) * 0.65;
        const srcX = x - windShift + jitter;
        const x0 = Math.floor(srcX);
        const x1 = x0 + 1;
        const frac = srcX - x0;

        const rowBelow = (y + 1) * FIRE_W;
        const h0 = (x0 >= 0 && x0 < FIRE_W) ? heat[rowBelow + x0] : 0;
        const h1 = (x1 >= 0 && x1 < FIRE_W) ? heat[rowBelow + x1] : 0;
        let below = h0 * (1 - frac) + h1 * frac;

        if (below <= 0.28 && x0 > 0 && x1 < FIRE_W - 1) {
          const hL = heat[rowBelow + x0 - 1];
          const hR = heat[rowBelow + x1 + 1];
          below = 0.14 * hL + 0.72 * below + 0.14 * hR;
        }

        const axisX = CENTER_X + currentWind * heightFrac * 7.5 + wave * 1.5;
        const distFromAxis = Math.abs(x - axisX);
        const channelHalfW = 4.6 + heightFrac * 4.2 + pokeBoost * 1.7;
        const outside = Math.max(0, distFromAxis - channelHalfW);
        const channelPenalty = 0.026 * outside;

        let cool;
        if (below > 0.74) {
          cool = (0.072 + Math.random() * 0.048) * hotCoolFactor + channelPenalty;
        } else if (below > 0.27) {
          cool = (0.036 + Math.random() * 0.046) * midCoolFactor + channelPenalty;
        } else {
          cool = 0.0048 + Math.random() * 0.0068 + channelPenalty * 0.24;
        }

        const val = Math.max(0, below - cool);
        nextHeat[y * FIRE_W + x] = val;
        if (y > FIRE_H - 13) heatSum += val;
      }
    }

    const tmp = heat;
    heat = nextHeat;
    nextHeat = tmp;
    currentAvgHeat = Math.min(1, heatSum / (FIRE_W * 3.8));

    const burstCount = (lightIntensity > 1.12 || gustIsStrong || pokeBoost > 0.25) ? 3 : 2;
    for (let b = 0; b < burstCount; b++) {
      if (sparks.length < 44 && Math.random() < (0.72 + pokeBoost * 0.12)) {
        spawnNormalFireSpark();
      }
    }
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.row += sp.vy;
      sp.col += currentWind * 0.68 + sp.vxJitter + (Math.random() - 0.5) * 0.45;
      sp.life -= sp.decay;
      if (sp.life <= 0 || sp.row < 0 || sp.col < 2 || sp.col >= COLS - 2) {
        sparks.splice(i, 1);
      }
    }

    stepFireflies(dtSec);
    stepEyes(dtSec);
  }

  function heatToCell(hVal, r, c) {
    const b = pokeBoost;
    const thWhite = 0.84 - b * 0.08;
    const thYellow = 0.70 - b * 0.09;
    const thOrange = 0.52 - b * 0.08;
    const n = ((r * 31 + c * 17 + Math.floor(simTime * 11)) % 7 + 7) % 7;
    if (hVal >= thWhite) return { ch: ["@", "$", "#", "@", "$", "W", "#"][n], cls: "fh" };
    if (hVal >= thYellow) return { ch: ["$", "%", "&", "#", "$", "(", ")"][n], cls: "fy" };
    if (hVal >= thOrange) return { ch: ["%", "&", "(", ")", "#", "*", "%"][n], cls: "fo" };
    if (hVal >= 0.36) return { ch: ["(", ")", "*", "~", "^", "%", "#"][n], cls: "fr" };
    if (hVal >= 0.27) return { ch: ["~", "^", "*", "(", ")", ",", ";"][n], cls: "fd" };
    if (hVal >= 0.19) return { ch: ["~", "^", "'", ",", "~", "(", ")"][n], cls: "fk1" };
    if (hVal >= 0.11) return { ch: ["(", ")", "~", ":", ";", "(", "~"][n], cls: "fk2" };
    return { ch: [".", ":", "'", String.fromCharCode(96), ",", ".", ":"][n], cls: "fk3" };
  }

  function render(nowMs) {
    ctx.clearRect(0, 0, frameW, frameH);

    const tSec = nowMs * 0.001;
    const fontSize = Math.max(6, cellH * 0.90);
    ctx.font = "600 " + fontSize.toFixed(2) + "px 'ROJ ASCII Mono', Consolas, 'Cascadia Mono', ui-monospace, 'SF Mono', 'Roboto Mono', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    // Jemná záře pod lucernou vpravo (r=11, c=106)
    const lanternFlicker = 0.86 + 0.14 * Math.sin(tSec * 5.2) + 0.06 * Math.sin(tSec * 11.7);
    const lanternSway = Math.sin(tSec * 1.45) * 1.2 + currentWind * 0.9;
    lastLanternFlicker = lanternFlicker;
    lastLanternSway = lanternSway;

    const lx = (LANTERN_COL + 0.5) * cellW + lanternSway;
    const ly = (LANTERN_ROW + 0.5) * cellH;
    const lr = cellW * 12;
    const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, lr);
    lg.addColorStop(0, "rgba(255, 198, 95, " + (0.22 * lanternFlicker).toFixed(3) + ")");
    lg.addColorStop(0.45, "rgba(255, 146, 52, " + (0.09 * lanternFlicker).toFixed(3) + ")");
    lg.addColorStop(1, "rgba(255, 146, 52, 0)");
    ctx.fillStyle = lg;
    ctx.beginPath();
    ctx.arc(lx, ly, lr, 0, Math.PI * 2);
    ctx.fill();

    // Plynulá teplá záře za očima v lese
    if (eyeState.alpha > 0.02) {
      const boost = eyeState.phase === "scared" ? eyeState.scaredGlow : 0;
      const ex = (eyeState.spot.c + 1.5) * cellW;
      const ey = (eyeState.spot.r + 0.5) * cellH;
      const er = cellW * (6.2 + boost * 3.8);
      const aCore = Math.min(0.62, (0.36 + boost * 0.26) * eyeState.alpha);
      const aMid = Math.min(0.28, (0.15 + boost * 0.13) * eyeState.alpha);
      const eg = ctx.createRadialGradient(ex, ey, 0, ex, ey, er);
      eg.addColorStop(0, "rgba(255, 224, 112, " + aCore.toFixed(3) + ")");
      eg.addColorStop(0.45, "rgba(255, 186, 62, " + aMid.toFixed(3) + ")");
      eg.addColorStop(1, "rgba(255, 186, 62, 0)");
      ctx.fillStyle = eg;
      ctx.beginPath();
      ctx.arc(ex, ey, er, 0, Math.PI * 2);
      ctx.fill();
    }

    // Malinká světýlka svítících světlušek na pozadí
    const activeFireflies = [];
    const fireflyMap = Object.create(null);
    for (const ff of fireflies) {
      const glow = Math.pow(0.5 + 0.5 * Math.sin(tSec * ff.blinkSpeed + ff.blinkPhase), 1.9);
      ff.glow = glow;
      if (glow < 0.14) continue;
      activeFireflies.push(ff);

      const ffx = (ff.c + 0.5) * cellW;
      const ffy = (ff.r + 0.5) * cellH;
      const ffr = cellW * (3.6 + glow * 2.2);
      const ffg = ctx.createRadialGradient(ffx, ffy, 0, ffx, ffy, ffr);
      ffg.addColorStop(0, "rgba(226, 255, 132, " + (0.24 * glow).toFixed(3) + ")");
      ffg.addColorStop(0.5, "rgba(195, 238, 92, " + (0.09 * glow).toFixed(3) + ")");
      ffg.addColorStop(1, "rgba(195, 238, 92, 0)");
      ctx.fillStyle = ffg;
      ctx.beginPath();
      ctx.arc(ffx, ffy, ffr, 0, Math.PI * 2);
      ctx.fill();

      const fr = Math.round(ff.r);
      const fc = Math.round(ff.c);
      if (fr >= 0 && fr < ROWS && fc >= 0 && fc < COLS) {
        fireflyMap[fr + "," + fc] = {
          ch: glow > 0.72 ? "*" : (glow > 0.42 ? "+" : "."),
          cls: glow > 0.68 ? "ff2" : "ff1",
          alpha: Math.min(1, glow * 1.15)
        };
      }
    }

    const leafPuffMap = Object.create(null);
    for (const lp of leafPuffs) {
      const lrIdx = Math.round(lp.row);
      const lcIdx = Math.round(lp.col);
      if (lrIdx >= 0 && lrIdx < ROWS && lcIdx >= 0 && lcIdx < COLS) {
        leafPuffMap[lrIdx + "," + lcIdx] = lp;
      }
    }

    const sparkMap = Object.create(null);
    for (let i = 0; i < sparks.length; i++) {
      const sp = sparks[i];
      const sr = Math.round(sp.row);
      const sc = Math.round(sp.col);
      if (sr >= 0 && sr < ROWS && sc >= 0 && sc < COLS) {
        const ch = sp.life > 0.62 ? "*" : (sp.life > 0.30 ? "'" : ".");
        let cls;
        if (sp.life > 0.84 && sp.warmBias > 0.65) cls = "fy";
        else if (sp.life > 0.48) cls = "fo";
        else if (sp.life > 0.20) cls = "fr";
        else cls = "fd";
        sparkMap[sr + "," + sc] = { ch, cls, bright: sp.life > 0.45 };
      }
    }

    const windMag = Math.abs(currentWind);
    const fireDelta = (lightIntensity - 0.92) + pokeBoost * 0.55;
    const glowRadius = 30 + pokeBoost * 12;

    let lastColor = "";
    let lastShadow = -1;
    let lastAlpha = 1.0;

    for (let r = 0; r < ROWS; r++) {
      const baseChars = CHARS[r];
      const baseColors = COLORS[r];
      const fy = r - FIRE_ROW0;
      const inFireY = (fy >= 0 && fy < FIRE_H - 1);
      const py = (r + 0.5) * cellH;

      for (let c = 0; c < COLS; c++) {
        let ch = baseChars[c] || " ";
        let cls = baseColors[c] || ".";
        let alpha = 1.0;
        let starGlint = false;
        let drawOffsetX = 0;
        let customColor = "";
        let customShadow = -1;

        // Jemný pohyb a šustění zeleného lesa vlevo nahoře svázaný s větrem
        if (r <= 17 && c <= 52 && (cls === "g" || cls === "G") && ch !== " ") {
          const canopyHeight = 1.0 - (r / 18.0);
          const branchWave = Math.sin(tSec * 2.0 + c * 0.34 + r * 0.55);
          drawOffsetX = (currentWind * 1.9 + branchWave * (0.35 + windMag * 0.55)) * canopyHeight;

          if (windMag > 0.52) {
            const rustleWave = Math.sin(c * 0.28 - r * 0.22 - windPhase * 1.35);
            if (rustleWave > 0.82 && ((r * 17 + c * 31) % 3 === 0)) {
              if (LEAF_SWAP[ch]) ch = LEAF_SWAP[ch];
              if (windMag > 0.95) cls = (cls === "g") ? "G" : "g";
            }
          }
        }

        // Jemné poblikávání hvězd na horní obloze
        if (r <= 6) {
          const st = STARS[r + "," + c];
          if (st) {
            const wave = 0.5 + 0.5 * Math.sin(tSec * st.speed + st.phase);
            const glint = Math.pow(0.5 + 0.5 * Math.sin(tSec * st.glintSpeed + st.glintPhase), 10);
            alpha = 0.42 + 0.58 * wave;
            if (glint > 0.72) {
              alpha = 1.0;
              starGlint = true;
              if (st.baseCh === ".") ch = "+";
              else if (st.baseCh === "*") ch = (glint > 0.88 ? "+" : "*");
            }
          }
        }

        // Lucerna v pravém přístřešku ("|" na r=10, c=106; "(o)" na r=11, c=105..107)
        if (r === LANTERN_ROW - 1 && c === LANTERN_COL) {
          ch = "|";
          cls = "lan3";
          drawOffsetX = lanternSway * 0.5;
        } else if (r === LANTERN_ROW && c === LANTERN_COL - 1) {
          ch = "(";
          cls = "lan3";
          drawOffsetX = lanternSway;
        } else if (r === LANTERN_ROW && c === LANTERN_COL) {
          ch = lanternFlicker > 0.92 ? "*" : "o";
          cls = lanternFlicker > 0.92 ? "lan1" : "lan2";
          drawOffsetX = lanternSway;
          customShadow = 2;
        } else if (r === LANTERN_ROW && c === LANTERN_COL + 1) {
          ch = ")";
          cls = "lan3";
          drawOffsetX = lanternSway;
        } else if (r >= LANTERN_ROW - 4 && r <= LANTERN_ROW + 5 && c >= LANTERN_COL - 9 && c <= LANTERN_COL + 8 && ch !== " " && cls !== ".") {
          const ld = Math.hypot((c - LANTERN_COL) * 0.75, (r - LANTERN_ROW) * 1.45);
          if (ld < 6.8) {
            const lp = (1 - ld / 6.8) * 0.36 * lanternFlicker;
            customColor = blendWarmColor(cls, lp);
          }
        }

        // Dynamické odlesky ohně na okolí (lavičky, dřevo, kameny, okraj lesa)
        if (ch !== " " && cls !== "." && r >= 10 && !customColor) {
          const distFire = Math.hypot((c - FIRE_GLOBAL_COL) * 0.65, (r - FIRE_GLOBAL_ROW) * 1.45);
          if (distFire < glowRadius && (cls === "w" || cls === "W" || cls === "d" || cls === "s" || cls === "S" || cls === "g" || cls === "G")) {
            const prox = Math.pow(1 - distFire / glowRadius, 1.38);
            const warmShift = fireDelta * prox * 0.92;
            if (Math.abs(warmShift) > 0.025) {
              customColor = blendWarmColor(cls, warmShift);
            }
          }
        }

        // Osvětlení okolních znaků malým světlem světlušek
        if (activeFireflies.length > 0 && ch !== " " && cls !== ".") {
          let bestLight = 0;
          for (let fi = 0; fi < activeFireflies.length; fi++) {
            const ff = activeFireflies[fi];
            const dC = c - ff.c;
            if (dC < -5.5 || dC > 5.5) continue;
            const dR = (r - ff.r) * 1.7;
            if (dR < -5.5 || dR > 5.5) continue;
            const d = Math.hypot(dC, dR);
            if (d < 5.0) {
              const amt = (1 - d / 5.0) * ff.glow * 0.58;
              if (amt > bestLight) bestLight = amt;
            }
          }
          if (bestLight > 0.04) {
            customColor = blendColorToward(cls, FIREFLY_LIGHT_RGB, bestLight);
          }
        }

        // Oči v temném lese (5 variant + rychlé mrkání a zatřesení při leknutí)
        if (eyeState.alpha > 0.02 && r === eyeState.spot.r) {
          if (c === eyeState.spot.c || c === eyeState.spot.c + 2) {
            const isLeft = c === eyeState.spot.c;
            let pair;
            if (eyeState.phase === "scared") {
              const rapidBlinkClosed = Math.floor(eyeState.scaredElapsed / 0.11) % 2 === 1;
              pair = rapidBlinkClosed ? ["-", "-"] : eyeState.scaredChars;
            } else if (eyeState.phase === "blink") {
              pair = eyeState.style.blink;
            } else if (eyeState.phase === "open2") {
              pair = eyeState.style.open2;
            } else {
              pair = eyeState.style.open1;
            }
            ch = isLeft ? pair[0] : pair[1];
            cls = "eye";
            alpha = eyeState.alpha;
            drawOffsetX = eyeState.phase === "scared" ? Math.sin(eyeState.shakePhase) * 2.2 : 0;
            customColor = eyeState.phase === "scared" ? "#fff4a3" : eyeState.style.color;
            customShadow = 5;
          }
        }

        // Rozlétající se lístky při vyplašení očí
        const lpCell = leafPuffMap[r + "," + c];
        if (lpCell) {
          ch = lpCell.ch;
          cls = lpCell.cls;
          alpha = Math.min(1, lpCell.life * 1.15);
          drawOffsetX = 0;
          customColor = "";
          customShadow = -1;
        }

        // Oheň a prodloužený kouř přímo přes podklad
        if (inFireY && c >= FIRE_COL0 && c < FIRE_COL0 + FIRE_W) {
          const fx = c - FIRE_COL0;
          const hv = heat[fy * FIRE_W + fx];
          if (hv >= 0.27) {
            const fc = heatToCell(hv, r, c);
            ch = fc.ch;
            cls = fc.cls;
            alpha = 1.0;
            drawOffsetX = 0;
            customColor = "";
            customShadow = -1;
          } else if (hv >= 0.17) {
            const hash = ((r * 19 + c * 37 + Math.floor(simTime * 8)) & 3);
            if (ch === " " || hash !== 0) {
              const fc = heatToCell(hv, r, c);
              ch = fc.ch;
              cls = fc.cls;
              alpha = 0.95;
              drawOffsetX = 0;
              customColor = "";
              customShadow = -1;
            }
          } else if (hv >= 0.05) {
            const hash = ((r * 23 + c * 13 + Math.floor(simTime * 6)) & 3);
            if (ch === " " || hash !== 3) {
              const fc = heatToCell(hv, r, c);
              ch = fc.ch;
              cls = fc.cls;
              alpha = hv >= 0.11 ? 0.84 : 0.66;
              drawOffsetX = 0;
              customColor = "";
              customShadow = -1;
            }
          }
        } else if (r === 32 && c >= 49 && c <= 58) {
          const hv = heat[(FIRE_H - 1) * FIRE_W + (c - FIRE_COL0)];
          if (hv > 0.72 && ((r * 13 + c * 7 + Math.floor(simTime * 10)) % 3 === 0)) {
            cls = hv > 0.85 ? "fy" : "fo";
            customColor = "";
          }
        }

        // Oranžovo-červené jiskry
        const sp = sparkMap[r + "," + c];
        let isSpark = false;
        if (sp && (ch === " " || cls === "fk1" || cls === "fk2" || cls === "fk3" || sp.bright)) {
          ch = sp.ch;
          cls = sp.cls;
          alpha = 1.0;
          drawOffsetX = 0;
          customColor = "";
          customShadow = -1;
          isSpark = true;
        }

        // Světlušky
        const ffCell = fireflyMap[r + "," + c];
        if (ffCell && !isSpark) {
          ch = ffCell.ch;
          cls = ffCell.cls;
          alpha = ffCell.alpha;
          drawOffsetX = 0;
          customColor = "";
          customShadow = 6;
        }

        if (ch === " " || cls === ".") continue;

        const color = customColor || PALETTE[cls] || PALETTE.s;
        let shadowMode = customShadow >= 0 ? customShadow : 0;
        if (customShadow < 0) {
          if (cls === "fh") shadowMode = 3;
          else if (cls === "fy") shadowMode = 2;
          else if (cls === "fo" || (isSpark && cls === "fr")) shadowMode = 1;
          else if (starGlint) shadowMode = 4;
        }

        if (shadowMode !== lastShadow) {
          if (shadowMode === 3) {
            ctx.shadowColor = "rgba(255, 225, 130, 0.82)";
            ctx.shadowBlur = Math.max(4, cellH * (0.55 + pokeBoost * 0.25));
          } else if (shadowMode === 2) {
            ctx.shadowColor = "rgba(255, 175, 65, 0.60)";
            ctx.shadowBlur = Math.max(3, cellH * (0.40 + pokeBoost * 0.20));
          } else if (shadowMode === 1) {
            ctx.shadowColor = "rgba(255, 115, 35, 0.45)";
            ctx.shadowBlur = Math.max(2, cellH * (0.28 + pokeBoost * 0.14));
          } else if (shadowMode === 4) {
            ctx.shadowColor = "rgba(220, 235, 255, 0.75)";
            ctx.shadowBlur = Math.max(3, cellH * 0.38);
          } else if (shadowMode === 5) {
            ctx.shadowColor = "rgba(255, 224, 102, 0.96)";
            ctx.shadowBlur = Math.max(7, cellH * (0.95 + (eyeState.phase === "scared" ? eyeState.scaredGlow * 0.35 : 0)));
          } else if (shadowMode === 6) {
            ctx.shadowColor = "rgba(213, 245, 110, 0.85)";
            ctx.shadowBlur = Math.max(4, cellH * 0.50);
          } else {
            ctx.shadowBlur = 0;
          }
          lastShadow = shadowMode;
        }

        if (alpha !== lastAlpha) {
          ctx.globalAlpha = alpha;
          lastAlpha = alpha;
        }

        if (color !== lastColor) {
          ctx.fillStyle = color;
          lastColor = color;
        }

        ctx.fillText(ch, (c + 0.5) * cellW + drawOffsetX, py);
      }
    }
    ctx.globalAlpha = 1.0;
    ctx.shadowBlur = 0;
  }

  function warmUp() {
    if (warmedUp) return;
    warmedUp = true;
    for (let i = 0; i < 32; i++) stepFire(0.1);
  }

  function update(nowMs) {
    warmUp();
    if (canPan && activePointerId === null && Math.abs(panVelocity) > 0.15) {
      panX += panVelocity;
      panVelocity *= 0.90;
      applyPanTransform();
      if (panX === panMinX || panX === panMaxX) panVelocity = 0;
    }

    let needDraw = false;
    if (nowMs - lastFireTick >= 95) {
      lastFireTick = nowMs;
      stepFire(0.095);
      needDraw = true;
    } else if (nowMs - lastDrawTick >= 60) {
      lastDrawTick = nowMs;
      needDraw = true;
    }
    if (needDraw) render(nowMs);
  }

  function getLightingState(viewW, viewH) {
    const rect = canvas.getBoundingClientRect();
    const swayX = currentWind * 16;
    const visible = rect.width > 0 && rect.height > 0 && rect.bottom > -120 && rect.top < viewH + 120;
    const sceneW = rect.width || viewW;
    const sceneH = rect.height || viewH;

    const litFireflies = [];
    if (rect.width > 0) {
      for (const ff of fireflies) {
        if (ff.glow >= 0.14) {
          litFireflies.push({
            x: rect.left + sceneW * ((ff.c + 0.5) / COLS),
            y: rect.top + sceneH * ((ff.r + 0.5) / ROWS),
            glow: ff.glow
          });
        }
      }
    }

    return {
      visible,
      x: rect.width ? (rect.left + sceneW * (54.2 / COLS) + swayX) : (viewW * 0.49),
      y: rect.height ? (rect.top + sceneH * (28.5 / ROWS)) : (viewH * 0.70),
      moonX: rect.width ? (rect.left + sceneW * (72.5 / COLS)) : (viewW * 0.62),
      moonY: rect.top + sceneH * (2.8 / ROWS),
      sceneLeft: rect.left,
      sceneTop: rect.top,
      sceneW,
      sceneH,
      wind: currentWind,
      avgHeat: currentAvgHeat,
      lightIntensity,
      pokeBoost,
      lantern: rect.width ? {
        x: rect.left + sceneW * ((LANTERN_COL + 0.5) / COLS) + lastLanternSway,
        y: rect.top + sceneH * ((LANTERN_ROW + 0.5) / ROWS),
        flicker: lastLanternFlicker
      } : null,
      eyes: (rect.width && eyeState.alpha > 0.02) ? {
        x: rect.left + sceneW * ((eyeState.spot.c + 1.5) / COLS),
        y: rect.top + sceneH * ((eyeState.spot.r + 0.5) / ROWS),
        alpha: eyeState.alpha,
        scaredGlow: eyeState.phase === "scared" ? eyeState.scaredGlow : 0
      } : null,
      fireflies: litFireflies
    };
  }

  function clear() {
    ctx.clearRect(0, 0, frameW, frameH);
    panHintEl?.classList.remove("is-visible");
    stageEl.style.cursor = "";
  }

  resize();
  warmUp();
  render(performance.now());

  if (document.fonts && typeof document.fonts.load === "function") {
    document.fonts.load('600 16px "ROJ ASCII Mono"').then(() => {
      render(performance.now());
    }).catch(() => {});
  }

  return {
    resize,
    update,
    render,
    getLightingState,
    clear
  };
}