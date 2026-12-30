export const DOG_TAG_GROUPS = [
  {
    id: 'warning',
    label: 'Zachowanie ostrzegawcze',
    tags: [
      'Lękliwy',
      'Nie lubi suszarki',
      'Panika przy suszarce',
      'Gryzie przy łapach',
      'Nie lubi obcinania pazurów',
      'Wierci się na stole',
      'Agresywny',
      'Kaganiec',
    ],
  },
  {
    id: 'health',
    label: 'Zdrowie i kosmetyki',
    tags: [
      'Alergik',
      'Wrażliwa skóra',
      'Szampon hipoalergiczny',
      'Częste kołtuny',
      'Filc za uszami',
      'Ślepy',
      'Padaczka',
      'Kleszcze/pchły',
      'Kleszcze',
      'Pchły',
    ],
  },
  {
    id: 'positive',
    label: 'Pozytywne',
    tags: ['Spokojny', 'Anioł', 'Szczeniak', 'Senior', 'Łasuch'],
  },
  {
    id: 'organizational',
    label: 'Organizacyjne',
    tags: ['Często się spóźnia'],
  },
]

export const ALL_PREDEFINED_TAGS = DOG_TAG_GROUPS.flatMap((g) => g.tags)

const TAG_CATEGORY_MAP = new Map()
DOG_TAG_GROUPS.forEach((group) => {
  group.tags.forEach((tag) => {
    TAG_CATEGORY_MAP.set(tag.toLowerCase(), group.id)
  })
})

export function getDogTagCategory(tag) {
  if (!tag) return 'custom'
  return TAG_CATEGORY_MAP.get(String(tag).trim().toLowerCase()) || 'custom'
}

export function getDogTagPillStyle(tag) {
  const category = getDogTagCategory(tag)
  switch (category) {
    case 'warning':
      return 'bg-rose-50 text-rose-800 border border-rose-200/70'
    case 'health':
      return 'bg-sky-50 text-sky-800 border border-sky-200/70'
    case 'positive':
      return 'bg-emerald-50 text-emerald-800 border border-emerald-200/70'
    case 'organizational':
      return 'bg-amber-50 text-amber-800 border border-amber-200/70'
    default:
      return 'bg-slate-100 text-slate-700 border border-slate-200/70'
  }
}

export function isCalendarVisibleDogTag(tag) {
  return Boolean(tag && String(tag).trim())
}

export function getCalendarVisibleDogTags(tags) {
  if (!Array.isArray(tags)) return []
  return tags.filter((tag) => isCalendarVisibleDogTag(tag))
}

export const EMPTY_GROOMING_RECIPE = {
  body: '',
  head: '',
  paws: '',
  ears: '',
}

export function normalizeGroomingRecipe(recipe) {
  const src = recipe && typeof recipe === 'object' ? recipe : {}
  return {
    body: typeof src.body === 'string' ? src.body.trim() : '',
    head: typeof src.head === 'string' ? src.head.trim() : '',
    paws: typeof src.paws === 'string' ? src.paws.trim() : '',
    ears: typeof src.ears === 'string' ? src.ears.trim() : '',
  }
}

export function hasAnyGroomingRecipeValue(recipe) {
  const norm = normalizeGroomingRecipe(recipe)
  return Boolean(norm.body || norm.head || norm.paws || norm.ears)
}
