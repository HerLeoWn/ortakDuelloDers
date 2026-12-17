const mk = (prefix, list) =>
  list.map((title, i) => ({ id: `${prefix}-${i + 1}`, title, status: 'todo' }));

export const TYT_COURSES = [
  { id: 'tyt-turkce', category: 'TYT', subject: 'Türkçe', topics: mk('tyt-tr', [
    'Sözcükte Anlam', 'Cümlede Anlam', 'Paragrafta Anlam', 'Paragraf Yapısı ve Anlatım Teknikleri',
    'Ses Bilgisi', 'Yazım Kuralları', 'Noktalama İşaretleri', 'Sözcükte Yapı ve Ekler',
    'İsimler', 'Sıfatlar', 'Zamirler', 'Zarflar', 'Edat, Bağlaç ve Ünlem',
    'Fiil, Ek Fiil ve Fiilimsi', 'Fiilde Çatı', 'Cümlenin Ögeleri', 'Cümle Türleri', 'Anlatım Bozuklukları'
  ])},
  { id: 'tyt-mat', category: 'TYT', subject: 'Matematik', topics: mk('tyt-mat', [
    'Temel Kavramlar', 'Sayı Basamakları', 'Bölme ve Bölünebilme', 'EBOB - EKOK',
    'Rasyonel ve Ondalık Sayılar', 'Basit Eşitsizlikler', 'Mutlak Değer', 'Üslü Sayılar',
    'Köklü Sayılar', 'Çarpanlara Ayırma', 'Oran - Orantı', 'Denklem Çözme',
    'Sayı ve Kesir Problemleri', 'Yaş Problemleri', 'Hareket (Hız) Problemleri',
    'İşçi Problemleri', 'Yüzde, Kâr-Zarar ve Karışım Problemleri', 'Grafik Problemleri',
    'Kümeler', 'Mantık', 'Fonksiyonlar', 'Polinomlar', 'Permütasyon, Kombinasyon ve Olasılık', 'Veri (İstatistik)'
  ])},
  { id: 'tyt-geo', category: 'TYT', subject: 'Geometri', topics: mk('tyt-geo', [
    'Doğruda ve Üçgende Açılar', 'Dik ve Özel Üçgenler', 'İkizkenar ve Eşkenar Üçgen',
    'Açıortay ve Kenarortay', 'Üçgende Benzerlik', 'Üçgende Alan', 'Açı - Kenar Bağıntıları',
    'Çokgenler', 'Özel Dörtgenler (Paralelkenar, Eşkenar Dörtgen, Dikdörtgen, Kare, Yamuk, Deltoid)',
    'Çember ve Daire', 'Katı Cisimler (Prizma, Piramit, Silindir, Koni, Küre)', 'Analitik Geometriye Giriş'
  ])},
  { id: 'tyt-fizik', category: 'TYT', subject: 'Fizik', topics: mk('tyt-fiz', [
    'Fizik Bilimine Giriş', 'Madde ve Özellikleri', 'Hareket ve Kuvvet', 'İş, Güç ve Enerji',
    'Isı, Sıcaklık ve Genleşme', 'Elektrostatik', 'Elektrik Akımı ve Devreler', 'Manyetizma',
    'Basınç ve Kaldırma Kuvveti', 'Dalgalar', 'Optik'
  ])},
  { id: 'tyt-kimya', category: 'TYT', subject: 'Kimya', topics: mk('tyt-kim', [
    'Kimya Bilimi', 'Atom ve Periyodik Sistem', 'Kimyasal Türler Arası Etkileşimler',
    'Maddenin Halleri', 'Doğa ve Kimya', 'Kimyanın Temel Kanunları ve Hesaplamalar',
    'Karışımlar', 'Asitler, Bazlar ve Tuzlar', 'Kimya Her Yerde'
  ])},
  { id: 'tyt-biyoloji', category: 'TYT', subject: 'Biyoloji', topics: mk('tyt-biyo', [
    'Canlıların Ortak Özellikleri', 'Canlıların Temel Bileşenleri', 'Hücre ve Organeller',
    'Hücre Zarından Madde Geçişleri', 'Canlıların Sınıflandırılması',
    'Mitoz ve Eşeysiz Üreme', 'Mayoz ve Eşeyli Üreme', 'Kalıtım', 'Ekosistem Ekolojisi ve Çevre'
  ])},
  { id: 'tyt-tarih', category: 'TYT', subject: 'Tarih', topics: mk('tyt-tar', [
    'Tarih ve Zaman', 'İnsanlığın İlk Dönemleri', 'Orta Çağda Dünya',
    'İlk ve Orta Çağlarda Türk Dünyası', 'İslam Medeniyetinin Doğuşu',
    'İlk Türk-İslam Devletleri', 'Selçuklu Türkiyesi', 'Beylikten Devlete Osmanlı Siyaseti',
    'Dünya Gücü Osmanlı', 'Değişen Dünya Dengeleri Karşısında Osmanlı',
    'Milli Mücadele', 'Atatürkçülük ve Türk İnkılabı'
  ])},
  { id: 'tyt-cografya', category: 'TYT', subject: 'Coğrafya', topics: mk('tyt-cog', [
    'Doğa ve İnsan', 'Dünyanın Şekli ve Hareketleri', 'Coğrafi Konum', 'Harita Bilgisi',
    'Atmosfer ve İklim Bilgisi', 'İç ve Dış Kuvvetler', 'Nüfus ve Yerleşme',
    'Türkiye\'nin Yer Şekilleri ve İklimi', 'Bölge Kavramı', 'Doğal Afetler'
  ])},
  { id: 'tyt-felsefe', category: 'TYT', subject: 'Felsefe', topics: mk('tyt-fel', [
    'Felsefenin Konusu', 'Bilgi Felsefesi', 'Varlık Felsefesi', 'Ahlak Felsefesi',
    'Sanat Felsefesi', 'Din Felsefesi', 'Siyaset Felsefesi', 'Bilim Felsefesi', 'Felsefe Tarihi Dönemleri'
  ])},
  { id: 'tyt-din', category: 'TYT', subject: 'Din Kültürü', topics: mk('tyt-din', [
    'Bilgi ve İnanç', 'Din ve İslam', 'İbadet', 'Allah - İnsan İlişkisi',
    'Hz. Muhammed ve Örnekliği', 'Vahiy ve Akıl', 'İslam Düşüncesinde Yorumlar', 'Din, Kültür ve Medeniyet'
  ])},
];

