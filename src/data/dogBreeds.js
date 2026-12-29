export const DOG_BREEDS = [
  // Najpopularniejsze rasy i miksy w salonach groomerskich w Polsce
  'Kundelek / Mieszaniec',
  'Maltańczyk',
  'Yorkshire Terrier',
  'Shih Tzu',
  'Maltipoo',
  'Cavapoo',
  'Bichon Frise',
  'Pudel Miniaturowy',
  'Pudel Średni',
  'Pudel Królewski',
  'Pudel Toy',
  'Szpic Miniaturowy (Pomeranian)',
  'West Highland White Terrier',
  'Cavalier King Charles Spaniel',
  'Buldog Francuski',
  'Mops',
  'Jack Russell Terrier',
  'Border Collie',
  'Golden Retriever',
  'Labrador Retriever',
  'Cocker Spaniel Angielski',
  'Cocker Spaniel Amerykański',
  'Sznaucer Miniaturowy',
  'Sznaucer Średni',
  'Sznaucer Olbrzym',
  'Goldendoodle',
  'Cockapoo',
  'Labradoodle',
  'Owczarek Niemiecki',
  'Owczarek Australijski',
  'Owczarek Szetlandzki (Sheltie)',
  'Welsh Corgi Pembroke',
  'Welsh Corgi Cardigan',
  'Jamnik Krótkowłosy',
  'Jamnik Długowłosy',
  'Jamnik Szorstkowłosy',
  'Jamnik Miniaturowy',

  // Pozostałe popularne rasy FCI oraz miksy (alfabetycznie)
  'Airedale Terrier',
  'Akita Inu',
  'Akita Amerykańska',
  'Alaskan Malamute',
  'Amstaff (American Staffordshire Terrier)',
  'Australian Labradoodle',
  'Basenji',
  'Basset Hound',
  'Beagle',
  'Bearded Collie',
  'Bedlington Terrier',
  'Bergamasco',
  'Bernardyn',
  'Berneński Pies Pasterski',
  'Biały Owczarek Szwajcarski',
  'Biewer Yorkshire Terrier',
  'Bokser',
  'Bolończyk',
  'Boston Terrier',
  'Bouvier des Flandres',
  'Brabantczyk',
  'Briard',
  'Buldog Angielski',
  'Bullmastiff',
  'Bulterier',
  'Bulterier Miniaturowy',
  'Cairn Terrier',
  'Cane Corso',
  'Chart Polski',
  'Chart Rosyjski (Borzoj)',
  'Chihuahua Długowłosy',
  'Chihuahua Krótkowłosy',
  'Chiński Grzywacz',
  'Chow Chow',
  'Czarny Terier Rosyjski',
  'Dalmatyńczyk',
  'Doberman',
  'Dog Argentyński',
  'Dog Niemiecki',
  'Drentse Patrijshond',
  'Epagneul Breton',
  'Eurasier',
  'Flat Coated Retriever',
  'Foksterier Krótkowłosy',
  'Foksterier Szorstkowłosy',
  'Gończy Polski',
  'Greyhound',
  'Gryfonik Belgijski',
  'Gryfonik Brukselski',
  'Hawańczyk',
  'Hovawart',
  'Husky Syberyjski',
  'Irish Soft Coated Wheaten Terrier',
  'Kerry Blue Terrier',
  'King Charles Spaniel',
  'Komondor',
  'Kooikerhondje',
  'Kromfohrländer',
  'Lagotto Romagnolo',
  'Landseer',
  'Leonberger',
  'Lhasa Apso',
  'Lwi Piesek',
  'Malinois (Owczarek Belgijski)',
  'Mastif Tybetański',
  'Mudi',
  'Niemiecki Terier Myśliwski (Jagdterrier)',
  'Nowofundland',
  'Ogar Polski',
  'Owczarek Kaukaski',
  'Owczarek Podhalański',
  'Owczarek Staroangielski (Bobtail)',
  'Owczarek Szkocki Collie',
  'Papillon',
  'Parson Russell Terrier',
  'Pekińczyk',
  'Pinczer Miniaturowy',
  'Pinczer Średni',
  'Pitbull (American Pit Bull Terrier)',
  'Polski Owczarek Nizinny (PON)',
  'Pomsky',
  'Portugalski Pies Dowodny',
  'Puggle',
  'Rottweiler',
  'Samoyed',
  'Schipperke',
  'Seter Irlandzki',
  'Seter Szkocki (Gordon)',
  'Shar Pei',
  'Shiba Inu',
  'Shih-poo',
  'Skye Terrier',
  'Springer Spaniel Angielski',
  'Springer Spaniel Walijski',
  'Staffordshire Bull Terrier (Staffik)',
  'Szpic Niemiecki Mały',
  'Szpic Niemiecki Średni',
  'Szpic Wilczy (Keeshond)',
  'Terier Szkocki',
  'Terier Tybetański',
  'Terier Walijski',
  'Toller (Nova Scotia Duck Tolling Retriever)',
  'Toy Rosyjski',
  'Weimaraner (Wyżeł Weimarski)',
  'Whippet',
  'Wilczak Czechosłowacki',
  'Wyżeł Niemiecki Krótkowłosy',
  'Wyżeł Węgierski (Vizsla)',
  'Yorkipoo',
]

const POLISH_CHAR_MAP = {
  ą: 'a',
  ć: 'c',
  ę: 'e',
  ł: 'l',
  ń: 'n',
  ó: 'o',
  ś: 's',
  ź: 'z',
  ż: 'z',
}

/**
 * Normalizuje tekst do wyszukiwania (małe litery, bez polskich znaków diakrytycznych).
 */
export function normalizeBreedText(text) {
  return String(text || '')
    .toLowerCase()
    .replace(/[ąćęłńóśźż]/g, (ch) => POLISH_CHAR_MAP[ch] || ch)
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
}

/**
 * Filtruje listę ras po zapytaniu użytkownika (bez rozróżniania wielkości liter i polskich znaków).
 * Priorytetyzuje dopasowania od początku nazwy lub początku słowa.
 */
export function filterBreeds(query, breeds = DOG_BREEDS) {
  const normQuery = normalizeBreedText(query)
  if (!normQuery) return breeds

  const startsWithMatches = []
  const wordStartsWithMatches = []
  const containsMatches = []

  for (const breed of breeds) {
    const normBreed = normalizeBreedText(breed)
    if (normBreed.startsWith(normQuery)) {
      startsWithMatches.push(breed)
    } else if (
      normBreed
        .split(/[\s/()-]+/)
        .some((word) => word && word.startsWith(normQuery))
    ) {
      wordStartsWithMatches.push(breed)
    } else if (normBreed.includes(normQuery)) {
      containsMatches.push(breed)
    }
  }

  return [...startsWithMatches, ...wordStartsWithMatches, ...containsMatches]
}
