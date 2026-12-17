import {
  TYT_COURSES, AYT_EDEB, AYT_MAT, AYT_GEO, AYT_TAR1, AYT_COG1,
  AYT_FIZ, AYT_KIM, AYT_BIYO, AYT_SOZ_EXTRA, YDT_COURSE
} from './yksCurriculum.js';

const mk = (prefix, list) =>
  list.map((title, i) => ({ id: `${prefix}-${i + 1}`, title, status: 'todo' }));

const KPSS = [
  { id: 'kpss-tr', category: 'Genel Yetenek', subject: 'Türkçe', topics: mk('k-tr', [
    'Sözcükte Anlam', 'Cümlede Anlam', 'Paragrafta Anlam', 'Paragraf Yapısı ve Anlatım Teknikleri',
    'Sözel Mantık ve Muhakeme', 'Ses Bilgisi', 'Sözcükte Yapı', 'Sözcük Türleri',
    'Cümlenin Ögeleri', 'Cümle Türleri', 'Yazım Kuralları', 'Noktalama İşaretleri', 'Anlatım Bozuklukları'
  ])},
  { id: 'kpss-mat', category: 'Genel Yetenek', subject: 'Matematik', topics: mk('k-mat', [
    'Temel Kavramlar ve Sayı Basamakları', 'Bölme ve Bölünebilme', 'Asal Çarpanlar, EBOB ve EKOK',
    'Rasyonel ve Ondalık Sayılar', 'Basit Eşitsizlikler', 'Mutlak Değer', 'Üslü Sayılar',
    'Köklü Sayılar', 'Çarpanlara Ayırma', 'Oran - Orantı ve Denklem Çözme',
    'Sayı ve Kesir Problemleri', 'Yaş Problemleri', 'Hareket Problemleri',
    'İşçi - Havuz Problemleri', 'Yüzde, Kâr-Zarar ve Karışım Problemleri',
    'Kümeler ve Fonksiyonlar', 'Permütasyon, Kombinasyon ve Olasılık', 'Tablo - Grafik ve Sayısal Mantık'
  ])},
  { id: 'kpss-geo', category: 'Genel Yetenek', subject: 'Geometri', topics: mk('k-geo', [
    'Doğruda ve Üçgende Açılar', 'Üçgenler ve Özel Üçgenler', 'Çokgenler ve Dörtgenler',
    'Çember ve Daire', 'Analitik Geometri', 'Katı Cisimler'
  ])},
  { id: 'kpss-tar', category: 'Genel Kültür', subject: 'Tarih', topics: mk('k-tar', [
    'İslamiyet Öncesi Türk Tarihi', 'İlk Türk-İslam Devletleri', 'Türkiye Selçuklu Devleti',
    'Osmanlı Kuruluş ve Yükselme', 'Osmanlı Kültür ve Medeniyeti',
    'Osmanlı Duraklama, Gerileme ve Dağılma', 'Trablusgarp, Balkan ve I. Dünya Savaşı',
    'Kurtuluş Savaşı Hazırlık ve Cepheler', 'Atatürk İlke ve İnkılapları',
    'Atatürk Dönemi Türk Dış Politikası', 'Çağdaş Türk ve Dünya Tarihi'
  ])},
  { id: 'kpss-cog', category: 'Genel Kültür', subject: 'Coğrafya', topics: mk('k-cog', [
    'Türkiye\'nin Coğrafi Konumu', 'Türkiye\'nin Yer Şekilleri', 'İklim ve Bitki Örtüsü',
    'Su Varlığı ve Topraklar', 'Doğal Afetler', 'Nüfus ve Yerleşme', 'Göçler',
    'Tarım ve Hayvancılık', 'Madenler ve Enerji Kaynakları', 'Sanayi',
    'Ulaşım, Ticaret ve Turizm', 'Bölgesel Kalkınma Projeleri'
  ])},
  { id: 'kpss-vat', category: 'Genel Kültür', subject: 'Vatandaşlık', topics: mk('k-vat', [
    'Hukukun Temel Kavramları', 'Türk Anayasa Tarihi', '1982 Anayasası Temel İlkeleri',
    'Temel Hak ve Ödevler', 'Yasama', 'Yürütme', 'Yargı',
    'İdare Hukuku (Merkezi ve Yerel Yönetimler)', 'Uluslararası Kuruluşlar'
  ])},
  { id: 'kpss-gun', category: 'Genel Kültür', subject: 'Güncel Bilgiler', topics: mk('k-gun', [
    'Kültür, Sanat ve Edebiyat Gelişmeleri', 'Bilim, Teknoloji ve Spor Gelişmeleri',
    'Türkiye ve Dünya Gündemi', 'UNESCO ve Önemli Yıl Dönümleri'
  ])},
];

