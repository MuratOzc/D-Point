const list = (s: string) => s.trim().split(/\s+/);
const lines = (s: string) => s.trim().split(/\n+/).map((l) => l.trim()).filter(Boolean);

export const TR_INSIDE = list(`
  orospu oruspu orosbu orspu orospucocu orosbucocu orospuevlad orospuoglu orspucocu
  pezevenk pezeveng pzvnk pzvng pickurusu picoglu kahpeoglu pustoglu esoglu essoglu itoglu kopekoglu
  yarrak yarrag dalyarak dalyarrak tasak tassak dassak dasak tasag dasag
  amcik amcig amcikhosafi aminakoy aminako aminakod aminasok aminacak aminasik aminagoy amkodum amkodug amkoyim amkoyayim amkoyum amkoyam amkoy amqoy amsalak amkafali amhosafi amdeligi amsuyu amyala amguard amcilik
  gotveren gotlek gotoglan gotuboklu gotkafali gotlalesi gotelek
  kahpe kaltak surtuk fahise kevase sirfinti kancik yavsak yavsag gavat kavat deyyus asifte
  serefsiz namussuz haysiyetsiz cibiliyetsiz
  boktan boklu bokyiyen bokkafa bokcukur
  hassiktir hasiktir hasktr
  ananisik ananiskm ananinami anasinisik ebeninami bacinisik sulalenisik allahinisik gotunusik gotunesok gotunekoy aminisik aminiyala
  sikimsonik sikimdirik siktirgit siktiret siktirlan
  pedofil tecavuz ensest zoofili nekrofili
`);

export const TR_START = list(`
  yarak yarag yarra yarrakafali yarakkafa
  tasakli tasaksiz tasaklari tasagim tasagini
  ibne ipne pust pusht
  gotos gotosh gotcu gotune gotunu gotumu gotume gotunde gotunden gotumde gotumden gotunle gotumle gotunun gotumun gotunuz gotumuz gotler gotluk gotun gotum gotu gote
  picler picin piclik picsin pich ocsun oclar oclari ocluk amklar
  sicmak sicayim sicarim sictim sictin sicti sictik sictiniz sictilar siciyor siciyorum sicmis sicacak sicsin sicasim sicma siciyim sicik sicmik
  sokayim sokarim gibeyim giberim gibem gibik giktir zikerim zikeyim ziktir zikim
  bokum boku bokun bokunu bokuna boklar boktur bokunda bokundan
  s2k s2m s2yim s2cem s2ker s2kim s2ktir sktr sktir sqtr
  gerizekali gerzek dangalak embesil mankafa soysuz kansiz durzu lavuk yosma
  otuzbir 31ci bulluk kerhane genelev masturbasyon porno
`);

export const TR_WHOLE = list(`
  amk amq aq aqq mq amci
  bok pezo yelloz keko
  skm skym skyim skrm skerm skeyim
  kuku vajina azgin azgini
`);

// Preserves Turkish i/ı, ö/o, ç/c, ş/s; uppercase I matches either i or ı.
export const TR_NATIVE_START = list(`
  sIktIr hasIktIr hassIktIr
  sIker sIkey sIkece sIkIce sIkiy sIkme sIken sIkel sIkem sIkse siksIn
  sikiş sikilme sikilen sikiliş sikilmiş sikilir
  siktiğ siktig sikmiş sikko sikik sikiğ sikici siksok siktimin
  sikimle sikimde sikimden sikimin sikimi sikime
  sikleri siklerin siklerini siklerine
  piç oç puşt amın göt/ür döl çük
  şerefsiz şırfıntı fahişe kevaşe sürtük kancık yavşak yavşağ taşak taşşak daşşak daşak taşağ daşağ amcık amcığ aşifte dürzü
  sıçmak sıçayım sıçarım sıçtım sıçtın sıçtı sıçtık sıçtınız sıçtılar sıçıyor sıçıyorum sıçmış sıçacak sıçsın sıçasım sıçma sıçıyım sıçık sıçmık
  gerizekalı büllük azgın kansız eşoğlu eşşoğlu itoğlu köpekoğlu puştoğlu kahpeoğlu orospuoğlu mastürbasyon sokayım sokarım şikeyim şikerim
`);

export const TR_NATIVE_WHOLE = list(`
  sik siki sikim sikin sikini sikine sikinde sikinden sikinin sike sikler
  sikti siktim siktin siktik siktiniz siktiler
  göt oç piç döl çük amcı amcılar
`);

export const TR_PHRASES = lines(`
  amina koy
  amina kod
  amina goy
  amina sok
  amina cak
  amina sik
  amini sik
  amini yala
  amini dagit
  amini parcala
  amini yirt
  amini patlat
  amina gec
  amina vur
  ananin ami
  anasinin ami
  anani avradini
  anani bacini
  anani gibeyim
  ananin gotu
  bacinin ami
  ebenin ami
  avradinin ami
  gelmisini gecmisini
  olunu dirini
  agzina vereyim
  agzina bosalayim
`);

export const TR_SAFE = list(`
  klasiktir şıktır sikke sikayet şikayet sık sıkı sıkış sıkın sıkıl götür sıçan sıçra boks bokser boksör
`);
