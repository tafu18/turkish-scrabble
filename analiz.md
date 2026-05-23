İşte **Next.js (Frontend) + NestJS (Backend)** teknolojilerinin tek bir depoda yönetildiği (**Monorepo**), tamamen **Dockerize** edilmiş, maksimum performans ve akıcı mobil/web (**Responsive UX/UI**) deneyimini hedefleyen 1 sayfalık teknik sistem analizi:

---

## 🏗️ 1. Depo Mimarisi & Dockerizasyon (Monorepo & DevOps)

Sistemin esnekliği, kod paylaşımı ve Hetzner sunucunda tek tıkla ayağa kalkabilmesi için **Turborepo** tabanlı bir monorepo mimarisi kurgulanır.

* **Monorepo Yapısı (`apps/` & `packages/`):**
* `apps/web`: Next.js (Single Page Application - SPA modu).
* `apps/api`: NestJS (WebSocket Gateway & REST API).
* `packages/types`: İki tarafın da ortak kullanacağı WebSocket event isimleri, DTO şemaları ve oyun tahtası veri tipleri (`interface`). Bu sayede backend'de değişen bir tip, frontend'de anında derleme (build) hatası vererek uysuzluğu önler.


* **Docker & Deployment Stratejisi:**
* **Multi-Stage Dockerfile:** Production imaj boyutunu minimumda tutmak için Alpine tabanlı, sadece `node_modules` ve derlenmiş (dist) kodları içeren hafif imajlar basılır.
* **Docker Compose Orkestrasyonu:** Sunucuda 4 ana konteyner yan yana koşar: Next.js (Nginx arkasında static), NestJS, Redis (Oyun durumları için) ve PostgreSQL (Kullanıcı istatistikleri için).



---

## 🏎️ 2. Arka Plan Gücü & Performans Mimarisi (NestJS & Redis)

Milisaniyelik oyun akışı ve TDK kontrolü için sunucu kaynakları (CPU/RAM) optimize edilmiştir.

* **Hafif WebSocket Gateway:** HTTP el sıkışmasından (handshake) sonra tüm trafik `WS/WSS` protokolüne kayar. Bağlantı koptuğunda oyuncunun haklarını korumak için tarayıcıda üretilen benzersiz bir `session_id` LocalStorage'da tutulur. Oyuncu F5 atsa bile Redis'teki eski soket ID'si yenisiyle eşleşir ve ıstakası (harfleri) kaybolmaz.
* **Bellek İçi Oyun Durumu (In-Memory State):** $15 \times 15$ matris, harf torbası ve oyuncu skorları Postgres'e değil, doğrudan **Redis Hash** yapısında tutulur. Tur onaylandığında matris geometrisi NestJS CPU'sunda doğrulanır ve harf havuzuna göre filtrelenmiş Redis `Set` kümesine nokta atışı TDK sorusu sorulur (0.1ms). Maç bittiğinde oda verisi silinir, sadece skorlar Postgres'e kalıcı yazılır.

---

## 🎨 3. Ön Yüz Akıcılığı & Responsive UI/UI Deneyimi (Next.js & Tailwind)

Scrabble gibi masa oyunlarını web'de hem 27 inç monitörde hem de 6 inç dikey telefon ekranında oynatabilmek tam bir CSS ve state mühendisliği gerektirir.

* **Dinamik Grid Ölçekleme (Responsive Board):** $15 \times 15$ oyun tahtası sabit piksel değerleriyle değil, ekran genişliğine göre esneyen Tailwind `aspect-square` ve CSS `vmin` (viewport minimum) birimleriyle kurgulanır. Harfler masaüstünde fareyle (Drag & Drop), mobilde ise dokunmatik hassasiyete duyarlı `dnd-kit` (Pointer Sensor) ile pürüzsüzce sürüklenir.
* **Render Bariyeri (React.memo Optimization):** Tahtadaki 225 karenin her biri bağımsız birer bileşendir. WebSocket'ten gelen anlık veri akışında sadece harf durumu veya bonusu değişen kare re-render olur. Chat penceresine gelen mesajlar veya azalan süre sayacı oyun tahtasını asla tetiklemez, tarayıcıda 60 FPS kilitlenir.
* **Zustand ile Atomik State:** Global soket bağlantısı ve anlık oyun durumu tek bir hafif Zustand store'unda yönetilir. `socket.io-client` event'leri geldikçe store güncellenir ve arayüz sadece ilgili minik parçaları (örneğin sadece aktif oyuncunun ıstakasını) parlatır.

---

### 🔥 Analiz Özeti & Sistem Çıktısı

Bu monorepo mimarisiyle; frontend statik olarak CDN veya Nginx üzerinden jet gibi dağıtılır, backend ise tamamen izole bir şekilde sadece WebSocket isteklerini ve oyun lojiklerini eritir. Harici hiçbir API maliyeti olmayan, bütçe dostu, Hetzner sunucunun RAM'ini koklayan ve kitleleri saatlerce içeride tutabilecek canavar gibi bir performans altyapısı elde etmiş oluruz.