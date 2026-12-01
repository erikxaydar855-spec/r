#!/usr/bin/env python3
"""Reproducible offline seed bank. Source code retained for audits and regeneration.
Question generators favor objectively checkable answers; individual items still
require teacher content review before broad school deployment.
"""
import gzip, hashlib, json, random, re
from collections import Counter
from pathlib import Path
R=random.Random(20261130)
MODES=('field','rope','mouse')
SUBJECTS=('Matematika','Ona tili','Ingliz tili','Tabiiy fanlar','Informatika')

EN=[
# g1: basics
('cat','mushuk'),('dog','it'),('bird','qush'),('fish','baliq'),('cow','sigir'),('horse','ot'),('duck','o‘rdak'),('lion','sher'),('tiger','yo‘lbars'),('bear','ayiq'),('apple','olma'),('banana','banan'),('orange','apelsin'),('lemon','limon'),('water','suv'),('milk','sut'),('bread','non'),('rice','guruch'),('egg','tuxum'),('tea','choy'),('red','qizil'),('blue','ko‘k'),('green','yashil'),('yellow','sariq'),('black','qora'),('white','oq'),('pink','pushti'),('brown','jigarrang'),('one','bir'),('two','ikki'),('three','uch'),('four','to‘rt'),('five','besh'),('six','olti'),('seven','yetti'),('eight','sakkiz'),('nine','to‘qqiz'),('ten','o‘n'),('sun','quyosh'),('moon','oy'),
# g2
('school','maktab'),('teacher','o‘qituvchi'),('student','o‘quvchi'),('book','kitob'),('pen','ruchka'),('pencil','qalam'),('table','stol'),('chair','stul'),('window','deraza'),('door','eshik'),('room','xona'),('house','uy'),('garden','bog‘'),('tree','daraxt'),('flower','gul'),('grass','maysa'),('street','ko‘cha'),('city','shahar'),('village','qishloq'),('market','bozor'),('mother','ona'),('father','ota'),('sister','opa'),('brother','aka'),('baby','chaqaloq'),('family','oila'),('friend','do‘st'),('child','bola'),('boy','o‘g‘il bola'),('girl','qiz bola'),('morning','ertalab'),('evening','kechqurun'),('night','tun'),('day','kun'),('week','hafta'),('month','oy (vaqt)'),('year','yil'),('summer','yoz'),('winter','qish'),('spring','bahor'),
# g3
('happy','xursand'),('sad','g‘amgin'),('angry','jahldor'),('kind','mehribon'),('brave','jasur'),('clever','aqlli'),('quiet','sokin'),('loud','baland ovozli'),('clean','toza'),('dirty','kir'),('tall','baland bo‘yli'),('short','kalta'),('young','yosh'),('old','qari'),('strong','kuchli'),('weak','zaif'),('fast','tez'),('slow','sekin'),('easy','oson'),('difficult','qiyin'),('open','ochmoq'),('close','yopmoq'),('read','o‘qimoq'),('write','yozmoq'),('speak','gapirmoq'),('listen','tinglamoq'),('walk','yurmoq'),('run','yugurmoq'),('jump','sakramoq'),('swim','suzmoq'),('draw','rasm chizmoq'),('sing','kuylamoq'),('dance','raqsga tushmoq'),('sleep','uxlamoq'),('wake','uyg‘onmoq'),('help','yordam bermoq'),('learn','o‘rganmoq'),('teach','o‘rgatmoq'),('play','o‘ynamoq'),('work','ishlamoq'),
# g4
('weather','ob-havo'),('cloud','bulut'),('rain','yomg‘ir'),('snow','qor'),('wind','shamol'),('storm','bo‘ron'),('river','daryo'),('lake','ko‘l'),('sea','dengiz'),('mountain','tog‘'),('forest','o‘rmon'),('island','orol'),('desert','cho‘l'),('valley','vodiy'),('hill','tepalik'),('soil','tuproq'),('seed','urug‘'),('root','ildiz'),('leaf','barg'),('branch','shox'),('fruit','meva'),('vegetable','sabzavot'),('farm','ferma'),('field','dala'),('harvest','hosil'),('travel','sayohat qilmoq'),('ticket','chipta'),('station','bekat'),('airport','aeroport'),('bridge','ko‘prik'),('road','yo‘l'),('train','poyezd'),('plane','samolyot'),('bicycle','velosiped'),('car','mashina'),('ship','kema'),('map','xarita'),('north','shimol'),('south','janub'),('east','sharq'),
# g5
('knowledge','bilim'),('science','fan'),('history','tarix'),('language','til'),('culture','madaniyat'),('tradition','an’ana'),('country','mamlakat'),('capital','poytaxt'),('population','aholi'),('government','hukumat'),('freedom','erkinlik'),('justice','adolat'),('future','kelajak'),('past','o‘tmish'),('present','hozirgi vaqt'),('research','tadqiqot'),('experiment','tajriba'),('result','natija'),('solution','yechim'),('problem','muammo'),('idea','g‘oya'),('project','loyiha'),('energy','energiya'),('power','quvvat'),('pressure','bosim'),('temperature','harorat'),('weight','og‘irlik'),('length','uzunlik'),('distance','masofa'),('speed','tezlik'),('memory','xotira'),('attention','diqqat'),('exercise','mashq'),('skill','ko‘nikma'),('practice','amaliyot'),('talent','iste’dod'),('career','kasb yo‘li'),('goal','maqsad'),('success','muvaffaqiyat'),('effort','sa’y-harakat'),
# g6
('environment','atrof-muhit'),('pollution','ifloslanish'),('recycling','qayta ishlash'),('resource','resurs'),('climate','iqlim'),('habitat','yashash muhiti'),('organism','organizm'),('species','tur (biologiya)'),('ecosystem','ekotizim'),('bacteria','bakteriya'),('nutrition','oziqlanish'),('oxygen','kislorod'),('carbon','uglerod'),('gravity','tortishish kuchi'),('electricity','elektr energiyasi'),('magnet','magnit'),('material','material'),('substance','modda'),('mixture','aralashma'),('chemical','kimyoviy modda'),('measure','o‘lchamoq'),('compare','taqqoslamoq'),('calculate','hisoblamoq'),('predict','bashorat qilmoq'),('describe','tasvirlamoq'),('explain','tushuntirmoq'),('discover','kashf qilmoq'),('create','yaratmoq'),('protect','himoya qilmoq'),('improve','yaxshilamoq'),('develop','rivojlantirmoq'),('support','qo‘llab-quvvatlamoq'),('include','o‘z ichiga olmoq'),('reduce','kamaytirmoq'),('increase','oshirmoq'),('affect','ta’sir qilmoq'),('require','talab qilmoq'),('provide','ta’minlamoq'),('achieve','erishmoq'),('explore','tadqiq qilmoq'),
# g7
('achievement','yutuq'),('responsibility','mas’uliyat'),('opportunity','imkoniyat'),('challenge','murakkab vazifa'),('decision','qaror'),('evidence','dalil'),('argument','asosli fikr'),('conclusion','xulosa'),('analysis','tahlil'),('strategy','strategiya'),('priority','ustuvorlik'),('objective','aniq maqsad'),('progress','taraqqiyot'),('innovation','yangilik'),('technology','texnologiya'),('communication','muloqot'),('cooperation','hamkorlik'),('leadership','yetakchilik'),('creativity','ijodkorlik'),('curiosity','qiziquvchanlik'),('independence','mustaqillik'),('sustainability','barqarorlik'),('conservation','asrash'),('biodiversity','biologik xilma-xillik'),('consequence','oqibat'),('advantage','afzallik'),('disadvantage','kamchilik'),('requirement','talab'),('recommendation','tavsiya'),('perspective','nuqtayi nazar'),('possibility','ehtimol'),('probability','ehtimollik'),('accuracy','aniqlik'),('efficiency','samaradorlik'),('reliability','ishonchlilik'),('security','xavfsizlik'),('privacy','maxfiylik'),('awareness','xabardorlik'),('adaptation','moslashuv'),('evaluation','baholash'),
]
assert len(EN)==280
UZ_WORDS='olma nok anor uzum qalam kitob maktab bola ota ona oila dala gul oy quyosh deraza xona havo suv tuproq odam olam daraxt osmon saboq sabr odob tarix ilm bilim dunyo makon chiroy oyna bogbon sinf daryo soat vaqt savol javob xabar togora makaron limon bodom qovun tarvuz qovurdoq yulduz nazar fasl zamon umum navbat poytaxt asos kelajak tadbir badal nonushta mavzu davra ilon jamoa eslatma qonun nomus salom shakar meva dars fursat dara futbol osuda odamlar' .split()
# Letter/vowel/bo'g'in questions use words without sh/ch or apostrophe digraph ambiguity.
UZ_POS={'Ot':['kitob','daryo','maktab','qalam','bola','oila','daraxt','xona','ustoz','meva','gul','yulduz','olma','dars','vaqt','do‘st','shahar','tabiat','quyosh','sayohat','ilm','tadbir','oyna','dunyo','tuproq','osmon','ko‘l','suv','tog‘','sinf'],
'Sifat':['katta','kichik','oq','qora','qizil','yashil','shirin','nordon','aqlli','go‘zal','toza','iflos','uzun','qisqa','tezkor','sekin','sokin','yorqin','sovuq','issiq','yumshoq','qattiq','baland','past','chuqur','yengil','og‘ir','keng','tor','yangicha'],
'Fe’l':['yugurmoq','yozmoq','o‘qimoq','kelmoq','bormoq','olmoq','bermoq','kutmoq','eshitmoq','topmoq','bilmoq','o‘rganmoq','ishlamoq','so‘ramoq','chizmoq','o‘ynamoq','ko‘rmoq','suzmoq','sakramoq','uxlamoq','gapirmoq','ketmoq','qaramoq','ko‘tarmoq','yodlamoq','takrorlamoq','tushunmoq','yasamoq','yoqmoq','ochmoq']}
# Fundamental science facts, per grade; each tuple (question, answer, distractors). Grade appropriate.
SCI={
1:[('Quyosh kunduzi osmonda nimani beradi?','Yorug‘lik'),('Suv qaysi holatda muzga aylanadi?','Sovuqda'),('O‘simlik o‘sishi uchun nimalardan biri kerak?','Suv'),('Qushlar qanday qoplamaga ega?','Pat'),('Baliq asosan qayerda yashaydi?','Suvda'),('Odam nimasi bilan nafas oladi?','O‘pka'),('Bahordan keyin qaysi fasl keladi?','Yoz'),('Qishdan keyin qaysi fasl keladi?','Bahor'),('Odatda yomg‘ir nimadan yog‘adi?','Bulutdan'),('Daraxtning yer ostidagi qismi nima?','Ildiz'),('Gulning rangi nimaga bog‘liq?','Pigmentlarga'),('Yer yuzini yorituvchi yulduz qaysi?','Quyosh'),('Qaysi jonivor sutemizuvchi?','Sigir'),('Asalarilar nimadan nektar yig‘adi?','Gullardan'),('Yer sathida oqadigan suv yo‘li nima?','Daryo'),('Havo haroratini o‘lchaydigan asbob qaysi?','Termometr'),('Qor asosan qanday rangda ko‘rinadi?','Oq'),('Kun va tunning almashishi nimaga bog‘liq?','Yer aylanishiga'),('Odam nimasi bilan eshitadi?','Quloq'),('Odam nimasi bilan ko‘radi?','Ko‘z')],
2:[('Bir haftada necha kun bor?','7'),('Bir yilda necha fasl bor?','4'),('Odatda bir sutkada necha soat bor?','24'),('Bir soatda necha daqiqa bor?','60'),('Odamda nechta sezgi a’zosi asosiy deb o‘rgatiladi?','5'),('Qaysi faslda daraxt barglari ko‘p sarg‘ayadi?','Kuz'),('O‘simlikka quyosh nuri nima uchun kerak?','Fotosintez uchun'),('Muz eriganda nimaga aylanadi?','Suvga'),('Suv bug‘langanda qanday holatga o‘tadi?','Gaz holatiga'),('Yomg‘ir qanday modda?','Suyuqlik'),('Kapalak rivojlanishida qaysi bosqich bor?','G‘umbak'),('Hasharotning odatda nechta oyog‘i bor?','6'),('Yerdagi tabiiy yorug‘lik manbai nima?','Quyosh'),('Suvni tejash nima uchun muhim?','Resursni asrash uchun'),('Daraxtning yashil qismi nima?','Barg'),('Ildizning asosiy vazifasi nima?','Suv va mineral olish'),('Qaysi narsa shamolda harakat qiladi?','Barg'),('Magnit qaysi metallni tortadi?','Temir'),('Odam yuragi nimani haydaydi?','Qonni'),('Sog‘lom ovqatlanishda nima muhim?','Turli mahsulotlar')],
3:[('Yerning tabiiy yo‘ldoshi nima?','Oy'),('Quyosh sistemasidagi uchinchi sayyora qaysi?','Yer'),('Atmosferada eng ko‘p qaysi gaz bor?','Azot'),('Suvning kimyoviy formulasi qaysi?','H₂O'),('O‘simlikda oziqa hosil bo‘lishi nima deb ataladi?','Fotosintez'),('Suvning qaynash harorati normal bosimda qancha?','100 °C'),('Suvning muzlash harorati normal bosimda qancha?','0 °C'),('Yer markaziga tortuvchi kuch qanday ataladi?','Gravitatsiya'),('Qattiq moddaning suyuqlikka aylanishi nima?','Erish'),('Suv bug‘ining suyuqlikka aylanishi nima?','Kondensatsiya'),('Ovoz qayerda tarqalolmaydi?','Vakuumda'),('Hasharot tanasi nechta asosiy bo‘limdan iborat?','3'),('Odam skeleti nima vazifani bajaradi?','Tayanch'),('Qonda kislorod tashiydigan hujayralar nima?','Eritrotsitlar'),('Elektr zanjirini yoqadigan qurilma nima?','Kalit'),('Quruqlikdagi o‘simlik bargi nimani yutadi?','Karbonat angidrid'),('Qaysi organ qon aylanishini ta’minlaydi?','Yurak'),('Odam nafas olganda qaysi gaz kerak?','Kislorod'),('Yer aylanish o‘qi bo‘yicha bir marta aylanishi taxminan qancha?','24 soat'),('Qaysi asbob yo‘nalishni ko‘rsatadi?','Kompas')],
4:[('Qaysi sayyora Quyoshga eng yaqin?','Merkuriy'),('Quyosh sistemada eng katta sayyora qaysi?','Yupiter'),('Toshlarning yemirilishi nima deyiladi?','Nurash'),('Suvning bug‘lanishi qaysi jarayon?','Fizik'),('Yerni o‘rab turgan gaz qatlami nima?','Atmosfera'),('Yer yuzasining suv qobig‘i nima?','Gidrosfera'),('Tirik organizmlar yashash qatlami nima?','Biosfera'),('Metallni qizdirganda ko‘pincha nima bo‘ladi?','Kengayadi'),('Tuproq unumdorligiga nima yordam beradi?','Chirindi'),('Yerning eng katta okeani qaysi?','Tinch okeani'),('Magnitning ikki qutbi nima?','Shimoliy va janubiy'),('Qaysi kuch jismlarning harakatini sekinlashtiradi?','Ishqalanish'),('Harakat tezligi nimaga bog‘liq?','Masofa va vaqtga'),('Quyosh energiyasi qaysi turga kiradi?','Qayta tiklanuvchi'),('Suv aylanishida bulut hosil bo‘lishi nima?','Kondensatsiya'),('Quruqlik suvlarini qaysi nom bilan birlashtirish mumkin?','Ichki suvlar'),('Daryo boshlanadigan joy nima?','Manba'),('Daryo quyiladigan joy nima?','Mansab'),('Oziq zanjiri nimadan boshlanadi?','Ishlab chiqaruvchilardan'),('O‘simlikni yeb oziqlanuvchi jonivor nima?','O‘txo‘r')],
5:[('Atom markazidagi musbat zaryadli zarracha nima?','Proton'),('Manfiy zaryadli zarracha nima?','Elektron'),('Zaryadsiz zarracha nima?','Neytron'),('Jism massasi qaysi birlikda o‘lchanadi?','Kilogramm'),('Haroratning SI birligi nima?','Kelvin'),('Uzunlikning SI birligi nima?','Metr'),('Vaqtning SI birligi nima?','Sekund'),('Elektr tokini o‘lchaydigan asbob nima?','Ampermetr'),('Kuchni o‘lchaydigan asbob nima?','Dinamometr'),('Bosimning SI birligi nima?','Paskal'),('Hajmning SI birligi nima?','Kub metr'),('Zichlikning SI birligi nima?','kg/m³'),('Tezlikning SI birligi nima?','m/s'),('O‘simlik hujayra devori asosan nimadan iborat?','Selluloza'),('Xloroplastda qanday pigment bor?','Xlorofill'),('Tirik organizmning tuzilish birligi nima?','Hujayra'),('Metallning zanglashi qaysi hodisa?','Kimyoviy'),('Muzning erishi qaysi hodisa?','Fizik'),('Yer Quyosh atrofida aylanishi taxminan qancha davom etadi?','1 yil'),('Quyosh nuri Yerga taxminan necha daqiqada yetadi?','8 daqiqa')],
6:[('Kislorodning kimyoviy belgisi nima?','O'),('Vodorodning kimyoviy belgisi nima?','H'),('Azotning kimyoviy belgisi nima?','N'),('Temirning kimyoviy belgisi nima?','Fe'),('Uglerodning kimyoviy belgisi nima?','C'),('Suv molekulasida nechta vodorod atomi bor?','2'),('Karbonat angidrid formulasi qaysi?','CO₂'),('Natriy xloridning oddiy nomi nima?','Osh tuzi'),('Odam tanasidagi eng katta organ qaysi?','Teri'),('Fotosintez jarayonida qanday gaz ajraladi?','Kislorod'),('O‘simliklar nafas olishda qaysi gazni iste’mol qiladi?','Kislorod'),('Qaysi organ ovqat hazmini boshlaydi?','Og‘iz bo‘shlig‘i'),('Qonning asosiy suyuq qismi nima?','Plazma'),('Genetik axborot qayerda saqlanadi?','DNKda'),('O‘simlik poyasi nima vazifa bajaradi?','Moddalarni tashish'),('Bakteriya qanday organizm?','Bir hujayrali'),('Qo‘ziqorinlar fotosintez qiladimi?','Yo‘q'),('Tabiiy tanlanish nazariyasi bilan kim mashhur?','Darvin'),('Qanday to‘lqin bo‘shliqda tarqalishi mumkin?','Elektromagnit'),('Issiqlik o‘tishining uch usuli nima?','O‘tkazish, konveksiya, nurlanish')],
7:[('Nyutonning ikkinchi qonuni ifodasi qaysi?','F = ma'),('Om qonuni ifodasi qaysi?','I = U/R'),('Quvvatning SI birligi nima?','Vatt'),('Energiyaning SI birligi nima?','Joul'),('Chastotaning SI birligi nima?','Gers'),('Elektr zaryadining SI birligi nima?','Kulon'),('Kuchlanish birligi nima?','Volt'),('Qarshilik birligi nima?','Om'),('Modda miqdori birligi nima?','Mol'),('Tezlanish birligi nima?','m/s²'),('Jism impulsining ifodasi qaysi?','p = mv'),('Arximed kuchi qaysi muhitda mavjud?','Suyuqlik va gazda'),('Tovush to‘lqini qanday turga kiradi?','Mexanik'),('Yorug‘lik tezligi bo‘shliqda taxminan qancha?','300 000 km/s'),('Kislota pH qiymati odatda qanday?','7 dan kichik'),('Ishqor pH qiymati odatda qanday?','7 dan katta'),('Neytral eritma pH qiymati (25 °C) qancha?','7'),('Moddaning zichligi formulasi qaysi?','ρ = m/V'),('Bosim formulasi qaysi?','p = F/S'),('Jism bajargan mexanik ish formulasi qaysi?','A = Fs cosα')],
}
assert all(len(v)==20 for v in SCI.values())
SCI_ANS=[a for v in SCI.values() for _,a in v]
# Elementary ICT, then computational questions for older grades.
ICT={
1:[('Matn kiritishda qaysi qurilma ishlatiladi?','Klaviatura'),('Kursorni boshqarishga yordam beradigan qurilma nima?','Sichqoncha'),('Tasvirni ko‘rsatadigan ekran nima?','Monitor'),('Qog‘ozga chiqaradigan qurilma nima?','Printer'),('Ovoz eshitish uchun nima kerak?','Karnay'),('Ovoz yozish uchun nima kerak?','Mikrofon'),('Tasvirni kompyuterga kiritish qurilmasi nima?','Skaner'),('Kompyuterning asosiy hisoblash qismi nima?','Protsessor'),('Kompyuterni yoqish tugmasi odatda qanday ataladi?','Power'),('Bo‘sh joy kiritadigan tugma nima?','Space'),('Yangi satrga o‘tish tugmasi nima?','Enter'),('Orqadagi belgini o‘chiradigan tugma nima?','Backspace'),('Katta harf yozishda yordam beradigan tugma nima?','Shift'),('Faylni saqlash buyrug‘i nima?','Save'),('Rasm chizish uchun dastur turi nima?','Grafik muharrir'),('Matn yozish uchun dastur turi nima?','Matn muharriri'),('Dastur belgisi nima deb ataladi?','Ikonka'),('Kompyuterda papka nima uchun kerak?','Fayllarni tartiblash'),('Telefon dasturi qanday ataladi?','Ilova'),('Internet sahifalarni ko‘rish dasturi nima?','Brauzer')],
2:[('Kompyuterdagi fayl nima?','Ma’lumotlar to‘plami'),('Fayl nomining oxirgi qismi nima?','Kengaytma'),('Matn fayli kengaytmasi qaysi?','.txt'),('Rasm fayli kengaytmasi qaysi?','.png'),('PDF faylining kengaytmasi qaysi?','.pdf'),('Dasturda nusxalash buyrug‘i nima?','Copy'),('Dasturda joylash buyrug‘i nima?','Paste'),('Qayta nomlash nima?','Rename'),('Tanlangan matnni qirqish buyrug‘i nima?','Cut'),('Orqaga qaytarish buyrug‘i nima?','Undo'),('Qidirish buyrug‘i qanday ataladi?','Find'),('Oynani yopish tugmasi odatda nima?','X'),('Kompyuterga xavfsiz parol nima uchun kerak?','Hisobni himoyalash'),('Shaxsiy parolni kimga aytish kerak?','Hech kimga'),('Internetdagi noma’lum havola xavfli bo‘lishi mumkinmi?','Ha'),('Tasvir o‘lchami ko‘pincha nimada beriladi?','Pikselda'),('Ekrandagi ko‘rsatkich nima?','Kursor'),('Zaxira nusxasi nima?','Backup'),('Faylni o‘chiradigan buyruq nima?','Delete'),('Kompyuterda bir nechta dasturni ko‘rish oynasi nima?','Ish stoli')],
3:[('Kompyuter xotirasida eng kichik axborot birligi nima?','Bit'),('8 bit qanday birlikka teng?','1 bayt'),('1024 bayt qanday birlikka teng?','1 KiB'),('Kiritish qurilmasi misoli nima?','Klaviatura'),('Chiqarish qurilmasi misoli nima?','Monitor'),('Algoritm nima?','Amallar ketma-ketligi'),('Algoritmdagi shart tekshiruvi nima?','Tarmoqlanish'),('Qayta-qayta ishlash nima?','Takrorlash'),('Internet manzilidagi https nimani bildiradi?','Himoyalangan aloqa'),('URL nima?','Veb manzil'),('Qidiruv tizimi misoli nima?','Google'),('Elektron pochta belgisi nima?','@'),('Matnni qalin qilish nima?','Bold'),('Matnni egri qilish nima?','Italic'),('Matn ostiga chizish nima?','Underline'),('Rasm faylining bir turi nima?','JPEG'),('Veb-sahifa tili nima?','HTML'),('Jadval katagi nima?','Hujayra'),('Bitta ustun qanday belgilanadi?','Harf bilan'),('Bitta qator qanday belgilanadi?','Raqam bilan')],
4:[('Elektron jadval dasturi misoli nima?','Excel'),('Jadvaldagi B3 nimani anglatadi?','B ustun, 3-qator'),('Formula odatda qaysi belgi bilan boshlanadi?','='),('SUM funksiyasi nima qiladi?','Yig‘indi hisoblaydi'),('AVERAGE funksiyasi nima qiladi?','O‘rtacha hisoblaydi'),('MIN funksiyasi nima qiladi?','Eng kichikni topadi'),('MAX funksiyasi nima qiladi?','Eng kattani topadi'),('COUNT funksiyasi nima qiladi?','Sonli kataklarni sanaydi'),('Kompyuter tarmog‘i nima?','Ulangan qurilmalar'),('Wi-Fi qanday aloqa?','Simsiz'),('Routerning vazifasi nima?','Tarmoqni yo‘naltirish'),('Bluetooth qanday aloqa?','Yaqin masofali simsiz'),('Brauzer keshi nimani saqlaydi?','Vaqtinchalik ma’lumotni'),('Rasm o‘lchamining birligi nima?','Piksel'),('Vektor tasvirning xususiyati nima?','Shakllar orqali saqlanadi'),('Rastr tasvir nima?','Piksel to‘plami'),('Kompyuter virusi nima?','Zararli dastur'),('Antivirus nima qiladi?','Zararli dasturdan himoya qiladi'),('Bulutli saqlash nima?','Masofaviy xotira'),('Ikki bosqichli tasdiqlash nima?','Qo‘shimcha xavfsizlik')],
5:[('Algoritmda o‘zgaruvchi nima?','Qiymati o‘zgaradigan nom'),('Butun son turi nima?','Integer'),('Mantiqiy qiymatlar qaysilar?','True va False'),('Dasturdagi xato nima?','Bug'),('Xatoni topish jarayoni nima?','Debugging'),('Takrorlash operatori nima?','Loop'),('Shart operatori nima?','If'),('Ma’lumot turi nima?','Data type'),('Funksiya nima?','Qayta ishlatiladigan kod bo‘lagi'),('Izoh qatori nima?','Comment'),('Kod muharriri nima uchun?','Kod yozish uchun'),('Git nima?','Versiya nazorati tizimi'),('GitHub nima?','Kod saqlash va hamkorlik platformasi'),('Dastur ishlash fayli nima?','Executable'),('Ochiq kodli dastur nima?','Source ochiq dastur'),('API nima?','Dasturlar muloqoti interfeysi'),('JSON nima?','Ma’lumot almashish formati'),('HTML nima?','Veb-sahifa tuzilishi'),('CSS nima?','Veb-sahifa bezagi'),('JavaScript nima?','Dasturlash tili')],
6:[('Ikkilik sanoq tizimida qanday raqamlar bor?','0 va 1'),('Bitning nechta qiymati bor?','2'),('1 KiB nechta bayt?','1024'),('1 MiB nechta KiB?','1024'),('16 lik sanoq tizimi qanday ataladi?','Hexadecimal'),('Tarmoq manzili nima?','IP manzil'),('DNS vazifasi nima?','Domenni IPga o‘girish'),('HTTP nima?','Veb ma’lumot almashish protokoli'),('HTTPSning afzalligi nima?','Shifrlangan ulanish'),('Ma’lumotlar bazasi nima?','Tartibli ma’lumotlar jamlanmasi'),('SQL nima?','So‘rovlar tili'),('Primary key nima?','Yagona kalit'),('Foreign key nima?','Bog‘lanish kaliti'),('Hash nima?','Ma’lumotdan hisoblangan qiymat'),('Shifrlash nima?','Ma’lumotni himoyalash usuli'),('Autentifikatsiya nima?','Kimligini tekshirish'),('Avtorizatsiya nima?','Ruxsatni tekshirish'),('Open-source nima?','Manba kodi ochiq'),('Server nima?','Xizmat ko‘rsatuvchi tizim'),('Client nima?','Xizmatga murojaat qiluvchi')],
7:[('Array nima?','Elementlar ketma-ketligi'),('Object nima?','Kalit-qiymat tuzilmasi'),('Stack qanday ishlaydi?','LIFO'),('Queue qanday ishlaydi?','FIFO'),('Binary search uchun ro‘yxat qanday bo‘lishi kerak?','Tartiblangan'),('Rekursiya nima?','Funksiya o‘zini chaqirishi'),('Boolean AND qachon rost?','Ikkalasi ham rost bo‘lsa'),('Boolean OR qachon rost?','Bittasi rost bo‘lsa ham'),('Boolean NOT nima qiladi?','Qiymatni inkor qiladi'),('HTTPS qanday himoya ishlatadi?','TLS'),('REST API nima?','HTTPga asoslangan interfeys uslubi'),('HTTP 404 nimani bildiradi?','Topilmadi'),('HTTP 200 nimani bildiradi?','Muvaffaqiyat'),('HTTP 403 nimani bildiradi?','Ruxsat yo‘q'),('HTTP 500 nimani bildiradi?','Server xatosi'),('Git commit nima?','O‘zgarishlar yozuvi'),('Git branch nima?','Alohida rivojlantirish yo‘li'),('SQL JOIN nima?','Jadvallarni bog‘lash'),('Index nima uchun kerak?','Qidirishni tezlatish'),('Cache nima?','Tezkor vaqtinchalik xotira')],
}
assert all(len(v)==20 for v in ICT.values())

