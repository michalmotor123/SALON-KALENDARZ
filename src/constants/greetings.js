export function pluralizeDogs(count) {
  if (count === 1) return 'pies'
  const mod10 = count % 10
  const mod100 = count % 100
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) {
    return 'psy'
  }
  return 'psów'
}

export function getDayOfYear(date = new Date()) {
  const startOfYear = Date.UTC(date.getFullYear(), 0, 1)
  const currentDay = Date.UTC(
    date.getFullYear(),
    date.getMonth(),
    date.getDate()
  )
  return Math.floor((currentDay - startOfYear) / 86400000) + 1
}

const DAYTIME_GREETINGS = [
  (countText) =>
    `Cześć Natalia! Kawa w dłoń i działamy — dziś pod Twoimi nożyczkami ${countText}.`,
  (countText) =>
    `Dzień dobry, Natalia! Czas zrobić z nich małe arcydzieła — dziś ${countText}.`,
  (countText) =>
    `Hej Natalia! Fartuch na siebie, uśmiech na twarz — dzisiaj ${countText}.`,
  (countText) =>
    `Pięknego dnia, Natalia! Nożyczki gotowe? Dziś w salonie ${countText}.`,
  (countText) =>
    `Cześć Natalia! Kolejny dzień pełen merdających ogonów — dziś ${countText}.`,
  (countText) =>
    `Dzień dobry, Natalia! Łapki, uszka i dużo cierpliwości — przed Tobą ${countText}.`,
  (countText) =>
    `Hej Natalia! Niech dzień płynie lekko, a kołtuny same ustępują — dziś ${countText}.`,
  (countText) =>
    `Cześć Natalia! Kto dziś wyjdzie z salonu jak z okładki? W grafiku ${countText}.`,
  (countText) =>
    `Dobrego dnia, Natalia! Niech kawa nie stygnie, a praca idzie gładko — dziś ${countText}.`,
  (countText) =>
    `Cześć Natalia! Twoja dobra energia robi robotę — dzisiaj ${countText}.`,
  (countText) =>
    `Hej Natalia! Spokojnych piesków i równego cięcia — dziś w planie ${countText}.`,
  (countText) =>
    `Dzień dobry, Natalia! Zróbmy dziś trochę psiej magii — przed Tobą ${countText}.`,
  (countText) =>
    `Cześć Natalia! Idealny dzień na piękne metamorfozy — dziś ${countText}.`,
  (countText) =>
    `Hej Natalia! Masz rękę do tych futer — dzisiaj pod Twoją opieką ${countText}.`,
  (countText) =>
    `Pięknego poranka, Natalia! Niech każdy psiak wyjdzie zachwycony — dziś ${countText}.`,
  (countText) =>
    `Cześć Natalia! Szczotka w ruch i lecimy z tematem — dziś w salonie ${countText}.`,
  (countText) =>
    `Dzień dobry, Natalia! Niech każdy nosek będzie dziś zadowolony — przed Tobą ${countText}.`,
  (countText) =>
    `Hej Natalia! Mnóstwo psich uśmiechów na dobry dzień — w grafiku ${countText}.`,
  (countText) =>
    `Cześć Natalia! Ciepła woda, puszysta piana i dobry humor — dzisiaj ${countText}.`,
  (countText) =>
    `Dobrego dnia, Natalia! Czas na czesanie, strzyżenie i przytulasy — dziś ${countText}.`,
]

const EVENING_GREETINGS = [
  'Dobry wieczór, Natalia! Finał dnia — zerknij, co czeka Cię jutro.',
  'Świetna robota dziś, Natalia! Czas na odpoczynek — tu masz podgląd jutra.',
  'Wieczorny relaks, Natalia? Rzuć okiem na jutrzejszy plan.',
  'Kolejny dzień za Tobą, Natalia! Sprawdź, kogo widzisz jutro.',
]

const DAY_OFF_GREETINGS = [
  'Cześć Natalia! Dziś dzień bez kłaków — pełen luz i ładowanie baterii.',
  'Hej Natalia! Zero wizyt w grafiku — łap chwilę dla siebie!',
  'Dzień dobry, Natalia! Nożyczki dziś odpoczywają — miłego wolnego.',
  'Pięknego dnia, Natalia! Dziś żadnego suszenia, tylko spokój i dobra kawa.',
]

export function getNataliaGreeting({ date = new Date(), count = 0 } = {}) {
  const dayOfYear = getDayOfYear(date)

  if (count === 0) {
    return DAY_OFF_GREETINGS[dayOfYear % DAY_OFF_GREETINGS.length]
  }

  if (date.getHours() >= 18) {
    return EVENING_GREETINGS[dayOfYear % EVENING_GREETINGS.length]
  }

  const countText = `${count} ${pluralizeDogs(count)}`
  const template = DAYTIME_GREETINGS[dayOfYear % DAYTIME_GREETINGS.length]
  return template(countText)
}

const DAILY_PASTEL_COLORS = [
  '#e2f3fc', // pastelowy błękit
  '#f4e2ee', // pastelowy róż
  '#dcf0eb', // pastelowa mięta
  '#fef3d6', // pastelowy maślany
  '#ebe4f7', // pastelowa lawenda
  '#fde6dc', // pastelowa brzoskwinia
  '#e6f3dc', // pastelowa szałwia
  '#e3eafc', // pastelowy chaber
  '#fce4e8', // pudrowy róż
  '#f3ebd9', // ciepły krem
]

export function getDailyPastelColor(date = new Date()) {
  const dayOfYear = getDayOfYear(date)
  return DAILY_PASTEL_COLORS[dayOfYear % DAILY_PASTEL_COLORS.length]
}
