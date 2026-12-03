# Hipertrofi — Antrenman & Beslenme Takibi

Tek kullanıcılık, Türkçe bir antrenman ve beslenme takip uygulaması.
Arayüz "Modernist" tasarım sistemiyle kurulu: açık zemin, Archivo tipografisi,
tek kırmızı vurgu, sıfır köşe yarıçapı ve 2px kurallar — kart gölgesi yok,
düzeni çizgiler kurar.
Telefonda gerçek bir mobil uygulama olarak (Expo Go / APK), bilgisayarda tarayıcıdan çalışır.
Tüm veriler cihazda saklanır — sunucu, hesap veya internet gerekmez.

## Telefona kurulum — ana ekranda simge

Uygulama **kurulabilir bir PWA** olarak yayınlanıyor: bir kez kurduktan sonra
telefonun ana ekranında kendi simgesiyle durur, tam ekran açılır (tarayıcı çubuğu
görünmez) ve internet olmadan da çalışır. App Store / Play Store hesabı,
Expo Go, bilgisayar — hiçbiri gerekmez.

### 1. Yayına al (bir kez, ~2 dakika)

1. Bu dalı `main`'e birleştir (Pages iş akışı `main`'den çalışır).
2. GitHub'da depo **Settings → General → Danger Zone → Change visibility → Public**.
   (GitHub Pages ücretsiz hesapta yalnızca public depolarda çalışır. Depoda kişisel
   veri yok — antrenman ve kilo kayıtların yalnızca telefonunda tutulur, buraya
   hiçbir şey gönderilmez.)
3. **Actions** sekmesinde "Deploy PWA to GitHub Pages" yeşile dönünce adresin hazır
   (Pages ayarını iş akışı kendisi açar; açmazsa Settings → Pages → Source:
   GitHub Actions seçip işi yeniden çalıştır):

   `https://cetin-ckaya.github.io/hypertrophy-log-/`

Bundan sonra `main`'e her push otomatik yayınlanır.

### 2. Ana ekrana ekle

- **iPhone (Safari ile açman şart):** adresi aç → alttaki **Paylaş** simgesi →
  **Ana Ekrana Ekle** → **Ekle**. Simge ana ekranda belirir, dokununca tam ekran açılır.
- **Android (Chrome):** adresi aç → sağ üst **⋮** → **Uygulamayı yükle**
  (veya çıkan "Ana ekrana ekle" bildirimi).

Veriler o cihazın tarayıcısında saklanır; simgeden açtığında hep aynı verilere
dönersin. Yedek için Ayarlar → Yedekleme'den JSON al.

## Geliştirme (isteğe bağlı)

```bash
npm install
npm start        # Expo Go ile telefonda veya 'w' ile tarayıcıda
npm run build:web  # PWA çıktısı -> dist/
```

## Ne yapar

### Antrenman
- **Kendi programını yazabilirsin:** Ayarlar → Program → "Kendi programını yaz". Günleri,
  sıralamayı (dinlenme günleri dahil), her günün hareketlerini ve set / tekrar aralıklarını
  sen belirlersin; listede olmayan bir hareketi ad, kas grubu ve tip vererek ekleyebilirsin.
  Kendi programların düzenlenebilir ve silinebilir; hazır programlar olduğu gibi kalır.
- **Hazır iki program, Ayarlar'dan seçilir:**
  - *Hipertrofi · Push/Pull/Legs* — Pull 1 → Push 1 → Legs → Dinlenme → Pull 2 → Push 2 → Dinlenme,
    tüm hareketlerde 6–8 tekrar.
  - *Kalça ağırlıklı · 5 gün* — Kalça&Bacak → Sırt&Omuz → Kalça&Bacak (izolasyon) → Dinlenme →
    Kol&Sırt → Kalça&Bacak → Dinlenme; her günün sonunda "Eğim 10 / Hız 5 · 20 dakika yürüyüş"
    kartı çıkar. Kendi tekrar aralıklarıyla gelir (4×8-10, 3×12 gibi).
  - Program değiştirmek döngüyü başa alır; geçmiş kayıtlar ve rekorlar korunur.
