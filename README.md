# Satın alma teklif hazırlama

Fiyat teklif tablosunu hazırlayan küçük bir web sayfası. Yıllık tüketim listesi bir kez yüklenir. Ürün adı yazılınca toplam miktar ve birim kendiliğinden gelir. Her firma için, sadece seçilen ürünleri içeren temiz bir Excel teklif dosyası indirilir.

## Nasıl kullanılır

1. Sayfayı açın ve yıllık tüketim dosyasını (`.xls` veya `.xlsx`, sütunlar: Mal Adı / Birim / Miktar) sayfaya sürükleyin. Bunu bir kez yapmanız yeterli.
2. Ürün adını yazın. Çıkan ürünleri işaretleyip **Seçilenleri ekle** deyin. Miktarı isterseniz değiştirebilirsiniz.
3. Sağ tarafa her satıra bir firma adı yazın. Tek firma için **İndir**, hepsi için **Hepsini indir (.zip)**.
4. İnen Excel dosyalarını firmalara gönderin. Firmalar B.F sütununa fiyat yazınca TUTAR kendiliğinden hesaplanır.

Yeni yılda **Listeyi değiştir** ile yeni tüketim dosyasını yüklemeniz yeterli.

## Veri güvenliği

- **Hiçbir veri internete gönderilmez.** Tüketim dosyası sadece açan kişinin tarayıcısında okunur ve o tarayıcıda (localStorage) saklanır. Sitede sunucu, veritabanı veya form gönderimi yoktur.
- Sayfanın güvenlik politikası (`Content-Security-Policy`, `connect-src 'none'`) tarayıcının bu sayfadan dışarıya istek atmasını engeller. Tüm kütüphaneler `lib/` klasöründe, repo içindedir. Dış bir siteden kod yüklenmez.
- Firmaya giden dosyada sadece listedeki ürünler, birimleri ve miktarları vardır. Tüketim listesinin geri kalanı, gizli sayfa, formül bağlantısı veya kişi bilgisi yoktur.
- Repoda gerçek veri yoktur. `sablon.js` boş teklif formatıdır. `.gitignore` Excel/CSV/zip dosyalarının yanlışlıkla eklenmesini engeller.
- Veri tarayıcıda durduğu için asıl yedek, bilgisayarınızdaki tüketim dosyasının kendisidir. Tarayıcı verisi silinirse dosyayı yeniden yüklemek yeterlidir.

## Dosyalar

| Dosya | Ne işe yarar |
| --- | --- |
| `index.html` | Sayfa ve görünümü |
| `app.js` | Arama, liste, Excel üretimi |
| `sablon.js` | Boş fiyat teklif tablosu formatı |
| `lib/` | ExcelJS 4.4.0 (Excel yazma), JSZip 3.10.1 (zip), SheetJS 0.18.5 (Excel okuma) |

Not: SheetJS'in npm'deki son sürümü 0.18.5'tir ve kötü niyetle hazırlanmış Excel dosyalarına karşı bilinen uyarıları vardır. Sayfa sadece sizin kendi tüketim dosyanızı okuduğu için bu durum risk oluşturmaz. İstenirse resmi sitesinden (cdn.sheetjs.com) 0.20.3 sürümü indirilip `lib/xlsx.full.min.js` ile değiştirilebilir.
