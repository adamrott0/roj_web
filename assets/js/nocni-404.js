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
  fk3: "#434f57"
};

const LEAF_SWAP = { M: "W", W: "M", "%": "#", "#": "%", "*": "+", ";": "," };

// Sloupcová simulace ohně (3 jazyky), 2x delší kouř a poryvy větru
const FIRE_W = 52;
const FIRE_H = 33;
const FIRE_COL0 = 28;
const FIRE_ROW0 = 0;  // spodní řádek (32) sedí přímo v ohništi
const CENTER_X = 26;  // globální sloupec 54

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

export function createNight404Scene() {
  const stageEl = document.getElementById("night-404-stage");
  const frameEl = document.getElementById("night-404-frame");
  const canvas = document.getElementById("night-404-canvas");
  if (!stageEl || !frameEl || !canvas) return null;

  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  let heat = new Float32Array(FIRE_W * FIRE_H);
  let nextHeat = new Float32Array(FIRE_W * FIRE_H);
  const sparks = [];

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

  let frameW = 1024;
  let frameH = 576;
  let cellW = frameW / COLS;
  let cellH = frameH / ROWS;
  let lastFireTick = 0;
  let lastDrawTick = 0;
  let warmedUp = false;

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

    const padX = Math.min(24, rect.width * 0.02);
    const padY = Math.min(10, rect.height * 0.015);
    const availW = Math.max(240, rect.width - padX * 2);
    const availH = Math.max(180, rect.height - padY * 2);

    if (availW / availH < 1.1) {
      // Na úzkém mobilu zobrazíme čitelný středový výřez zaměřený na ohniště (bez přetečení stránky)
      frameH = Math.min(availH * 0.92, Math.max(availW * 1.05, 360));
      frameW = frameH * SCENE_ASPECT;
      // Posunout rámeček tak, aby sloupec ohně (54/118 = 0.458) seděl uprostřed obrazovky
      const shiftX = Math.round((0.5 - 54 / COLS) * frameW);
      frameEl.style.transform = "translateX(" + shiftX + "px)";
    } else {
      frameEl.style.transform = "";
      if (availW / availH > SCENE_ASPECT) {
        frameH = availH;
        frameW = frameH * SCENE_ASPECT;
      } else {
        frameW = availW;
        frameH = frameW / SCENE_ASPECT;
      }
    }

    frameEl.style.width = Math.round(frameW) + "px";
    frameEl.style.height = Math.round(frameH) + "px";

    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = Math.max(1, Math.round(frameW * dpr));
    canvas.height = Math.max(1, Math.round(frameH * dpr));
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    cellW = frameW / COLS;
    cellH = frameH / ROWS;
  }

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

  function stepFire(dtSec) {
    simTime += dtSec;

    gustTimer -= dtSec;
    if (gustTimer <= 0) pickNextGust();

    const liveTargetW = gustTarget + 0.18 * Math.sin(simTime * 2.1);
    const windLerp = gustIsStrong ? 0.24 : 0.13;
    currentWind += (liveTargetW - currentWind) * windLerp;
    windPhase += dtSec * (1.2 + Math.abs(currentWind) * 2.4);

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
    lightIntensity += (lightTarget - lightIntensity) * 0.18;

    const bottomOffset = (FIRE_H - 1) * FIRE_W;
    const p1 = CENTER_X - 2.9 + 0.95 * Math.sin(simTime * 2.4);
    const p2 = CENTER_X + 0.1 + 0.85 * Math.sin(simTime * 1.8 + 1.2);
    const p3 = CENTER_X + 2.9 + 0.95 * Math.sin(simTime * 2.7 + 2.5);

    const pulseScale = 0.88 + 0.20 * (lightIntensity - 0.85);
    const amp1 = (0.78 + 0.24 * Math.sin(simTime * 3.1 + 0.4)) * pulseScale;
    const amp2 = (0.86 + 0.18 * Math.sin(simTime * 2.5 + 2.1)) * pulseScale;
    const amp3 = (0.76 + 0.24 * Math.sin(simTime * 3.5 + 4.0)) * pulseScale;

    for (let x = 0; x < FIRE_W; x++) {
      const d1 = (x - p1) / 2.2;
      const d2 = (x - p2) / 2.3;
      const d3 = (x - p3) / 2.2;
      const plume = Math.max(
        amp1 * Math.exp(-d1 * d1),
        amp2 * Math.exp(-d2 * d2),
        amp3 * Math.exp(-d3 * d3)
      );
      const baseDist = Math.abs(x - CENTER_X);
      const flatBed = baseDist <= 4.2 ? (0.72 + 0.18 * Math.random()) : 0;
      const combined = Math.max(plume * (0.82 + 0.22 * Math.random()), flatBed);
      heat[bottomOffset + x] = combined > 0.20 ? Math.min(1.0, combined) : 0;
    }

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
        const channelHalfW = 4.6 + heightFrac * 4.2;
        const outside = Math.max(0, distFromAxis - channelHalfW);
        const channelPenalty = 0.026 * outside;

        let cool;
        if (below > 0.76) {
          cool = 0.072 + Math.random() * 0.048 + channelPenalty;
        } else if (below > 0.27) {
          cool = 0.036 + Math.random() * 0.046 + channelPenalty;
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

    const burstCount = (lightIntensity > 1.12 || gustIsStrong) ? 3 : 2;
    for (let b = 0; b < burstCount; b++) {
      if (sparks.length < 38 && Math.random() < 0.72) {
        sparks.push({
          col: FIRE_COL0 + CENTER_X + (Math.random() - 0.5) * 10,
          row: FIRE_ROW0 + FIRE_H - 4 - Math.random() * 6,
          vy: -(0.32 + Math.random() * 0.58),
          vxJitter: (Math.random() - 0.5) * 0.28,
          life: 1.0,
          decay: 0.018 + Math.random() * 0.026,
          warmBias: Math.random()
        });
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
  }

  function heatToCell(hVal, r, c) {
    const n = ((r * 31 + c * 17 + Math.floor(simTime * 11)) % 7 + 7) % 7;
    if (hVal >= 0.84) return { ch: ["@", "$", "#", "@", "$", "W", "#"][n], cls: "fh" };
    if (hVal >= 0.70) return { ch: ["$", "%", "&", "#", "$", "(", ")"][n], cls: "fy" };
    if (hVal >= 0.52) return { ch: ["%", "&", "(", ")", "#", "*", "%"][n], cls: "fo" };
    if (hVal >= 0.38) return { ch: ["(", ")", "*", "~", "^", "%", "#"][n], cls: "fr" };
    if (hVal >= 0.27) return { ch: ["~", "^", "*", "(", ")", ",", ";"][n], cls: "fd" };
    if (hVal >= 0.19) return { ch: ["~", "^", "'", ",", "~", "(", ")"][n], cls: "fk1" };
    if (hVal >= 0.11) return { ch: ["(", ")", "~", ":", ";", "(", "~"][n], cls: "fk2" };
    return { ch: [".", ":", "'", String.fromCharCode(96), ",", ".", ":"][n], cls: "fk3" };
  }

  function render(nowMs) {
    ctx.clearRect(0, 0, frameW, frameH);

    const tSec = nowMs * 0.001;
    const fontSize = Math.max(6, cellH * 0.90);
    ctx.font = fontSize.toFixed(2) + "px Consolas, 'Cascadia Mono', 'Liberation Mono', 'Courier New', monospace";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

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
          } else if (hv >= 0.17) {
            const hash = ((r * 19 + c * 37 + Math.floor(simTime * 8)) & 3);
            if (ch === " " || hash !== 0) {
              const fc = heatToCell(hv, r, c);
              ch = fc.ch;
              cls = fc.cls;
              alpha = 0.95;
              drawOffsetX = 0;
            }
          } else if (hv >= 0.05) {
            const hash = ((r * 23 + c * 13 + Math.floor(simTime * 6)) & 3);
            if (ch === " " || hash !== 3) {
              const fc = heatToCell(hv, r, c);
              ch = fc.ch;
              cls = fc.cls;
              alpha = hv >= 0.11 ? 0.84 : 0.66;
              drawOffsetX = 0;
            }
          }
        } else if (r === 32 && c >= 49 && c <= 58) {
          const hv = heat[(FIRE_H - 1) * FIRE_W + (c - FIRE_COL0)];
          if (hv > 0.72 && ((r * 13 + c * 7 + Math.floor(simTime * 10)) % 3 === 0)) {
            cls = hv > 0.85 ? "fy" : "fo";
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
          isSpark = true;
        }

        if (ch === " " || cls === ".") continue;

        const color = PALETTE[cls] || PALETTE.s;
        let shadowMode = 0;
        if (cls === "fh") shadowMode = 3;
        else if (cls === "fy") shadowMode = 2;
        else if (cls === "fo" || (isSpark && cls === "fr")) shadowMode = 1;
        else if (starGlint) shadowMode = 4;

        if (shadowMode !== lastShadow) {
          if (shadowMode === 3) {
            ctx.shadowColor = "rgba(255, 225, 130, 0.78)";
            ctx.shadowBlur = Math.max(4, cellH * 0.55);
          } else if (shadowMode === 2) {
            ctx.shadowColor = "rgba(255, 175, 65, 0.55)";
            ctx.shadowBlur = Math.max(3, cellH * 0.40);
          } else if (shadowMode === 1) {
            ctx.shadowColor = "rgba(255, 115, 35, 0.42)";
            ctx.shadowBlur = Math.max(2, cellH * 0.28);
          } else if (shadowMode === 4) {
            ctx.shadowColor = "rgba(220, 235, 255, 0.75)";
            ctx.shadowBlur = Math.max(3, cellH * 0.38);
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
      lightIntensity
    };
  }

  function clear() {
    ctx.clearRect(0, 0, frameW, frameH);
  }

  resize();
  warmUp();
  render(performance.now());

  return {
    resize,
    update,
    render,
    getLightingState,
    clear
  };
}