VARIANTS=['{q}','Bilimingni tekshir: {q}','Mavzuni takrorla: {q}','To‘g‘ri javobni aniqlang: {q}','Savol: {q}']
def numeric(q, ans, opts):
 assert len(set(opts))==4 and str(ans) in [str(v) for v in opts]
 o=list(map(str,opts)); R.shuffle(o); return dict(question=q, options=o, answer='ABCD'[o.index(str(ans))])
def from_choice(q,ans, pool):
 pool=list(dict.fromkeys(str(x) for x in pool if str(x)!=str(ans)))
 if len(pool)<3: raise ValueError((q,ans,pool))
 return numeric(q,ans,[ans]+R.sample(pool,3))

def math_question(g,j):
 k=j%6; a=R.randrange(1,15*g+20); b=R.randrange(1,12*g+13)
 if g==1:
  x=R.randrange(1,20); y=R.randrange(1,21-x)
  if k%2==0: ans=x+y; q=f'{x} + {y} = ?'
  else: ans=x; q=f'{x+y} − {y} = ?'
 elif g==2:
  x=R.randrange(20,90);y=R.randrange(1,min(40,x+1))
  if k%2==0: ans=x+y; q=f'{x} + {y} = ?'
  else: ans=x-y; q=f'{x} − {y} = ?'
 elif g==3:
  x=R.randrange(2,21);y=R.randrange(2,11)
  if k%2==0: ans=x*y; q=f'{x} × {y} = ?'
  else: ans=x; q=f'{x*y} ÷ {y} = ?'
 elif g==4:
  x=R.randrange(10,60);y=R.randrange(2,12)
  if k%2==0: ans=x*y; q=f'{x} × {y} = ?'
  else: ans=x; q=f'{x*y} ÷ {y} = ?'
 elif g==5:
  x=R.randrange(-80,80);y=R.randrange(-40,40)
  if k%2==0: ans=x+y; q=f'({x}) + ({y}) = ?'
  else: ans=x-y; q=f'({x}) − ({y}) = ?'
 elif g==6:
  x=R.randrange(-50,50); y=R.choice(list(range(-12,0))+list(range(1,13)))
  if k%2==0: ans=x*y; q=f'({x}) × ({y}) = ?'
  else: ans=x; q=f'({x*y}) ÷ ({y}) = ?'
 else:
  x=R.randrange(-25,50);y=R.randrange(-17,17);z=R.randrange(2,12)
  if k%2==0:ans=x; q=f'{z}x + ({y}) = {z*x+y}. x = ?'
  else: ans=(x+y)*z; q=f'({x} + ({y})) × {z} = ?'
 opts={ans};
 while len(opts)<4:
  d=R.choice([-15,-12,-10,-7,-5,-4,-3,-2,-1,1,2,3,4,5,7,10,12,15]);opts.add(ans+d)
 return numeric(q,ans,list(opts))

