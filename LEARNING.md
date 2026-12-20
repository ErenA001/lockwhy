# LockWhy ile Öğrenme Rehberi

Bu doküman projedeki kavramları, mimari kararları ve nedenlerini anlatır. Önce `README.md`'yi okuyup `npm test` komutunu çalıştır, sonra bu rehberle kodu gez.

## 1. Kavramlar

### Yönlendirilmiş graf ve yol bulma
Bağımlılıklar yönlendirilmiş bir graftır: `A → B` "A, B'yi ister" demektir. Kök proje (`""`) tüm yolların başlangıcıdır.
- **BFS** en kısa yolu verir (kenar sayısı olarak). `why` komutundaki vurgulanan yol BFS'in `parent` haritasından geri kurulur.
- **DFS** tüm yolları sayar/listeler. Aynı yolda aynı düğümü iki kez ziyaret etmeyerek (`onPath` kümesi) sonsuz döngüyü engeller.

### Üstel yol patlaması
Katmanlı bir "elmas" graf, `2^n` yola sahip olabilir. Bu yüzden üç savunma vardır:
1. **Budama:** hedefe hiç ulaşamayan düğümlere DFS ile girilmez (ters erişilebilirlik kümesi).
2. **Üst limit:** `--max-paths` ve `DFS_STEP_BUDGET` DFS'i sınırlar.
3. **Memoization ile sayım:** toplam yol sayısı, her bileşen için bir kez hesaplanır ve `PATH_COUNT_CAP` değerinde doyar (saturate).

### Derinlik sınırı: özyineleme yerine açık yığın
Üstel patlama *genişlik* sorunudur; çağrı yığını taşması ise *derinlik* sorunudur. İkisi ayrı savunma ister. `step budget` yalnızca iş miktarını sınırlar, yığın derinliğini değil: 20.000 düğümlük bir zincirde özyinelemeli DFS, bütçeye ulaşmadan `RangeError: Maximum call stack size exceeded` ile çöker. Bu yüzden Tarjan (`cycles.js`), yol numaralandırma ve yol sayımı (`paths.js`) açık bir yığın (`frames` / `stack`) kullanır. Teknik: her özyineleme çerçevesi bir nesne olur (`{ id, next, ... }`); "çağır" işlemi `push`, "dön" işlemi `pop` ve sonucu üst çerçeveye eklemektir. Test: `test/why.test.js` (20.000'lik zincir) ve `test/cycles.test.js` (3000'lik zincir).

Küçük bir ayrıntı: yol zincirini geri kurarken `unshift` her çağrıda diziyi kaydırır (O(n²)); `push` + `reverse` O(n)'dir.

### Tarjan güçlü bağlı bileşenler (SCC)
Bir SCC içinde her düğümden diğerine yol vardır. Boyutu 1'den büyük (veya kendine bağımlı) SCC bir **döngüdür**. Bizim sürümümüz özyinelemesizdir (açık bir `work` yığını), çünkü 3000 uzunluğunda bir zincir çağrı yığınını taşırabilir (test: `test/cycles.test.js`).

### Lockfile formatları ve Node çözümlemesi
- **v2/v3:** düz `packages` haritası; anahtar kurulum yoludur (`node_modules/a/node_modules/b`). Kök girdi `""` anahtarıdır.
- **v1:** iç içe `dependencies` ağacı; kökün kendi bağımlılıkları kayıtlı değildir.
- **Node çözümleme:** `b` içinden `shared` istenince önce `b/node_modules/shared`, sonra bir üst dizinin `node_modules`'ü, en sonda kök aranır (`src/resolve.js`).

### Saf fonksiyonlar ve I/O ayrımı
Çekirdek (parser, graph, analyzers, render) yalnızca veri alır, veri/metin döndürür. Dosya okuma ve yazma yalnızca `cli.js` içindedir ve `io` nesnesi dışarıdan verilir. Bu sayede CLI bile süreç başlatmadan test edilir.

### Çıkış kodu sözleşmesi
CI araçları metni değil çıkış kodunu okur. Bu yüzden her hata sınıfının sabit bir kodu vardır (`EXIT_CODES`, `src/constants.js`) ve beklenen hatalar `LockwhyError` alt sınıflarıyla taşınır; beklenmeyen hatalar (bug) `70` ile ayrışır.

## 2. Mimari kararlar ve nedenleri

| Karar | Neden |
| --- | --- |
| Parser, ham paketleri (`RawPackage[]`) döndürür; kenarları `graph.js` çözer | v1/v2/v3 farkı tek yerde kalır, çözümleme mantığı tek kez yazılır |
| Düğüm kimliği = kurulum yolu | Aynı isim+sürüm farklı yollarda kurulabilir; yol benzersizdir |
| `graph.out` ve `graph.inc` ikisi de tutulur | "Kim bunu ister?" (dupes, stats) ve "Buradan nereye?" (BFS/DFS) sorguları O(1) erişim ister |
| Sayım SCC yoğunlaştırması üzerinde yapılır | Döngüler yoğunlaştırmada kaybolur, graf DAG olur; memoization güvenli hale gelir |
| Graf gezinleri açık yığın kullanır | Derin zincirlerde çağrı yığını taşmaz; step budget derinliği sınırlamaz |
| Analizörler düz nesne (Map yok) döndürür | `--json` çıktısı ek dönüşüm olmadan `JSON.stringify` ile üretilir |
| Sihirli sayılar `constants.js` içinde | Limitler ve kodlar tek yerde, testler aynı sabiti kullanır |
| Sıfır bağımlılık | `util.parseArgs` ve `node:test` yeterli; kurulum ve güvenlik yüzeyi küçük kalır |