export const AYT_EDEB = { id: 'ayt-edeb', category: 'AYT', subject: 'Türk Dili ve Edebiyatı', topics: mk('ayt-ed', [
  'Anlam Bilgisi (Sözcük, Cümle, Paragraf)', 'Güzel Sanatlar ve Edebiyat', 'Metinlerin Sınıflandırılması',
  'Şiir Bilgisi', 'Edebi Sanatlar', 'İslamiyet Öncesi Türk Edebiyatı', 'Geçiş Dönemi Eserleri',
  'Halk Edebiyatı', 'Divan Edebiyatı', 'Tanzimat Dönemi Edebiyatı', 'Servetifünun ve Fecriati Edebiyatı',
  'Milli Edebiyat', 'Cumhuriyet Dönemi Şiir', 'Cumhuriyet Dönemi Roman ve Hikaye',
  'Cumhuriyet Dönemi Tiyatro ve Öğretici Metinler', 'Edebi Akımlar', 'Dünya Edebiyatı'
])};

export const AYT_MAT = { id: 'ayt-mat', category: 'AYT', subject: 'AYT Matematik', topics: mk('ayt-mat', [
  'Fonksiyonlar ve Uygulamaları', 'Polinomlar', 'İkinci Dereceden Denklemler',
  'Karmaşık Sayılar', 'Parabol', 'İkinci Dereceden Eşitsizlikler',
  'Trigonometri', 'Logaritma ve Üstel Fonksiyonlar', 'Diziler',
  'Limit ve Süreklilik', 'Türev ve Uygulamaları', 'İntegral ve Uygulamaları',
  'Permütasyon, Kombinasyon, Binom ve Olasılık'
])};

export const AYT_GEO = { id: 'ayt-geo', category: 'AYT', subject: 'AYT Geometri', topics: mk('ayt-geo', [
  'Doğrunun Analitik İncelenmesi', 'Çember ve Daire', 'Çemberin Analitik İncelenmesi',
  'Dönüşüm Geometrisi', 'Katı Cisimler', 'Uzay Geometri'
])};

export const AYT_TAR1 = { id: 'ayt-tar1', category: 'AYT', subject: 'Tarih-1', topics: mk('ayt-t1', [
  'Tarih ve Zaman', 'İlk Uygarlıklar', 'Orta Çağda Dünya', 'İlk ve Orta Çağlarda Türk Dünyası',
  'İslam Medeniyetinin Doğuşu', 'İlk Türk-İslam Devletleri', 'Selçuklu Türkiyesi',
  'Osmanlı Kuruluş ve Yükselme', 'Osmanlı Kültür ve Medeniyeti', 'Değişen Dünya Dengeleri ve Osmanlı',
  'Uluslararası İlişkilerde Denge Stratejisi', 'Milli Mücadele', 'Atatürkçülük ve Türk İnkılabı'
])};

export const AYT_COG1 = { id: 'ayt-cog1', category: 'AYT', subject: 'Coğrafya-1', topics: mk('ayt-c1', [
  'Biyoçeşitlilik ve Ekosistem', 'Doğadaki Ekstrem Olaylar', 'Nüfus Politikaları ve Şehirleşme',
  'Türkiye\'de Nüfus ve Yerleşme', 'Türkiye Ekonomisi (Tarım, Hayvancılık, Maden, Enerji, Sanayi)',
  'Türkiye\'nin Jeopolitik Konumu', 'Bölgesel Kalkınma Projeleri', 'Küresel ve Bölgesel Örgütler'
])};

