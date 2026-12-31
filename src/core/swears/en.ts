const list = (s: string) => s.trim().split(/\s+/);
const lines = (s: string) => s.trim().split(/\n+/).map((l) => l.trim()).filter(Boolean);

export const EN_INSIDE = list(`
  fuck fcuk phuck phuk fukc fuxk fucc fook fkn fckn fcking fuking fukkin fukker fcker fckr fking fkin fker fked fucku fcku
  motherfucker motherfuckers motherfucking motherfuckin motherfucka motherfuck motherfuk mothafucker mothafucking mothafucka mothafuck muthafucker muthafucking muthafucka muthafuck clusterfuck mindfuck skullfuck bumfuck buttfuck facefuck throatfuck assfuck
  fuckface fuckhead fuckwit fucktard fuckboy fuckboi fuckoff fuckstick fuckwad fucknugget fucknut fuckup fuckery
  bullshit bullshyt horseshit dipshit dogshit batshit apeshit holyshit chickenshit dumbshit jackshit ratshit pigshit catshit cowshit goatshit birdshit eatshit
  shithole shithead shitface shitstain shitbag shitshow shitpost shitstorm shitass shiteater shitfuck shitter shitting shitty shitted shittier shittiest shithouse shitebag shitbox shitlord shitpile shitrag shitstick shitwad shitbird shitehawk shittalk shitforbrains
  bitch biatch biotch beotch beyotch bytch sonofabitch sonuvabitch bitchass bitchboy bitchmade bitchslap bitchtits
  whore manwhore camwhore whorehouse slutbag slutface
  asshole arsehole asshat asswipe assface asslick asskiss assclown assmunch assgoblin assrape assbag assbandit assbite asscock asscrack asshead assjack assmonkey assnugget asspirate assrammer asswad asswhore
  arsewipe arseface arsehead arselick dumbass jackass smartass fatass lazyass lardass hardass badass punkass suckass kickass kissass deadass headass halfass eatass
  cuntface cuntbag cuntlick cuntrag cuntwad cuntfuck dumbcunt bigcunt fatcunt twatcunt shitcunt fuckcunt thundercunt
  cocksuck cockhead cockface cockring cockblock cockbite cockgobbl cockmong cockmunch cocknose cocksmoker cockwomble
  dickhead dickface dickwad dickweed dickbag dickbreath dickcheese dicklick dickmilk dicknose dickrider dickriding dickslap dicksuck dicktickl dickwaffle dickforbrains
  bigdick smalldick tinydick microdick suckdick eatdick mydick yourdick
  blowjob handjob rimjob footjob titjob boobjob buttplug butthole buttmunch buttwipe buttlick buttsex
  cumshot cumslut cumsock cumdump cumstain cumguzzl cumrag cumface cumwad cumlord jizzstain jizzrag jizzbag
  pussylick pussyboy wetpussy fatpussy twatface twatwaffle twathead twunt wankstain wankfest
  douchebag scumbag circlejerk jackoff jerkoff fleshlight gangbang bukkake deepthroat creampie muffdiver fudgepacker carpetmuncher pillowbiter shirtlifter
  cunnilingus fellatio masturbat ejaculat bestialit zoophil pedophil paedophil ephebophil necrophil incest childporn kiddieporn kiddiefiddler childmolest childrape chomo lolicon shotacon
  nigger sandnigger porchmonkey junglebunny cameljockey towelhead raghead zipperhead slanteye chingchong tarbaby wetback borderhopper pajeet currycel jigaboo jiggaboo golliwog kaffir niglet niggaz nigguh niggah
  faggot faggit fagbag fagfucker bulldyke tranny shemale ladyboy sodomite poofter battyboy libtard dumbfuck mongoloid spastic
  bastard dildo wanker bollock bellend cuckold gangrape daterape scrotum clitoris foreskin smegma schlong ballsack nutsack mofo
  hitler epstein neonazi femnazi adolfhitler heilhitler siegheil holohoax whitepower kukluxklan
`);

export const EN_START = list(`
  shit/ake shite shitz shyt shyte
  cunt slut jizz douche skank knobhead knobend tosser
  fagot faggy poofta
  nigga/rd negroid darkie kafir
  beaner polack redskin gyppo pikey honky honkey
  retard/ant
  goddamn damnit dammit bugger minger minge clunge pillock plonker munter numbnuts knobjockey bumboy
  scrote gooch choad chode ballbag nutbag teabag shart
  boobie nipple labia vulva testicle semen sperm orgasm prostitut hooker harlot strumpet trollop hussy floozy bimbo porno porn
  cooch coochie cooter punani poontang poonani pussay pussy/cat horny queef felch fisting
  rapist rapey molest sodomy sodomiz sodomis
  fecker fecking fecked fookin fooking fooker fooked phucker phucking phucked phukin phuking
`);

export const EN_WHOLE = list(`
  ass asses arse arses
  dick dicks dicking dicked dickish
  cock cocks
  cum cums cumming cummed cummer
  fag fags dyke dykes troon troons poof poofs
  fck fuk fuks fuku fuc fk fked fkin fker fckin mf mfs mfer mfers
  twat twats tits titty titties prick pricks prickhead
  pussy pussies piss pisses pissed pissing pisser pissers pissy pisshead pissface pissoff
  wank wanks wanked wanking wanker wankers fap faps fapped fapping fapper
  rape rapes raped raping
  spic spics spick spicks kike kikes heeb heebs yid yids yiddo wop wops dago dagos chink chinks chinky
  gook gooks paki pakis nig nigs nigg niggs negro negroes coon coons darky sambo squaw injun injuns whitey kraut krauts
  nazi nazis kkk tard tards spaz spazz nonce nonces pedo pedos paedo paedos
  penis penises vagina vaginas boobs boobies anal boner boners clit clits spunk pecker cuck cucks cucked cucking thot thots
  milf milfs dilf dilfs gilf gilfs bdsm
  btch btches bch cnt cnts dck dcks cck fgt fgts nggr ngga rtrd rtrds
  stfu gtfo kys wtf lmfaoo lmfao omfg
`);

export const EN_PHRASES = lines(`
  kill yourself
  kill urself
  neck yourself
  hang yourself
  off yourself
  rope yourself
  slit your wrists
  heil hitler
  sieg heil
  white power
  gas the jews
  porch monkey
  jungle bunny
  camel jockey
  sand nigger
  towel head
  rag head
  zipper head
  ching chong
`);

export const EN_SAFE = list(`
  snigger shiitake niggard pussycat retardant
`);