## 3. Kodda nereye bakılmalı

- `src/parser.js` → `parseLockfile`, `parseModern`, `walkLegacy`: format normalizasyonu.
- `src/resolve.js` → `candidatePaths`, `resolveInstallPath`: Node çözümlemesi.
- `src/graph.js` → `buildGraph`, `inferRootDeps`, `bfsFrom`: graf kurulumu.
- `src/analyzers/cycles.js` → `findSccs`: iteratif Tarjan.
- `src/analyzers/paths.js` → `enumeratePaths` (budamalı, iteratif DFS), `createPathCounter` (iteratif memoization).
- `src/analyzers/why.js` → `explainWhy`: BFS en kısa yolu + DFS yollarını birleştirir.
- `src/analyzers/licenses.js` → `isDenied`: basitleştirilmiş SPDX değerlendirmesi.
- `src/render.js` → `buildTrie`: ortak önekleri paylaşan ağaç çıktısı.
- `src/cli.js` → `run` / `execute`: hata → çıkış kodu eşlemesi.
- `test/why.test.js`: üstel graf, derin zincir ve döngü testleri; `testkit/helpers.js`: sentetik lock üreticileri.

## 4. Alıştırmalar

1. **(Kolay)** `--top` gibi yeni bir seçenek ekle: `lockwhy dupes --min-versions 3` yalnızca en az 3 sürümü olan paketleri göstersin. Önce başarısız bir test yaz.
2. **(Kolay)** `lockwhy stats` çıktısına "en çok kuruma sahip paket adı" (aynı adın en çok kopyalandığı paket) satırı ekle. Hangi analizörün çıktısını genişletmelisin, JSON çıktısı nasıl etkilenir?
3. **(Orta)** `why` için `--prod-only` seçeneği ekle: dev kenarlarını (`kind === 'dev'`) yok sayarak yolları hesapla. `bfsFrom` ve `enumeratePaths` içinde kenar filtresi nasıl enjekte edilir?
4. **(Orta-Zor)** `lockwhy diff eski.json yeni.json` komutunu yaz: eklenen, kaldırılan ve sürümü değişen paketleri (ad bazında) bul. Saf bir `diffGraphs(a, b)` fonksiyonu ve fixture'lar ile test et.
5. **(Zor)** `--format dot` ekle: grafı Graphviz DOT formatında yaz. Büyük graflarda okunabilirlik için yalnızca hedefe giden yolların alt grafını çıkarmayı dene.
6. **(Orta)** Özyinelemeli bir DFS'i açık yığına çevirme alıştırması: `renderTree` içindeki `walk` fonksiyonu hâlâ özyinelemelidir. Çok derin bir yol için çökeceğini gösteren bir test yaz, sonra iteratif hale getir.

## 5. Mülakat soruları

1. **Aynı paket neden birden fazla sürümle kurulabilir ve bunu nasıl tespit ettin?** (Semver aralıkları çakışınca npm iç içe `node_modules` kurar; biz kurulum yoluna göre düğüm oluşturup ada göre gruplarız.)
2. **Döngüsel bağımlılıkta yol sayısını neden doğrudan DFS ile saymadın?** (Basit yol sayımı #P-zor ve üsteldir; SCC yoğunlaştırması DAG üretir, memoization ile doğrusal sürede sayılır. Döngü içinde "giriş yolu" sayarız, bu bir tasarım ödünüdür.)
3. **Tarjan algoritmasını neden özyinelemesiz yazdın? Yol sayımı ve numaralandırma için de aynısını neden yaptın?** (Derin graflarda çağrı yığını taşar; açık yığın ile bellek yığında tutulur. İlk sürümde yalnızca Tarjan iteratifti, `why` yolundaki DFS ve sayaç özyinelemeliydi: derin bir zincirde `RangeError` ile "internal error" üretiyordu. Step budget iş miktarını sınırlar, derinliği değil.)
4. **I/O'yu çekirdekten ayırmak testlerini nasıl kolaylaştırdı?** (`run(argv, io)` sahte `io` ile çağrılır; dosya sistemi ve süreç gerekmez. Çıkış kodları doğrudan dönüş değeri olarak doğrulanır.)
5. **v1 lockfile'da kök bağımlılıklar bilinmiyorsa ne yaptın ve sınırı nedir?** (Hiçbir paketin istemediği üst düzey paketleri kök bağımlılığı sayan bir sezgisel; hem doğrudan hem de başka paketlerce istenen bağımlılıkları ayıramaz. Bu sınır README'de belgelenmiştir.)