export const AYT_FIZ = { id: 'ayt-fiz', category: 'AYT', subject: 'AYT Fizik', topics: mk('ayt-fiz', [
  'Vektörler ve Bağıl Hareket', 'Newton\'un Hareket Yasaları', 'Bir ve İki Boyutta Hareket',
  'İş, Güç ve Enerji', 'İtme ve Çizgisel Momentum', 'Tork, Denge ve Ağırlık Merkezi',
  'Basit Makineler', 'Elektriksel Kuvvet, Alan ve Potansiyel', 'Manyetizma ve İndüksiyon',
  'Alternatif Akım ve Transformatörler', 'Çembersel Hareket', 'Basit Harmonik Hareket',
  'Dalga Mekaniği', 'Atom Fiziğine Giriş ve Radyoaktivite', 'Modern Fizik'
])};

export const AYT_KIM = { id: 'ayt-kim', category: 'AYT', subject: 'AYT Kimya', topics: mk('ayt-kim', [
  'Modern Atom Teorisi', 'Gazlar', 'Sıvı Çözeltiler ve Çözünürlük', 'Kimyasal Tepkimelerde Enerji',
  'Kimyasal Tepkimelerde Hız', 'Kimyasal Denge', 'Asit - Baz Dengesi ve Çözünürlük Dengesi',
  'Kimya ve Elektrik', 'Karbon Kimyasına Giriş', 'Organik Bileşikler'
])};

export const AYT_BIYO = { id: 'ayt-biyo', category: 'AYT', subject: 'AYT Biyoloji', topics: mk('ayt-biyo', [
  'Sinir Sistemi', 'Endokrin Sistem', 'Duyu Organları', 'Destek ve Hareket Sistemi',
  'Sindirim Sistemi', 'Dolaşım ve Bağışıklık Sistemi', 'Solunum Sistemi', 'Üriner Sistem',
  'Üreme ve Embriyonik Gelişim', 'Komünite ve Popülasyon Ekolojisi',
  'Nükleik Asitler ve Protein Sentezi', 'Fotosentez ve Kemosentez', 'Hücresel Solunum', 'Bitki Biyolojisi'
])};

export const AYT_SOZ_EXTRA = [
  { id: 'ayt-tar2', category: 'AYT', subject: 'Tarih-2', topics: mk('ayt-t2', [
    'İlk Çağ ve Orta Çağ Tarihi', 'Osmanlı Siyaseti ve Kültür Tarihi',
    'I. Dünya Savaşı ve Milli Mücadele', 'Atatürk İlkeleri ve İnkılapları',
    '20. Yüzyıl Başlarında Dünya', 'II. Dünya Savaşı', 'Soğuk Savaş ve Yumuşama Dönemi', 'Küreselleşen Dünya'
  ])},
  { id: 'ayt-cog2', category: 'AYT', subject: 'Coğrafya-2', topics: mk('ayt-c2', [
    'Üretim, Dağıtım ve Tüketim', 'Küresel Ticaret ve Turizm', 'Ülkeler Arası Etkileşim',
    'Çevre Sorunları ve Sürdürülebilir Kalkınma', 'Kültür Bölgeleri', 'Jeopolitik Konum ve Çatışma Bölgeleri'
  ])},
  { id: 'ayt-fel', category: 'AYT', subject: 'Felsefe Grubu', topics: mk('ayt-fel', [
    'Felsefe (Dönemler ve Problemler)', 'Psikolojiye Giriş ve Davranış',
    'Sosyolojiye Giriş ve Toplumsal Yapı', 'Mantığa Giriş ve Sembolik Mantık'
  ])},
  { id: 'ayt-din', category: 'AYT', subject: 'Din Kültürü (AYT)', topics: mk('ayt-din', [
    'Kur\'an\'a Göre Hz. Muhammed', 'İnançla İlgili Meseleler', 'İslam ve Bilim',
    'Anadolu\'da İslam', 'İslam Düşüncesinde Tasavvufi Yorumlar', 'Yaşayan Dinler'
  ])},
];

export const YDT_COURSE = { id: 'ydt-ing', category: 'YDT', subject: 'YDT İngilizce', topics: mk('ydt', [
  'Vocabulary (Kelime Bilgisi)', 'Tenses ve Aspect', 'Modals', 'Passive Voice ve Causatives',
  'Conditionals ve Wish Clauses', 'Relative Clauses', 'Noun Clauses', 'Adverbial Clauses ve Conjunctions',
  'Gerunds ve Infinitives', 'Prepositions', 'Cloze Test', 'Cümle Tamamlama',
  'İngilizce - Türkçe ve Türkçe - İngilizce Çeviri', 'Paragraf (Reading)', 'Diyalog Tamamlama',
  'Yakın Anlamlı Cümle (Restatement)', 'Paragraf Tamamlama', 'Anlam Akışını Bozan Cümle'
])};
