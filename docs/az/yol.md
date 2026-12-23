# Yol — çatdırılma marşrutları

Yol bir gün üçün sifarişləri reyslərə bölür: hansı maşın hansı mağazalara, hansı ardıcıllıqla gedəcək. Hər reys anbardan başlayır və anbarda bitir.

## 1. Sifarişləri yükləmək

1. Yuxarı paneldə **Excel İdxal** düyməsini basın və Excel faylını seçin.
2. Sütunların adları tanınarsa, sifarişlər dərhal yüklənir. Tanınmazsa, uyğunlaşdırma pəncərəsi açılır: hər sahə üçün faylın sütununu seçin.
3. Nümunə fayl lazımdırsa, **Excel İdxal** düyməsinin yanındakı vərəq nişanını basın: şablon endirilir.

Faylın əsas sütunları (şablonda onlar rus dilindədir):

- **номер заказа** — sifariş nömrəsi;
- **название магазина**, **код** — mağazanın adı və kodu;
- **обьем заказа**, **вес**, **sətir** — həcm (m³), çəki (kq), sətir sayı;
- **регион**, **время**, **дата отправки** — region, vaxt slotu, göndərmə tarixi;
- **широта**, **долгота** — koordinatlar. Boşdursa, mağaza sorğu kitabçasından götürülür;
- **тип грузовика** — yalnız bu maşın tipi ilə getmək olar (istəyə görə);
- **номер маршрута** — hazır reys nömrəsi; doludursa, reys fayldakı kimi qurulur (istəyə görə);
- **откуда** — mağazalar arası daşıma üçün göndərən mağazanın kodu və ya adı (istəyə görə, aşağıda baxın).

Fayldakı mağaza məlumatları sorğu kitabçası ilə üst-üstə düşməzsə, proqram hansının əsas olduğunu soruşur.

## 2. Mağazalar arası daşıma

Mal bəzən anbardan deyil, bir mağazadan başqa mağazaya aparılır. Belə sifariş **daşıma** adlanır.

- Maşın anbardan çıxır, malı **göndərən mağazadan götürür**, **alan mağazaya aparır** və anbara qayıdır.
- Götürmə və çatdırılma həmişə **eyni reysdə** olur, götürmə həmişə **əvvəl** gəlir.
- Reysdə adi sifarişlər də varsa, reys yenə anbardan başlayır və anbarda bitir. Yalnız daşımalardan ibarət reys də anbardan çıxıb anbara qayıdır.
- Bütün marşrutlaşdırıcılar bu qaydaya əməl edir: SMART, SISR, HGS, süni intellekt (AI) rejimi və siyahıdakı bütün digər alqoritmlər.

Daşımanı iki yolla əlavə etmək olar:

1. **Excel ilə.** **откуда** sütununa göndərən mağazanın kodunu və ya adını yazın. Sətirin özü alan mağazadır (həcm, çəki, tarix, slot). Sütun boşdursa, sifariş adi qaydada anbardan gedir. Göndərən mağaza nə faylda, nə sorğu kitabçasında tapılmazsa, sifariş adi çatdırılma kimi qalır və yükləmə mesajında bu mağazanın kodu göstərilir.
2. **Əllə.** Yuxarı paneldə **iki ox** düyməsini basın («Mağazalar arası daşıma əlavə et»). Göndərən və alan mağazanı seçin, həcmi, çəkini, tarixi və slotu yazın, **Daşımanı əlavə et** düyməsini basın. Sonra marşrutlaşdırmanı işə salın.

Daşımanı necə tanımaq olar:

- mağaza kartında və reysin təfərrüatında bənövşəyi nişan **«Götürmə → mağaza»** — maşın burada malı götürür;
- mavi nişan **«Daşıma ← mağaza»** — mal buraya başqa mağazadan gəlir;
- xəritədə mağaza nişanının yanında **↑ həcm** (götürmə) və **↓** (daşıma ilə gələn mal).

Maşının yükü reys boyu dəqiq hesablanır:

- maşın anbardan reysin bütün adi sifarişləri ilə çıxır;
- hər çatdırılmada yük azalır, götürmədə daşınan həcm və çəki qədər artır, daşımanın çatdırılmasında yenə azalır;
- tutum yükün cəmi ilə deyil, reys boyu **ən yüksək yük** ilə yoxlanılır.

Nümunə: maşının tutumu 10 m³, anbardan 10 m³ çıxır (A mağazasının sifarişi 1 m³ + digərləri 9 m³), A mağazasından 2 m³ götürmək lazımdır. A birinci dayanacaq ola bilməz: orada yük 10 − 1 + 2 = 11 m³ olardı. Başqa mağazaya çatdırılmadan sonra 2 m³ yerləşir.

**SISR**, **HGS** və **SMART** götürmə ilə çatdırılma arasında başqa mağazalara da girə bilər, əgər bu kilometri azaldırsa və yük hər hissədə tutuma sığırsa. Digər alqoritmlər daşımanı ehtiyatla hesablayır: daşınan yükü anbardan götürülmüş kimi sayır.

Vacib məqamlar:

- Götürmə nöqtəsinin öz həcmi və çəkisi 0-dır, daşınan yük götürmədən çatdırılmaya qədər maşında sayılır.
- Yükləmə faizi, maşının seçilməsi və reysin yoxlanması reys boyu ən yüksək yükə görə hesablanır.
- Götürmə nöqtələri «reysdə mağaza sayı» və «reysdə region sayı» limitlərinə daxil deyil. Növbənin uzunluğu isə yol və dayanma vaxtı ilə birlikdə hesablanır.
- Götürməni və ya çatdırılmanı əllə başqa reysə keçirsəniz, proqram cütü özü düzəldir: götürmə çatdırılma ilə eyni reysə, ondan əvvələ qoyulur. Çatdırılma reysdən çıxarılsa, götürmə də çıxır.

## 3. Marşrutları qurmaq

1. **Marşrutlaşdırıcı** düyməsini (yuxarıda, ayarlar nişanı) basın.
2. **Ümumi parametrlər** bölməsində limitləri yazın: maşının həcmi və çəkisi, reysdə mağaza və region sayı, reys və kilometr qiyməti, dayanma vaxtı.
   - **Maşının icazəli artıq yükü** — reys maşının tutumunu neçə faiz keçə bilər (çəki, həcm, sətir). Standart 3 %. Bütün üsullar və yoxlamalar bu rəqəmi istifadə edir; 0 yazsanız, heç bir artıq yükə icazə yoxdur.
   - **Böyük sifarişləri hissələrə böl** — sifariş ən böyük uyğun maşından böyükdürsə, marşrutlaşdırmadan əvvəl hissələrə bölünür. Məsələn, 25 m³ sifariş, maşınlar 10 m³ → 10 + 10 + 5. Hissələr ayrı reyslərə düşə bilər, mağaza kartında «hissə 1/3» kimi işarələnir, Excel ixracında «Часть заказа» sütunu var. Qalıq icazə verilən artıq yükə sığırsa (məsələn, 10 m³ maşına 10,2 m³), sifariş bölünmür.
3. **Nəqliyyat tipləri** bölməsində maşın tiplərini və hər tipdən neçə maşın olduğunu yazın.
4. **Hesablama üsulunu** seçin. Üç əsas üsul ayrıca göstərilib: **SISR** (adətən ən yaxşı), **HGS** («Keyfiyyət» üçün) və **SMART**. Onlar daşımaları və reys boyu yükü dəqiq hesablayır. Digər üsullar altdakı siyahıdadır.
   - **Üsullar nə ilə fərqlənir** — hər üsulun necə işlədiyi və nə vaxt uyğun olduğu.
   - **Ən yaxşı planı nə qədər axtarmalı** — «Sürətli», «Balans» və ya «Keyfiyyət».
   - **Testdə yoxla** — seçilmiş üsul və SMART eyni sınaq sifarişlərini hesablayır, rəqəmlər yan-yana görünür. Planınız dəyişmir.