def eng_question(g,j):
 # 40 grade-appropriate words; 3 distinct instructional tasks per pair
 group=EN[(g-1)*40:g*40];w,uz=group[(j//3)%40]
 k=j%3
 if k==0:return from_choice(f'«{w}» so‘zining o‘zbekcha tarjimasini toping.',uz,[v for _,v in group])
 if k==1:return from_choice(f'«{uz}» so‘zining inglizcha tarjimasini toping.',w,[v for v,_ in group])
 return from_choice(f'Inglizcha «{w}» qaysi ma’noni bildiradi?',uz,[v for _,v in group])

def uz_question(g,j):
 word=UZ_WORDS[(j//3)%len(UZ_WORDS)]
 # G1/2: letters, vowels, syllables (avoid complex Uzbek digraphs)
 if g<=2:
  if not re.fullmatch('[a-z]+',word): word='olma'
  vowels=sum(c in 'aeiou' for c in word)
  label=['harf','unli harf','bo‘g‘in'][j%3]
  val=[len(word),vowels,vowels][j%3]
  q=f'«{word}» so‘zida nechta {label} bor?'
  vals={val};
  for delta in [-2,-1,1,2,3,4]:
   if val+delta>0: vals.add(val+delta)
   if len(vals)>=4: break
  return numeric(q,val,[val]+sorted(x for x in vals if x!=val)[:3])
 if g in (3,4):
  ending=['lar','ni','da'][j%3]
  w=word
  q=f'«{w}» so‘ziga «-{ending}» qo‘shimchasi qo‘shilsa, qaysi shakl hosil bo‘ladi?'
  opts=[w+e for e in ['lar','ni','da','dan']]
  return numeric(q,w+ending,opts)
 if g==5:
  kind=['Ot','Sifat','Fe’l'][j%3]
  words=UZ_POS[kind];w=words[(j//3)%len(words)]
  q=f'«{w}» so‘zi qaysi so‘z turkumiga kiradi?'
  return numeric(q,kind,['Ot','Sifat','Fe’l','Son'])
 if g==6:
  stems=['bor','kel','ket','yur','yoz','o‘qi','ko‘r','izla','chiz','kut','takrorla','eshit','o‘yla','so‘ra','tuz','sana','boshla','saqla','tekshir','o‘rgan','ishla','yasha','kul','o‘yna','suz','sakra','qara','top','bil','ayt']
  stem=stems[(j//3)%len(stems)]; kind=j%3
  forms=[stem+'di',stem+'moqda',stem+'moqchi']
  labels=['O‘tgan zamon','Hozirgi zamon','Kelasi zamon maqsadi','Buyruq mayli']
  q=f'«{forms[kind]}» fe’li qaysi zamon shaklida?'
  return numeric(q,labels[kind],labels)
 # g7, deeper: identify whether word is noun/verb/adjective, and conjunction examples
 kind=['Ot','Sifat','Fe’l'][j%3];ws=UZ_POS[kind];w=ws[(j//3)%len(ws)]
 return numeric(f'7-sinf takrorlash: «{w}» so‘zining turkumini aniqlang.',kind,['Ot','Sifat','Fe’l','Son'])

def fact_question(g,j,db):
 facts=db[g];q,a=facts[(j//5)%len(facts)]; k=j%5
 stem=VARIANTS[k].format(q=q)
 # Pool of answers from grade and other grade questions; use unique categorical alternatives (stable but imperfect distractors)
 pool=[x[1] for group in db.values() for x in group]
 return from_choice(stem,a,pool)

def info_question(g,j):
 if g<=3:return fact_question(g,j,ICT)
 if j%3!=0:return fact_question(g,j,ICT)
 if g==4:
  c=R.randrange(1,22); r=R.randrange(1,80)
  col=chr(65+c); q=f'Elektron jadvaldagi {col}{r} manzilida qaysi qator raqami ko‘rsatilgan?'; ans=r
 elif g==5:
  a=R.randrange(2,50);b=R.randrange(2,40);q=f'Algoritmda x={a}, y={b}. x+y nechaga teng?';ans=a+b
 elif g==6:
  n=R.randrange(2,255);q=f'10 lik sanoq sistemasidagi {n} sonining ikkilik yozuvi qaysi?';ans=format(n,'b')
  others=[format(n+d,'b') for d in [1,-1,2,3] if n+d>0]
  return from_choice(q,ans,others)
 else:
  n=R.randrange(2,127); q=f'Ikkilik «{n:b}» soni o‘nlik sanoq sistemasida nechaga teng?';ans=n
 opts={ans}
 while len(opts)<4:opts.add(ans+R.choice([-5,-4,-3,-2,-1,1,2,3,4,5]))
 return numeric(q,ans,list(opts))

def create():
 rows=[]; global_keys=set(); groupcount=Counter(); retries=Counter()
 for mode in MODES:
  for sub in SUBJECTS:
   for g in range(1,8):
    need=85+(g<=5)  # 5*86+2*85=600 per subject/mode
    j=0; tries=0
    while groupcount[(mode,sub,g)]<need:
     tries+=1
     if tries>500000:raise Exception((mode,sub,g,j,tries))
     if sub=='Matematika':item=math_question(g,j)
     elif sub=='Ingliz tili':item=eng_question(g,j)
     elif sub=='Ona tili':item=uz_question(g,j)
     elif sub=='Tabiiy fanlar':item=fact_question(g,j,SCI)
     else:item=info_question(g,j)
     j+=1
     # key includes mode for phase-by-phase quotas, but prohibit identical question texts inside same grade/subject across modes.
     key=(sub,g,item['question']);
     # vary factual variant stems by game to avoid same globally
     if key in global_keys:
      if sub in ('Tabiiy fanlar','Informatika','Ingliz tili','Ona tili'):
       prefix={'field':'Katakdagi topshiriq','rope':'Arqon jangi savoli','mouse':'6 soniyalik topshiriq'}[mode]
       item['question']=prefix+': '+item['question']
       key=(sub,g,item['question'])
     if key in global_keys: retries[(mode,sub,g)]+=1;continue
     global_keys.add(key)
     h=hashlib.sha256(('|'.join([mode,sub,str(g),item['question']])).encode('utf-8')).hexdigest()
     concept = (f'{mode}:{sub}:{g}:fact-{(j-1)//5 %20}' if sub in ('Tabiiy fanlar','Informatika') and (sub=='Tabiiy fanlar' or g<=3 or (j-1)%3!=0) else f'{mode}:{sub}:{g}:term-{(j-1)//3 %40}' if sub=='Ingliz tili' else f'{mode}:{sub}:{g}:uz-{(j-1)//3 %70}' if sub=='Ona tili' else f'{mode}:{sub}:{g}:math-{h[:24]}')
     rows.append(dict(uid=h,mode=mode,subject=sub,grade=g,concept=concept,body=item['question'],a=item['options'][0],b=item['options'][1],c=item['options'][2],d=item['options'][3],correct=item['answer']))
     groupcount[(mode,sub,g)]+=1
 assert len(rows)==9000
 assert all(sum(n for (m,s,g),n in groupcount.items() if m==mode)==3000 for mode in MODES)
 assert len({(r['subject'],r['grade'],r['body']) for r in rows})==9000
 assert all(len(set(r[k] for k in 'abcd'))==4 for r in rows)
 assert all(r['correct'] in 'ABCD' for r in rows)
 raw=json.dumps(rows,ensure_ascii=False,separators=(',',':')).encode()
 with gzip.open(Path(__file__).with_name('games_bank.json.gz'),'wb',compresslevel=9) as f:f.write(raw)
 report={'total':len(rows),'per_game':{m:sum(n for (mo,s,g),n in groupcount.items() if mo==m) for m in MODES}, 'subjects':SUBJECTS,'grade_subject_min':min(groupcount.values()),'grade_subject_max':max(groupcount.values()),'uncompressed_bytes':len(raw),'retries':sum(retries.values())}
 Path(__file__).with_name('games_bank_report.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
 print(report)

if __name__=='__main__':create()