- **Döngü:** antrenmanı tamamlayınca sıradaki güne otomatik geçer; ana ekrandan manuel de seçebilirsin.
- Her hareket için set set **ağırlık (kg)** ve **tekrar** girişi; büyük +/− butonları ve numerik klavye.
- **Geçen sefer aynı antrenmanda ne yaptığın** her hareketin hemen altında görünür
  (örn. `107,5 kg × 6, 107,5 kg × 5`).
- **Hedef tekrar aralığı: tüm hareketlerde 6–8.**
- **Progressive overload önerisi** — overload sadece ağırlık artışı değil,
  aynı ağırlıkta tekrar artışı da sayılır:
  - Tüm work-set'lerde hedef aralığın üst sınırına ulaştıysan → ağırlığı artır
    (yani tüm work-set'lerde üst sınıra ulaşınca).
  - Uyarı ne kadar artıracağını söylemez, yalnızca artırman gerektiğini belirtir — miktara
    sen karar verirsin.
  - Ağırlık aynı kalıp **set başına ortalama tekrar arttıysa** → "Overload ✓",
    aynı ağırlıkta kalıp üst sınıra taşıman söylenir.
  - Hiçbiri olmadıysa → aynı ağırlıkta kal.
  - Aynı ağırlıkta 3 antrenman boyunca **ne ağırlık ne tekrar** artmadıysa →
    deload / form kontrolü uyarısı.
- Setler arası **dinlenme sayacı** (varsayılan 120 sn, ±30 sn ayarlanabilir, bitince titreşim).
- Yeni antrenman açıldığında setler önerilen ağırlıkla önden doldurulur.

### Torso / Limbs programı (varsayılan)
- Haftanın sabit günlerine bağlı: **Pzt Torso A · Sal Limbs A · Per Torso B · Cum Limbs B**,
  diğer günler dinlenme. "Bugün" ekranı günü takvimden gösterir; kaçırılan bir gün
  "Kaçırdığın günü çalış" / "Başka bir gün çalış" ile elle seçilir.
- Her hareketin altında tempo (3-1-0-1), RIR hedefi ve ağır/hafif set notu görünür.
  "5-9 / 8-12" hareketlerde 1. set 5-9, sonraki setler 8-12 tekrar aralığıyla
  değerlendirilir; "ağırlığı artır" önerisi her setin kendi üst sınırına bakar.
- 0 kg / 0 tekrar girilen set **atlandı** sayılır, ilerleme hesaplarına katılmaz.
- Limbs B Preacher Curl'de 1. set **12,5 kg × 9** eşiği geçilince uyarı çıkar;
  "3. seti kalıcı ekle" ile plana eklenir.
- Eski programlar (Push/Pull/Legs, kalça) Ayarlar'da seçilebilir durumda kalır.
- **Hazır programlar da düzenlenebilir** (Ayarlar → Program → Düzenle): günleri haftanın başka
  gününe taşı, antrenmanı dinlenmeye çevir / dinlenmeye yeni gün aç; hareket, set sayısı,
  tek aralık ya da ağır + hafif set (ör. 5-9 / 8-12), RIR ve tempo değiştirilebilir. Aynı
  kimlikle kaydedildiği için geçmiş kayıtlar bağlı kalır; "Varsayılana döndür" orijinali geri getirir.

### Hatırlatıcılar ve telefona bildirim
- Sabah tartı (09:00; Cuma: "Tartıl, kol ve bel ölçünü gir."), antrenman günü (15:00),
  gainer + D3K2 (12:00), Cuma check-in (20:00). Saatler ve açma/kapama Ayarlar → Hatırlatıcılar'da.
- Vakti gelen hatırlatıcılar "Bugün" ekranının üstünde kart olarak çıkar. Tartı ve gainer
  kartları o gün kilo girildiyse / gainer "yedim" işaretlendiyse çıkmaz.
- **Telefona bildirim:** `.github/workflows/reminders.yml` 15 dakikada bir çalışır ve
  vakti gelen hatırlatıcıyı Web Push ile gönderir (5–20 dk gecikebilir). Kurulum:
  1. Uygulamayı ana ekrana ekle ve oradan aç (iOS 16.4+).
  2. Ayarlar → Telefona bildirim → "Bildirim izni ver ve kodu oluştur" → "Kodu kopyala".
  3. GitHub → Settings → Secrets and variables → Actions → New repository secret →
     Name: `PUSH_CONFIG`, Secret: kopyalanan kod.
  4. Actions → "Hatırlatıcı bildirimleri" → Run workflow → deneme bildirimi gelir.
  Saatleri değiştirince kodu yeniden oluşturup `PUSH_CONFIG`'i güncelle. Sunucu
  telefondaki veriyi göremediği için bildirimlerde "kilo/gainer girildiyse gönderme"
  koşulu uygulanmaz (yalnızca kartlarda uygulanır).

### Haftalık check-in ve vücut ölçümleri
- İstatistik → "Haftalık özeti kopyala": Pazartesi–Cuma haftasının kilo, antrenman
  (geçen haftayla, 1. setin Epley 1RM'ine göre %1 eşikli ↑ / = / ↓), uyarı ve kol
  ölçüsü özetini düz metin olarak panoya kopyalar. Önceki haftalar da seçilebilir.
- Vücut ölçümleri (İstatistik): kol ve bel haftalık, göğüs aylık ve isteğe bağlı; tarih + cm.
  Kol ve bel grafiğinde ölçüm noktaları + 4 haftalık hareketli ortalama. 28 Kas 2026 öncesi kol
  ölçümleri farklı koşullarda alındığı için soluk gösterilir, ortalama ve karşılaştırmaya girmez.
  Check-in'de ÖLÇÜMLER bölümü: bu hafta, geçen hafta, fark ve 4 haftalık ortalama.
- Dead Hang (Limbs A ve B'nin sonunda, 2 set) süreyle (sn) girilir; ilerleme 1. setin süresine göre.

### Beslenme
- Günde 3 ana öğün + 1 ara öğün, gramajları ile listelenir; öğünü yediğinde işaretlersin.
- Günlük kalori ve makrolar üstte canlı, hedefe göre yüzde barıyla.
- **Kalori her gün sabit:** antrenman ve dinlenme gününde aynı plan uygulanır. Gün tipi
  yalnızca etiket olarak tutulur, gramajları değiştirmez.
- Gramajları o güne özel düzenleyebilir, besin ekleyip çıkarabilirsin;
  "Plan" sekmesinden varsayılan planı değiştirirsin (geçmiş günler korunur).
- 22 besinlik veritabanı (100 g / 100 ml, USDA referans değerleri; çiğ-kuru ölçü, ayrıca
  pişmiş tavuk göğsü ve pişmiş pirinç) + kendi besinini ekleme.

### Profilden otomatik kalori ve makro hesabı

Ayarlar → Profil'de **cinsiyet, yaş, boy, kilo, aktivite seviyesi ve hedef** (hacim / koruma /
kesim) seçilir. Uygulama **Mifflin-St Jeor** ile bazal metabolizmayı, aktivite katsayısıyla
günlük harcamayı ve hedefe göre başlangıç kalorisini hesaplar:

| | Formül |
|---|---|
| BMR (erkek) | 10 × kg + 6,25 × cm − 5 × yaş + 5 |
| BMR (kadın) | 10 × kg + 6,25 × cm − 5 × yaş − 161 |
| Harcama | BMR × 1,2 / 1,375 / 1,55 / 1,725 (hareketsiz → çok aktif) |
| Hedef kalori | Harcama + 350 (hacim) · 0 (koruma) · −400 (kesim) |
| Protein | 2,0 g/kg (hacim, koruma) · 2,2 g/kg (kesim) |
| Yağ | Kalorinin %25–28'i, en az 0,6 g/kg |
| Karbonhidrat | Kalan kalori |

Hesap, kilo girişin varsa **son 7 günün ortalaması** üzerinden yapılır. Sonuç bir kart olarak
gösterilir ve **"Hesaplanan hedefi uygula"** dediğinde geçerli olur — mevcut hedefin sessizce
değişmez. Uyguladıktan sonra aşağıdaki haftalık otomatik ayar bu başlangıç değeri üzerinden
çalışmaya devam eder.

### Kilo takibi ve haftalık kalori değerlendirmesi
- Her sabah kilo girişi, **7 günlük hareketli ortalama** ve grafik (günlük nokta + ortalama çizgisi).
- Değerlendirme **her pazar** yapılır: son 7 günün ortalaması ile önceki 7 günün ortalaması
  karşılaştırılır ve sonuç **Beslenme ekranında** öneri olarak çıkar. Pazar günü açılan öneri,
  sen onaylayana veya reddedene kadar orada durur.
- Bekleyen öneri yokken Beslenme ekranında yine de "Haftalık kalori değerlendirmesi" paneli
  durur: mevcut trend, kaloriyi artırman / sabit bırakman / azaltman gerektiği ve önerinin
  çıkacağı pazar tarihi yazar.
- Hedef artış hızı **haftada 0,25–0,5 kg**:

  | Haftalık değişim | Uygulamanın önerisi |
  |---|---|
  | Kilo düşüyor | +250 kcal |
  | < 0,25 kg | +150 kcal |
  | 0,25–0,5 kg | değişiklik yok |
  | > 0,5 kg | −150 kcal |

- Kalori değişimi **karbonhidrattan** (pirinç) yapılır, Öğün 2 ve Öğün 3'e eşit dağıtılır;
  tavuk gramajına dokunulmaz.
- Öneri bir **kart olarak gösterilir; onaylayana kadar hiçbir şey değişmez.**
  Onaylarsan hedef ve gramajlar güncellenir, reddedersen kayıt geçmişte kalır.

### İstatistikler
- Hareket bazında ağırlık ve tahmini 1RM grafiği (Epley: `ağırlık × (1 + tekrar / 30)`).
- Kas grubu bazında haftalık hacim (set × tekrar × ağırlık) yığın grafiği.
- Kişisel rekorlar, antrenman geçmişi.
- Haftalık ortalama kalori alımı, kalori hedefinin zaman içindeki değişimi, öğün tutturma oranı.

### Veri
- Veriler cihazda (`AsyncStorage`) tutulur, uygulama kapansa da kalır ve **offline çalışır**.
- Ayarlar → Yedekleme'den **JSON dışa aktarma** (paylaş / indir / panoya kopyala) ve
  dosyadan veya yapıştırarak **geri yükleme**.

## Varsayılan öğün planı

Hedefler: **3.470 kcal · protein 160 g · yağ 74 g**. Protein ve yağ sabit
tutulup kalan kalori pirinçten tamamlandığı için karbonhidrat **524 g**'a çıkar.

Plan toplamı: **3.470 kcal · P 160 g · K 524 g · Y 74 g** (hedef aralığı 3.400–3.500).

| | Öğün 1 — Yurt Kahvaltısı | Ara Öğün — Gainer | Öğün 2 — Antrenman sonrası | Öğün 3 — Akşam |
|---|---|---|---|---|
| | Yurt kahvaltısı (tahmini) 250 g | Gainer 200 g | Tavuk göğsü (çiğ) 225 g | Tavuk göğsü (çiğ) 225 g |
| | | | Pirinç (kuru) 210 g | Pirinç (kuru) 205 g |
| | | | Zeytinyağı 25 ml | Zeytinyağı 25 ml |
| **Toplam** | 250 kcal · P 10 · K 34 · Y 8 | 744 kcal · P 20 · K 162 · Y 1 | 1.247 kcal · P 65 · K 166 · Y 32 | 1.229 kcal · P 65 · K 162 · Y 32 |

**Yurt kahvaltısı** içeriği her gün değiştiği için tek bir tahmini besinle
sayılır: `Yurt kahvaltısı (tahmini)`, 100 g başına 100 kcal · P 4 · K 13,6 · Y 3,2.
Yani **gramajı doğrudan tahmini kaloridir** — 250 g = 250 kcal. Kesin olan 1
haşlanmış yumurtanın proteini (~6,3 g) bu 10 g'ın içinde; kalanı ekmek/peynir
payı. Kahvaltı daha büyükse gramajı 300'e çek (300 kcal), daha küçükse 200'e.

**Gainer** etiketi **200 g** için 744 kcal · P 20 · K 162 · Y 1,4 ve 2.500 mg
Creapure® kreatin verir; veritabanında 100 g başına 372 kcal · P 10 · K 81 ·
Y 0,7 olarak tutulur.

**Dinlenme günü:** plan değişmez — kalori her gün aynıdır.

**Çiğ mi pişmiş mi:** plandaki tavuk göğsü ve pirinç gramajları **çiğ / kuru**
ağırlıktır (225 g çiğ tavuk ≈ 160–170 g pişmiş, 210 g kuru pirinç ≈ 550 g pişmiş).
Tabağı pişmiş tartıyorsan veritabanındaki "Tavuk göğsü (pişmiş)" ve
"Pirinç (pişmiş)" besinlerini kullan.

Gramajlar Beslenme → "Plan" sekmesinden değiştirilebilir; hedef kalori de
Ayarlar'dan ayarlanır. Plan ile hedef arasında 40 kcal'dan fazla fark oluşursa
Beslenme ekranında uyarı kartı ve tek dokunuşluk **"Planı dengele"** düğmesi çıkar:
fark karbonhidrattan (pirinç) kapatılır.

## Teknoloji

React Native + Expo (SDK 57) · TypeScript · zustand + AsyncStorage (kalıcı state) ·
Archivo (@expo-google-fonts) · react-native-svg (grafikler, harici chart kütüphanesi yok) ·
dört sekmeli özel navigasyon (Bugün / Antrenman / Beslenme / İstatistik) ·
servis çalışanı ile çevrimdışı PWA, GitHub Actions ile Pages'e otomatik yayın.

Tasarım belirteçleri `src/theme.ts` içinde tek yerde toplanır: zemin `#F3F2F2`,
mürekkep `#201E1D`, vurgu `#EC3013`, yarıçap `0`, kural kalınlıkları `2px` / `1px`.

```
App.tsx                  sekme kabuğu
src/data/program.ts      hareket kataloğu, hazır programlar, özel içerik kayıt defteri
src/data/foods.ts        besin veritabanı ve varsayılan plan
src/logic/               progression, beslenme, kilo/otomatik ayar, enerji hesabı, tarih
src/store/store.ts       kalıcı state ve tüm aksiyonlar
src/components/          ortak arayüz bileşenleri ve grafikler
src/screens/             Bugün, Antrenman (oturum/geçmiş/rekor), Beslenme
                         (günlük/besin veritabanı), İstatistik (grafik/kilo/ayar özeti),
                         Ayarlar, Program düzenleyici
public/                  PWA manifesti, servis çalışanı, ana ekran simgeleri
scripts/pwa-postbuild.mjs  web çıktısını kurulabilir PWA'ya çevirir
.github/workflows/       GitHub Pages yayın iş akışı
```

## Komutlar

```bash
npm start        # Expo geliştirme sunucusu (QR kod)
npm run web      # tarayıcıda aç
npm run android  # bağlı Android cihaz/emülatör
npm run ios      # iOS simülatörü (macOS)
npm run typecheck
```