5. **Marşrutlaşdırmanı başlat** düyməsini basın. Hesablama gedərkən onu ləğv etsəniz, əvvəlki plan yerində qalır.
6. Nəticə pəncərəsi yeni planın əvvəlkindən neçə manat ucuz və ya baha olduğunu yazır. Cədvəldə xərc, yol, maşınlar, yüklənmə və sifarişlər yan-yanadır. **Yeni planı saxla** və ya **Əvvəlki planı qaytar** düyməsini basın.

Marşrutlaşdırıcının digər düymələri:

- **Neçə maşın daha sərfəlidir** — proqram az və çox maşınla bir neçə variantı hesablayır və xərclərini müqayisə edir.
- **Mağazalar üçün qaydalar**:
  - **Birlikdə** — bu mağazalar eyni maşında gedir;
  - **Ayrı** — bu iki mağaza eyni maşına düşmür;
  - **Bərkidilib** — mağaza öz maşınında qalır, sabitlənmiş marşrut isə yenidən hesablamada dəyişmir.

## 4. Reysləri yoxlamaq və dəyişmək

- Sol paneldə **Marşrutlar** bölməsində reysin üzərinə basın: təfərrüat pəncərəsində mağazalar sıra ilə, hər addımın kilometri, yük, qiymət və yoxlama görünür.
- Oxlarla mağazanın sırasını dəyişin, siyahıdan başqa reysə keçirin.
- Xəritədə reysin xəttinin üzərinə gətirin və ya basın: digər reyslər solğunlaşır.
- Xəritədə mağazanın nişanını sağ düymə ilə basın: mağazanın kartı açılır. **Esc** və ya boş yerə basmaq onu bağlayır.
- Silmədən, köçürmədən və ya fayl yükləmədən sonra aşağıda qısa mesaj çıxır. Oradakı **Geri al** düyməsi dəyişikliyi dərhal qaytarır. **Ctrl+Z** də son əməliyyatı ləğv edir.
- **Əməliyyat tarixçəsi** bölməsində hər addım yazılır. **Nə dəyişib** planı əvvəl və sonra göstərir, **Bundan əvvəlki planı qaytar** onu geri qaytarır.
- **Marşrutların yoxlanması** — çəki, həcm, təkrar sifarişlər və yol üzrə bütün qeydlər bir pəncərədə.
- **Ssenarilər** — planı adla saxlayın və sonra müqayisə edin.

## 5. Xəritə alətləri

- **Maneələr (bağlı yollar)** — nöqtə, küçə və ya zona kimi bağlı yol əlavə edin. Marşrutlaşdırıcı onu dolanır: SISR, HGS və SMART mağazaları reyslərə bölərkən dolama yolun məsafəsini nəzərə alır, reysin xətti və kilometri isə hər alqoritmdə dolama yolla hesablanır. Əsas xəritə serveri (Valhalla) işləmirsə, dolama yol OSRM serveri ilə tapılır; heç bir server əlçatan deyilsə, məsafə təxmini artırılır. Dolama yol tapılmayan reys «Maneədən keçir» kimi işarələnir.
- **Küçələr** — küçələri rənglə işarələyin və onların mağazalarını seçin.
- **Analitika** — reyslərin yükü, yürüşü və regionları üzrə xülasə.

## 6. Nəticəni ixrac etmək

- **Marşrutların ixracı** — Excel faylı: reyslərin xülasəsi və hər dayanacaq sıra ilə. «Тип остановки» sütunu adi çatdırılmanı, daşımanın götürməsini və çatdırılmasını göstərir.
- **Sürücü vərəqləri** — hər reys üçün A4 səhifə, QR kod və WhatsApp ilə. Ətraflı: **Gün** təlimatı.
- PDF — reyslərin hesabatı; daşıma nöqtələri ayrıca qeyd olunur.

## 7. Məlumatların saxlanması

Məlumatlar hər dəyişiklikdən sonra özü saxlanılır. Bulud aktivdirsə (yaşıl bulud nişanı), eyni linki açan hər cihaz eyni məlumatları görür.