const DGS_ALES = [
  { id: 'da-soz', category: 'Sözel Bölüm', subject: 'Türkçe', topics: mk('da-tr', [
    'Sözcükte Anlam', 'Cümlede Anlam', 'Paragrafta Ana ve Yardımcı Düşünce',
    'Paragraf Tamamlama ve Sıralama', 'Akışı Bozan Cümle', 'Anlatım Biçimleri', 'Anlatım Bozuklukları'
  ])},
  { id: 'da-sm', category: 'Sözel Bölüm', subject: 'Sözel Mantık', topics: mk('da-sm', [
    'Sıralama ve Eşleştirme Soruları', 'Tablo ve Kategori Kurma', 'Yön ve Konum Problemleri', 'Şifreleme ve Akıl Yürütme'
  ])},
  { id: 'da-mat', category: 'Sayısal Bölüm', subject: 'Matematik', topics: mk('da-mat', [
    'Temel Kavramlar ve Basamak Kavramı', 'Bölme - Bölünebilme ve Asal Sayılar',
    'Rasyonel ve Ondalık Sayılar', 'Basit Eşitsizlikler ve Mutlak Değer',
    'Üslü ve Köklü Sayılar', 'Çarpanlara Ayırma ve Denklem Çözme', 'Oran - Orantı',
    'Sayı ve Kesir Problemleri', 'Yaş, İşçi ve Hareket Problemleri',
    'Yüzde, Kâr-Zarar ve Karışım Problemleri', 'Kümeler, Fonksiyon ve İşlem',
    'Permütasyon, Kombinasyon ve Olasılık'
  ])},
  { id: 'da-nm', category: 'Sayısal Bölüm', subject: 'Sayısal Mantık', topics: mk('da-nm', [
    'Grafik ve Tablo Yorumlama', 'Sayı Dizileri ve Örüntüler', 'Şekil Yetenek ve Katlama', 'Mantıksal Muhakeme Problemleri'
  ])},
  { id: 'da-geo', category: 'Sayısal Bölüm', subject: 'Geometri', topics: mk('da-geo', [
    'Doğruda ve Üçgende Açılar', 'Üçgenler (Uzunluk, Benzerlik, Alan)',
    'Çokgenler ve Dörtgenler', 'Çember ve Daire', 'Katı Cisimler', 'Analitik Geometri'
  ])},
];

const LGS = [
  { id: 'lgs-tr', category: 'Sözel', subject: 'Türkçe', topics: mk('lgs-tr', [
    'Sözcükte Anlam', 'Cümlede Anlam', 'Parçada Anlam', 'Sözel Mantık ve Görsel Okuma',
    'Fiilimsiler', 'Cümlenin Ögeleri', 'Fiilde Çatı', 'Cümle Türleri',
    'Metin Türleri ve Söz Sanatları', 'Yazım Kuralları', 'Noktalama İşaretleri'
  ])},
  { id: 'lgs-ink', category: 'Sözel', subject: 'T.C. İnkılap Tarihi', topics: mk('lgs-ink', [
    'Bir Kahraman Doğuyor', 'Milli Uyanış: Bağımsızlık Yolunda', 'Milli Bir Destan: Ya İstiklal Ya Ölüm',
    'Atatürkçülük ve Çağdaşlaşan Türkiye', 'Demokratikleşme Çabaları', 'Atatürk Dönemi Türk Dış Politikası'
  ])},
  { id: 'lgs-din', category: 'Sözel', subject: 'Din Kültürü', topics: mk('lgs-din', [
    'Kader İnancı', 'Zekat ve Sadaka', 'Din ve Hayat', 'Hz. Muhammed\'in Örnekliği', 'Kur\'an-ı Kerim ve Özellikleri'
  ])},
  { id: 'lgs-ing', category: 'Sözel', subject: 'İngilizce', topics: mk('lgs-ing', [
    'Friendship', 'Teen Life', 'In the Kitchen', 'On the Phone', 'The Internet',
    'Adventures', 'Tourism', 'Chores', 'Science', 'Natural Forces'
  ])},
  { id: 'lgs-mat', category: 'Sayısal', subject: 'Matematik', topics: mk('lgs-mat', [
    'Çarpanlar ve Katlar', 'Üslü İfadeler', 'Kareköklü İfadeler', 'Veri Analizi',
    'Basit Olayların Olma Olasılığı', 'Cebirsel İfadeler ve Özdeşlikler',
    'Doğrusal Denklemler', 'Eşitsizlikler', 'Üçgenler', 'Eşlik ve Benzerlik', 'Dönüşüm Geometrisi', 'Geometrik Cisimler'
  ])},
  { id: 'lgs-fen', category: 'Sayısal', subject: 'Fen Bilimleri', topics: mk('lgs-fen', [
    'Mevsimler ve İklim', 'DNA ve Genetik Kod', 'Basınç', 'Madde ve Endüstri',
    'Basit Makineler', 'Enerji Dönüşümleri ve Çevre Bilimi', 'Elektrik Yükleri ve Elektrik Enerjisi'
  ])},
];

export function getOfficialRoadmap(exam = 'KPSS', track = '') {
  const ex = String(exam).toUpperCase();
  const tr = String(track).toLowerCase();

  if (ex.includes('YKS')) {
    if (tr.includes('eşit') || tr.includes('esit')) return [...TYT_COURSES, AYT_EDEB, AYT_MAT, AYT_GEO, AYT_TAR1, AYT_COG1];
    if (tr.includes('sayı') || tr.includes('sayi')) return [...TYT_COURSES, AYT_MAT, AYT_GEO, AYT_FIZ, AYT_KIM, AYT_BIYO];
    if (tr.includes('söz') || tr.includes('soz')) return [...TYT_COURSES, AYT_EDEB, AYT_TAR1, AYT_COG1, ...AYT_SOZ_EXTRA];
    if (tr.includes('dil')) return [...TYT_COURSES, YDT_COURSE];
    return [...TYT_COURSES, AYT_EDEB, AYT_MAT, AYT_GEO, AYT_TAR1, AYT_COG1];
  }
  if (ex.includes('KPSS')) return KPSS;
  if (ex.includes('DGS') || ex.includes('ALES')) return DGS_ALES;
  if (ex.includes('LGS')) return LGS;
  return null;
}
